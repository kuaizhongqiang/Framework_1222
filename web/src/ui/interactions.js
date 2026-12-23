// 界面模块共用交互：轻提示、HUD 浮层折叠、帮助浮窗开合、抽屉与竖屏信息条。
// 移植自 docs/design/mockups/mockups.js 的对应逻辑（#92 Float 折叠），改为按当前页面 section 作用域创建，
// 页面卸载时 destroy() 会清理全部一次性定时器；不发起网络请求、不写业务状态。

const HUD_FOLD_TARGETS = '.hud__bar--left, .hud__bar--right, .tools, .hud__rail, .hud__readout, .hud__tips, .hud__detail';

function hudFoldKind(el) {
  if (el.classList.contains('hud__bar--left')) return 'bar-left';
  if (el.classList.contains('hud__bar--right')) return 'bar-right';
  if (el.classList.contains('tools')) return 'tools';
  if (el.classList.contains('hud__rail')) return 'rail';
  if (el.classList.contains('hud__readout')) return 'readout';
  if (el.classList.contains('hud__tips')) return 'tips';
  return 'detail';
}

// aria-label / title 属于结构性无障碍标签（不进入可见正文），与阶段 2 样张保持同一口径。
function hudFoldName(el) {
  if (el.classList.contains('hud__bar--left')) return '顶部标题栏';
  if (el.classList.contains('hud__bar--right')) return '右上操作栏';
  return (el.getAttribute('aria-label') || 'HUD 浮层').replace(/占位$/, '');
}

function focusFirst(container) {
  if (!container) return;
  const focusable = container.querySelector(
    'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  );
  if (focusable && typeof focusable.focus === 'function') {
    focusable.focus();
  }
}

function createHudFoldToggle(name, controlsId) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'hud-fold__toggle';
  button.setAttribute('data-action', 'toggle-hud-fold');
  button.setAttribute('aria-expanded', 'true');
  button.setAttribute('aria-controls', controlsId);
  button.setAttribute('aria-label', '折叠' + name);
  button.title = '折叠' + name;
  button.innerHTML = '<svg class="icon icon--sm hud-fold__chevron" aria-hidden="true" focusable="false"><use href="#i-chevron-down"></use></svg>';
  return button;
}

/**
 * 为当前页面创建交互套件（必须在页面 HTML 注入 section 之后调用）。
 * @param {HTMLElement} section 当前状态页根（.mockup）。
 * @param {{ toastDefault?: string }} [options] 轻提示默认文案。
 */
export function createHudKit(section, options = {}) {
  const floatOpeners = new WeakMap();
  const floatTimers = new WeakMap();
  const drawerOpeners = new WeakMap();
  const timers = new Set();
  let destroyed = false;

  function showToast(message) {
    const toast = section.querySelector('.toast');
    if (!toast) return;
    const textNode = toast.querySelector('[data-toast-text]');
    if (textNode) {
      textNode.textContent = typeof message === 'string' && message.trim() ? message : (options.toastDefault || '');
    }
    toast.hidden = false;
  }

  function dismissToast(trigger) {
    const toast = trigger.closest('.toast');
    if (toast) toast.hidden = true;
  }

  function setFloatFold(float, collapsed) {
    const fold = float.querySelector('[data-action="toggle-float-fold"]');
    const body = float.querySelector('.float-window__body');
    if (!fold || !body) return;
    float.setAttribute('data-float-state', collapsed ? 'collapsed' : 'expanded');
    fold.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    fold.setAttribute('aria-label', collapsed ? '展开浮窗' : '折叠浮窗');
    fold.title = collapsed ? '展开浮窗' : '折叠浮窗';
    const label = fold.querySelector('[data-float-fold-label]');
    if (label) label.textContent = collapsed ? '展开' : '折叠';
    if (collapsed) {
      if (body.contains(document.activeElement) && typeof fold.focus === 'function') {
        fold.focus();
      }
      body.setAttribute('inert', '');
    } else {
      body.removeAttribute('inert');
    }
  }

  /** 初始化当前页 HUD 浮层折叠按钮（顶部左右栏、tools、rail/readout/tips/detail）。 */
  function initHudFolds() {
    const targets = section.querySelectorAll(HUD_FOLD_TARGETS);
    for (let i = 0; i < targets.length; i += 1) {
      const el = targets[i];
      if (el.classList.contains('hud-fold')) continue;
      const row = el.matches('.hud__bar--left, .hud__bar--right, .tools');
      const header = row ? null : el.querySelector(':scope > .panel__head, :scope > .tips__head');
      if (!row && !header) continue;
      const name = hudFoldName(el);
      const body = document.createElement('div');
      body.className = 'hud-fold__body';
      body.id = 'hud-fold-' + section.getAttribute('data-frame') + '-' + hudFoldKind(el);
      const content = document.createElement('div');
      content.className = 'hud-fold__content';
      body.appendChild(content);
      let toggle;
      el.classList.add('hud-fold');
      if (row) {
        el.classList.add('hud-fold--row');
      }
      el.setAttribute('data-hud-fold', 'expanded');
      el.setAttribute('data-hud-fold-name', name);
      if (row) {
        const children = Array.prototype.slice.call(el.children);
        // 顶部左栏保留返回/关闭按钮始终可见，其余内容进入可折叠体。
        const first = el.classList.contains('hud__bar--left') ? 1 : 0;
        for (let j = first; j < children.length; j += 1) {
          content.appendChild(children[j]);
        }
        toggle = createHudFoldToggle(name, body.id);
        el.appendChild(body);
        el.appendChild(toggle);
      } else {
        const bodyChildren = Array.prototype.slice.call(el.children).filter((child) => child !== header);
        for (let k = 0; k < bodyChildren.length; k += 1) {
          content.appendChild(bodyChildren[k]);
        }
        const rest = Array.prototype.slice.call(header.children).slice(1);
        const tools = document.createElement('div');
        tools.className = 'hud-fold__tools';
        if (rest.length > 0) {
          const meta = document.createElement('div');
          meta.className = 'hud-fold__meta';
          for (let m = 0; m < rest.length; m += 1) {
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
    const toggle = el.querySelector('.hud-fold__toggle');
    const body = el.querySelector('.hud-fold__body');
    if (!toggle || !body) return;
    const name = el.getAttribute('data-hud-fold-name') || '';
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
    const raw = window.getComputedStyle(float).getPropertyValue('--dur-dialog').trim();
    const value = parseFloat(raw);
    if (!Number.isFinite(value)) return 0;
    return /ms$/i.test(raw) ? value : value * 1000;
  }

  function setFloatState(open, opener) {
    const float = section.querySelector('.float-window');
    if (!float) return;
    const triggers = section.querySelectorAll('[data-action="toggle-float"]');
    if (open) {
      const pending = floatTimers.get(float);
      if (pending) {
        window.clearTimeout(pending);
        floatTimers.delete(float);
        timers.delete(pending);
      }
      float.hidden = false;
      float.removeAttribute('inert');
      float.classList.remove('is-leaving');
      float.classList.add('is-entering');
      // 触发一次回流，让入场过渡从起始态开始；内容不依赖动画完成才可见。
      void float.offsetWidth;
      float.classList.remove('is-entering');
      for (let i = 0; i < triggers.length; i += 1) {
        triggers[i].setAttribute('aria-expanded', 'true');
      }
      floatOpeners.set(section, opener || null);
      focusFirst(float);
      return;
    }
    for (let j = 0; j < triggers.length; j += 1) {
      triggers[j].setAttribute('aria-expanded', 'false');
    }
    const previous = floatOpeners.get(section);
    floatOpeners.delete(section);
    if (!float.hidden && !float.classList.contains('is-leaving')) {
      float.classList.remove('is-entering');
      float.classList.add('is-leaving');
      float.setAttribute('inert', '');
      const finish = () => {
        if (destroyed || !float.classList.contains('is-leaving')) return;
        float.hidden = true;
        float.classList.remove('is-leaving');
        float.removeAttribute('inert');
        setFloatFold(float, false);
        floatTimers.delete(float);
      };
      const duration = floatDurationMs(float);
      if (duration > 0) {
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          finish();
        }, duration + 20);
        timers.add(timer);
        floatTimers.set(float, timer);
      } else {
        finish();
      }
    }
    if (previous && typeof previous.focus === 'function') {
      previous.focus();
    }
  }

  function setDrawer(app, open, opener) {
    if (!app) return;
    if (open) {
      app.setAttribute('data-drawer', 'open');
      drawerOpeners.set(app, opener || null);
    } else {
      app.removeAttribute('data-drawer');
    }
    const toggles = app.querySelectorAll('[data-action="toggle-drawer"]');
    for (let i = 0; i < toggles.length; i += 1) {
      toggles[i].setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (open) {
      focusFirst(app.querySelector('.app__sidebar'));
    } else {
      const previous = drawerOpeners.get(app);
      drawerOpeners.delete(app);
      if (previous && typeof previous.focus === 'function') {
        previous.focus();
      }
    }
  }

  function setInfo(open, trigger) {
    if (open) {
      section.setAttribute('data-info', 'open');
    } else {
      section.removeAttribute('data-info');
    }
    const toggles = section.querySelectorAll('[data-action="toggle-info"]');
    for (let i = 0; i < toggles.length; i += 1) {
      toggles[i].setAttribute('aria-expanded', open ? 'true' : 'false');
      const openText = toggles[i].getAttribute('data-info-open');
      const closedText = toggles[i].getAttribute('data-info-closed');
      if (open ? openText : closedText) {
        toggles[i].textContent = open ? openText : closedText;
      }
    }
    if (trigger) {
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
  }

  /** Esc：收起浮窗、抽屉与竖屏信息条（不改变当前状态）。 */
  function closeTransient() {
    const float = section.querySelector('.float-window');
    if (float && !float.hidden) {
      setFloatState(false, null);
    }
    const apps = section.querySelectorAll('.app[data-drawer="open"]');
    for (let i = 0; i < apps.length; i += 1) {
      setDrawer(apps[i], false, null);
    }
    if (section.getAttribute('data-info') === 'open') {
      setInfo(false, null);
    }
  }

  function destroy() {
    destroyed = true;
    for (const timer of timers) {
      window.clearTimeout(timer);
    }
    timers.clear();
  }

  return {
    showToast,
    dismissToast,
    initHudFolds,
    setHudFold,
    setFloatFold,
    setFloatState,
    setDrawer,
    setInfo,
    closeTransient,
    destroy,
  };
}
