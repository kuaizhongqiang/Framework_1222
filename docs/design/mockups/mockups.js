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
  var drawerOpeners = new WeakMap();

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

  function setFloatState(frame, open, opener) {
    var float = frame.querySelector('.float-window');
    if (!float) {
      return;
    }
    float.hidden = !open;
    var triggers = frame.querySelectorAll('[data-action="toggle-float"]');
    for (var i = 0; i < triggers.length; i += 1) {
      triggers[i].setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (open) {
      floatOpeners.set(frame, opener || null);
      focusFirst(float);
    } else {
      var previous = floatOpeners.get(frame);
      floatOpeners.delete(frame);
      if (previous && typeof previous.focus === 'function') {
        previous.focus();
      }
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

  var initialFrame = pickFrame();
  showFrame(initialFrame);
})();
