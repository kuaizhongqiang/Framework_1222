// 展示材质契约的唯一定义处：贴图角色、HDRP 打包通道位、Three 侧打包布局、颜色空间与参数名。
// 设计依据：docs/design/03-non-electrical-business.md §3.3.2 第 4 条、§6.2 U5；#16 通用贴图输入语义。
// 阶段 8 定稿前按 HDRP 打包约定作为实现默认；定稿后由阶段 8 与本文件同批更新。
// 规则：材质组装（item-loader.js）、像素处理（material-functions.js）、校验（item-schema.js）
// 与快照证据（index.js）都从这里读取通道位和参数名，不在其它模块散落魔法数字或平行契约。

/** 四类必需贴图的角色名（顺序即加载顺序，也是快照与接口中使用的键名）。 */
export const TEXTURE_KINDS = Object.freeze(['baseMap', 'maskMap', 'normalMap', 'emissiveMap']);

/**
 * 每类贴图的语义元数据。
 * colorSpace 使用与 Three.js Texture.colorSpace 对齐的标签：'srgb' | 'linear'。
 */
export const TEXTURE_KIND_INFO = Object.freeze({
  baseMap: Object.freeze({
    label: 'BaseMap',
    colorSpace: 'srgb',
    format: 'PNG 8-bit RGB/RGBA',
    sourceSemantics: 'R/G/B 为基础色（sRGB 编码值域）；A 为 BaseMap.a。',
    processing: 'CPU 逐像素：tint blend → saturation/brightness（RGB→HSV→RGB）；Alpha 原样保留。',
    threeRole: 'MeshStandardMaterial.map（处理后 sRGB RGBA 贴图）',
  }),
  maskMap: Object.freeze({
    label: 'MaskMap',
    colorSpace: 'linear',
    format: 'PNG 8-bit RGBA（必须带 Alpha 通道）',
    sourceSemantics: 'R=金属度，G=环境光遮蔽（AO），B=细节遮罩（本阶段不使用），A=光滑度。',
    processing: 'CPU 按各自 [min,max] remap 后重打包为 Three 期望的 AO/粗糙度/金属度布局；粗糙度 = 1 - smoothness。',
    threeRole: '同一张打包贴图同时赋给 aoMap / roughnessMap / metalnessMap',
  }),
  normalMap: Object.freeze({
    label: 'NormalMap',
    colorSpace: 'linear',
    format: 'PNG 8-bit RGB/RGBA',
    sourceSemantics: '切线空间法线（OpenGL/glTF 约定：+Y 向上），不做 sRGB 解码。',
    processing: '按原样上传；法线强度只作用于 normalScale（normalStrength）。',
    threeRole: 'MeshStandardMaterial.normalMap + normalScale',
  }),
  emissiveMap: Object.freeze({
    label: 'EmissiveMap',
    colorSpace: 'srgb',
    format: 'PNG 8-bit RGB/RGBA',
    sourceSemantics: '自发光贴图（sRGB 编码值域）。',
    processing: '按原样上传为 sRGB；最终自发光 = emissive.color × 贴图 × emissive.intensity。',
    threeRole: 'MeshStandardMaterial.emissiveMap + emissive + emissiveIntensity',
  }),
});

/**
 * HDRP MaskMap 源通道位（RGBA 字节索引）。
 * 语义名与数据参数名一致（metalness / ao / smoothness）；detail 为保留位，本阶段不使用。
 */
export const MASK_MAP_CHANNELS = Object.freeze({
  metalness: Object.freeze({ channel: 0, indexName: 'R', paramKey: 'metalness', used: true, semantic: '金属度' }),
  ao: Object.freeze({ channel: 1, indexName: 'G', paramKey: 'ao', used: true, semantic: '环境光遮蔽（AO）' }),
  detail: Object.freeze({ channel: 2, indexName: 'B', paramKey: null, used: false, semantic: '细节遮罩（本阶段不使用）' }),
  smoothness: Object.freeze({ channel: 3, indexName: 'A', paramKey: 'smoothness', used: true, semantic: '光滑度' }),
});

/**
 * Three.js 侧打包布局（CPU 重打包后的 RGBA 字节索引）。
 * Three r188 的着色器通道读取约定：aoMap 读 R、roughnessMap 读 G、metalnessMap 读 B；
 * 已对照 vendor/three/three.core.js / three.module.js 的 aomap_fragment、roughnessmap_fragment、
 * metalnessmap_fragment 与 WebGLPrograms 的 aoMapUv 通道选择核实。
 */
export const PACKED_MASK_CHANNELS = Object.freeze({
  ao: Object.freeze({
    channel: 0,
    indexName: 'R',
    threeMap: 'aoMap',
    threeShaderChannel: 'r',
    sourceKey: 'ao',
    transform: 'clamp(remap(AO, ao.min, ao.max), 0, 1)',
  }),
  roughness: Object.freeze({
    channel: 1,
    indexName: 'G',
    threeMap: 'roughnessMap',
    threeShaderChannel: 'g',
    sourceKey: 'smoothness',
    transform: '1 - clamp(remap(smoothness, smoothness.min, smoothness.max), 0, 1)',
  }),
  metalness: Object.freeze({
    channel: 2,
    indexName: 'B',
    threeMap: 'metalnessMap',
    threeShaderChannel: 'b',
    sourceKey: 'metalness',
    transform: 'clamp(remap(metalness, metalness.min, metalness.max), 0, 1)',
  }),
  unused: Object.freeze({
    channel: 3,
    indexName: 'A',
    threeMap: null,
    threeShaderChannel: null,
    sourceKey: null,
    transform: 'constant 1.0（不采样）',
  }),
});

/** 材质参数名（与 display-items.json 的 materials[].params 键名一致）。 */
export const MATERIAL_PARAM_KEYS = Object.freeze([
  'normalStrength',
  'metalness',
  'smoothness',
  'ao',
  'tint',
  'saturation',
  'brightness',
  'emissive',
]);

/** 需要通过 MaskMap 通道 remap 的参数名（顺序与校验、快照一致）。 */
export const MASK_REMAP_PARAM_KEYS = Object.freeze(['metalness', 'smoothness', 'ao']);

/** 颜色运算所在的值域：sRGB 编码值 [0,1]（与 8-bit 贴图字节 / 255 对应）。 */
export const COLOR_WORKING_SPACE = 'srgb-encoded';

/** 材质采用 Three.js 标准 PBR 材质（不复制阶段 8 Shader，也不使用自定义 GLSL）。 */
export const THREE_MATERIAL_TYPE = 'MeshStandardMaterial';

/**
 * 生成快照 materials[].channels 的纯对象（每次调用返回新对象，调用方可安全序列化）。
 * 说明各贴图角色、源通道、Three 打包通道与参数语义，供 R3 证据读取。
 * @returns {object}
 */
export function describeMaterialChannels() {
  const sourceChannels = {};
  for (const key of Object.keys(MASK_MAP_CHANNELS)) {
    const entry = MASK_MAP_CHANNELS[key];
    sourceChannels[key] = {
      channel: entry.channel,
      byteIndex: entry.indexName,
      used: entry.used,
      semantic: entry.semantic,
    };
  }
  const packedForThree = {};
  for (const key of Object.keys(PACKED_MASK_CHANNELS)) {
    const entry = PACKED_MASK_CHANNELS[key];
    if (!entry.threeMap) {
      continue;
    }
    packedForThree[key] = {
      channel: entry.channel,
      byteIndex: entry.indexName,
      threeMap: entry.threeMap,
      threeShaderChannel: entry.threeShaderChannel,
      sourceKey: entry.sourceKey,
      transform: entry.transform,
    };
  }
  return {
    convention: 'HDRP 打包约定（阶段 3 实现默认；阶段 8 定稿前的单一来源）',
    colorWorkingSpace: COLOR_WORKING_SPACE,
    baseMap: {
      colorSpace: TEXTURE_KIND_INFO.baseMap.colorSpace,
      rgb: '基础色',
      alpha: 'BaseMap.a：原样保留到处理后贴图；任一像素 alpha<1 时开启 transparent 混合，否则保持不透明',
      order: '先 tint blend（rgb = rgb*(1-blend) + tint.color*blend），再 hsvAdjust（RGB→HSV：S*=saturation、V*=brightness 并截断到 [0,1] →RGB）',
    },
    maskMap: {
      sourceChannels,
      remap: 'remap(v,min,max) = clamp((v-min)/(max-min), 0, 1)；min===max 时结果为 0',
      packedForThree,
      packedTextureUsage: '同一张线性 RGBA 贴图同时作为 aoMap、roughnessMap、metalnessMap；三个材质标量因子固定为 1，由通道值完全决定',
    },
    normalMap: {
      colorSpace: TEXTURE_KIND_INFO.normalMap.colorSpace,
      space: 'tangent',
      normalScale: 'normalScale = [normalStrength, normalStrength]',
    },
    emissiveMap: {
      colorSpace: TEXTURE_KIND_INFO.emissiveMap.colorSpace,
      formula: '自发光 = emissive.color（sRGB→线性）× emissiveMap.rgb（sRGB 解码）× emissive.intensity',
    },
  };
}
