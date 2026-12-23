// 展示模块公共入口：createDisplayModule —— 原生 ESM，无构建依赖。
// 设计依据：docs/design/03-non-electrical-business.md §3.3、§3.8、§5.2 A-01~A-06；
// 阶段 3 立项 #36；数据与贴图契约见同目录 README.md 与 material-contract.js。
//
// 对外 API（控制器同步获得，方法名稳定）：
//   mount(container, { itemId?, initialItems? }) -> Promise<snapshot>
//   open(itemId) -> Promise<snapshot>
//   retry() -> Promise<snapshot>
//   closeItem() -> snapshot（释放当前条目，状态回 idle，不自动加载其它条目）
//   destroy() -> snapshot（幂等；释放舞台并移除画布/监听，状态 released）
//   resetView() -> snapshot（恢复当前条目的 initialYaw/initialPitch/initialFov）
//   setFov(fov) -> number（只改 camera.fov 并 clamp，返回实际 fov）
//   zoomBy(deltaSteps) -> number（正=放大：fov 减小；每档 4°，只改 fov）
//   on('statechange', handler) -> unsubscribe
//   getSnapshot() -> 可 JSON 序列化的纯对象
//   getItems() -> 已加载条目数据的深拷贝（未加载时为 []）
//
// 约定：
// - 不自动创建 DOM；mount 时在容器内创建/复用 canvas.display-canvas，不拥有页面样式。
// - 可预期失败（缺资源/HTTP/解码/数据不合法/条目不存在/未 mount 等）不抛出，而是进入 state=error 并 resolve 快照。
// - 并发：每次 open/retry 递增 generation 并 abort 上一次加载；过期结果被静默丢弃并释放本地资源，不覆盖当前条目/状态。
// - 缩放只改 FOV；相机位置只由 target + 固定 distance + yaw/pitch 计算，拖动/缩放都不改 distance。

import { fetchJsonData, validateSchemaVersion } from '../shared/index.js';
import { displayError, toErrorInfo } from './errors.js';
import { clamp } from './material-functions.js';
import {
  DEFAULT_CAMERA,
  DEFAULT_CAMERA_DISTANCE,
  DEFAULT_CAMERA_TARGET,
  DISPLAY_SCHEMA_VERSION,
  normalizeInitialItems,
  validateDisplayPayload,
} from './item-schema.js';
import { isStaleLoadError, loadItemAssets } from './item-loader.js';
import { FOV_STEP_PER_ZOOM_STEP, attachDisplayControls } from './controls.js';
import { computeCameraPosition, computeFraming, createStageView } from './scene-view.js';
import { createResourceLedger } from './resource-ledger.js';

export {
  hsvAdjust,
  hsvToRgb,
  packMaskMapPixels,
  processBaseColorPixels,
  remapChannel,
  rgbToHsv,
  summarizePackedMask,
  summarizeRgba,
  tuneBaseColorColor,
} from './material-functions.js';
export {
  MASK_MAP_CHANNELS,
  PACKED_MASK_CHANNELS,
  TEXTURE_KINDS,
  TEXTURE_KIND_INFO,
} from './material-contract.js';
export { DISPLAY_SCHEMA_VERSION } from './item-schema.js';

const DEFAULT_ITEMS_FILE = 'display-items.json';
const SNAPSHOT_ROUND = 4;

/**
 * 创建展示模块控制器（不同步创建 DOM / 不启动加载，等 mount）。
 * @param {{
 *   baseUrl?: string,
 *   itemsUrl?: string | ((context: { baseUrl?: string }) => unknown | Promise<unknown>),
 * }} [options]
 *   baseUrl：站点基准 URL（如 http://host/ 或子路径目录）；缺省时 shared 辅助在调用时使用 document.baseURI。
 *   itemsUrl：可选覆盖条目数据来源：字符串 URL（相对 baseUrl 解析）或返回 JSON 值的函数；
 *             缺省通过 shared.fetchJsonData('display-items.json', { baseUrl }) 读取。
 * @returns {object} 控制器
 */
export function createDisplayModule(options = {}) {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const baseUrl = typeof safeOptions.baseUrl === 'string' && safeOptions.baseUrl.length > 0
    ? safeOptions.baseUrl
    : undefined;
  const customItemsSource = safeOptions.itemsUrl;

  const ledger = createResourceLedger();
  const listeners = new Set();

  // ---- 生命周期 / DOM ----
  let destroyed = false;
  let mounted = false;
  let containerEl = null;
  let canvasEl = null;
  let stage = null;
  let detachControls = null;
  let resizeObserver = null;
  let windowResizeHandler = null;
  let contextLostHandler = null;
  let contextLost = false;
  let rafHandle = 0;

  // ---- 条目数据来源 ----
  let items = null;
  let itemsPromise = null;
  let itemsAborters = new Set();
  let usingInitialItems = false;
  let initialItemsSource;

  // ---- 展示状态（快照来源） ----
  let state = 'idle';
  let phase = null;
  let itemId = null;
  let lastError = null;
  let generation = 0;
  let activeAbort = null;
  let committed = null;
  let timeline = [];
  let attemptStartedAt = 0;
  let materialsEvidence = [];
  let loadedMapCount = 0;
  let visibleNow = false;
  let renderCount = 0;
  let rendererInfo = null;

  // ---- 视角（度）与相机固定目标/距离 ----
  let view = createDefaultView();
  let target = [...DEFAULT_CAMERA_TARGET];
  let distance = DEFAULT_CAMERA_DISTANCE;

  // =====================================================================
  // 视角与相机
  // =====================================================================

  function createDefaultView() {
    return {
      fov: DEFAULT_CAMERA.initialFov,
      initialFov: DEFAULT_CAMERA.initialFov,
      minFov: DEFAULT_CAMERA.minFov,
      maxFov: DEFAULT_CAMERA.maxFov,
      yaw: DEFAULT_CAMERA.initialYaw,
      pitch: DEFAULT_CAMERA.initialPitch,
      initialYaw: DEFAULT_CAMERA.initialYaw,
      initialPitch: DEFAULT_CAMERA.initialPitch,
      minPitch: DEFAULT_CAMERA.minPitch,
      maxPitch: DEFAULT_CAMERA.maxPitch,
    };
  }

  function applyItemView(camera) {
    view = {
      fov: camera.initialFov,
      initialFov: camera.initialFov,
      minFov: camera.minFov,
      maxFov: camera.maxFov,
      yaw: camera.initialYaw,
      pitch: camera.initialPitch,
      initialYaw: camera.initialYaw,
      initialPitch: camera.initialPitch,
      minPitch: camera.minPitch,
      maxPitch: camera.maxPitch,
    };
  }

  function resetFramingToDefault() {
    target = [...DEFAULT_CAMERA_TARGET];
    distance = DEFAULT_CAMERA_DISTANCE;
    if (stage) {
      stage.setFraming(target, distance);
      stage.applyCamera(view);
    }
  }

  function resetViewToDefault() {
    view = createDefaultView();
    resetFramingToDefault();
  }

  // =====================================================================
  // 状态 / 事件 / DOM 同步
  // =====================================================================

  function syncDom() {
    if (canvasEl) {
      canvasEl.dataset.displayState = state;
      canvasEl.dataset.displayItem = itemId === null ? '' : itemId;
    }
    if (containerEl && containerEl.dataset) {
      containerEl.dataset.displayState = state;
      containerEl.dataset.displayItem = itemId === null ? '' : itemId;
      containerEl.dataset.displayVisible = visibleNow ? 'true' : 'false';
    }
  }

  function emitState() {
    syncDom();
    const payload = {
      state,
      phase,
      itemId,
      error: lastError ? { code: lastError.code, message: lastError.message } : null,
    };
    for (const handler of Array.from(listeners)) {
      try {
        handler({ ...payload, error: payload.error ? { ...payload.error } : null });
      } catch (error) {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[display] statechange 监听器抛出异常', error);
        }
      }
    }
  }

  /**
   * 进入“不可操作”的错误态（未 mount / 已销毁）并返回快照。
   * @param {string} code
   * @param {string} message
   */
  function markUnavailable(code, message) {
    lastError = { code, message };
    phase = null;
    visibleNow = false;
    state = 'error';
    emitState();
    return getSnapshot();
  }

  // =====================================================================
  // 渲染（按需：只在交互、尺寸变化、加载完成/释放时调用）
  // =====================================================================

  function requestRender() {
    if (destroyed || !stage || !mounted) {
      return;
    }
    if (rafHandle) {
      return;
    }
    if (typeof requestAnimationFrame !== 'function') {
      renderNow();
      return;
    }
    rafHandle = requestAnimationFrame(() => {
      rafHandle = 0;
      if (destroyed || !stage) {
        return;
      }
      renderNow();
    });
  }

  function cancelScheduledRender() {
    if (rafHandle && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafHandle);
    }
    rafHandle = 0;
  }

  /**
   * 立即渲染一帧并更新渲染统计；异常被吞掉并 warn（供 rAF/清理路径使用）。
   * @returns {boolean}
   */
  function renderNow() {
    if (!stage || destroyed) {
      return false;
    }
    try {
      const ok = stage.render();
      renderCount = stage.getRenderCount();
      rendererInfo = stage.getRendererInfo();
      return ok;
    } catch (error) {
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn('[display] 渲染失败', error);
      }
      return false;
    }
  }

  // =====================================================================
  // 资源与尝试状态
  // =====================================================================

  function releaseCommitted() {
    visibleNow = false;
    if (committed) {
      const disposable = committed.dispose;
      committed = null;
      if (typeof disposable === 'function') {
        try {
          disposable();
        } catch (error) {
          if (typeof console !== 'undefined' && typeof console.warn === 'function') {
            console.warn('[display] 条目资源释放失败', error);
          }
        }
      }
    }
    if (stage) {
      try {
        stage.detachRoot();
      } catch (error) {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[display] 舞台卸载模型失败', error);
        }
      }
    }
  }

  function resetAttempt() {
    timeline = [];
    materialsEvidence = [];
    loadedMapCount = 0;
    itemId = null;
    lastError = null;
    visibleNow = false;
  }

  function abortActiveAttempt() {
    generation += 1;
    if (activeAbort) {
      try {
        activeAbort.abort();
      } catch (error) {
        // abort 不应抛出；忽略即可。
      }
      activeAbort = null;
    }
  }

  // =====================================================================
  // 条目数据加载
  // =====================================================================

  function awaitAbortable(promise, signal) {
    if (!signal) {
      return promise;
    }
    if (signal.aborted) {
      return Promise.reject(createAbortError());
    }
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        reject(createAbortError());
      };
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then(
        (value) => {
          signal.removeEventListener('abort', onAbort);
          resolve(value);
        },
        (error) => {
          signal.removeEventListener('abort', onAbort);
          reject(error);
        },
      );
    });
  }

  async function fetchItemsJson(url, label) {
    const controller = new AbortController();
    itemsAborters.add(controller);
    const { signal } = controller;
    try {
      let response;
      try {
        response = await fetch(url, { method: 'GET', cache: 'no-store', signal });
      } catch (error) {
        if (signal.aborted) {
          throw displayError('ITEMS_ABORTED', `展示条目数据读取已取消：${label}`, error);
        }
        throw displayError('DATA_NETWORK', `展示条目数据读取失败（网络错误）：${label}`, error);
      }
      if (!response.ok) {
        throw displayError('DATA_HTTP', `展示条目数据读取失败（HTTP ${response.status}）：${label}`);
      }
      let payload;
      try {
        payload = await response.json();
      } catch (error) {
        if (signal.aborted) {
          throw displayError('ITEMS_ABORTED', `展示条目数据读取已取消：${label}`, error);
        }
        throw displayError('DATA_PARSE', `展示条目数据不是合法 JSON：${label}`, error);
      }
      return validateSchemaVersion(payload, DISPLAY_SCHEMA_VERSION);
    } finally {
      itemsAborters.delete(controller);
    }
  }

  /**
   * 取得并校验展示条目列表（成功结果缓存；失败不缓存，下一次 open/retry 重新请求）。
   * @param {{ signal?: AbortSignal, force?: boolean }} [request]
   * @returns {Promise<object[]>}
   */
  async function ensureItems(request = {}) {
    const { signal, force = false } = request;
    if (force) {
      items = null;
    }
    if (items) {
      return items;
    }
    if (itemsPromise && !force) {
      return awaitAbortable(itemsPromise, signal);
    }
    const task = (async () => {
      let payload;
      if (usingInitialItems) {
        payload = normalizeInitialItems(initialItemsSource);
      } else if (typeof customItemsSource === 'string' && customItemsSource.length > 0) {
        const base = baseUrl ?? (typeof document !== 'undefined' ? document.baseURI : undefined);
        let url;
        try {
          url = new URL(customItemsSource, base).href;
        } catch (error) {
          throw displayError('ITEMS_INVALID', `itemsUrl 不是有效 URL：${customItemsSource}`, error);
        }
        payload = await fetchItemsJson(url, customItemsSource);
      } else if (typeof customItemsSource === 'function') {
        let value;
        try {
          value = await customItemsSource({ baseUrl });
        } catch (error) {
          if (error && typeof error.code === 'string') {
            throw error;
          }
          throw displayError('DATA_NETWORK', 'itemsUrl 函数读取展示条目数据失败', error);
        }
        payload = validateSchemaVersion(value, DISPLAY_SCHEMA_VERSION);
      } else {
        payload = await fetchJsonData(DEFAULT_ITEMS_FILE, { baseUrl });
      }
      return validateDisplayPayload(payload).items;
    })();
    itemsPromise = task;
    try {
      const list = await awaitAbortable(task, signal);
      if (itemsPromise === task) {
        items = list;
      }
      return list;
    } finally {
      if (itemsPromise === task) {
        itemsPromise = null;
      }
    }
  }

  // =====================================================================
  // 加载（事务）与失败处理
  // =====================================================================

  /**
   * 打开/重开一个条目：开启新 generation，立即释放旧条目，事务加载完成后一次性显示；失败进入 error。
   * @param {unknown} requestedId
   * @param {{ defaultFirst?: boolean, reloadItems?: boolean }} [openOptions]
   * @returns {Promise<object>} snapshot
   */
  async function openInternal(requestedId, openOptions = {}) {
    if (destroyed) {
      return markUnavailable('DESTROYED', '展示模块已销毁，无法继续打开条目');
    }
    if (!mounted || !stage) {
      return markUnavailable('NOT_MOUNTED', '展示模块尚未 mount，无法打开条目');
    }
    if (contextLost) {
      return markUnavailable('CONTEXT_LOST', 'WebGL 上下文已丢失，无法加载条目；请销毁并重新创建展示模块');
    }

    const defaultFirst = openOptions.defaultFirst === true;
    let requested = null;
    let invalidRequest = false;
    if (typeof requestedId === 'string' && requestedId.length > 0) {
      requested = requestedId;
    } else if (!defaultFirst) {
      invalidRequest = true;
    }

    // 开启新 generation：旧回调的令牌立即失效，旧请求被 abort。
    const token = generation + 1;
    generation = token;
    if (activeAbort) {
      try {
        activeAbort.abort();
      } catch (error) {
        // 忽略。
      }
    }
    const abortController = new AbortController();
    activeAbort = abortController;
    const { signal } = abortController;
    const isCurrent = () => token === generation && !destroyed;

    // 立即释放旧条目并隐藏，切到 loading（模型在全部贴图就绪前不可见）。
    cancelScheduledRender();
    releaseCommitted();
    resetAttempt();
    itemId = requested;
    phase = 'model';
    state = 'loading';
    emitState();
    renderNow();

    attemptStartedAt = nowMs();
    const pushEntry = (entry) => {
      if (isCurrent() && !destroyed) {
        timeline.push({ at: round(nowMs() - attemptStartedAt, 2), ...entry });
      }
    };

    try {
      if (invalidRequest) {
        throw displayError('ITEM_NOT_FOUND', 'open(itemId) 需要非空的条目 id 字符串');
      }

      let list;
      try {
        list = await ensureItems({ signal, force: openOptions.reloadItems === true });
      } catch (error) {
        if (!isCurrent() || signal.aborted || isAbortError(error)) {
          return getSnapshot();
        }
        throw error;
      }
      if (!isCurrent() || signal.aborted) {
        return getSnapshot();
      }

      const targetItemId = requested ?? (defaultFirst ? list[0].id : null);
      if (targetItemId === null) {
        throw displayError('ITEM_NOT_FOUND', '没有可打开的展示条目');
      }
      if (itemId !== targetItemId) {
        itemId = targetItemId;
        emitState();
      }
      const item = list.find((candidate) => candidate.id === targetItemId);
      if (!item) {
        throw displayError('ITEM_NOT_FOUND', `展示条目不存在：${targetItemId}`);
      }

      // 采用该条目的相机初始参数与取值域；加载期间即可由 resetView/setFov 查询到它们。
      applyItemView(item.camera);
      resetFramingToDefault();

      const result = await loadItemAssets({
        item,
        baseUrl,
        signal,
        isCurrent,
        ledger,
        anisotropy: stage ? stage.maxAnisotropy : 1,
        timeline: pushEntry,
        onPhase: (nextPhase) => {
          if (isCurrent()) {
            phase = nextPhase;
            syncDom();
            emitState();
          }
        },
        onMaterials: (evidence, count) => {
          if (isCurrent()) {
            materialsEvidence = evidence;
            loadedMapCount = count;
          }
        },
      });

      if (!isCurrent() || signal.aborted || destroyed) {
        // 过期结果：绝不挂到新条目/场景上，释放本地资源后静默结束。
        try {
          result.dispose();
        } catch (error) {
          // 释放失败只记录，不影响当前条目。
        }
        return getSnapshot();
      }

      // ---- commit：此刻模型 + 四类贴图全部就绪，才一次性显示 ----
      if (contextLost) {
        result.dispose();
        throw displayError('RENDER_FAILED', 'WebGL 上下文已丢失，无法显示展示条目');
      }
      committed = {
        item,
        root: result.root,
        dispose: result.dispose,
        fit: result.fit,
        modelInfo: result.modelInfo,
      };
      materialsEvidence = result.materialsEvidence;
      loadedMapCount = result.loadedMapCount;

      const framing = computeFraming(result.fit, view.initialFov, stage.aspect);
      target = framing.target;
      distance = framing.distance;
      stage.setFraming(target, distance);
      stage.attachRoot(result.root);
      stage.applyCamera(view);

      pushEntry({
        type: 'all-ready',
        materialCount: result.materialCount,
        textureCount: result.textureCount,
        loadedMapCount: result.loadedMapCount,
        geometryCount: result.modelInfo.geometryCount,
      });

      visibleNow = true;
      let rendered = false;
      try {
        rendered = stage.render();
      } catch (error) {
        const info = toErrorInfo(error);
        throw displayError('RENDER_FAILED', `展示渲染失败：${info.message}`, error);
      }
      if (!rendered) {
        throw displayError('RENDER_FAILED', '展示渲染器不可用');
      }
      renderCount = stage.getRenderCount();
      rendererInfo = stage.getRendererInfo();

      pushEntry({
        type: 'shown',
        visible: true,
        materialCount: result.materialCount,
        textureCount: result.textureCount,
        loadedMapCount: result.loadedMapCount,
        renderCount,
      });

      phase = null;
      lastError = null;
      state = 'ready';
      emitState();
      return getSnapshot();
    } catch (error) {
      if (!isCurrent() || signal.aborted || isStaleLoadError(error) || isAbortError(error)) {
        // 过期/取消：保持当前状态，不把它反映成新条目的错误。
        return getSnapshot();
      }
      failAttempt(error, pushEntry);
      return getSnapshot();
    }
  }

  function failAttempt(error, pushEntry) {
    // 失败：释放任何已挂接/残留的条目资源，隐藏并清空画面，保留诊断信息供错误态与重试使用。
    cancelScheduledRender();
    releaseCommitted();
    const info = toErrorInfo(error);
    lastError = info;
    visibleNow = false;
    phase = null;
    if (typeof pushEntry === 'function') {
      pushEntry({ type: 'error', code: info.code, message: info.message });
    }
    state = 'error';
    renderNow();
    emitState();
  }

  // =====================================================================
  // 尺寸 / 挂载 / 销毁
  // =====================================================================

  function readContainerSize() {
    if (!containerEl) {
      return { width: 0, height: 0 };
    }
    let width = 0;
    let height = 0;
    if (typeof containerEl.getBoundingClientRect === 'function') {
      const rect = containerEl.getBoundingClientRect();
      width = Math.round(rect.width);
      height = Math.round(rect.height);
    }
    if (!(width > 0)) {
      width = containerEl.clientWidth || 0;
    }
    if (!(height > 0)) {
      height = containerEl.clientHeight || 0;
    }
    return { width, height };
  }

  /**
   * 同步画布缓冲区尺寸（DPR 上限 2），并对就绪条目按新宽高比重算取景距离。
   * @param {boolean} [allowRender=true] 尺寸变化后是否请求一帧（初始挂载时由后续加载流程负责渲染）
   * @returns {boolean} 容器是否有有效尺寸
   */
  function updateSize(allowRender = true) {
    if (!stage || !mounted) {
      return false;
    }
    const { width, height } = readContainerSize();
    const hasSize = width > 0 && height > 0;
    const w = hasSize ? width : 1;
    const h = hasSize ? height : 1;
    const dpr = typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1;
    stage.resize(w, h, dpr);
    if (committed && hasSize) {
      const framing = computeFraming(committed.fit, view.initialFov, stage.aspect);
      target = framing.target;
      distance = framing.distance;
      stage.setFraming(target, distance);
      stage.applyCamera(view);
    }
    if (allowRender) {
      requestRender();
    }
    return hasSize;
  }

  function createCanvasElement() {
    const canvas = document.createElement('canvas');
    canvas.className = 'display-canvas';
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.userSelect = 'none';
    canvas.style.webkitUserSelect = 'none';
    canvas.setAttribute('aria-label', '三维展示画布');
    canvas.dataset.displayState = state;
    canvas.dataset.displayItem = itemId === null ? '' : itemId;
    return canvas;
  }

  function ensureStage() {
    if (stage) {
      return stage;
    }
    if (!canvasEl) {
      canvasEl = createCanvasElement();
    }
    const createdStage = createStageView({ canvas: canvasEl });
    stage = createdStage;
    contextLostHandler = (event) => {
      if (event && typeof event.preventDefault === 'function') {
        event.preventDefault();
      }
      if (destroyed || contextLost) {
        return;
      }
      contextLost = true;
      abortActiveAttempt();
      cancelScheduledRender();
      releaseCommitted();
      lastError = { code: 'CONTEXT_LOST', message: 'WebGL 上下文丢失；本阶段不支持自动恢复，请销毁并重新创建展示模块' };
      phase = null;
      visibleNow = false;
      state = 'error';
      syncDom();
      emitState();
    };
    canvasEl.addEventListener('webglcontextlost', contextLostHandler, false);
    return stage;
  }

  function bindObservers() {
    if (!containerEl) {
      return;
    }
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        if (mounted) {
          updateSize(true);
        }
      });
      resizeObserver.observe(containerEl);
    }
    windowResizeHandler = () => {
      if (mounted) {
        updateSize(true);
      }
    };
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', windowResizeHandler);
    }
  }

  function teardownMountDom() {
    if (resizeObserver) {
      try {
        resizeObserver.disconnect();
      } catch (error) {
        // 忽略。
      }
      resizeObserver = null;
    }
    if (windowResizeHandler && typeof window !== 'undefined') {
      window.removeEventListener('resize', windowResizeHandler);
    }
    windowResizeHandler = null;
    if (detachControls) {
      try {
        detachControls();
      } catch (error) {
        // 忽略。
      }
      detachControls = null;
    }
    cancelScheduledRender();
    if (canvasEl && canvasEl.parentNode) {
      canvasEl.parentNode.removeChild(canvasEl);
    }
    mounted = false;
  }

  function isContainerLike(container) {
    return Boolean(
      container
      && typeof container === 'object'
      && container.nodeType === 1
      && typeof container.appendChild === 'function',
    );
  }

  // =====================================================================
  // 公共 API
  // =====================================================================

  /**
   * 把画布挂到 UI 提供的容器，并按 itemId（缺省首个条目）打开条目。
   * 返回的 Promise 在首个 open 结束（就绪或失败）后 resolve 为 snapshot；不会因加载失败 reject。
   * @param {Element} container 可挂载的 DOM 容器（需有确定宽高；模块不拥有其样式）
   * @param {{ itemId?: string, initialItems?: object | object[] }} [mountOptions]
   * @returns {Promise<object>}
   */
  async function mount(container, mountOptions = {}) {
    try {
      if (destroyed) {
        return markUnavailable('DESTROYED', '展示模块已销毁，不能再次 mount');
      }
      const optionsObj = mountOptions && typeof mountOptions === 'object' ? mountOptions : {};
      if (!isContainerLike(container)) {
        lastError = { code: 'INVALID_CONTAINER', message: 'mount(container) 需要一个可挂载的 DOM 元素容器' };
        phase = null;
        state = 'error';
        emitState();
        return getSnapshot();
      }

      if (mounted) {
        // 重新挂载：释放当前条目并拆掉旧挂载点上的监听/画布；renderer 与舞台复用。
        abortActiveAttempt();
        cancelScheduledRender();
        releaseCommitted();
        teardownMountDom();
        resetAttempt();
        phase = null;
        state = 'idle';
      } else {
        abortActiveAttempt();
      }

      usingInitialItems = optionsObj.initialItems !== undefined;
      initialItemsSource = optionsObj.initialItems;
      items = null;
      itemsPromise = null;

      containerEl = container;
      try {
        ensureStage();
      } catch (error) {
        const info = toErrorInfo(error);
        lastError = info;
        phase = null;
        visibleNow = false;
        state = 'error';
        syncDom();
        emitState();
        return getSnapshot();
      }

      container.appendChild(canvasEl);
      mounted = true;
      syncDom();
      updateSize(false);
      bindObservers();
      detachControls = attachDisplayControls(canvasEl, {
        onDrag: (delta) => handleDrag(delta),
        onWheelZoom: (steps) => {
          if (state === 'ready') {
            zoomBy(steps);
          }
        },
      });
      syncDom();

      const hasRequested = optionsObj.itemId !== undefined && optionsObj.itemId !== null;
      return await openInternal(hasRequested ? optionsObj.itemId : undefined, { defaultFirst: !hasRequested });
    } catch (error) {
      if (!destroyed) {
        failAttempt(error, null);
      }
      return getSnapshot();
    }
  }

  function handleDrag(delta) {
    if (destroyed || state !== 'ready' || !mounted) {
      return;
    }
    view.yaw += delta.yawDelta;
    view.pitch = clamp(view.pitch + delta.pitchDelta, view.minPitch, view.maxPitch);
    if (stage) {
      stage.applyCamera(view);
    }
    requestRender();
  }

  /**
   * 打开指定条目（异步）。失败不 reject，错误体现在 state/error；过期请求返回当前快照。
   * @param {string} nextItemId
   * @returns {Promise<object>}
   */
  async function open(nextItemId) {
    try {
      return await openInternal(nextItemId, { defaultFirst: false });
    } catch (error) {
      if (!destroyed) {
        failAttempt(error, null);
      }
      return getSnapshot();
    }
  }

  /**
   * 重试当前条目（保留 itemId），重新完整走 GLB → 四类贴图流程；条目列表曾失败或条目不存在时重新读取列表。
   * @returns {Promise<object>}
   */
  async function retry() {
    try {
      if (destroyed) {
        return markUnavailable('DESTROYED', '展示模块已销毁，不能重试');
      }
      if (!mounted) {
        return markUnavailable('NOT_MOUNTED', '展示模块尚未 mount，无法重试');
      }
      const previousId = itemId;
      let reloadItems = false;
      if (!usingInitialItems) {
        if (!items) {
          reloadItems = true;
        } else if (previousId !== null && !items.some((candidate) => candidate.id === previousId)) {
          reloadItems = true;
        }
      }
      return await openInternal(previousId === null ? undefined : previousId, {
        defaultFirst: previousId === null,
        reloadItems,
      });
    } catch (error) {
      if (!destroyed) {
        failAttempt(error, null);
      }
      return getSnapshot();
    }
  }

  /**
   * 关闭当前条目：释放全部条目 GPU 资源并清空画面，状态回到 idle；保留 renderer 与舞台；不自动加载其它条目。
   * @returns {object} snapshot
   */
  function closeItem() {
    if (destroyed) {
      return getSnapshot();
    }
    const hadContent = state !== 'idle' || itemId !== null || committed !== null || lastError !== null
      || materialsEvidence.length > 0 || timeline.length > 0 || visibleNow;
    abortActiveAttempt();
    cancelScheduledRender();
    releaseCommitted();
    resetAttempt();
    resetViewToDefault();
    phase = null;
    lastError = null;
    state = 'idle';
    if (mounted && stage) {
      renderNow();
    }
    if (hadContent || state !== 'idle') {
      emitState();
    } else {
      syncDom();
    }
    return getSnapshot();
  }

  /**
   * 销毁控制器：关闭条目、移除监听/ResizeObserver/画布、释放舞台与渲染器，并尽可能强制丢失上下文；幂等。
   * @returns {object} snapshot
   */
  function destroy() {
    if (destroyed) {
      return getSnapshot();
    }
    generation += 1;
    if (activeAbort) {
      try {
        activeAbort.abort();
      } catch (error) {
        // 忽略。
      }
      activeAbort = null;
    }
    for (const controller of Array.from(itemsAborters)) {
      try {
        controller.abort();
      } catch (error) {
        // 忽略。
      }
    }
    itemsAborters = new Set();
    cancelScheduledRender();
    releaseCommitted();
    destroyed = true;
    contextLost = true;
    teardownMountDom();
    if (canvasEl && contextLostHandler) {
      canvasEl.removeEventListener('webglcontextlost', contextLostHandler, false);
      contextLostHandler = null;
    }
    if (stage) {
      try {
        stage.dispose();
      } catch (error) {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[display] 舞台销毁失败', error);
        }
      }
      stage = null;
    }
    canvasEl = null;
    resetAttempt();
    resetViewToDefault();
    phase = null;
    state = 'released';
    syncDom();
    emitState();
    containerEl = null;
    return getSnapshot();
  }

  /**
   * 恢复当前条目初始 yaw/pitch 与 initialFov（清除拖拽旋转与 FOV 缩放）。
   * @returns {object} snapshot
   */
  function resetView() {
    view.yaw = view.initialYaw;
    view.pitch = view.initialPitch;
    view.fov = view.initialFov;
    if (stage) {
      stage.applyCamera(view);
    }
    requestRender();
    return getSnapshot();
  }

  /**
   * 设置相机 FOV（度）并 clamp 到当前条目 [minFov,maxFov]；只改 camera.fov，绝不改相机位置/距离。
   * 非有限数值输入时保持当前 FOV。
   * @param {number} fov
   * @returns {number} 实际生效的 fov
   */
  function setFov(fov) {
    if (typeof fov !== 'number' || !Number.isFinite(fov)) {
      return round(view.fov, SNAPSHOT_ROUND);
    }
    view.fov = clamp(fov, view.minFov, view.maxFov);
    if (stage) {
      stage.applyCamera(view);
    }
    requestRender();
    return round(view.fov, SNAPSHOT_ROUND);
  }

  /**
   * 按档位缩放（只改 FOV）。deltaSteps>0 为放大（FOV 减小），<0 为缩小（FOV 增大）；每档 4°。
   * @param {number} deltaSteps
   * @returns {number} 实际生效的 fov
   */
  function zoomBy(deltaSteps) {
    if (typeof deltaSteps !== 'number' || !Number.isFinite(deltaSteps)) {
      return round(view.fov, SNAPSHOT_ROUND);
    }
    return setFov(view.fov - deltaSteps * FOV_STEP_PER_ZOOM_STEP);
  }

  /**
   * 订阅状态事件。目前支持 'statechange'；回调参数 { state, phase, itemId, error }。
   * 返回取消订阅函数（幂等）；mount 前订阅也生效。
   * @param {string} event
   * @param {(payload: { state: string, phase: string|null, itemId: string|null, error: { code: string, message: string }|null }) => void} handler
   * @returns {() => void}
   */
  function on(event, handler) {
    if (event !== 'statechange') {
      throw new RangeError(`[display] 不支持的事件：${String(event)}（当前仅支持 statechange）`);
    }
    if (typeof handler !== 'function') {
      throw new TypeError('[display] 事件处理器必须是函数');
    }
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }

  /**
   * 取得当前快照（每次返回新的可 JSON 序列化纯对象，不含 THREE 对象）。
   * @returns {object}
   */
  function getSnapshot() {
    let cameraPosition;
    let cameraTarget;
    if (stage) {
      const cameraState = stage.getCameraState();
      cameraPosition = cameraState.position;
      cameraTarget = cameraState.target;
    } else {
      cameraPosition = computeCameraPosition(target, distance, view.yaw, view.pitch);
      cameraTarget = target;
    }
    const dx = cameraPosition[0] - cameraTarget[0];
    const dy = cameraPosition[1] - cameraTarget[1];
    const dz = cameraPosition[2] - cameraTarget[2];
    const cameraDistance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return {
      state,
      phase,
      itemId,
      error: lastError ? { code: lastError.code, message: lastError.message } : null,
      fov: round(view.fov, SNAPSHOT_ROUND),
      initialFov: view.initialFov,
      minFov: view.minFov,
      maxFov: view.maxFov,
      yaw: round(view.yaw, SNAPSHOT_ROUND),
      pitch: round(view.pitch, SNAPSHOT_ROUND),
      initialYaw: view.initialYaw,
      initialPitch: view.initialPitch,
      minPitch: view.minPitch,
      maxPitch: view.maxPitch,
      cameraDistance: round(cameraDistance, 6),
      cameraPosition: [round(cameraPosition[0], 6), round(cameraPosition[1], 6), round(cameraPosition[2], 6)],
      cameraTarget: [round(cameraTarget[0], 6), round(cameraTarget[1], 6), round(cameraTarget[2], 6)],
      materialCount: ledger.liveOf('materials'),
      textureCount: ledger.liveOf('textures'),
      geometryCount: ledger.liveOf('geometries'),
      loadedMapCount,
      visible: state === 'ready' && visibleNow && committed !== null,
      generation,
      disposed: destroyed,
      loadTimeline: cloneJson(timeline),
      materials: cloneJson(materialsEvidence),
      renderCount,
      rendererInfo: rendererInfo ? cloneJson(rendererInfo) : null,
      resources: ledger.snapshot(),
      contextLost,
    };
  }

  /**
   * 返回已加载并校验的展示条目数据深拷贝（UI 可读取 id/title/subtitle/category/summary 等）。
   * 条目数据尚未成功读取时返回空数组。修改返回值不影响模块内部数据。
   * @returns {object[]}
   */
  function getItems() {
    return items ? cloneJson(items) : [];
  }

  return {
    mount,
    open,
    retry,
    closeItem,
    destroy,
    resetView,
    setFov,
    zoomBy,
    on,
    getSnapshot,
    getItems,
  };
}

function createAbortError() {
  const error = new Error('操作已取消');
  error.name = 'AbortError';
  return error;
}

function isAbortError(error) {
  return Boolean(error && typeof error === 'object' && (error.name === 'AbortError' || error.code === 'ABORT_ERR' || error.code === 'ITEMS_ABORTED'));
}

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function round(value, digits = 4) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}
