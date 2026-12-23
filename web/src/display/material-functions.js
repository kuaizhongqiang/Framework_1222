// 展示模块的纯函数材质语义：CPU 调色、通道 remap 与重打包、像素统计。
// 设计依据：docs/design/03-non-electrical-business.md §3.3.2 第 4 条；#16 通用贴图输入语义。
// 语义（与 README 一致）：
// - 基础色：输入/输出均为 sRGB 编码值域 [0,1]；先按 tint.blend 在 sRGB 编码值域混合 tint.color，
//   再转 HSV：S' = clamp(S*saturation, 0, 1)、V' = clamp(V*brightness, 0, 1)，H 不变，再转回 RGB。
//   Alpha 通道不参与调色，原样保留。
// - MaskMap：R=金属度、G=AO、B=细节（不用）、A=光滑度；各通道按各自 [min,max] 线性 remap 后重打包：
//   输出 R=remapped AO、G=1-remapped smoothness（粗糙度）、B=remapped metalness、A=255。
// 本文件只做数学，不依赖 DOM 或 Three.js，可在 Node 与浏览器中直接单测。

import {
  MASK_MAP_CHANNELS,
  PACKED_MASK_CHANNELS,
  TEXTURE_KIND_INFO,
} from './material-contract.js';

/**
 * 把数值截断到 [0,1]。
 * @param {number} value
 * @returns {number}
 */
export function clamp01(value) {
  if (!(value > 0)) {
    return 0;
  }
  return value > 1 ? 1 : value;
}

/**
 * 把数值截断到 [min,max]。
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

/**
 * 单通道 min/max remap：remap(v,min,max) = clamp((v-min)/(max-min), 0, 1)。
 * 边界：v<=min 得 0，v>=max 得 1；min===max（或 max<min）时约定结果为 0。
 * @param {number} value 源值，约定在 [0,1]
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function remapChannel(value, min, max) {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) {
    return 0;
  }
  if (!(max > min)) {
    return 0;
  }
  return clamp01((value - min) / (max - min));
}

/**
 * RGB（[0,1] 编码值）→ HSV。H∈[0,1)（对应 0°–360°），S∈[0,1]，V∈[0,1]。
 * 非彩色（max===min）时 H=0、S=0。
 * @param {[number, number, number]} rgb
 * @returns {{ h: number, s: number, v: number }}
 */
export function rgbToHsv(rgb) {
  const r = clamp01(rgb[0]);
  const g = clamp01(rgb[1]);
  const b = clamp01(rgb[2]);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta > 0) {
    if (max === r) {
      h = ((g - b) / delta) % 6;
    } else if (max === g) {
      h = (b - r) / delta + 2;
    } else {
      h = (r - g) / delta + 4;
    }
    h /= 6;
    if (h < 0) {
      h += 1;
    }
  }
  return { h, s: max === 0 ? 0 : delta / max, v: max };
}

/**
 * HSV → RGB（[0,1] 编码值）。H 按 [0,1) 循环，S/V 截断到 [0,1]。
 * @param {{ h: number, s: number, v: number }} hsv
 * @returns {[number, number, number]}
 */
export function hsvToRgb(hsv) {
  let h = Number.isFinite(hsv.h) ? hsv.h % 1 : 0;
  if (h < 0) {
    h += 1;
  }
  const s = clamp01(Number.isFinite(hsv.s) ? hsv.s : 0);
  const v = clamp01(Number.isFinite(hsv.v) ? hsv.v : 0);
  const i = Math.floor(h * 6) % 6;
  const f = h * 6 - Math.floor(h * 6);
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i) {
    case 0:
      return [v, t, p];
    case 1:
      return [q, v, p];
    case 2:
      return [p, v, t];
    case 3:
      return [p, q, v];
    case 4:
      return [t, p, v];
    default:
      return [v, p, q];
  }
}

/**
 * HSV 调整（RGB→HSV→RGB）：S' = clamp(S*saturation,0,1)，V' = clamp(V*brightness,0,1)，H 不变。
 * 因此 saturation=0 得到灰度（V 为原 max），brightness=1、saturation=1 时结果与原 RGB 在浮点误差内一致；
 * 注意亮度/饱和度是乘性并截断：对非彩色像素（S=0）提高 saturation 不产生颜色，brightness>1 可能把 V 截断到 1。
 * @param {[number, number, number]} rgb 输入 sRGB 编码值 [0,1]
 * @param {number} [saturation=1] 饱和度乘数，>=0
 * @param {number} [brightness=1] 明度乘数，>=0
 * @returns {[number, number, number]} 调整后的 sRGB 编码值 [0,1]
 */
export function hsvAdjust(rgb, saturation = 1, brightness = 1) {
  const source = rgbToHsv(rgb);
  const s = Number.isFinite(saturation) ? saturation : 1;
  const v = Number.isFinite(brightness) ? brightness : 1;
  return hsvToRgb({ h: source.h, s: clamp01(source.s * s), v: clamp01(source.v * v) });
}

/**
 * 基础色调色（纯函数，单像素）：先 tint blend，再饱和度/明度调整。
 * 两步都在 sRGB 编码值域进行；返回 [0,1] 编码值。
 * @param {[number, number, number]} rgb 输入 sRGB 编码值 [0,1]
 * @param {{ tint: { color: [number, number, number], blend: number }, saturation: number, brightness: number }} params
 * @returns {[number, number, number]}
 */
export function tuneBaseColorColor(rgb, params) {
  const blend = clamp01(params.tint.blend);
  const tinted = [
    rgb[0] * (1 - blend) + params.tint.color[0] * blend,
    rgb[1] * (1 - blend) + params.tint.color[1] * blend,
    rgb[2] * (1 - blend) + params.tint.color[2] * blend,
  ];
  return hsvAdjust(tinted, params.saturation, params.brightness);
}

/**
 * 对 BaseMap 的 RGBA 8-bit 像素逐像素调色，返回新的 RGBA 数组（不修改入参）。
 * Alpha 字节原样复制，确保 BaseMap.a 语义保留到处理后贴图。
 * @param {ArrayLike<number>} rgba 长度为 width*height*4 的 RGBA 8-bit 字节
 * @param {{ tint: { color: [number, number, number], blend: number }, saturation: number, brightness: number }} params
 * @returns {Uint8ClampedArray}
 */
export function processBaseColorPixels(rgba, params) {
  const length = Math.floor(rgba.length / 4) * 4;
  const out = new Uint8ClampedArray(length);
  for (let i = 0; i < length; i += 4) {
    const adjusted = tuneBaseColorColor(
      [rgba[i] / 255, rgba[i + 1] / 255, rgba[i + 2] / 255],
      params,
    );
    out[i] = Math.round(adjusted[0] * 255);
    out[i + 1] = Math.round(adjusted[1] * 255);
    out[i + 2] = Math.round(adjusted[2] * 255);
    out[i + 3] = rgba[i + 3];
  }
  return out;
}

/**
 * 把 HDRP MaskMap（R=金属度、G=AO、B=细节、A=光滑度）重打包为 Three.js 使用的布局：
 * 输出 R=AO'（remap）、G=roughness=1-smoothness'（1-remap）、B=metalness'（remap）、A=255。
 * 入参不被修改；输入通道位与输出通道位均取自 material-contract.js。
 * @param {ArrayLike<number>} rgba RGBA 8-bit 字节，长度 width*height*4
 * @param {{ metalness: { min: number, max: number }, smoothness: { min: number, max: number }, ao: { min: number, max: number } }} params
 * @returns {Uint8ClampedArray}
 */
export function packMaskMapPixels(rgba, params) {
  const length = Math.floor(rgba.length / 4) * 4;
  const out = new Uint8ClampedArray(length);
  const inMetal = MASK_MAP_CHANNELS.metalness.channel;
  const inAo = MASK_MAP_CHANNELS.ao.channel;
  const inSmooth = MASK_MAP_CHANNELS.smoothness.channel;
  const outAo = PACKED_MASK_CHANNELS.ao.channel;
  const outRough = PACKED_MASK_CHANNELS.roughness.channel;
  const outMetal = PACKED_MASK_CHANNELS.metalness.channel;
  const outUnused = PACKED_MASK_CHANNELS.unused.channel;
  for (let i = 0; i < length; i += 4) {
    const metal = remapChannel(rgba[i + inMetal] / 255, params.metalness.min, params.metalness.max);
    const ao = remapChannel(rgba[i + inAo] / 255, params.ao.min, params.ao.max);
    const smooth = remapChannel(rgba[i + inSmooth] / 255, params.smoothness.min, params.smoothness.max);
    out[i + outAo] = Math.round(ao * 255);
    out[i + outRough] = Math.round((1 - smooth) * 255);
    out[i + outMetal] = Math.round(metal * 255);
    out[i + outUnused] = 255;
  }
  return out;
}

/**
 * 统计 RGBA 8-bit 数据的通道与亮度分布（归一化到 [0,1]，保留 4 位小数）。
 * 亮度采用 sRGB 编码值域的 Rec.709 加权 luma（仅作调色前后对比，不参与材质计算）。
 * @param {ArrayLike<number>} rgba
 * @returns {{ r: number[], g: number[], b: number[], a: number[], luminance: number[] }} 每项为 [min, max, mean]
 */
export function summarizeRgba(rgba) {
  const length = Math.floor(rgba.length / 4) * 4;
  const stats = {
    r: [255, 0, 0],
    g: [255, 0, 0],
    b: [255, 0, 0],
    a: [255, 0, 0],
    luminance: [1, 0, 0],
  };
  const count = length / 4;
  for (let i = 0; i < length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const a = rgba[i + 3];
    updateMinMax(stats.r, r);
    updateMinMax(stats.g, g);
    updateMinMax(stats.b, b);
    updateMinMax(stats.a, a);
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    updateMinMax(stats.luminance, luma);
  }
  if (count === 0) {
    return { r: [0, 0, 0], g: [0, 0, 0], b: [0, 0, 0], a: [0, 0, 0], luminance: [0, 0, 0] };
  }
  // 各通道 pair[2] 为字节级累加和（亮度同为 0..255 的 luma 累加和），mean 统除以 255*像素数。
  const normalize = (pair) => [round4(pair[0] / 255), round4(pair[1] / 255), round4(pair[2] / (255 * count))];
  return {
    r: normalize(stats.r),
    g: normalize(stats.g),
    b: normalize(stats.b),
    a: normalize(stats.a),
    luminance: normalize(stats.luminance),
  };
}

/**
 * 由打包后的 MaskMap 字节还原语义统计（直接读取实际写入 GPU 前的结果）：
 * AO=R、roughness=G、metalness=B、smoothness=1-roughness。均为 [0,1]。
 * @param {ArrayLike<number>} packedRgba packMaskMapPixels 的输出
 * @returns {{ ao: number[], roughness: number[], metalness: number[], smoothness: number[] }}
 */
export function summarizePackedMask(packedRgba) {
  const compact = new Uint8Array(Math.floor(packedRgba.length / 4) * 3);
  const length = Math.floor(packedRgba.length / 4) * 4;
  const aoIdx = PACKED_MASK_CHANNELS.ao.channel;
  const roughIdx = PACKED_MASK_CHANNELS.roughness.channel;
  const metalIdx = PACKED_MASK_CHANNELS.metalness.channel;
  for (let i = 0, j = 0; i < length; i += 4, j += 3) {
    compact[j] = packedRgba[i + aoIdx];
    compact[j + 1] = packedRgba[i + roughIdx];
    compact[j + 2] = packedRgba[i + metalIdx];
  }
  const mins = [255, 255, 255];
  const maxs = [0, 0, 0];
  const sums = [0, 0, 0];
  const count = length / 4;
  for (let j = 0; j < compact.length; j += 3) {
    for (let c = 0; c < 3; c += 1) {
      const value = compact[j + c];
      if (value < mins[c]) mins[c] = value;
      if (value > maxs[c]) maxs[c] = value;
      sums[c] += value;
    }
  }
  if (count === 0) {
    return { ao: [0, 0, 0], roughness: [0, 0, 0], metalness: [0, 0, 0], smoothness: [0, 0, 0] };
  }
  const mean = (c) => sums[c] / (255 * count);
  const roughMin = round4(mins[1] / 255);
  const roughMax = round4(maxs[1] / 255);
  return {
    ao: [round4(mins[0] / 255), round4(maxs[0] / 255), round4(mean(0))],
    roughness: [round4(mins[1] / 255), round4(maxs[1] / 255), round4(mean(1))],
    metalness: [round4(mins[2] / 255), round4(maxs[2] / 255), round4(mean(2))],
    smoothness: [round4(1 - roughMax), round4(1 - roughMin), round4(1 - mean(1))],
  };
}

/**
 * 返回单类贴图的颜色空间标签（'srgb' | 'linear'）与 Three 期望的数值常量名由调用方映射。
 * @param {string} kind TEXTURE_KINDS 之一
 * @returns {'srgb' | 'linear'}
 */
export function textureColorSpace(kind) {
  const info = TEXTURE_KIND_INFO[kind];
  if (!info) {
    throw new RangeError(`未知贴图角色：${String(kind)}`);
  }
  return info.colorSpace;
}

function updateMinMax(pair, value) {
  if (value < pair[0]) {
    pair[0] = value;
  }
  if (value > pair[1]) {
    pair[1] = value;
  }
  pair[2] += value;
}

function round4(value) {
  return Math.round(value * 10000) / 10000;
}
