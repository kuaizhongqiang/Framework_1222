// 画布输入：左键/单指拖拽旋转，滚轮映射为 FOV 缩放（不改变相机距离）。
// 设计依据：docs/design/03-non-electrical-business.md §3.3.2 第 5 条；#10 FOV 缩放说明。
// 说明：不使用 OrbitControls；没有 dolly / pinch-distance 逻辑。滚轮只把增量折算为“缩放档位”交给控制器，
// 由控制器的 zoomBy 修改 camera.fov。所有监听器都在返回的清理函数里移除（destroy / 重新 mount 时调用）。

/** 每档缩放对应的 FOV 变化量（度），与控制器 index.js 中的缩放步长保持同一来源。 */
export const FOV_STEP_PER_ZOOM_STEP = 4;

/**
 * 归一化 wheel 增量到“缩放档位”：正值表示放大（FOV 应减小），负值表示缩小（FOV 应增大）。
 * 常见鼠标滚轮一格 deltaY=±100（pixel 模式）→ ±1 档；line 模式乘 16、page 模式乘 100。
 * 单次事件限制在 ±3 档，避免惯性滚轮一次跳变过大。
 * @param {{ deltaY: number, deltaMode?: number }} event
 * @returns {number} zoomInSteps，正值=放大（FOV 减小）
 */
export function normalizeWheelToZoomSteps(event) {
  const mode = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
  const pixels = (Number.isFinite(event.deltaY) ? event.deltaY : 0) * mode;
  if (pixels === 0) {
    return 0;
  }
  const steps = -pixels / 100;
  return Math.max(-3, Math.min(3, steps));
}

/**
 * 把拖拽增量（像素）换算为 yaw/pitch 角度增量（度）。
 * 约定：向右拖 dx>0 → yaw 减小（视野向右转，物体看起来向右转）；向下拖 dy>0 → pitch 增大（相机抬高）。
 * @param {number} dx
 * @param {number} dy
 * @returns {{ yawDelta: number, pitchDelta: number }}
 */
export function dragDeltaToAngles(dx, dy) {
  const YAW_DEGREES_PER_PIXEL = 0.32;
  const PITCH_DEGREES_PER_PIXEL = 0.28;
  return {
    yawDelta: -dx * YAW_DEGREES_PER_PIXEL,
    pitchDelta: dy * PITCH_DEGREES_PER_PIXEL,
  };
}

/**
 * 给画布绑定拖拽旋转与滚轮缩放监听。
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *   onDragStart?: () => void,
 *   onDrag?: (delta: { yawDelta: number, pitchDelta: number }) => void,
 *   onDragEnd?: () => void,
 *   onWheelZoom?: (zoomInSteps: number) => void,
 * }} handlers
 * @returns {() => void} 清理函数（幂等）
 */
export function attachDisplayControls(canvas, handlers) {
  let activePointerId = null;
  let lastX = 0;
  let lastY = 0;
  let cleaned = false;

  function onPointerDown(event) {
    if (activePointerId !== null) {
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    if (typeof event.button === 'number' && event.button !== 0) {
      return;
    }
    activePointerId = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      // 指针捕获在部分合成事件/已失效指针上可能抛错，不影响后续坐标计算。
    }
    if (event.cancelable) {
      event.preventDefault();
    }
    canvas.style.cursor = 'grabbing';
    if (handlers.onDragStart) {
      handlers.onDragStart();
    }
  }

  function onPointerMove(event) {
    if (activePointerId === null || event.pointerId !== activePointerId) {
      return;
    }
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    if (dx === 0 && dy === 0) {
      return;
    }
    lastX = event.clientX;
    lastY = event.clientY;
    if (event.cancelable) {
      event.preventDefault();
    }
    if (handlers.onDrag) {
      handlers.onDrag(dragDeltaToAngles(dx, dy));
    }
  }

  function finishPointer(event) {
    if (activePointerId === null || event.pointerId !== activePointerId) {
      return;
    }
    const pointerId = activePointerId;
    activePointerId = null;
    try {
      if (typeof canvas.releasePointerCapture === 'function' && canvas.hasPointerCapture(pointerId)) {
        canvas.releasePointerCapture(pointerId);
      }
    } catch (error) {
      // 已释放的 pointer capture 忽略即可。
    }
    canvas.style.cursor = 'grab';
    if (handlers.onDragEnd) {
      handlers.onDragEnd();
    }
  }

  function onLostPointerCapture(event) {
    // 浏览器可能因窗口切换等原因隐式释放捕获；结束本次拖拽，避免“粘住”。
    if (activePointerId === null || event.pointerId !== activePointerId) {
      return;
    }
    activePointerId = null;
    canvas.style.cursor = 'grab';
    if (handlers.onDragEnd) {
      handlers.onDragEnd();
    }
  }

  function onWheel(event) {
    if (event.cancelable) {
      event.preventDefault();
    }
    const steps = normalizeWheelToZoomSteps(event);
    if (steps === 0) {
      return;
    }
    if (handlers.onWheelZoom) {
      handlers.onWheelZoom(steps);
    }
  }

  canvas.style.touchAction = 'none';
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', finishPointer);
  canvas.addEventListener('pointercancel', finishPointer);
  canvas.addEventListener('lostpointercapture', onLostPointerCapture);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return function cleanupControls() {
    if (cleaned) {
      return;
    }
    cleaned = true;
    if (activePointerId !== null) {
      try {
        if (typeof canvas.releasePointerCapture === 'function' && canvas.hasPointerCapture(activePointerId)) {
          canvas.releasePointerCapture(activePointerId);
        }
      } catch (error) {
        // 清理时忽略捕获释放异常。
      }
      activePointerId = null;
    }
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', finishPointer);
    canvas.removeEventListener('pointercancel', finishPointer);
    canvas.removeEventListener('lostpointercapture', onLostPointerCapture);
    canvas.removeEventListener('wheel', onWheel, { passive: false });
    canvas.style.cursor = '';
  };
}
