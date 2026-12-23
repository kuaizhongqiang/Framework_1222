// 展示舞台：Three.js 渲染器、场景、灯光、环境光照、固定目标点的轨道相机（仅改 yaw/pitch/FOV，无 dolly）、舞台接地。
// 设计依据：docs/design/03-non-electrical-business.md §3.3.2 第 3、5、6 条；#10 FOV 缩放说明。
// 约束：
// - 相机位置只由 target + distance（固定半径）+ yaw/pitch 计算；缩放（FOV）与拖拽旋转都不修改 distance。
// - distance 仅在“条目就绪后的首次取景”和“容器宽高比变化后的重新取景”时按包围球重算；
//   wheel / zoomBy / setFov 不经过任何 distance 计算。
// - 不使用 OrbitControls，不引入 examples/controls；环境、地面、接触阴影均为本模块自建或 Three 核心能力。
// - 舞台常驻资源（环境贴图、地面、接触阴影）由本舞台持有并在 dispose 时释放，不计入 item 资源台账。

import * as THREE from './vendor/three/three.module.js';
import { displayError } from './errors.js';

/** 取景时在包围球外留出的安全边距（1.0 = 恰好贴边）。 */
export const FRAMING_MARGIN = 1.12;

/** 渲染色调映射曝光。 */
const TONE_MAPPING_EXPOSURE = 1.08;

/**
 * 根据容器宽高比与 item 的包围球计算固定目标点与相机距离（只做一次取景或宽高比变化时重取景）。
 * 距离按“初始 FOV 下竖直/水平视场角较小者恰好容纳包围球”计算，再乘安全边距。
 * @param {{ center: number[], radius: number }} fit
 * @param {number} initialFovDeg
 * @param {number} aspect width/height（>0）
 * @returns {{ target: [number, number, number], distance: number }}
 */
export function computeFraming(fit, initialFovDeg, aspect) {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const vHalf = THREE.MathUtils.degToRad(Math.min(179, Math.max(1, initialFovDeg))) / 2;
  const hHalf = Math.atan(Math.tan(vHalf) * safeAspect);
  const fitHalf = Math.max(0.05, Math.min(vHalf, hHalf));
  const radius = Math.max(1e-4, fit.radius);
  const distance = Math.min(16, Math.max(radius * 1.25, (radius / Math.sin(fitHalf)) * FRAMING_MARGIN));
  return {
    target: [round(fit.center[0]), round(fit.center[1]), round(fit.center[2])],
    distance: round(distance, 5),
  };
}

/**
 * 由固定目标点、距离（轨道半径）与 yaw/pitch（度）计算相机位置。
 * yaw=0、pitch=0 时相机位于目标点 +Z 方向；yaw 绕 Y 轴旋转，pitch 为仰角。pitch 被限制在 (-89, 89) 内避免翻转。
 * @param {number[]} target
 * @param {number} distance
 * @param {number} yawDeg
 * @param {number} pitchDeg
 * @returns {[number, number, number]}
 */
export function computeCameraPosition(target, distance, yawDeg, pitchDeg) {
  const yaw = THREE.MathUtils.degToRad(yawDeg);
  const pitch = THREE.MathUtils.degToRad(pitchDeg);
  const cosPitch = Math.cos(pitch);
  return [
    target[0] + distance * cosPitch * Math.sin(yaw),
    target[1] + distance * Math.sin(pitch),
    target[2] + distance * cosPitch * Math.cos(yaw),
  ];
}

/**
 * 创建展示舞台。canvas 由调用方创建并挂载，renderer 复用该 canvas。
 * @param {{ canvas: HTMLCanvasElement }} options
 * @returns {object} 舞台对象（见各方法注释）
 */
export function createStageView({ canvas }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
  } catch (error) {
    throw displayError('RENDERER_UNAVAILABLE', `无法创建 WebGL 渲染器：${error && error.message ? error.message : String(error)}`, error);
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = TONE_MAPPING_EXPOSURE;
  renderer.shadowMap.enabled = true;
  // three r188 已移除 PCFSoftShadowMap（会回退到 PCFShadowMap 并打印弃用告警），直接使用 PCFShadowMap。
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = null;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 120);
  camera.position.set(0, 1, 3.6);
  camera.lookAt(0, 1, 0);

  const target = new THREE.Vector3(0, 1, 0);
  let distance = 3.6;
  let aspect = 1;
  let attachedRoot = null;
  let renderCount = 0;
  let disposed = false;

  const owned = {};

  // ---- 环境光照（程序化摄影棚，PMREM 预滤波；不读取外部 HDR） ----
  let environmentTarget = null;
  try {
    environmentTarget = buildStudioEnvironment(renderer);
    scene.environment = environmentTarget.texture;
    scene.environmentIntensity = 0.82;
  } catch (error) {
    renderer.dispose();
    throw displayError('RENDERER_UNAVAILABLE', `无法生成环境光照：${error && error.message ? error.message : String(error)}`, error);
  }

  // ---- 灯光 ----
  const hemiLight = new THREE.HemisphereLight(0xcfe1ff, 0x2b2118, 0.42);
  scene.add(hemiLight);
  const keyLight = new THREE.DirectionalLight(0xfff0dc, 2.35);
  keyLight.position.set(3.4, 5.0, 4.2);
  keyLight.target.position.set(0, 0.9, 0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -2.8;
  keyLight.shadow.camera.right = 2.8;
  keyLight.shadow.camera.top = 2.9;
  keyLight.shadow.camera.bottom = -2.1;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 16;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.022;
  keyLight.shadow.radius = 3;
  keyLight.shadow.autoUpdate = false;
  keyLight.shadow.needsUpdate = true;
  scene.add(keyLight);
  scene.add(keyLight.target);
  const rimLight = new THREE.DirectionalLight(0x9ed8ff, 1.05);
  rimLight.position.set(-3.8, 2.5, -3.2);
  scene.add(rimLight);
  const fillLight = new THREE.DirectionalLight(0xffc49a, 0.32);
  fillLight.position.set(-1.6, 1.4, 4.6);
  scene.add(fillLight);

  // ---- 舞台接地：接收阴影的地面 + 柔和接触阴影（均随条目显示/隐藏，舞台持有） ----
  const groundGroup = new THREE.Group();
  groundGroup.name = 'display-stage-ground';
  groundGroup.visible = false;
  scene.add(groundGroup);

  const groundGeometry = new THREE.PlaneGeometry(9, 9);
  const groundMaterial = new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.34, transparent: true, depthWrite: false });
  const groundMesh = new THREE.Mesh(groundGeometry, groundMaterial);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = 0;
  groundMesh.receiveShadow = true;
  groundMesh.renderOrder = 1;
  groundGroup.add(groundMesh);

  const contactTexture = createContactShadowTexture();
  const contactGeometry = new THREE.PlaneGeometry(3.6, 3.6);
  const contactMaterial = new THREE.MeshBasicMaterial({
    map: contactTexture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    color: 0x000000,
  });
  const contactMesh = new THREE.Mesh(contactGeometry, contactMaterial);
  contactMesh.rotation.x = -Math.PI / 2;
  contactMesh.position.set(0, 0.002, 0);
  contactMesh.renderOrder = 0;
  groundGroup.add(contactMesh);

  owned.environmentTarget = environmentTarget;
  owned.groundGeometry = groundGeometry;
  owned.groundMaterial = groundMaterial;
  owned.contactTexture = contactTexture;
  owned.contactGeometry = contactGeometry;
  owned.contactMaterial = contactMaterial;

  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  function resize(width, height, pixelRatio) {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const dpr = Math.max(0.5, Math.min(2, Number.isFinite(pixelRatio) && pixelRatio > 0 ? pixelRatio : 1));
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    return { width: w, height: h, pixelRatio: dpr, aspect };
  }

  function setFraming(targetArray, nextDistance) {
    target.set(targetArray[0], targetArray[1], targetArray[2]);
    distance = nextDistance;
    contactMesh.position.set(target.x, 0.002, target.z);
    // 让主光的目标靠近模型中心，使正交阴影视锥始终覆盖当前条目。
    keyLight.target.position.set(target.x, Math.max(0.3, target.y), target.z);
    keyLight.target.updateMatrixWorld(true);
  }

  /**
   * 按当前 view（yaw/pitch/fov）更新相机位置与朝向。不修改 distance / target。
   * @param {{ yaw: number, pitch: number, fov: number }} view
   */
  function applyCamera(view) {
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    const position = computeCameraPosition(
      [target.x, target.y, target.z],
      distance,
      view.yaw,
      view.pitch,
    );
    camera.position.set(position[0], position[1], position[2]);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
  }

  function attachRoot(root) {
    if (attachedRoot === root) {
      return;
    }
    detachRoot();
    attachedRoot = root;
    scene.add(root);
    groundGroup.visible = true;
    keyLight.shadow.needsUpdate = true;
  }

  function detachRoot() {
    if (attachedRoot) {
      if (attachedRoot.parent) {
        attachedRoot.parent.remove(attachedRoot);
      }
      attachedRoot = null;
    }
    groundGroup.visible = false;
    if (keyLight.shadow.map) {
      keyLight.shadow.map.dispose();
      keyLight.shadow.map = null;
    }
    keyLight.shadow.needsUpdate = false;
  }

  function render() {
    if (disposed) {
      return false;
    }
    renderer.render(scene, camera);
    renderCount += 1;
    return true;
  }

  function getRenderCount() {
    return renderCount;
  }

  function getCameraState() {
    return {
      fov: camera.fov,
      position: [camera.position.x, camera.position.y, camera.position.z],
      target: [target.x, target.y, target.z],
      distance: camera.position.distanceTo(target),
      aspect,
    };
  }

  function getRendererInfo() {
    const info = renderer.info;
    return {
      memory: {
        geometries: info.memory.geometries,
        textures: info.memory.textures,
      },
      render: {
        frame: info.render.frame,
        calls: info.render.calls,
        triangles: info.render.triangles,
        points: info.render.points,
        lines: info.render.lines,
      },
      programs: Array.isArray(info.programs) ? info.programs.length : 0,
    };
  }

  function dispose() {
    if (disposed) {
      return;
    }
    detachRoot();
    for (const resource of Object.values(owned)) {
      try {
        if (resource && typeof resource.dispose === 'function') {
          resource.dispose();
        }
      } catch (error) {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[display] 舞台资源释放失败', error);
        }
      }
    }
    scene.environment = null;
    scene.remove(groundGroup);
    scene.remove(hemiLight);
    scene.remove(keyLight);
    scene.remove(keyLight.target);
    scene.remove(rimLight);
    scene.remove(fillLight);
    renderer.renderLists.dispose();
    renderer.dispose();
    try {
      renderer.forceContextLoss();
    } catch (error) {
      // 上下文已丢失或环境不支持时忽略；dispose 已完成主要释放。
    }
    disposed = true;
  }

  return {
    renderer,
    scene,
    camera,
    keyLight,
    maxAnisotropy,
    resize,
    setFraming,
    applyCamera,
    attachRoot,
    detachRoot,
    render,
    getRenderCount,
    getCameraState,
    getRendererInfo,
    dispose,
    get aspect() {
      return aspect;
    },
    get hasAttachedRoot() {
      return attachedRoot !== null;
    },
    get target() {
      return [target.x, target.y, target.z];
    },
    get distance() {
      return distance;
    },
    get destroyed() {
      return disposed;
    },
  };
}

/**
 * 生成程序化摄影棚环境并做 PMREM 预滤波（原创、无外部贴图）。
 * 用少量自发光面板模拟顶部柔光箱、冷色侧光、暖色轮廓光，使金属与非金属、不同光滑度的差异在反射中可见。
 * @param {THREE.WebGLRenderer} renderer
 * @returns {THREE.WebGLRenderTarget}
 */
function buildStudioEnvironment(renderer) {
  const envScene = new THREE.Scene();
  const parts = [];
  const addPanel = (width, height, position, rotation, rgb) => {
    const geometry = new THREE.PlaneGeometry(width, height);
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    material.color.setRGB(rgb[0], rgb[1], rgb[2]);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    envScene.add(mesh);
    parts.push(geometry, material);
  };
  // 房间外壳：BoxGeometry 内表面，暗中性色。
  const roomGeometry = new THREE.BoxGeometry(24, 16, 24);
  const roomMaterial = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  roomMaterial.color.setRGB(0.028, 0.032, 0.045);
  const room = new THREE.Mesh(roomGeometry, roomMaterial);
  room.position.y = 2;
  envScene.add(room);
  parts.push(roomGeometry, roomMaterial);

  addPanel(9, 5, [0, 7.4, 1.2], [Math.PI / 2, 0, 0], [10, 9.2, 8.2]); // 顶部暖白柔光箱
  addPanel(6, 9, [-9, 1.5, 1.5], [0, Math.PI / 2, 0], [1.1, 2.2, 4.2]); // 左侧冷蓝补光
  addPanel(5, 6, [9, 1.0, 2.0], [0, -Math.PI / 2, 0], [4.2, 1.9, 0.75]); // 右侧琥珀轮廓光
  addPanel(10, 2.2, [0, 2.5, -10], [0, 0, 0], [0.35, 2.2, 2.5]); // 后方青色灯带
  addPanel(8, 2.5, [0, -2.0, 8], [0, Math.PI, 0], [1.4, 1.2, 1.0]); // 前方低位反弹光
  addPanel(12, 4, [0, -3.2, 0], [-Math.PI / 2, 0, 0], [0.055, 0.05, 0.06]); // 暗色地面

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(envScene, 0.035, 0.1, 100);
  pmrem.dispose();
  for (const part of parts) {
    part.dispose();
  }
  envScene.clear();
  return target;
}

/**
 * 生成柔和接触阴影贴图（径向 alpha 衰减，黑色 RGB）。舞台常驻资源。
 * @returns {THREE.DataTexture}
 */
function createContactShadowTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const nx = (x + 0.5) / size * 2 - 1;
      const ny = (y + 0.5) / size * 2 - 1;
      const r = Math.sqrt(nx * nx + ny * ny);
      let t = (1 - r) / 0.82;
      t = Math.max(0, Math.min(1, t));
      const alpha = t * t * (3 - 2 * t);
      const i = (y * size + x) * 4;
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = Math.round(alpha * 150);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.name = 'stage-contact-shadow';
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function round(value, digits = 4) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
