// 条目事务加载器：fetch GLB → 校验材质槽 → 逐张读取四类贴图 → CPU 调色/重打包 → 构建 Three 材质 → 归一化取景。
// 设计依据：docs/design/03-non-electrical-business.md §3.3.2 第 3、4 条；#16 贴图输入语义。
// 事务语义：
// - 在全部资源加载成功前，不把模型挂入场景（由控制器在 commit 时挂入并置 visible=true）。
// - 任何失败或过期（stale token）都会在本函数内释放已经创建/登记的几何体、材质与贴图，不留下半成品 GPU 资源。
// - 四类贴图按材料顺序、baseMap → maskMap → normalMap → emissiveMap 顺序逐个加载（先模型后贴图），
//   顺序加载便于在每次 await 后检查取消令牌，也让 loadTimeline 的顺序确定可核对。
// - 贴图字节由 png.js 逐字节解码为 RGBA；BaseMap 在 sRGB 编码值域做 tint/饱和度/明度调整并保留 Alpha；
//   MaskMap 依据 material-contract.js 的通道位重打包为 Three 的 AO/粗糙度/金属度布局。

import * as THREE from './vendor/three/three.module.js';
import { GLTFLoader } from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { resolveStreamingUrl } from '../shared/index.js';
import { displayError, toErrorInfo } from './errors.js';
import {
  COLOR_WORKING_SPACE,
  MASK_MAP_CHANNELS,
  PACKED_MASK_CHANNELS,
  TEXTURE_KINDS,
  TEXTURE_KIND_INFO,
  THREE_MATERIAL_TYPE,
  describeMaterialChannels,
} from './material-contract.js';
import {
  packMaskMapPixels,
  processBaseColorPixels,
  summarizePackedMask,
  summarizeRgba,
} from './material-functions.js';
import { decodePng } from './png.js';

const STALE_CODE = 'STALE_LOAD';
const REQUIRED_GEOMETRY_ATTRIBUTES = Object.freeze(['position', 'normal', 'uv']);

/**
 * 加载一个展示条目的全部 GPU 资源（不挂场景，事务式）。
 * @param {{
 *   item: object,                             已校验归一化的条目
 *   baseUrl?: string,                         站点基准 URL
 *   signal?: AbortSignal,                     取消信号（切换/关闭/销毁时 abort）
 *   isCurrent: () => boolean,                 令牌检查：当前 attempt 是否仍有效
 *   ledger: object,                           资源台账（resource-ledger.js）
 *   anisotropy?: number,                      贴图各向异性上限
 *   timeline: (entry: object) => void,        追加 loadTimeline（at 由控制器补）
 *   onPhase: (phase: 'textures') => void,     模型完成、开始加载贴图时通知
 *   onMaterials: (materials: object[], loadedMapCount: number) => void,  进度证据
 * }} context
 * @returns {Promise<{
 *   root: THREE.Group,
 *   fit: { center: number[], radius: number },
 *   materialsEvidence: object[],
 *   modelInfo: object,
 *   materialCount: number,
 *   textureCount: number,
 *   loadedMapCount: number,
 *   dispose: () => void,
 * }>}
 */
export async function loadItemAssets(context) {
  const {
    item,
    baseUrl,
    signal,
    isCurrent,
    ledger,
    anisotropy = 1,
    timeline,
    onPhase,
    onMaterials,
  } = context;

  const emitTimeline = (entry) => {
    if (typeof timeline === 'function' && isCurrent()) {
      timeline(entry);
    }
  };
  const assertCurrent = () => {
    if ((signal && signal.aborted) || !isCurrent()) {
      throw staleError();
    }
  };
  const fetchAsset = async (url, label, networkCode, httpCode) => {
    assertCurrent();
    let response;
    try {
      response = await fetch(url, { method: 'GET', cache: 'no-store', signal });
    } catch (error) {
      if ((signal && signal.aborted) || !isCurrent()) {
        throw staleError();
      }
      throw displayError(networkCode, `${label}读取失败（网络错误）`, error);
    }
    if (!response.ok) {
      throw displayError(httpCode, `${label}读取失败（HTTP ${response.status}）`);
    }
    try {
      return await response.arrayBuffer();
    } catch (error) {
      if ((signal && signal.aborted) || !isCurrent()) {
        throw staleError();
      }
      throw displayError(networkCode, `${label}读取中断（网络错误）`, error);
    }
  };

  // ---- 本地事务资源（失败或过期时全部释放） ----
  let parsedRoot = null;
  let holder = null;
  const textures = [];
  const placeholderMaterials = new Set();
  let localDisposed = false;

  const disposeLocal = () => {
    if (localDisposed) {
      return;
    }
    localDisposed = true;
    const rootToClean = holder || parsedRoot;
    if (rootToClean) {
      rootToClean.traverse((object) => {
        if (object && object.isMesh) {
          if (object.geometry) {
            ledger.dispose(object.geometry);
          }
          if (Array.isArray(object.material)) {
            for (const material of object.material) {
              ledger.dispose(material);
            }
          } else if (object.material) {
            ledger.dispose(object.material);
          }
        }
      });
      if (rootToClean.parent) {
        rootToClean.parent.remove(rootToClean);
      }
      if (typeof rootToClean.clear === 'function') {
        rootToClean.clear();
      }
    }
    for (const texture of textures) {
      ledger.dispose(texture);
    }
    textures.length = 0;
    for (const material of placeholderMaterials) {
      ledger.dispose(material);
    }
    placeholderMaterials.clear();
    holder = null;
    parsedRoot = null;
  };

  try {
    // ---- 1. GLB：先模型 ----
    emitTimeline({ type: 'glb-start', path: item.glb });
    const glbUrl = resolveStreamingUrl(item.glb, baseUrl);
    const glbBuffer = await fetchAsset(glbUrl, `GLB（${item.glb}）`, 'MODEL_NETWORK', 'MODEL_HTTP');
    assertCurrent();
    const loader = new GLTFLoader();
    let gltf;
    try {
      gltf = await loader.parseAsync(glbBuffer, '');
    } catch (error) {
      const info = toErrorInfo(error);
      throw displayError('MODEL_PARSE', `GLB 解析失败：${item.glb}（${info.message}）`, error);
    }
    assertCurrent();
    parsedRoot = gltf && gltf.scene ? gltf.scene : null;
    if (!parsedRoot) {
      throw displayError('MODEL_INVALID', `GLB 不含场景：${item.glb}`);
    }

    // ---- 2. 校验网格与材质槽（与数据 materials 一一对应） ----
    const meshes = [];
    parsedRoot.traverse((object) => {
      if (object && object.isMesh) {
        meshes.push(object);
      }
    });
    if (meshes.length === 0) {
      throw displayError('MODEL_INVALID', `GLB 不含网格：${item.glb}`);
    }
    const materialNamesInGlb = [];
    const glbStats = new Map();
    const geometries = new Set();
    const materialByMesh = new Map();
    let totalTriangles = 0;
    for (const mesh of meshes) {
      const meshLabel = mesh.name || '(unnamed mesh)';
      if (Array.isArray(mesh.material)) {
        throw displayError('MODEL_INVALID', `GLB 网格 ${meshLabel} 使用多材质 primitive；请为每个材质拆分独立 primitive`);
      }
      const material = mesh.material;
      if (!material || typeof material.name !== 'string' || material.name.length === 0) {
        throw displayError('MODEL_INVALID', `GLB 网格 ${meshLabel} 的材质缺少非空 name`);
      }
      const geometry = mesh.geometry;
      if (!geometry || !geometry.isBufferGeometry) {
        throw displayError('MODEL_INVALID', `GLB 网格 ${meshLabel} 缺少 BufferGeometry`);
      }
      for (const attribute of REQUIRED_GEOMETRY_ATTRIBUTES) {
        if (!geometry.getAttribute(attribute)) {
          const label = attribute === 'position' ? 'POSITION' : attribute === 'normal' ? 'NORMAL' : 'TEXCOORD_0';
          throw displayError('MODEL_INVALID', `GLB 网格 ${meshLabel} 缺少 ${label} 属性（要求 POSITION / NORMAL / TEXCOORD_0）`);
        }
      }
      if (!geometry.index) {
        throw displayError('MODEL_INVALID', `GLB 网格 ${meshLabel} 缺少 indices（要求索引绘制）`);
      }
      const name = material.name;
      if (!glbStats.has(name)) {
        glbStats.set(name, { meshCount: 0, triangleCount: 0 });
        materialNamesInGlb.push(name);
      }
      const stats = glbStats.get(name);
      stats.meshCount += 1;
      const triangles = Math.floor(geometry.index.count / 3);
      stats.triangleCount += triangles;
      totalTriangles += triangles;
      geometries.add(geometry);
      placeholderMaterials.add(material);
      materialByMesh.set(mesh, name);
    }
    const dataMaterialNames = item.materials.map((material) => material.name);
    const missingInData = materialNamesInGlb.filter((name) => !dataMaterialNames.includes(name));
    const missingInGlb = dataMaterialNames.filter((name) => !materialNamesInGlb.includes(name));
    if (missingInData.length > 0 || missingInGlb.length > 0) {
      const details = [];
      if (missingInData.length > 0) {
        details.push(`GLB 多出 [${missingInData.join(', ')}]`);
      }
      if (missingInGlb.length > 0) {
        details.push(`GLB 缺少 [${missingInGlb.join(', ')}]`);
      }
      throw displayError(
        'MATERIAL_MISMATCH',
        `GLB 材质与展示条目 materials 未一一对应（需 name 完全一致）：${details.join('；')}`,
      );
    }
    for (const geometry of geometries) {
      ledger.track('geometries', geometry);
    }
    emitTimeline({
      type: 'glb-loaded',
      path: item.glb,
      bytes: glbBuffer.byteLength,
      materialCount: dataMaterialNames.length,
      meshCount: meshes.length,
      geometryCount: geometries.size,
      triangleCount: totalTriangles,
    });

    // GLTFLoader 生成的占位材质只用于读取 name；材质属性全部来自数据文件。
    // 注意：占位材质尚未登记进台账，ledger.dispose 只做安全释放、不影响计数。
    for (const placeholder of Array.from(placeholderMaterials)) {
      placeholder.dispose();
    }
    placeholderMaterials.clear();

    // ---- 3. 进度证据骨架（在贴图加载前就可读到期望的四类贴图与参数语义） ----
    const channels = describeMaterialChannels();
    const evidenceByName = new Map();
    const evidenceList = [];
    for (const materialData of item.materials) {
      const evidence = createMaterialEvidence(materialData, glbStats.get(materialData.name), channels);
      evidenceByName.set(materialData.name, evidence);
      evidenceList.push(evidence);
    }
    let loadedMapCount = 0;
    const publishMaterials = () => {
      if (!isCurrent()) {
        return;
      }
      if (typeof onMaterials === 'function') {
        onMaterials(cloneJson(evidenceList), loadedMapCount);
      }
    };

    // ---- 4. 先模型完成后加载贴图 ----
    onPhase('textures');
    publishMaterials();

    const texturesByMaterial = new Map();
    for (const materialData of item.materials) {
      texturesByMaterial.set(materialData.name, {});
    }
    const textureInfo = { anisotropy: Math.max(1, Math.min(16, Number.isFinite(anisotropy) ? anisotropy : 1)) };

    for (const materialData of item.materials) {
      const evidence = evidenceByName.get(materialData.name);
      const textureSet = texturesByMaterial.get(materialData.name);
      for (const kind of TEXTURE_KINDS) {
        assertCurrent();
        const mapPath = materialData.maps[kind];
        const kindLabel = TEXTURE_KIND_INFO[kind].label;
        const url = resolveStreamingUrl(mapPath, baseUrl);
        const label = `${kindLabel} 贴图（${materialData.name}.${kind}，${mapPath}）`;
        const buffer = await fetchAsset(url, label, 'TEXTURE_NETWORK', 'TEXTURE_HTTP');
        assertCurrent();
        let decoded;
        try {
          decoded = await decodePng(new Uint8Array(buffer));
        } catch (error) {
          const info = toErrorInfo(error);
          throw displayError('TEXTURE_PARSE', `贴图解码失败：${materialData.name}.${kind} → ${mapPath}（${info.message}）`, error);
        }
        assertCurrent();
        if (kind === 'maskMap' && !decoded.hasAlpha) {
          throw displayError(
            'TEXTURE_INVALID',
            `MaskMap 必须是带 Alpha 通道的 RGBA PNG（A=光滑度）：${materialData.name}.maskMap → ${mapPath}`,
          );
        }

        // 逐类处理像素：四类贴图全部进入最终材质，不只是“已请求”。
        let uploadBytes;
        let stats;
        if (kind === 'baseMap') {
          const params = materialData.params;
          const inputStats = summarizeRgba(decoded.rgba);
          const processed = processBaseColorPixels(decoded.rgba, params);
          const outputStats = summarizeRgba(processed);
          const alphaUsed = inputStats.a[0] < 1;
          uploadBytes = toUint8Array(processed);
          stats = {
            input: inputStats,
            output: outputStats,
            alpha: {
              source: 'baseMap.a',
              min: inputStats.a[0],
              max: inputStats.a[1],
              used: alphaUsed,
              preserved: true,
            },
            processing: 'tint blend → hsvAdjust（sRGB 编码值域）；Alpha 字节原样保留',
          };
          evidence.effective.alpha = {
            source: 'baseMap.a',
            min: inputStats.a[0],
            max: inputStats.a[1],
            used: alphaUsed,
            transparent: alphaUsed,
            depthWrite: true,
          };
          evidence.effective.materialOptions.transparent = alphaUsed;
          evidence.maps.baseMap.stats = stats;
        } else if (kind === 'maskMap') {
          const params = materialData.params;
          const sourceStats = summarizeRgba(decoded.rgba);
          const packed = packMaskMapPixels(decoded.rgba, params);
          uploadBytes = toUint8Array(packed);
          const semantic = summarizePackedMask(packed);
          stats = {
            source: sourceStats,
            semantic,
            packed: {
              r: semantic.ao,
              g: semantic.roughness,
              b: semantic.metalness,
              a: [1, 1, 1],
            },
            remap: {
              metalness: { ...params.metalness },
              smoothness: { ...params.smoothness },
              ao: { ...params.ao },
            },
          };
          evidence.maps.maskMap.stats = stats;
        } else if (kind === 'normalMap') {
          uploadBytes = decoded.rgba;
          stats = {
            source: summarizeRgba(decoded.rgba),
            normalStrength: materialData.params.normalStrength,
            normalScale: [materialData.params.normalStrength, materialData.params.normalStrength],
          };
          evidence.maps.normalMap.stats = stats;
        } else {
          uploadBytes = decoded.rgba;
          stats = {
            source: summarizeRgba(decoded.rgba),
            formula: 'emissive.color × emissiveMap.rgb × emissive.intensity',
          };
          evidence.maps.emissiveMap.stats = stats;
        }

        const info = TEXTURE_KIND_INFO[kind];
        const texture = createDataTexture({
          bytes: uploadBytes,
          width: decoded.width,
          height: decoded.height,
          colorSpace: info.colorSpace,
          name: `${materialData.name}:${kind}`,
          anisotropy: textureInfo.anisotropy,
        });
        ledger.track('textures', texture);
        textures.push(texture);
        textureSet[kind] = texture;
        Object.assign(evidence.maps[kind], {
          loaded: true,
          width: decoded.width,
          height: decoded.height,
          bytes: buffer.byteLength,
          decodedFormat: decoded.hasAlpha ? 'RGBA8' : 'RGB8→RGBA8',
          threeTexture: {
            type: 'DataTexture',
            format: 'RGBAFormat',
            typeName: 'UnsignedByteType',
            colorSpace: info.colorSpace === 'srgb' ? 'SRGBColorSpace' : 'NoColorSpace',
            flipY: false,
            wrap: 'RepeatWrapping',
            minFilter: 'LinearMipmapLinearFilter',
            magFilter: 'LinearFilter',
            generateMipmaps: true,
            anisotropy: textureInfo.anisotropy,
            uvChannel: 0,
          },
          stats,
        });
        evidence.loadedMapCount += 1;
        loadedMapCount += 1;
        publishMaterials();
        emitTimeline({
          type: 'texture-loaded',
          material: materialData.name,
          kind,
          path: mapPath,
          width: decoded.width,
          height: decoded.height,
          bytes: buffer.byteLength,
        });
      }
    }
    assertCurrent();

    // ---- 5. 构建 Three 标准材质（四类贴图全部挂接，MaskMap 重打包贴图一个对象挂三个槽） ----
    const builtMaterials = new Map();
    for (const materialData of item.materials) {
      const params = materialData.params;
      const textureSet = texturesByMaterial.get(materialData.name);
      const evidence = evidenceByName.get(materialData.name);
      const material = new THREE.MeshStandardMaterial();
      material.name = materialData.name;
      material.color.setRGB(1, 1, 1);
      material.map = textureSet.baseMap;
      material.normalMap = textureSet.normalMap;
      material.normalScale.set(params.normalStrength, params.normalStrength);
      material.metalnessMap = textureSet.maskMap;
      material.roughnessMap = textureSet.maskMap;
      material.aoMap = textureSet.maskMap;
      // 三个槽共用同一张打包 ORM；贴图 channel=0 让它采样 TEXCOORD_0（与 aoMapUv 的 getChannel 约定一致）。
      textureSet.maskMap.channel = 0;
      textureSet.baseMap.channel = 0;
      textureSet.normalMap.channel = 0;
      textureSet.emissiveMap.channel = 0;
      // 标量因子固定为 1：金属度/粗糙度/AO 的最终值完全由通道 remap 结果决定。
      material.metalness = 1;
      material.roughness = 1;
      material.aoMapIntensity = 1;
      material.emissiveMap = textureSet.emissiveMap;
      material.emissive.setRGB(
        params.emissive.color[0],
        params.emissive.color[1],
        params.emissive.color[2],
        THREE.SRGBColorSpace,
      );
      material.emissiveIntensity = params.emissive.intensity;
      const alphaUsed = evidence.effective.alpha.used;
      material.transparent = alphaUsed;
      material.opacity = 1;
      material.alphaTest = 0;
      material.depthWrite = true;
      material.side = THREE.FrontSide;
      material.needsUpdate = true;
      ledger.track('materials', material);
      builtMaterials.set(materialData.name, material);

      evidence.effective.materialOptions = {
        type: THREE_MATERIAL_TYPE,
        metalnessScalar: material.metalness,
        roughnessScalar: material.roughness,
        aoMapIntensity: material.aoMapIntensity,
        normalScale: [material.normalScale.x, material.normalScale.y],
        emissiveIntensity: material.emissiveIntensity,
        transparent: material.transparent,
        opacity: material.opacity,
        depthWrite: material.depthWrite,
        side: 'FrontSide',
      };
      evidence.effective.emissive.colorLinear = [
        round4(material.emissive.r),
        round4(material.emissive.g),
        round4(material.emissive.b),
      ];
    }
    for (const [mesh, materialName] of materialByMesh) {
      mesh.material = builtMaterials.get(materialName);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }

    // ---- 6. 归一化取景：包围球中心居中、半径缩放到 1、底部贴地 y=0 ----
    parsedRoot.updateMatrixWorld(true);
    const sourceBounds = new THREE.Box3().setFromObject(parsedRoot);
    if (sourceBounds.isEmpty()) {
      throw displayError('MODEL_INVALID', `GLB 不含有效包围盒：${item.glb}`);
    }
    const sourceSphere = sourceBounds.getBoundingSphere(new THREE.Sphere());
    if (!Number.isFinite(sourceSphere.radius) || sourceSphere.radius <= 1e-6) {
      throw displayError('MODEL_INVALID', `GLB 包围球半径非法：${item.glb}`);
    }
    holder = new THREE.Group();
    holder.name = 'display-model-root';
    holder.add(parsedRoot);
    const normalizeScale = 1 / sourceSphere.radius;
    holder.scale.setScalar(normalizeScale);
    holder.position.set(
      -sourceSphere.center.x * normalizeScale,
      -sourceSphere.center.y * normalizeScale,
      -sourceSphere.center.z * normalizeScale,
    );
    holder.updateMatrixWorld(true);
    const centeredBounds = new THREE.Box3().setFromObject(holder);
    holder.position.y -= centeredBounds.min.y;
    holder.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(holder);
    const fitSphere = bounds.getBoundingSphere(new THREE.Sphere());
    if (!Number.isFinite(fitSphere.radius) || fitSphere.radius <= 1e-6) {
      throw displayError('MODEL_INVALID', `GLB 归一化后的包围球半径非法：${item.glb}`);
    }
    assertCurrent();

    const modelInfo = {
      glbPath: item.glb,
      glbBytes: glbBuffer.byteLength,
      materialCount: dataMaterialNames.length,
      glbMaterialNames: materialNamesInGlb,
      meshCount: meshes.length,
      geometryCount: geometries.size,
      triangleCount: totalTriangles,
      textureCount: textures.length,
      loadedMapCount,
      normalizeScale: round6(normalizeScale),
      fit: {
        center: [round6(fitSphere.center.x), round6(fitSphere.center.y), round6(fitSphere.center.z)],
        radius: round6(fitSphere.radius),
      },
      bounds: {
        min: [round6(bounds.min.x), round6(bounds.min.y), round6(bounds.min.z)],
        max: [round6(bounds.max.x), round6(bounds.max.y), round6(bounds.max.z)],
      },
    };

    onMaterials(cloneJson(evidenceList), loadedMapCount);

    return {
      root: holder,
      fit: { center: [fitSphere.center.x, fitSphere.center.y, fitSphere.center.z], radius: fitSphere.radius },
      materialsEvidence: cloneJson(evidenceList),
      modelInfo,
      materialCount: builtMaterials.size,
      textureCount: textures.length,
      loadedMapCount,
      dispose: disposeLocal,
    };
  } catch (error) {
    disposeLocal();
    throw error;
  }
}

/**
 * 创建一个 sRGB 或线性的 RGBA DataTexture（不翻转行序，对齐 glTF 的左上原点 UV 约定）。
 * @param {{ bytes: Uint8Array, width: number, height: number, colorSpace: 'srgb'|'linear', name: string, anisotropy: number }} options
 * @returns {THREE.DataTexture}
 */
function createDataTexture({ bytes, width, height, colorSpace, name, anisotropy }) {
  const texture = new THREE.DataTexture(bytes, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.name = name;
  texture.flipY = false;
  texture.colorSpace = colorSpace === 'srgb' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.channel = 0;
  texture.needsUpdate = true;
  return texture;
}

/**
 * 由条目材质参数构造进度证据骨架（该材质四类贴图均尚未加载）。
 * @param {object} materialData 已归一化的 materials[] 元素
 * @param {{ meshCount: number, triangleCount: number }} glbStats
 * @param {object} channels describeMaterialChannels() 的结果
 * @returns {object}
 */
function createMaterialEvidence(materialData, glbStats, channels) {
  const params = materialData.params;
  const mask = MASK_MAP_CHANNELS;
  const packed = PACKED_MASK_CHANNELS;
  const maps = {};
  for (const kind of TEXTURE_KINDS) {
    maps[kind] = {
      path: materialData.maps[kind],
      role: TEXTURE_KIND_INFO[kind].label,
      colorSpace: TEXTURE_KIND_INFO[kind].colorSpace,
      loaded: false,
    };
  }
  return {
    name: materialData.name,
    meshCount: glbStats ? glbStats.meshCount : 0,
    triangleCount: glbStats ? glbStats.triangleCount : 0,
    loadedMapCount: 0,
    maps,
    channels: cloneJson(channels),
    effective: {
      materialType: THREE_MATERIAL_TYPE,
      colorWorkingSpace: COLOR_WORKING_SPACE,
      normalStrength: params.normalStrength,
      normalScale: [params.normalStrength, params.normalStrength],
      metalness: {
        min: params.metalness.min,
        max: params.metalness.max,
        sourceChannel: mask.metalness.indexName,
        sourceChannelIndex: mask.metalness.channel,
        packedChannel: packed.metalness.indexName,
        threeMap: packed.metalness.threeMap,
        formula: `remap(${mask.metalness.indexName}, metalness.min, metalness.max) → ${packed.metalness.indexName}`,
        scalarFactor: 1,
      },
      smoothness: {
        min: params.smoothness.min,
        max: params.smoothness.max,
        sourceChannel: mask.smoothness.indexName,
        sourceChannelIndex: mask.smoothness.channel,
        packedChannel: packed.roughness.indexName,
        threeMap: packed.roughness.threeMap,
        formula: `smoothness' = remap(${mask.smoothness.indexName}, smoothness.min, smoothness.max)；roughness = 1 - smoothness' → ${packed.roughness.indexName}`,
        scalarFactor: 1,
      },
      ao: {
        min: params.ao.min,
        max: params.ao.max,
        sourceChannel: mask.ao.indexName,
        sourceChannelIndex: mask.ao.channel,
        packedChannel: packed.ao.indexName,
        threeMap: packed.ao.threeMap,
        formula: `remap(${mask.ao.indexName}, ao.min, ao.max) → ${packed.ao.indexName}（uv0）`,
        aoMapIntensity: 1,
        uvChannel: 0,
      },
      tint: {
        color: [...params.tint.color],
        blend: params.tint.blend,
        space: COLOR_WORKING_SPACE,
        formula: 'rgb = rgb*(1-blend) + tint.color*blend（sRGB 编码值域）',
      },
      saturation: params.saturation,
      brightness: params.brightness,
      emissive: {
        color: [...params.emissive.color],
        intensity: params.emissive.intensity,
        colorLinear: null,
        formula: 'emissive.color（sRGB→线性）× emissiveMap.rgb（sRGB 解码）× emissive.intensity',
      },
      alpha: {
        source: 'baseMap.a',
        min: null,
        max: null,
        used: false,
        transparent: false,
        depthWrite: true,
      },
      materialOptions: {
        type: THREE_MATERIAL_TYPE,
        metalnessScalar: 1,
        roughnessScalar: 1,
        aoMapIntensity: 1,
        normalScale: [params.normalStrength, params.normalStrength],
        emissiveIntensity: params.emissive.intensity,
        transparent: false,
        opacity: 1,
        depthWrite: true,
        side: 'FrontSide',
      },
    },
  };
}

function staleError() {
  const error = new Error('展示条目加载已被新的请求替代或取消');
  error.name = 'DisplayLoadStale';
  error.code = STALE_CODE;
  return error;
}

/**
 * 判断异常是否为“过期加载”（应被控制器静默丢弃）。
 * @param {unknown} error
 * @returns {boolean}
 */
export function isStaleLoadError(error) {
  return Boolean(error && typeof error === 'object' && error.code === STALE_CODE);
}

function toUint8Array(value) {
  if (value instanceof Uint8Array && !(value instanceof Uint8ClampedArray)) {
    return value;
  }
  return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function round4(value) {
  return Math.round(value * 10000) / 10000;
}

function round6(value) {
  return Math.round(value * 1000000) / 1000000;
}
