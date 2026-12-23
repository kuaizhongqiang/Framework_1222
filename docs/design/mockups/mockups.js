/* 极小评审脚本：只做 URL 参数解析、帧切换、主题切换与评审用演示交互（轻提示 / 浮窗 / 抽屉 / 信息条）。
   边界：无网络请求、无业务数据、无步骤/计时/判定逻辑；localStorage 仅保存主题偏好（theme 键）。 */

(function () {
  'use strict';

  var THEME_KEY = 'theme';
  var body = document.body;
  var root = document.documentElement;
  var frames = Array.prototype.slice.call(document.querySelectorAll('.frame'));
  var params = new URLSearchParams(window.location.search);
  var floatOpeners = new WeakMap();
  var floatTimers = new WeakMap();
  var drawerOpeners = new WeakMap();
  var deckViewport = document.querySelector('[data-deck-viewport]');
  var deckStage = document.querySelector('[data-deck-stage]');
  var deckCards = deckStage ? Array.prototype.slice.call(deckStage.querySelectorAll('.deck-card')) : [];
  var deckTicks = deckViewport ? Array.prototype.slice.call(deckViewport.querySelectorAll('[data-deck-tick]')) : [];
  var deckRailItems = Array.prototype.slice.call(document.querySelectorAll('[data-deck-jump]'));
  var deckRailFill = document.querySelector('[data-menu-rail-fill]');
  var deckPosition = document.querySelector('[data-menu-position]');
  var deckCurrentLabel = document.querySelector('[data-deck-current]');
  var deckProgress = document.querySelector('[data-menu-progress]');
  var deckCurrent = 0;
  var suppressDeckClickUntil = 0;

  function isValidTheme(value) {
    return value === 'light' || value === 'dark';
  }

  function currentTheme() {
    return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  function updateThemeLabels() {
    var theme = currentTheme();
    var labels = document.querySelectorAll('[data-theme-label]');
    for (var i = 0; i < labels.length; i += 1) {
      labels[i].textContent = theme === 'light' ? '浅色' : '深色';
    }
    var note = document.querySelector('[data-spec="theme"]');
    if (note) {
      note.textContent = theme;
    }
  }

  function setTheme(theme, persist) {
    if (!isValidTheme(theme)) {
      return;
    }
    root.setAttribute('data-theme', theme);
    if (persist) {
      try {
        window.localStorage.setItem(THEME_KEY, theme);
      } catch (error) {
        /* 本地文件或隐私模式下存储不可用时仅切换当前主题 */
      }
    }
    updateThemeLabels();
  }

  function pickFrame() {
    var shot = params.get('shot');
    var state = params.get('state') || params.get('only');
    var variant = params.get('variant');
    var target = null;

    if (shot) {
      for (var i = 0; i < frames.length; i += 1) {
        if (frames[i].getAttribute('data-frame') === shot) {
          target = frames[i];
          break;
        }
      }
    }

    if (!target && state) {
      var candidates = frames.filter(function (frame) {
        return frame.getAttribute('data-state') === state;
      });
      if (candidates.length > 0) {
        if (variant) {
          target = candidates.filter(function (frame) {
            return frame.getAttribute('data-variant') === variant;
          })[0] || null;
        }
        if (!target) {
          target = candidates[0];
        }
      }
    }

    if (!target) {
      target = frames[0] || null;
    }
    return target;
  }

  function fillSpecNote(frame) {
    if (!frame) {
      return;
    }
    var values = {
      frame: frame.getAttribute('data-frame'),
      title: frame.getAttribute('data-title'),
      state: frame.getAttribute('data-state') + ' / ' + frame.getAttribute('data-variant'),
      theme: currentTheme(),
      style: frame.getAttribute('data-source-style'),
      layout: frame.getAttribute('data-source-layout'),
      fresh: frame.getAttribute('data-source-new'),
      ref: frame.getAttribute('data-source-ref'),
      placeholder: frame.getAttribute('data-placeholder')
    };
    var nodes = document.querySelectorAll('[data-spec]');
    for (var i = 0; i < nodes.length; i += 1) {
      var key = nodes[i].getAttribute('data-spec');
      if (Object.prototype.hasOwnProperty.call(values, key)) {
        nodes[i].textContent = values[key] || '';
      }
    }
  }

  function showFrame(frame) {
    for (var i = 0; i < frames.length; i += 1) {
      frames[i].hidden = frames[i] !== frame;
    }
    if (!frame) {
      return;
    }
    var state = frame.getAttribute('data-state');
    var tabs = document.querySelectorAll('.spec-tab');
    for (var j = 0; j < tabs.length; j += 1) {
      var active = tabs[j].getAttribute('data-tab') === state;
      tabs[j].classList.toggle('is-active', active);
      if (active) {
        tabs[j].setAttribute('aria-current', 'true');
      } else {
        tabs[j].removeAttribute('aria-current');
      }
    }
    if (params.get('shot')) {
      body.setAttribute('data-mode', 'shot');
    }
    var only = params.get('only');
    if (only && !params.get('shot')) {
      body.setAttribute('data-only', only);
    }
    var titleNode = document.querySelector('[data-spec="frame-title"]');
    if (titleNode) {
      titleNode.textContent = frame.getAttribute('data-title') || '';
    }
    fillSpecNote(frame);
    var taskState = frame.getAttribute('data-task-state');
    if (taskState === 'paused' || taskState === 'done' || taskState === 'failed') {
      var stateCard = frame.querySelector('.state-card');
      if (stateCard) {
        focusFirst(stateCard);
      }
    }
  }

  function focusFirst(container) {
    if (!container) {
      return;
    }
    var focusable = container.querySelector(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (focusable && typeof focusable.focus === 'function') {
      focusable.focus();
    }
  }

  /* 主菜单伪三维卡组（#90）：只计算每张卡相对当前的位移与层级，由 CSS / 行内 transform 完成透视。 */
  function deckWrap(distance) {
    var total = deckCards.length;
    if (distance > total / 2) return distance - total;
    if (distance < -total / 2) return distance + total;
    return distance;
  }

  function deckConfig(distance) {
    var abs = Math.abs(distance);
    if (abs === 0) return { x: 0, z: 0, ry: 0, scale: 1 };
    if (abs === 1) return { x: distance > 0 ? 72 : -72, z: -110, ry: distance > 0 ? -30 : 30, scale: 0.84 };
    if (abs === 2) return { x: distance > 0 ? 126 : -126, z: -240, ry: distance > 0 ? -38 : 38, scale: 0.72 };
    return { x: distance > 0 ? 168 : -168, z: -360, ry: 0, scale: 0.68 };
  }

  function padDeckNumber(value) {
    return value < 10 ? '0' + value : String(value);
  }

  function layoutDeck() {
    if (!deckCards.length) {
      return;
    }
    var total = deckCards.length;
    for (var i = 0; i < total; i += 1) {
      var card = deckCards[i];
      var distance = deckWrap(i - deckCurrent);
      var config = deckConfig(distance);
      var abs = Math.abs(distance);
      card.style.transform = 'translate(-50%, -50%) translateX(' + config.x + '%) translateZ(' + config.z + 'px) rotateY(' + config.ry + 'deg) scale(' + config.scale + ')';
      card.style.zIndex = String(40 - abs * 10);
      card.classList.toggle('is-active', distance === 0);
      card.classList.toggle('is-near', abs === 1);
      card.classList.toggle('is-far', abs === 2);
      card.setAttribute('aria-hidden', abs > 2 ? 'true' : 'false');
      card.tabIndex = distance === 0 ? 0 : -1;
    }
    for (var t = 0; t < deckTicks.length; t += 1) {
      deckTicks[t].classList.toggle('is-on', t === deckCurrent);
    }
    for (var r = 0; r < deckRailItems.length; r += 1) {
      var isCurrent = r === deckCurrent;
      deckRailItems[r].classList.toggle('is-active', isCurrent);
      if (isCurrent) {
        deckRailItems[r].setAttribute('aria-current', 'true');
      } else {
        deckRailItems[r].removeAttribute('aria-current');
      }
    }
    var progress = (((deckCurrent + 0.5) / total) * 100).toFixed(2) + '%';
    if (deckRailFill) {
      deckRailFill.style.height = progress;
    }
    if (deckProgress) {
      deckProgress.style.setProperty('--progress-value', (((deckCurrent + 1) / total) * 100).toFixed(2) + '%');
    }
    if (deckPosition) {
      deckPosition.textContent = padDeckNumber(deckCurrent + 1) + ' / ' + total;
    }
    if (deckCurrentLabel) {
      deckCurrentLabel.textContent = padDeckNumber(deckCurrent + 1);
    }
  }

  function moveDeck(delta) {
    if (!deckCards.length) {
      return;
    }
    deckCurrent = (deckCurrent + delta + deckCards.length) % deckCards.length;
    layoutDeck();
  }

  function jumpDeck(index) {
    if (!deckCards.length || index < 0 || index >= deckCards.length) {
      return;
    }
    deckCurrent = index;
    layoutDeck();
  }

  function showToast(trigger) {
    var frame = trigger.closest('.mockup');
    if (!frame) {
      return;
    }
    var toast = frame.querySelector('.toast');
    if (!toast) {
      return;
    }
    var textNode = toast.querySelector('[data-toast-text]');
    if (textNode) {
      textNode.textContent = trigger.getAttribute('data-toast') || '占位操作：仅演示视觉反馈';
    }
    toast.hidden = false;
  }

  function dismissToast(trigger) {
    var toast = trigger.closest('.toast');
    if (toast) {
      toast.hidden = true;
    }
  }

  /* 三类 float 共用的折叠 / 展开状态：同步 aria、标签与内容 inert；宽度、间距、圆角与内容行由 CSS 过渡。 */
  function setFloatFold(float, collapsed) {
    var fold = float.querySelector('[data-action="toggle-float-fold"]');
    var body = float.querySelector('.float-window__body');
    if (!fold || !body) {
      return;
    }
    float.setAttribute('data-float-state', collapsed ? 'collapsed' : 'expanded');
    fold.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    fold.setAttribute('aria-label', collapsed ? '展开浮窗' : '折叠浮窗');
    fold.title = collapsed ? '展开浮窗' : '折叠浮窗';
    var label = fold.querySelector('[data-float-fold-label]');
    if (label) {
      label.textContent = collapsed ? '展开' : '折叠';
    }
    if (collapsed) {
      if (body.contains(document.activeElement) && typeof fold.focus === 'function') {
        fold.focus();
      }
      body.setAttribute('inert', '');
    } else {
      body.removeAttribute('inert');
    }
  }

  var HUD_FOLD_TARGETS = '.hud__bar--left, .hud__bar--right, .tools, .hud__rail, .hud__readout, .hud__tips, .hud__detail';

  function hudFoldKind(el) {
    if (el.classList.contains('hud__bar--left')) return 'bar-left';
    if (el.classList.contains('hud__bar--right')) return 'bar-right';
    if (el.classList.contains('tools')) return 'tools';
    if (el.classList.contains('hud__rail')) return 'rail';
    if (el.classList.contains('hud__readout')) return 'readout';
    if (el.classList.contains('hud__tips')) return 'tips';
    return 'detail';
  }

  function hudFoldName(el) {
    if (el.classList.contains('hud__bar--left')) return '顶部标题栏';
    if (el.classList.contains('hud__bar--right')) return '右上操作栏';
    return (el.getAttribute('aria-label') || 'HUD 浮层').replace(/占位$/, '');
  }

  function createHudFoldToggle(name, controlsId) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'hud-fold__toggle';
    button.setAttribute('data-action', 'toggle-hud-fold');
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-controls', controlsId);
    button.setAttribute('aria-label', '折叠' + name);
    button.title = '折叠' + name;
    button.insertAdjacentHTML('beforeend', '<svg class="icon icon--sm hud-fold__chevron" aria-hidden="true"><use href="#i-chevron-down"></use></svg>');
    return button;
  }

  /* HUD 浮层折叠（#92）：对顶部左右栏、视口工具与侧边面板共用；只移动现有 DOM、加按钮与状态，不改业务内容。 */
  function initHudFolds() {
    var targets = document.querySelectorAll(HUD_FOLD_TARGETS);
    for (var i = 0; i < targets.length; i += 1) {
      var el = targets[i];
      if (el.classList.contains('hud-fold')) {
        continue;
      }
      var frame = el.closest('.mockup');
      if (!frame) {
        continue;
      }
      var row = el.matches('.hud__bar--left, .hud__bar--right, .tools');
      var header = row ? null : el.querySelector(':scope > .panel__head, :scope > .tips__head');
      if (!row && !header) {
        continue;
      }
      var name = hudFoldName(el);
      var body = document.createElement('div');
      body.className = 'hud-fold__body';
      body.id = 'hud-fold-' + frame.getAttribute('data-frame') + '-' + hudFoldKind(el);
      var content = document.createElement('div');
      content.className = 'hud-fold__content';
      body.appendChild(content);
      var toggle;
      el.classList.add('hud-fold');
      if (row) {
        el.classList.add('hud-fold--row');
      }
      el.setAttribute('data-hud-fold', 'expanded');
      el.setAttribute('data-hud-fold-name', name);
      if (row) {
        var children = Array.prototype.slice.call(el.children);
        var first = el.classList.contains('hud__bar--left') ? 1 : 0;
        for (var j = first; j < children.length; j += 1) {
          content.appendChild(children[j]);
        }
        toggle = createHudFoldToggle(name, body.id);
        el.appendChild(body);
        el.appendChild(toggle);
      } else {
        var bodyChildren = Array.prototype.slice.call(el.children).filter(function (child) { return child !== header; });
        for (var k = 0; k < bodyChildren.length; k += 1) {
          content.appendChild(bodyChildren[k]);
        }
        var rest = Array.prototype.slice.call(header.children).slice(1);
        var tools = document.createElement('div');
        tools.className = 'hud-fold__tools';
        if (rest.length > 0) {
          var meta = document.createElement('div');
          meta.className = 'hud-fold__meta';
          for (var m = 0; m < rest.length; m += 1) {
            meta.appendChild(rest[m]);
          }
          tools.appendChild(meta);
        }
        toggle = createHudFoldToggle(name, body.id);
        tools.appendChild(toggle);
        header.appendChild(tools);
        header.classList.add('hud-fold__head');
        el.appendChild(body);
      }
    }
  }

  function setHudFold(el, collapsed) {
    var toggle = el.querySelector('.hud-fold__toggle');
    var body = el.querySelector('.hud-fold__body');
    if (!toggle || !body) {
      return;
    }
    var name = el.getAttribute('data-hud-fold-name') || '';
    el.setAttribute('data-hud-fold', collapsed ? 'collapsed' : 'expanded');
    toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    toggle.setAttribute('aria-label', (collapsed ? '展开' : '折叠') + name);
    toggle.title = toggle.getAttribute('aria-label');
    if (collapsed) {
      if (body.contains(document.activeElement) && typeof toggle.focus === 'function') {
        toggle.focus();
      }
      body.setAttribute('inert', '');
    } else {
      body.removeAttribute('inert');
    }
  }

  function floatDurationMs(float) {
    var raw = window.getComputedStyle(float).getPropertyValue('--dur-dialog').trim();
    var value = parseFloat(raw);
    if (!isFinite(value)) {
      return 0;
    }
    return /ms$/i.test(raw) ? value : value * 1000;
  }

  function setFloatState(frame, open, opener) {
    var float = frame.querySelector('.float-window');
    if (!float) {
      return;
    }
    var triggers = frame.querySelectorAll('[data-action="toggle-float"]');
    if (open) {
      var pending = floatTimers.get(float);
      if (pending) {
        window.clearTimeout(pending);
        floatTimers.delete(float);
      }
      float.hidden = false;
      float.removeAttribute('inert');
      float.classList.remove('is-leaving');
      float.classList.add('is-entering');
      void float.offsetWidth;
      float.classList.remove('is-entering');
      for (var i = 0; i < triggers.length; i += 1) {
        triggers[i].setAttribute('aria-expanded', 'true');
      }
      floatOpeners.set(frame, opener || null);
      focusFirst(float);
      return;
    }
    for (var j = 0; j < triggers.length; j += 1) {
      triggers[j].setAttribute('aria-expanded', 'false');
    }
    var previous = floatOpeners.get(frame);
    floatOpeners.delete(frame);
    if (!float.hidden && !float.classList.contains('is-leaving')) {
      float.classList.remove('is-entering');
      float.classList.add('is-leaving');
      float.setAttribute('inert', '');
      var finish = function () {
        if (!float.classList.contains('is-leaving')) {
          return;
        }
        float.hidden = true;
        float.classList.remove('is-leaving');
        float.removeAttribute('inert');
        setFloatFold(float, false);
        floatTimers.delete(float);
      };
      var duration = floatDurationMs(float);
      if (duration > 0) {
        floatTimers.set(float, window.setTimeout(finish, duration + 20));
      } else {
        finish();
      }
    }
    if (previous && typeof previous.focus === 'function') {
      previous.focus();
    }
  }

  function closeFloats() {
    for (var i = 0; i < frames.length; i += 1) {
      var float = frames[i].querySelector('.float-window');
      if (float && !float.hidden) {
        setFloatState(frames[i], false, null);
      }
    }
  }

  function setDrawer(app, open, opener) {
    if (!app) {
      return;
    }
    if (open) {
      app.setAttribute('data-drawer', 'open');
      drawerOpeners.set(app, opener || null);
    } else {
      app.removeAttribute('data-drawer');
    }
    var toggles = app.querySelectorAll('[data-action="toggle-drawer"]');
    for (var i = 0; i < toggles.length; i += 1) {
      toggles[i].setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (open) {
      focusFirst(app.querySelector('.app__sidebar'));
    } else {
      var previous = drawerOpeners.get(app);
      drawerOpeners.delete(app);
      if (previous && typeof previous.focus === 'function') {
        previous.focus();
      }
    }
  }

  function closeDrawers() {
    var apps = document.querySelectorAll('.app[data-drawer="open"]');
    for (var i = 0; i < apps.length; i += 1) {
      setDrawer(apps[i], false, null);
    }
  }

  function setInfo(frame, open, trigger) {
    if (!frame) {
      return;
    }
    if (open) {
      frame.setAttribute('data-info', 'open');
    } else {
      frame.removeAttribute('data-info');
    }
    var toggles = frame.querySelectorAll('[data-action="toggle-info"]');
    for (var i = 0; i < toggles.length; i += 1) {
      toggles[i].setAttribute('aria-expanded', open ? 'true' : 'false');
      toggles[i].textContent = open ? '收起信息条' : '展开信息条';
    }
    if (trigger) {
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
  }

  document.addEventListener('click', function (event) {
    if (Date.now() < suppressDeckClickUntil) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    var jump = event.target.closest ? event.target.closest('[data-deck-jump]') : null;
    if (jump) {
      var jumpIndex = parseInt(jump.getAttribute('data-deck-jump'), 10);
      if (!isNaN(jumpIndex)) {
        jumpDeck(jumpIndex);
      }
      return;
    }
    var trigger = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!trigger) {
      return;
    }
    var action = trigger.getAttribute('data-action');
    if (action === 'toggle-theme') {
      setTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
      return;
    }
    if (action === 'toast') {
      showToast(trigger);
      return;
    }
    if (action === 'deck-prev') {
      moveDeck(-1);
      return;
    }
    if (action === 'deck-next') {
      moveDeck(1);
      return;
    }
    if (action === 'deck-open') {
      var deckIndex = parseInt(trigger.getAttribute('data-deck-index'), 10);
      if (isNaN(deckIndex)) {
        return;
      }
      if (deckIndex !== deckCurrent) {
        jumpDeck(deckIndex);
        return;
      }
      showToast(trigger);
      return;
    }
    if (action === 'dismiss-toast') {
      dismissToast(trigger);
      return;
    }
    if (action === 'toggle-float') {
      var frame = trigger.closest('.mockup');
      if (frame) {
        var float = frame.querySelector('.float-window');
        setFloatState(frame, Boolean(float && float.hidden), trigger);
      }
      return;
    }
    if (action === 'toggle-float-fold') {
      var foldFloat = trigger.closest('.float-window');
      if (foldFloat) {
        setFloatFold(foldFloat, foldFloat.getAttribute('data-float-state') !== 'collapsed');
      }
      return;
    }
    if (action === 'toggle-hud-fold') {
      var hudFold = trigger.closest('.hud-fold');
      if (hudFold) {
        setHudFold(hudFold, hudFold.getAttribute('data-hud-fold') !== 'collapsed');
      }
      return;
    }
    if (action === 'dismiss-float') {
      var floatFrame = trigger.closest('.mockup');
      if (floatFrame) {
        setFloatState(floatFrame, false, null);
      }
      return;
    }
    if (action === 'toggle-drawer') {
      var app = trigger.closest('.app');
      if (app) {
        setDrawer(app, app.getAttribute('data-drawer') !== 'open', trigger);
      }
      return;
    }
    if (action === 'toggle-info') {
      var infoFrame = trigger.closest('.mockup');
      if (infoFrame) {
        setInfo(infoFrame, infoFrame.getAttribute('data-info') !== 'open', trigger);
      }
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      var keyTag = (event.target && event.target.tagName) || '';
      var menuFrame = document.querySelector('.frame[data-frame="catalog"]:not([hidden])');
      if (menuFrame && !/^(INPUT|TEXTAREA|SELECT)$/.test(keyTag) && !event.ctrlKey && !event.altKey && !event.metaKey) {
        event.preventDefault();
        moveDeck(event.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
    }
    if (event.key !== 'Escape') {
      return;
    }
    closeFloats();
    closeDrawers();
    var openInfo = document.querySelector('.mockup[data-info="open"]');
    if (openInfo) {
      setInfo(openInfo, false, null);
    }
  });

  /* 首帧主题已由内联脚本设定；这里同步标签与 URL 参数指定的初始主题 */
  var requestedTheme = params.get('theme');
  if (isValidTheme(requestedTheme)) {
    setTheme(requestedTheme, false);
  } else {
    updateThemeLabels();
  }

  initHudFolds();

  var initialFrame = pickFrame();
  showFrame(initialFrame);

  var requestedFloat = params.get('float');
  if ((requestedFloat === 'expanded' || requestedFloat === 'collapsed') && initialFrame) {
    var initialFloat = initialFrame.querySelector('.float-window');
    if (initialFloat) {
      initialFloat.hidden = false;
      setFloatFold(initialFloat, requestedFloat === 'collapsed');
      var initialFloatTriggers = initialFrame.querySelectorAll('[data-action="toggle-float"]');
      for (var fi = 0; fi < initialFloatTriggers.length; fi += 1) {
        initialFloatTriggers[fi].setAttribute('aria-expanded', 'true');
      }
    }
    var initialHudFolds = initialFrame.querySelectorAll('.hud-fold');
    for (var hi = 0; hi < initialHudFolds.length; hi += 1) {
      setHudFold(initialHudFolds[hi], requestedFloat === 'collapsed');
    }
  }

  layoutDeck();

  if (deckViewport && deckStage && deckCards.length) {
    var deckDrag = null;
    deckViewport.addEventListener('pointerdown', function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      deckDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      deckViewport.classList.add('is-dragging');
      try { deckViewport.setPointerCapture(event.pointerId); } catch (error) { /* 本地文件环境可能不支持 */ }
    });
    deckViewport.addEventListener('pointermove', function (event) {
      if (!deckDrag || event.pointerId !== deckDrag.id) return;
      if (Math.abs(event.clientX - deckDrag.x) > 8 || Math.abs(event.clientY - deckDrag.y) > 8) deckDrag.moved = true;
    });
    deckViewport.addEventListener('pointerup', function (event) {
      if (!deckDrag || event.pointerId !== deckDrag.id) return;
      var dx = event.clientX - deckDrag.x;
      var dy = event.clientY - deckDrag.y;
      var moved = deckDrag.moved || Math.abs(dx) > 8;
      deckDrag = null;
      deckViewport.classList.remove('is-dragging');
      try { deckViewport.releasePointerCapture(event.pointerId); } catch (error) { /* 同上 */ }
      if (moved) {
        suppressDeckClickUntil = Date.now() + 350;
        if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)) moveDeck(dx < 0 ? 1 : -1);
      }
    });
    deckViewport.addEventListener('pointercancel', function () {
      deckDrag = null;
      deckViewport.classList.remove('is-dragging');
    });
    var deckWheelLock = 0;
    deckViewport.addEventListener('wheel', function (event) {
      var delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(delta) < 12) return;
      event.preventDefault();
      var now = Date.now();
      if (now - deckWheelLock < 420) return;
      deckWheelLock = now;
      moveDeck(delta > 0 ? 1 : -1);
    }, { passive: false });
  }
})();
