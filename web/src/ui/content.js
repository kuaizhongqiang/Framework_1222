// 界面模块数据校验：ui-content.json 的结构与 display-items.json 的条目清单。
// schemaVersion 的通用校验由 shared.fetchJsonData 完成；这里补充“结构不合法即失败、不渲染半成品”的检查，
// 失败统一抛 Stage3Error，由界面进入可见错误态（不静默）。

import { Stage3Error } from '../shared/index.js';

const REQUIRED_CONTENT_GROUPS = [
  'meta', 'common', 'contentError', 'loading', 'welcome', 'login', 'catalog', 'roam', 'task', 'display',
];

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireObject(parent, key, path) {
  if (!isObject(parent?.[key])) {
    throw new Stage3Error('CONTENT_INVALID', `界面内容缺少对象字段：${path}`);
  }
  return parent[key];
}

function requireText(parent, key, path) {
  if (typeof parent?.[key] !== 'string' || parent[key].trim().length === 0) {
    throw new Stage3Error('CONTENT_INVALID', `界面内容缺少文本字段：${path}`);
  }
  return parent[key];
}

function requireArray(parent, key, path) {
  if (!Array.isArray(parent?.[key])) {
    throw new Stage3Error('CONTENT_INVALID', `界面内容缺少数组字段：${path}`);
  }
  return parent[key];
}

/**
 * 校验 ui-content.json 的结构（schemaVersion 已由 fetchJsonData 校验），只读不改写。
 * @param {Record<string, any>} payload fetchJsonData('ui-content.json') 的返回值。
 * @returns {Record<string, any>} 原对象。
 */
export function validateUiContent(payload) {
  if (!isObject(payload)) {
    throw new Stage3Error('CONTENT_INVALID', '界面内容根节点必须是对象');
  }
  for (const group of REQUIRED_CONTENT_GROUPS) {
    requireObject(payload, group, group);
  }
  requireText(payload.contentError, 'title', 'contentError.title');
  requireText(payload.contentError, 'text', 'contentError.text');
  requireText(payload.contentError, 'retry', 'contentError.retry');
  requireText(payload.common, 'themeToggle', 'common.themeToggle');
  requireText(payload.common, 'toastDefault', 'common.toastDefault');

  const { loading, welcome, login, catalog, roam, task, display } = payload;
  requireText(requireObject(loading, 'progress', 'loading.progress'), 'title', 'loading.progress.title');
  requireText(requireObject(loading, 'failed', 'loading.failed'), 'title', 'loading.failed.title');
  requireText(welcome, 'title', 'welcome.title');
  requireText(requireObject(welcome, 'enter', 'welcome.enter'), 'label', 'welcome.enter.label');
  requireText(login, 'title', 'login.title');
  if (requireArray(login, 'fields', 'login.fields').length < 2) {
    throw new Stage3Error('CONTENT_INVALID', '界面内容 login.fields 至少需要 2 个字段');
  }
  for (const field of login.fields) {
    requireText(field, 'id', 'login.fields[].id');
    requireText(field, 'label', 'login.fields[].label');
  }
  requireText(catalog, 'title', 'catalog.title');
  requireText(requireObject(catalog, 'empty', 'catalog.empty'), 'title', 'catalog.empty.title');
  requireText(requireObject(catalog, 'error', 'catalog.error'), 'title', 'catalog.error.title');
  requireArray(catalog, 'hints', 'catalog.hints');
  requireText(roam, 'title', 'roam.title');
  requireObject(roam, 'rail', 'roam.rail');
  requireObject(roam, 'float', 'roam.float');
  requireText(task, 'title', 'task.title');
  requireObject(task, 'stateCards', 'task.stateCards');
  requireObject(task, 'float', 'task.float');
  requireText(display, 'title', 'display.title');
  requireObject(display, 'loading', 'display.loading');
  requireObject(display, 'error', 'display.error');
  requireObject(display, 'float', 'display.float');
  return payload;
}

/**
 * 校验并归一化 display-items.json 的 items：id 必须为非空唯一字符串，其余字段容错为字符串/数组。
 * 不修改展示模块的数据契约，只生成界面卡片/详情所需的最小视图字段。
 * @param {Record<string, any>} payload fetchJsonData('display-items.json') 的返回值。
 * @returns {Array<{id:string,title:string,subtitle:string,category:string,summary:string,highlights:string[]}>} 归一化条目。
 */
export function normalizeDisplayItems(payload) {
  if (!isObject(payload) || !Array.isArray(payload.items)) {
    throw new Stage3Error('ITEMS_INVALID', '展示条目清单缺少 items 数组');
  }
  const seen = new Set();
  return payload.items.map((raw, index) => {
    if (!isObject(raw)) {
      throw new Stage3Error('ITEMS_INVALID', `展示条目第 ${index + 1} 项不是对象`);
    }
    if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
      throw new Stage3Error('ITEMS_INVALID', `展示条目第 ${index + 1} 项缺少字符串 id`);
    }
    const id = raw.id.trim();
    if (seen.has(id)) {
      throw new Stage3Error('ITEMS_INVALID', `展示条目 id 重复：${id}`);
    }
    seen.add(id);
    const highlights = Array.isArray(raw.highlights)
      ? raw.highlights.filter((entry) => typeof entry === 'string' && entry.trim().length > 0)
      : [];
    return {
      id,
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title : id,
      subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : '',
      category: typeof raw.category === 'string' ? raw.category : '',
      summary: typeof raw.summary === 'string' ? raw.summary : '',
      highlights,
    };
  });
}
