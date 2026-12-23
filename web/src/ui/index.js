// 界面模块入口（web/src/ui/index.js）：导出 mountUi(root, options)，返回 controller。
// 设计依据：docs/design/03-non-electrical-business.md §3.4、§3.8、§3.9；docs/design/04-web-baseline.md §4.4。
// 职责：七状态（loading / welcome / login / catalog / roam / task / display）的界面外壳与交互、主题、响应式快照、
// 数据驱动（ui-content.json + display-items.json）、展示模块（web/src/display/index.js）的页面级装配与释放。
// 边界：只经 ../shared/index.js 与 ../display/index.js 两个入口引用；不写 StorageAssets、不调用 Unity/CLI/桥；
// 不实现步骤条件/任务推进/电业务；登录只做中性视觉占位（#86）；展示条目资源由展示模块管理。
//
// controller API（最终形态）：
//   mountUi(root, { baseUrl?, preview?, initialState? }) -> {
//     ready: Promise<snapshot>,
//     openState(state, { variant?, itemId? }?) -> Promise<snapshot>,
//     openDisplay(itemId?) -> Promise<snapshot>,
//     getState(), getTheme(), setTheme('dark' | 'light') -> theme,
//     on(event, handler) -> unsubscribe,        // 'statechange' | 'themechange' | 'displaychange' | 'viewportchange'
//     getSnapshot() -> 纯 JSON 快照,
//     getDisplay() -> 当前展示 controller 或 null,
//     retry() -> Promise<snapshot>,             // 重新读取界面数据并重渲染当前状态
//     destroy() -> void                         // 幂等；卸载页面/展示、移除监听、清理定时器
//   }

import { fetchJsonData, Stage3Error } from '../shared/index.js';
import { ICON_SPRITE } from './icons.js';
import { validateUiContent, normalizeDisplayItems } from './content.js';
import { createHudKit } from './interactions.js';
import { createLoadingPage } from './pages/loading.js';
import { createWelcomePage } from './pages/welcome.js';
import { createLoginPage } from './pages/login.js';
import { createCatalogPage } from './pages/catalog.js';
import { createRoamPage } from './pages/roam.js';
import { createTaskPage } from './pages/task.js';
import { createDisplayPage } from './pages/display.js';
import { createContentErrorPage } from './pages/content-error.js';

const THEME_KEY = 'theme';
const SPRITE_ID = 'ui-icon-sprite';
const STATES = ['loading', 'welcome', 'login', 'catalog', 'roam', 'task', 'display'];
const TASK_VARIANTS = new Set(['running', 'paused', 'done']);

function isTheme(value) {
  return value === 'dark' || value === 'light';
}

function toErrorInfo(error) {
  if (error && typeof error === 'object') {
    return {
      code: typeof error.code === 'string' && error.code ? error.code : 'UI_ERROR',
      message: typeof error.message === 'string' && error.message ? error.message : String(error),
    };
  }
  return { code: 'UI_ERROR', message: String(error) };
}

function safeClone(value) {
  if (value === undefined) return null;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return null;
  }
}

function normalizeVariant(name, requested) {
  if (name === 'loading') return requested === 'failed' ? 'failed' : 'progress';
  if (name === 'login') return requested === 'error' ? 'error' : 'default';
  if (name === 'task') return TASK_VARIANTS.has(requested) ? requested : 'running';
  return 'default';
}

function readStoredTheme() {
  try {
    return window.localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

function readViewport() {
  const width = window.innerWidth || 0;
  const height = window.innerHeight || 0;
  let reducedMotion = false;
  try {
    reducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    reducedMotion = false;
  }
  return {
    width,
    height,
    orientation: height >= width ? 'portrait' : 'landscape',
    reducedMotion,
  };
}

function focusFirst(container) {
  if (!container) return;
  const focusable = container.querySelector(
    'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  );
  if (focusable && typeof focusable.focus === 'function') focusable.focus();
}

/**
 * 挂载界面模块。同步返回 controller；内部异步读取数据并渲染初始状态。
 * @param {HTMLElement} root 挂载元素（预览为 #app-root）。
 * @param {{ baseUrl?: string, preview?: boolean, initialState?: string }} [options] 选项。
 * @returns {object} controller（API 见文件头）。
 */
export function mountUi(root, options = {}) {
  if (!root || typeof root !== 'object' || typeof root.setAttribute !== 'function' || !('innerHTML' in root)) {
    throw new TypeError('mountUi(root, options): root 必须是可挂载的元素');
  }
  const baseUrl = typeof options.baseUrl === 'string' && options.baseUrl ? options.baseUrl : undefined;
  const params = new URLSearchParams(window.location.search);

  // 初始状态：URL ?state= 优先；未知 state 回退 welcome；没有 URL 参数时用 options.initialState，再缺省 welcome。
  let initialState = 'welcome';
  const paramState = params.get('state');
  if (paramState !== null && paramState !== '') {
    initialState = STATES.includes(paramState) ? paramState : 'welcome';
  } else if (STATES.includes(options.initialState)) {
    initialState = options.initialState;
  }
  const initialVariant = normalizeVariant(initialState, params.get('variant') || undefined);
  const initialItem = params.get('item') || undefined;

  // 主题：?theme=（不落盘）→ localStorage('theme') → prefers-color-scheme → dark；先于渲染写入根与 document。
  const urlTheme = params.get('theme');
  let theme;
  if (isTheme(urlTheme)) {
    theme = urlTheme;
  } else {
    const stored = readStoredTheme();
    if (isTheme(stored)) {
      theme = stored;
    } else {
      let prefersLight = false;
      try {
        prefersLight = Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
      } catch {
        prefersLight = false;
      }
      theme = prefersLight ? 'light' : 'dark';
    }
  }

  const rootListeners = new AbortController();
  const emitters = new Map();
  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  let readySettled = false;
  let loadToken = 0;
  let displayModulePromise = null;

  const state = {
    current: initialState,
    variant: initialVariant,
    theme,
    content: null,
    items: [],
    contentReady: false,
    contentError: null,
    itemsError: null,
    page: null,
    kit: null,
    section: null,
    display: null,
    displayUnsub: null,
    displayBoot: null,
    displaySnapshot: null,
    activeItemId: typeof initialItem === 'string' && initialItem ? initialItem : null,
    renderToken: 0,
    destroyed: false,
    dataSettled: false,
    viewport: readViewport(),
    dataPromise: null,
  };

  function emit(event, payload) {
    const handlers = emitters.get(event);
    if (!handlers) return;
    for (const handler of Array.from(handlers)) {
      try {
        handler(payload);
      } catch (error) {
        // 订阅方异常不影响界面；仅告警便于排查。
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[stage3-ui] event handler failed:', error);
        }
      }
    }
  }

  function on(event, handler) {
    if (typeof event !== 'string' || typeof handler !== 'function') {
      throw new TypeError('on(event, handler): 需要事件名与处理函数');
    }
    if (!emitters.has(event)) emitters.set(event, new Set());
    emitters.get(event).add(handler);
    return () => {
      const handlers = emitters.get(event);
      if (handlers) handlers.delete(handler);
    };
  }

  function applyTheme(next) {
    root.setAttribute('data-theme', next);
    if (document.documentElement && document.documentElement !== root) {
      document.documentElement.setAttribute('data-theme', next);
    }
  }

  function setTheme(next) {
    if (!isTheme(next)) return state.theme;
    const previous = state.theme;
    state.theme = next;
    applyTheme(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // localStorage 不可用（隐私模式等）时仅切换当前主题，不持久化。
    }
    if (previous !== next) {
      emit('themechange', { theme: next, previousTheme: previous });
    }
    return state.theme;
  }

  function getTheme() {
    return state.theme;
  }

  function ensureSprite() {
    if (document.getElementById(SPRITE_ID)) return;
    const host = document.body || document.documentElement || root;
    if (host && typeof host.insertAdjacentHTML === 'function') {
      host.insertAdjacentHTML('beforeend', ICON_SPRITE);
    } else if (typeof host.appendChild === 'function') {
      const holder = document.createElement('div');
      holder.innerHTML = ICON_SPRITE;
      if (holder.firstElementChild) host.appendChild(holder.firstElementChild);
    }
  }

  /**
   * 读取两份数据（ui-content.json / display-items.json）。失败不抛出：记录到 contentError / itemsError，
   * 由渲染阶段进入可见错误屏或目录错误态。返回 void。
   */
  async function loadData() {
    const token = ++loadToken;
    state.contentError = null;
    state.itemsError = null;
    state.contentReady = false;
    const [contentResult, itemsResult] = await Promise.allSettled([
      fetchJsonData('ui-content.json', { baseUrl }),
      fetchJsonData('display-items.json', { baseUrl }),
    ]);
    if (state.destroyed || token !== loadToken) return;

    if (contentResult.status === 'fulfilled') {
      try {
        state.content = validateUiContent(contentResult.value);
        state.contentReady = true;
      } catch (error) {
        state.content = null;
        state.contentReady = false;
        state.contentError = toErrorInfo(error);
      }
    } else {
      state.content = null;
      state.contentReady = false;
      state.contentError = toErrorInfo(contentResult.reason);
    }

    if (itemsResult.status === 'fulfilled') {
      try {
        state.items = normalizeDisplayItems(itemsResult.value);
        state.itemsError = null;
      } catch (error) {
        state.items = [];
        state.itemsError = toErrorInfo(error);
      }
    } else {
      state.items = [];
      state.itemsError = toErrorInfo(itemsResult.reason);
    }
  }

  function getContext() {
    return {
      content: state.content,
      items: state.items,
      itemsError: state.itemsError,
      baseUrl,
      openDisplay,
    };
  }

  /** 销毁当前页面、展示 controller、交互套件并清空挂载根。 */
  function teardownPage() {
    if (state.display) {
      const controller = state.display;
      state.display = null;
      state.displayUnsub = null;
      state.displayBoot = null;
      state.displaySnapshot = null;
      try {
        if (typeof controller.destroy === 'function') controller.destroy();
      } catch (error) {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[stage3-ui] display destroy failed:', error);
        }
      }
    }
    if (state.kit) {
      state.kit.destroy();
      state.kit = null;
    }
    if (state.page) {
      try {
        if (typeof state.page.destroy === 'function') state.page.destroy();
      } catch (error) {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[stage3-ui] page destroy failed:', error);
        }
      }
      state.page = null;
    }
    state.section = null;
    if (root) root.innerHTML = '';
  }

  /** 写入页面 HTML 并初始化交互套件。 */
  function mountPage(page) {
    root.innerHTML = page.html;
    const section = root.firstElementChild;
    state.page = page;
    state.section = section;
    state.kit = createHudKit(section, { toastDefault: state.content?.common?.toastDefault || '' });
    if (typeof page.setup === 'function') page.setup(section, state.kit);
    state.kit.initHudFolds();
    // 任务暂停/完成态与 mockup 一致：初始焦点进入状态卡主按钮（背景 HUD inert）。
    if (section.dataset.taskState === 'paused' || section.dataset.taskState === 'done') {
      focusFirst(section.querySelector('.state-card'));
    }
    return section;
  }

  function getSnapshot() {
    let displaySnapshot = null;
    if (state.display) {
      try {
        displaySnapshot = safeClone(state.display.getSnapshot());
      } catch {
        displaySnapshot = null;
      }
    } else if (state.displaySnapshot) {
      displaySnapshot = state.displaySnapshot;
    }
    return {
      state: state.current,
      variant: state.variant,
      theme: state.theme,
      contentReady: state.contentReady,
      error: state.contentError || state.itemsError || null,
      display: displaySnapshot,
      viewport: { ...state.viewport },
      activeItemId: state.activeItemId || null,
      itemsCount: state.items.length,
      itemsError: state.itemsError || null,
      contentError: state.contentError || null,
    };
  }

  async function loadDisplayModule() {
    if (!displayModulePromise) {
      displayModulePromise = import('../display/index.js')
        .then((mod) => {
          if (!mod || typeof mod.createDisplayModule !== 'function') {
            throw new Stage3Error('DISPLAY_MODULE_INVALID', '展示模块入口缺少 createDisplayModule');
          }
          return mod;
        })
        .catch((error) => {
          displayModulePromise = null;
          throw new Stage3Error('DISPLAY_MODULE_UNAVAILABLE', '无法加载展示模块入口', { cause: error });
        });
    }
    return displayModulePromise;
  }

  function displayErrorInfo(error) {
    return toErrorInfo(error);
  }

  function onDisplayChange(payload) {
    if (!state.page || state.current !== 'display') return;
    if (payload && typeof payload.itemId === 'string' && payload.itemId) {
      state.activeItemId = payload.itemId;
      if (typeof state.page.setActiveItemId === 'function') state.page.setActiveItemId(payload.itemId);
    }
    if (payload && typeof payload.state === 'string') {
      state.page.update({
        state: payload.state,
        itemId: state.activeItemId,
        error: payload.error || null,
        phase: payload.phase,
      });
    }
    if (state.display) {
      try {
        state.displaySnapshot = safeClone(state.display.getSnapshot());
      } catch {
        state.displaySnapshot = null;
      }
    }
    emit('displaychange', safeClone(payload) || {});
  }

  function applyDisplaySnapshot(snapshot) {
    if (snapshot && typeof snapshot === 'object') {
      if (typeof snapshot.itemId === 'string' && snapshot.itemId) {
        state.activeItemId = snapshot.itemId;
        if (state.page && typeof state.page.setActiveItemId === 'function') state.page.setActiveItemId(snapshot.itemId);
      }
      state.displaySnapshot = safeClone(snapshot);
      if (state.page && typeof state.page.update === 'function') {
        state.page.update({
          state: typeof snapshot.state === 'string' ? snapshot.state : 'idle',
          itemId: state.activeItemId,
          error: snapshot.error || null,
          phase: snapshot.phase,
        });
      }
      emit('displaychange', safeClone(snapshot) || {});
    }
  }

  function onDisplayFailure(error, missingModule = false) {
    if (state.destroyed || state.current !== 'display') return;
    const info = displayErrorInfo(error);
    if (state.page && typeof state.page.update === 'function') {
      state.page.update({ state: missingModule ? 'missing' : 'error', itemId: state.activeItemId, error: info });
    }
    if (!missingModule && state.display) {
      try {
        state.displaySnapshot = safeClone(state.display.getSnapshot());
      } catch {
        state.displaySnapshot = null;
      }
    }
    emit('displaychange', safeClone({ state: missingModule ? 'missing' : 'error', itemId: state.activeItemId, error: info }) || {});
  }

  /** 卸载旧页并渲染指定状态；display 状态会创建展示模块并等待首次 mount 落定（成功或失败均返回）。 */
  async function renderState(name, opts = {}) {
    if (state.destroyed) return getSnapshot();
    const previousState = state.current;
    const previousVariant = state.variant;
    const token = ++state.renderToken;
    teardownPage();
    state.current = name;
    state.variant = normalizeVariant(name, opts.variant);
    root.dataset.uiState = name;
    root.dataset.uiVariant = state.variant;

    if (!state.content) {
      // ui-content.json 不可用：进入兜底错误屏（重试按钮重新读取数据）。
      const page = createContentErrorPage({ error: state.contentError });
      mountPage(page);
      state.variant = 'failed';
      root.dataset.uiVariant = state.variant;
      emit('statechange', { state: state.current, variant: state.variant, previousState, previousVariant });
      return getSnapshot();
    }

    if (name === 'display') {
      return renderDisplay(token, opts, previousState, previousVariant);
    }

    let page;
    if (name === 'loading') page = createLoadingPage(getContext(), { variant: state.variant });
    else if (name === 'welcome') page = createWelcomePage(getContext());
    else if (name === 'login') page = createLoginPage(getContext(), { variant: state.variant });
    else if (name === 'catalog') page = createCatalogPage(getContext());
    else if (name === 'roam') page = createRoamPage(getContext());
    else if (name === 'task') page = createTaskPage(getContext(), { variant: state.variant });
    else page = createWelcomePage(getContext());

    mountPage(page);
    if (page.variant) state.variant = page.variant;
    root.dataset.uiVariant = state.variant;
    emit('statechange', { state: state.current, variant: state.variant, previousState, previousVariant });
    return getSnapshot();
  }

  async function renderDisplay(token, opts, previousState, previousVariant) {
    const requested = typeof opts.itemId === 'string' && opts.itemId
      ? opts.itemId
      : (typeof state.activeItemId === 'string' && state.activeItemId ? state.activeItemId : null);
    const target = requested && state.items.some((item) => item.id === requested)
      ? requested
      : (state.items[0]?.id || (requested || null));
    if (target) state.activeItemId = target;

    const page = createDisplayPage(getContext(), { itemId: target });
    mountPage(page);
    emit('statechange', { state: 'display', variant: 'default', previousState, previousVariant });

    if (state.items.length === 0) {
      // 没有条目或 display-items.json 读取失败：不创建展示模块，直接显示可见错误态（重试动作会重新读取数据）。
      page.update({ state: state.itemsError ? 'error' : 'empty', itemId: target, error: state.itemsError || null });
      state.displaySnapshot = null;
      emit('displaychange', { state: state.itemsError ? 'error' : 'empty', itemId: target, error: state.itemsError || null });
      return getSnapshot();
    }

    const bootPromise = (async () => {
      try {
        const mod = await loadDisplayModule();
        if (state.destroyed || token !== state.renderToken) return;
        const controller = mod.createDisplayModule({ baseUrl });
        state.display = controller;
        state.displayUnsub = controller.on('statechange', (payload) => {
          if (state.display !== controller || state.destroyed || token !== state.renderToken) return;
          onDisplayChange(payload);
        });
        const host = state.section ? state.section.querySelector('[data-display-host]') : null;
        if (!host) throw new Stage3Error('DISPLAY_HOST_MISSING', '展示宿主容器缺失');
        let result;
        try {
          result = controller.mount(host, target ? { itemId: target } : {});
        } catch (error) {
          throw error;
        }
        const snapshot = await Promise.resolve(result);
        if (state.destroyed || token !== state.renderToken || state.display !== controller) return;
        applyDisplaySnapshot(snapshot || (typeof controller.getSnapshot === 'function' ? controller.getSnapshot() : { state: 'ready' }));
      } catch (error) {
        if (state.destroyed || token !== state.renderToken) return;
        onDisplayFailure(error, error && error.code === 'DISPLAY_MODULE_UNAVAILABLE');
      }
    })();
    state.displayBoot = bootPromise.catch(() => {});
    await bootPromise;
    return getSnapshot();
  }

  /**
   * 切换状态并渲染。未知状态回退 welcome；display 会创建展示模块并等待首次 mount 落定。
   * @param {string} nextState loading | welcome | login | catalog | roam | task | display
   * @param {{ variant?: string, itemId?: string }} [opts] 子态与（display 的）条目。
   * @returns {Promise<object>} 渲染完成后的快照。
   */
  async function openState(nextState, opts = {}) {
    if (state.destroyed) return getSnapshot();
    if (!state.dataSettled) {
      try { await state.dataPromise; } catch { /* loadData 内部已转为错误态 */ }
    }
    if (state.destroyed) return getSnapshot();
    const name = STATES.includes(nextState) ? nextState : 'welcome';
    return renderState(name, opts || {});
  }

  /** 当前展示 controller（未进入 display 或模块未创建时为 null）。 */
  function getDisplay() {
    return state.display;
  }

  async function openDisplayItem(itemId) {
    if (!state.display) return getSnapshot();
    state.activeItemId = itemId;
    if (state.page && typeof state.page.setActiveItemId === 'function') state.page.setActiveItemId(itemId);
    if (state.page && typeof state.page.update === 'function') {
      state.page.update({ state: 'loading', itemId });
    }
    try {
      const result = state.display.open(itemId);
      const snapshot = await Promise.resolve(result);
      if (state.current !== 'display' || !state.display) return getSnapshot();
      applyDisplaySnapshot(snapshot || (typeof state.display.getSnapshot === 'function' ? state.display.getSnapshot() : null));
    } catch (error) {
      onDisplayFailure(error, false);
    }
    return getSnapshot();
  }

  /**
   * 打开展示状态并可选指定条目：已处于 display 时直接调用展示 controller.open(itemId)。
   * @param {string} [itemId] 展示条目 id（缺省用当前条目或第一条）。
   * @returns {Promise<object>} 展示首次挂载或切换完成后的快照。
   */
  async function openDisplay(itemId) {
    if (state.destroyed) return getSnapshot();
    const id = typeof itemId === 'string' && itemId ? itemId : undefined;
    if (state.current === 'display') {
      if (state.displayBoot) {
        try { await state.displayBoot; } catch { /* 已在 boot 内部处理 */ }
      }
      if (state.destroyed) return getSnapshot();
      if (state.display) {
        return id ? openDisplayItem(id) : getSnapshot();
      }
      if (id) state.activeItemId = id;
      return renderState('display', { itemId: id || state.activeItemId || undefined });
    }
    return openState('display', { itemId: id });
  }

  /**
   * 重新读取 ui-content.json 与 display-items.json 并重渲染当前状态（供错误态重试）。
   * @returns {Promise<object>} 重渲染后的快照。
   */
  async function retry() {
    if (state.destroyed) return getSnapshot();
    try { await state.dataPromise; } catch { /* 忽略 */ }
    if (state.destroyed) return getSnapshot();
    await loadData();
    state.dataSettled = true;
    if (state.destroyed) return getSnapshot();
    const current = state.current;
    const variant = current === 'loading' ? 'progress'
      : (current === 'login' || current === 'task') ? state.variant : undefined;
    return renderState(current, { variant });
  }

  async function handleDisplayAction(action, trigger) {
    const display = state.display;
    const content = state.content.display;
    if (action === 'retry') {
      if (!display) {
        await retry();
        if (state.current !== 'display' && state.content) await openState('display');
        return;
      }
      try {
        const result = display.retry();
        const snapshot = await Promise.resolve(result);
        if (state.current !== 'display' || state.display !== display) return;
        applyDisplaySnapshot(snapshot || (typeof display.getSnapshot === 'function' ? display.getSnapshot() : null));
      } catch (error) {
        onDisplayFailure(error, false);
      }
      return;
    }
    if (action === 'reload-module') {
      await renderState('display', { itemId: state.activeItemId || undefined });
      return;
    }
    if (!display) {
      if (state.kit) state.kit.showToast(content.toasts.notReady);
      return;
    }
    const snapshotState = state.displaySnapshot && state.displaySnapshot.state;
    const ready = snapshotState === 'ready' || (typeof display.getSnapshot === 'function' && display.getSnapshot()?.state === 'ready');
    if (action === 'zoom-in' || action === 'zoom-out' || action === 'reset') {
      if (!ready) {
        if (state.kit) state.kit.showToast(content.toasts.notReady);
        return;
      }
      try {
        if (action === 'reset') {
          display.resetView();
          if (state.kit) state.kit.showToast(content.toasts.resetDone);
        } else {
          display.zoomBy(action === 'zoom-in' ? 1 : -1);
        }
        if (typeof display.getSnapshot === 'function') {
          applyDisplaySnapshot(display.getSnapshot());
        }
      } catch (error) {
        onDisplayFailure(error, false);
      }
    }
  }

  function actionKey(trigger) {
    return trigger.getAttribute('data-action') || '';
  }

  function onRootClick(event) {
    if (state.destroyed || !state.page || !state.section) return;
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const section = state.section;

    // 目录索引轨（无 data-action，仅 data-deck-jump）。
    const jump = target.closest('[data-deck-jump]');
    if (jump && section.contains(jump)) {
      if (state.page.handleDeckJump) state.page.handleDeckJump(jump);
      return;
    }

    const trigger = target.closest('[data-action]');
    if (!trigger || !section.contains(trigger)) return;
    const action = actionKey(trigger);

    if (action === 'theme') {
      setTheme(state.theme === 'dark' ? 'light' : 'dark');
      return;
    }
    if (action === 'state') {
      const next = trigger.getAttribute('data-state') || 'welcome';
      openState(next).catch(() => { /* 内部已进入错误态 */ });
      return;
    }
    if (action === 'variant') {
      const variant = trigger.getAttribute('data-variant') || undefined;
      openState(state.current, { variant }).catch(() => {});
      return;
    }
    if (action === 'toast') {
      if (state.kit) state.kit.showToast(trigger.getAttribute('data-toast') || '');
      return;
    }
    if (action === 'dismiss-toast') {
      if (state.kit) state.kit.dismissToast(trigger);
      return;
    }
    if (action === 'reload' || action === 'retry') {
      retry().catch(() => {});
      return;
    }
    if (action === 'toggle-hud-fold') {
      const fold = trigger.closest('.hud-fold');
      if (fold && state.kit) state.kit.setHudFold(fold, fold.getAttribute('data-hud-fold') !== 'collapsed');
      return;
    }
    if (action === 'toggle-float') {
      const float = section.querySelector('.float-window');
      if (float && state.kit) state.kit.setFloatState(Boolean(float.hidden), trigger);
      return;
    }
    if (action === 'toggle-float-fold') {
      const float = trigger.closest('.float-window');
      if (float && state.kit) state.kit.setFloatFold(float, float.getAttribute('data-float-state') !== 'collapsed');
      return;
    }
    if (action === 'dismiss-float') {
      if (state.kit) state.kit.setFloatState(false, null);
      return;
    }
    if (action === 'toggle-drawer') {
      const app = trigger.closest('.app');
      if (app && state.kit) state.kit.setDrawer(app, app.getAttribute('data-drawer') !== 'open', trigger);
      return;
    }
    if (action === 'toggle-info') {
      if (state.kit) state.kit.setInfo(section.getAttribute('data-info') !== 'open', trigger);
      return;
    }
    if (action === 'login-primary') {
      // 仅界面演示提示，不做校验/认证/跳转。
      if (state.kit) state.kit.showToast(trigger.getAttribute('data-toast') || '');
      return;
    }
    if (action === 'display') {
      const displayAction = trigger.getAttribute('data-display-action') || '';
      handleDisplayAction(displayAction, trigger).catch(() => {});
      return;
    }
    if (typeof state.page.handleAction === 'function') {
      state.page.handleAction(trigger, action, event);
    }
  }

  function onRootInput(event) {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;
    if (target.matches('[data-catalog-search]') && state.page && typeof state.page.setQuery === 'function') {
      state.page.setQuery(target.value);
    }
  }

  function onRootChange(event) {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;
    if (target.matches('[data-display-switch]')) {
      const value = target.value;
      if (value) {
        openDisplay(value).catch(() => {});
      }
    }
  }

  function onDocumentKeydown(event) {
    if (state.destroyed) return;
    if (event.key === 'Escape') {
      if (state.kit) state.kit.closeTransient();
      return;
    }
    if (state.page && typeof state.page.handleKeydown === 'function') {
      state.page.handleKeydown(event);
    }
  }

  function onWindowResize() {
    if (state.destroyed) return;
    const next = readViewport();
    const changed = next.width !== state.viewport.width || next.height !== state.viewport.height
      || next.orientation !== state.viewport.orientation || next.reducedMotion !== state.viewport.reducedMotion;
    if (!changed) return;
    state.viewport = next;
    emit('viewportchange', { ...next });
  }

  function destroy() {
    if (state.destroyed) return;
    state.destroyed = true;
    state.renderToken += 1;
    loadToken += 1;
    rootListeners.abort();
    teardownPage();
    emitters.clear();
    if (root) {
      root.innerHTML = '';
      root.classList.remove('ui-root');
      delete root.dataset.uiState;
      delete root.dataset.uiVariant;
    }
    if (!readySettled) {
      readySettled = true;
      resolveReady(getSnapshot());
    }
  }

  // ===== 初始化（同步部分） =====
  root.classList.add('ui-root');
  root.dataset.uiState = initialState;
  root.dataset.uiVariant = initialVariant;
  root.innerHTML = '';
  applyTheme(theme);
  ensureSprite();
  root.addEventListener('click', onRootClick, { signal: rootListeners.signal });
  root.addEventListener('input', onRootInput, { signal: rootListeners.signal });
  root.addEventListener('change', onRootChange, { signal: rootListeners.signal });
  document.addEventListener('keydown', onDocumentKeydown, { signal: rootListeners.signal });
  window.addEventListener('resize', onWindowResize, { signal: rootListeners.signal });

  // ===== 初始化（异步部分）：读取数据 → 首次渲染；ready 总会 resolve（失败反映在快照/错误屏） =====
  state.dataPromise = loadData().then(() => {
    state.dataSettled = true;
  }).catch((error) => {
    state.dataSettled = true;
    state.contentError = toErrorInfo(error);
  });

  (async () => {
    try {
      await state.dataPromise;
      if (state.destroyed) return;
      // 若外部在数据加载期间已调用 openState，则跳过初始渲染（以外部请求为准）。
      if (state.renderToken === 0) {
        await renderState(initialState, { variant: initialVariant, itemId: initialItem });
      }
    } catch (error) {
      // 最后防线：模板/数据异常也进入可见错误屏，绝不让 ready 悬挂或白屏。
      if (!state.destroyed) {
        state.contentError = state.contentError || toErrorInfo(error);
        try {
          const page = createContentErrorPage({ error: state.contentError });
          teardownPage();
          mountPage(page);
          state.variant = 'failed';
        } catch {
          if (state.section) state.section.textContent = '界面渲染失败，请刷新页面重试。';
        }
      }
    } finally {
      if (!readySettled) {
        readySettled = true;
        resolveReady(getSnapshot());
      }
    }
  })();

  return {
    ready,
    openState,
    openDisplay,
    getState() {
      return state.current;
    },
    getTheme,
    setTheme,
    on,
    getSnapshot,
    getDisplay,
    retry,
    destroy,
  };
}
