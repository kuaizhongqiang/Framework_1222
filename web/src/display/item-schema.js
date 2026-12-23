// 展示条目数据契约校验与归一化（display-items.json）。
// 设计依据：docs/design/03-non-electrical-business.md §3.3.3、§5.2 A-06；docs/raw/requirement.md 展示模块。
// 规则：
// - 顶层 { schemaVersion: 1, items: [...] }，items 至少 1 条；id 唯一。
// - 只读取并把契约字段归一化为普通对象；未声明的额外字段被忽略，便于后续向后兼容扩展。
// - 路径相对 StreamingAssets 根，经 shared/normalizeRelativePath 校验（禁止 / 开头、..、反斜杠、协议、查询串）。
// - 四类贴图全部必填；贴图文件当前仅支持 .png（运行时解码器见 png.js），模型仅支持 .glb。
// - 任何字段不合法都抛出带 code/message 的 Stage3Error，由控制器转为 error 状态。

import { normalizeRelativePath } from '../shared/index.js';
import { displayError, toErrorInfo } from './errors.js';
import {
  MASK_REMAP_PARAM_KEYS,
  MATERIAL_PARAM_KEYS,
  TEXTURE_KINDS,
  TEXTURE_KIND_INFO,
} from './material-contract.js';

/** 展示条目数据的 schemaVersion（与 shared 的 STAGE3_SCHEMA_VERSION 一致）。 */
export const DISPLAY_SCHEMA_VERSION = 1;

/** 无条目时控制器使用的默认视角参数（closeItem 后恢复到此默认）。 */
export const DEFAULT_CAMERA = Object.freeze({
  initialFov: 38,
  minFov: 20,
  maxFov: 65,
  initialYaw: 0,
  initialPitch: 0,
  minPitch: -70,
  maxPitch: 70,
});

/** 默认相机距离（仅用于无条目时的快照数值；条目就绪后由取景计算覆盖）。 */
export const DEFAULT_CAMERA_DISTANCE = 3.6;

/** 默认相机目标点（无条目时）。 */
export const DEFAULT_CAMERA_TARGET = Object.freeze([0, 1, 0]);

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ITEM_TEXT_FIELDS = Object.freeze(['title', 'subtitle', 'category', 'summary']);
const CAMERA_KEYS = Object.freeze([
  'initialFov',
  'minFov',
  'maxFov',
  'initialYaw',
  'initialPitch',
  'minPitch',
  'maxPitch',
]);

/**
 * 校验并归一化整份展示条目数据（不含 schemaVersion 版本比对；版本比对由 shared/fetchJsonData 或调用方完成）。
 * @param {unknown} payload 完整的 display-items.json 值（应已通过 schemaVersion 校验）
 * @returns {{ schemaVersion: 1, items: object[] }} 归一化后的深拷贝
 */
export function validateDisplayPayload(payload) {
  if (!isPlainObject(payload)) {
    throw displayError('ITEMS_INVALID', '展示条目数据顶层必须是对象');
  }
  if (payload.schemaVersion !== DISPLAY_SCHEMA_VERSION) {
    throw displayError(
      'ITEMS_INVALID',
      `展示条目数据 schemaVersion 必须为 ${DISPLAY_SCHEMA_VERSION}，实际为 ${JSON.stringify(payload.schemaVersion)}`,
    );
  }
  if (!Array.isArray(payload.items)) {
    throw displayError('ITEMS_INVALID', '展示条目数据缺少 items 数组');
  }
  if (payload.items.length === 0) {
    throw displayError('ITEMS_INVALID', '展示条目数据 items 不能为空');
  }
  const items = [];
  const seenIds = new Set();
  for (let index = 0; index < payload.items.length; index += 1) {
    const item = normalizeItem(payload.items[index], index);
    if (seenIds.has(item.id)) {
      throw displayError('ITEMS_INVALID', `展示条目 id 重复：${item.id}`);
    }
    seenIds.add(item.id);
    items.push(item);
  }
  return { schemaVersion: DISPLAY_SCHEMA_VERSION, items };
}

/**
 * 把 initialItems 选项归一化为规范载荷：支持完整载荷对象（带 schemaVersion）或 items 数组。
 * @param {unknown} initialItems
 * @returns {{ schemaVersion: 1, items: object[] }}
 */
export function normalizeInitialItems(initialItems) {
  if (Array.isArray(initialItems)) {
    return validateDisplayPayload({ schemaVersion: DISPLAY_SCHEMA_VERSION, items: initialItems });
  }
  return validateDisplayPayload(initialItems);
}

/**
 * 校验并归一化单个条目；失败时抛出 ITEM_INVALID，消息包含下标与 id 便于定位。
 * @param {unknown} raw
 * @param {number} [index=0]
 * @returns {object}
 */
export function normalizeItem(raw, index = 0) {
  const prefix = `items[${index}]`;
  if (!isPlainObject(raw)) {
    throw displayError('ITEM_INVALID', `${prefix} 必须是对象`);
  }
  const label = typeof raw.id === 'string' && raw.id.length > 0 ? `${prefix}(${raw.id})` : prefix;
  try {
    if (typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id)) {
      throw new Error('id 必须匹配 ^[a-z0-9]+(?:-[a-z0-9]+)*$（小写英文/数字/连字符）');
    }
    const item = { id: raw.id };
    for (const field of ITEM_TEXT_FIELDS) {
      item[field] = requireNonEmptyString(raw[field], field);
    }
    if (!Array.isArray(raw.highlights)) {
      throw new Error('highlights 必须是字符串数组');
    }
    item.highlights = raw.highlights.map((entry, i) => requireNonEmptyString(entry, `highlights[${i}]`));
    item.glb = requireAssetPath(raw.glb, 'glb', ['.glb']);
    if (!Array.isArray(raw.materials) || raw.materials.length === 0) {
      throw new Error('materials 必须是非空数组');
    }
    const materialNames = new Set();
    item.materials = raw.materials.map((material, i) => {
      const normalized = normalizeMaterial(material, `materials[${i}]`);
      if (materialNames.has(normalized.name)) {
        throw new Error(`materials[${i}].name 重复：${normalized.name}`);
      }
      materialNames.add(normalized.name);
      return normalized;
    });
    item.camera = normalizeCamera(raw.camera);
    return item;
  } catch (error) {
    if (error && error.code === 'ITEM_INVALID') {
      throw error;
    }
    const info = toErrorInfo(error);
    throw displayError('ITEM_INVALID', `${label}: ${info.message}`);
  }
}

/**
 * 校验并归一化 materials[]。
 * @param {unknown} raw
 * @param {string} where
 * @returns {object}
 */
export function normalizeMaterial(raw, where) {
  if (!isPlainObject(raw)) {
    throw displayError('ITEM_INVALID', `${where} 必须是对象`);
  }
  if (typeof raw.name !== 'string' || raw.name.trim().length === 0 || raw.name !== raw.name.trim()) {
    throw displayError('ITEM_INVALID', `${where}.name 必须是非空且首尾无空白的字符串（需与 GLB material.name 完全一致）`);
  }
  if (!isPlainObject(raw.maps)) {
    throw displayError('ITEM_INVALID', `${where}.maps 必须是包含四类贴图的对象`);
  }
  const maps = {};
  for (const kind of TEXTURE_KINDS) {
    maps[kind] = requireAssetPath(raw.maps[kind], `${where}.maps.${kind}`, ['.png'], `${TEXTURE_KIND_INFO[kind].label} 贴图必填且当前仅支持 .png`);
  }
  if (!isPlainObject(raw.params)) {
    throw displayError('ITEM_INVALID', `${where}.params 必须是对象`);
  }
  return {
    name: raw.name,
    maps,
    params: normalizeParams(raw.params, `${where}.params`),
  };
}

/**
 * 校验并归一化 materials[].params。
 * @param {object} raw
 * @param {string} where
 * @returns {object}
 */
export function normalizeParams(raw, where) {
  const params = {};
  for (const key of MATERIAL_PARAM_KEYS) {
    if (!(key in raw)) {
      throw displayError('ITEM_INVALID', `${where}.${key} 缺失（完整参数表见展示模块 README）`);
    }
  }
  params.normalStrength = requireFiniteNumber(raw.normalStrength, `${where}.normalStrength`, (v) => v >= 0, '必须 >= 0');
  for (const key of MASK_REMAP_PARAM_KEYS) {
    params[key] = normalizeUnitRange(raw[key], `${where}.${key}`);
  }
  if (!isPlainObject(raw.tint) || !Array.isArray(raw.tint.color)) {
    throw displayError('ITEM_INVALID', `${where}.tint 必须是 { color:[r,g,b], blend:number }`);
  }
  params.tint = {
    color: requireColorTriple(raw.tint.color, `${where}.tint.color`),
    blend: requireFiniteNumber(raw.tint.blend, `${where}.tint.blend`, (v) => v >= 0 && v <= 1, '必须在 [0,1] 内'),
  };
  params.saturation = requireFiniteNumber(raw.saturation, `${where}.saturation`, (v) => v >= 0, '必须 >= 0');
  params.brightness = requireFiniteNumber(raw.brightness, `${where}.brightness`, (v) => v >= 0, '必须 >= 0');
  if (!isPlainObject(raw.emissive) || !Array.isArray(raw.emissive.color)) {
    throw displayError('ITEM_INVALID', `${where}.emissive 必须是 { color:[r,g,b], intensity:number }`);
  }
  params.emissive = {
    color: requireColorTriple(raw.emissive.color, `${where}.emissive.color`),
    intensity: requireFiniteNumber(raw.emissive.intensity, `${where}.emissive.intensity`, (v) => v >= 0, '必须 >= 0'),
  };
  return {
    normalStrength: params.normalStrength,
    metalness: params.metalness,
    smoothness: params.smoothness,
    ao: params.ao,
    tint: params.tint,
    saturation: params.saturation,
    brightness: params.brightness,
    emissive: params.emissive,
  };
}

/**
 * 校验并归一化 camera 参数。
 * 约束：
 * - FOV：1 <= minFov < maxFov <= 120，minFov <= initialFov <= maxFov；
 * - 俯仰：-89 <= minPitch < maxPitch <= 89（留 1° 余量避免 lookAt 在正上/正下奇异），minPitch <= initialPitch <= maxPitch；
 * - yaw 为任意有限数值（度）。
 * @param {unknown} raw
 * @returns {object}
 */
export function normalizeCamera(raw) {
  if (!isPlainObject(raw)) {
    throw displayError('ITEM_INVALID', 'camera 必须是包含 7 个数值字段的对象');
  }
  for (const key of CAMERA_KEYS) {
    if (typeof raw[key] !== 'number' || !Number.isFinite(raw[key])) {
      throw displayError('ITEM_INVALID', `camera.${key} 必须是有限数值`);
    }
  }
  const camera = {};
  for (const key of CAMERA_KEYS) {
    camera[key] = raw[key];
  }
  if (!(camera.minFov >= 1 && camera.maxFov <= 120 && camera.minFov < camera.maxFov)) {
    throw displayError('ITEM_INVALID', 'camera 需满足 1 <= minFov < maxFov <= 120');
  }
  if (!(camera.initialFov >= camera.minFov && camera.initialFov <= camera.maxFov)) {
    throw displayError('ITEM_INVALID', 'camera.initialFov 必须落在 [minFov,maxFov] 内');
  }
  if (!(camera.minPitch >= -89 && camera.maxPitch <= 89 && camera.minPitch < camera.maxPitch)) {
    throw displayError('ITEM_INVALID', 'camera 需满足 -89 <= minPitch < maxPitch <= 89（避免俯仰翻转奇异）');
  }
  if (!(camera.initialPitch >= camera.minPitch && camera.initialPitch <= camera.maxPitch)) {
    throw displayError('ITEM_INVALID', 'camera.initialPitch 必须落在 [minPitch,maxPitch] 内');
  }
  return {
    initialFov: camera.initialFov,
    minFov: camera.minFov,
    maxFov: camera.maxFov,
    initialYaw: camera.initialYaw,
    initialPitch: camera.initialPitch,
    minPitch: camera.minPitch,
    maxPitch: camera.maxPitch,
  };
}

/**
 * 浅层对象判断（拒绝数组与 null）。
 * @param {unknown} value
 * @returns {boolean}
 */
export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireNonEmptyString(value, field) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${field} 必须是非空字符串`);
  }
  return value;
}

function requireFiniteNumber(value, field, predicate, ruleText) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${field} 必须是有限数值`);
  }
  if (predicate && !predicate(value)) {
    throw new Error(`${field} ${ruleText}`);
  }
  return value;
}

function requireColorTriple(value, field) {
  if (!Array.isArray(value) || value.length !== 3) {
    throw new Error(`${field} 必须是长度 3 的 [r,g,b] 数组`);
  }
  return value.map((component, i) => {
    if (typeof component !== 'number' || !Number.isFinite(component) || component < 0 || component > 1) {
      throw new Error(`${field}[${i}] 必须是 [0,1] 内的有限数值`);
    }
    return component;
  });
}

function normalizeUnitRange(value, field) {
  if (!isPlainObject(value)) {
    throw new Error(`${field} 必须是 { min, max }`);
  }
  const min = requireFiniteNumber(value.min, `${field}.min`, (v) => v >= 0 && v <= 1, '必须在 [0,1] 内');
  const max = requireFiniteNumber(value.max, `${field}.max`, (v) => v >= 0 && v <= 1, '必须在 [0,1] 内');
  if (min > max) {
    throw new Error(`${field} 需满足 min <= max`);
  }
  return { min, max };
}

function requireAssetPath(value, field, allowedExtensions, extraMessage = '') {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${field} 必须是非空相对路径${extraMessage ? `（${extraMessage}）` : ''}`);
  }
  const normalized = normalizeRelativePath(value);
  const lower = normalized.toLowerCase();
  if (!allowedExtensions.some((extension) => lower.endsWith(extension))) {
    throw new Error(`${field} 必须使用扩展名 ${allowedExtensions.join(' / ')}，实际为 ${value}`);
  }
  return normalized;
}
