// 界面页共用片段：轻提示、主题按钮、品牌行、装饰轨道、帮助浮窗。
// 所有可见文案均由调用方从 ui-content.json 读取后传入；本文件不写业务文案。

import { esc, icon } from '../dom.js';

/**
 * 轻提示（每个状态页各一份；不自动消失，由关闭按钮收起）。
 * @param {{ dismissToast?: string, toastDefault?: string }} common 通用文案。
 * @returns {string} HTML。
 */
export function toastHtml(common) {
  return [
    '<div class="toast" role="status" aria-live="polite" hidden>',
    icon('i-info', 'toast__icon'),
    `<span class="toast__text" data-toast-text>${esc(common.toastDefault || '')}</span>`,
    `<button type="button" class="btn btn--icon btn--quiet btn--round" data-action="dismiss-toast" aria-label="${esc(common.dismissToast || '关闭')}">${icon('i-x', 'icon--sm')}</button>`,
    '</div>',
  ].join('');
}

/**
 * 主题切换图标按钮（明暗由 [data-theme] 令牌整组切换，按钮不感知主题）。
 * @param {{ themeToggle?: string }} common 通用文案。
 * @param {string} [extraClass] 额外类名。
 * @returns {string} HTML。
 */
export function themeButtonHtml(common, extraClass = '') {
  const label = esc(common.themeToggle || '');
  return `<button type="button" class="btn btn--icon btn--quiet btn--round${extraClass ? ' ' + extraClass : ''}" data-action="theme" aria-label="${label}" title="${label}">${icon('i-sun')}</button>`;
}

/**
 * 品牌标识 + 两行品牌文字。
 * @param {string} title 主标题。
 * @param {string} sub 副标题。
 * @param {string} [markClass] 品牌徽章类名（brand-mark / brand-mark--lg / brand-mark--xl）。
 * @param {string} [titleClass] 主标题类名。
 * @returns {string} HTML。
 */
export function brandlineHtml(title, sub, markClass = 'brand-mark', titleClass = 'brand-text__title') {
  return [
    `<span class="${markClass}" aria-hidden="true">${icon('i-orbit')}</span>`,
    '<div class="brand-text">',
    `<span class="${titleClass}">${esc(title)}</span>`,
    `<span class="brand-text__sub">${esc(sub)}</span>`,
    '</div>',
  ].join('');
}

/**
 * 装饰轨道（纯装饰，aria-hidden）：外/内环 + 4 个 Lucide 图标节点。
 * @param {Array<{icon: string, accent?: boolean}>} nodes 节点图标与是否强调。
 * @param {string} extraClass 额外类名（如 loading__orbit）。
 * @param {string} [iconClass] 节点图标额外类名。
 * @returns {string} HTML。
 */
export function orbitHtml(nodes, extraClass, iconClass = '') {
  const rendered = nodes.map((node, index) => {
    const accent = node.accent ? ' deco-orbit__node--accent' : '';
    return `<span class="deco-orbit__node deco-orbit__node--${index + 1}${accent}">${icon(node.icon, iconClass)}</span>`;
  }).join('');
  return [
    `<div class="deco-orbit deco-orbit--backdrop ${esc(extraClass)} deco" aria-hidden="true">`,
    '<span class="deco-orbit__ring deco-orbit__ring--outer"></span>',
    '<span class="deco-orbit__ring deco-orbit__ring--inner"></span>',
    rendered,
    '</div>',
  ].join('');
}

/**
 * 帮助浮窗（无遮罩、可折叠为紧凑胶囊、Esc/关闭按钮可关；默认隐藏，由帮助按钮打开）。
 * @param {{ prefix: string, float: Record<string, any>, common: Record<string, any> }} options 参数。
 * @returns {string} HTML。
 */
export function floatWindowHtml({ prefix, float, common }) {
  const floatId = `${prefix}-float`;
  const titleId = `${floatId}-title`;
  const bodyId = `${floatId}-body`;
  return [
    `<div class="panel panel--float float-window" id="${esc(floatId)}" role="dialog" aria-labelledby="${esc(titleId)}" data-float-state="expanded" hidden>`,
    '<div class="float-window__head">',
    `<div class="float-window__title" id="${esc(titleId)}">`,
    `<span class="float-window__mark" aria-hidden="true">${icon('i-help', 'icon--sm')}</span>`,
    `<span class="float-window__heading"><span class="float-window__name">${esc(float.name)}</span><span class="float-window__eyebrow">${esc(float.eyebrow)}</span></span>`,
    '</div>',
    '<div class="float-window__controls">',
    `<button type="button" class="btn btn--ghost btn--small float-window__fold" data-action="toggle-float-fold" aria-expanded="true" aria-controls="${esc(bodyId)}" aria-label="${esc(common.foldFloat || '')}" title="${esc(common.foldFloat || '')}"><span data-float-fold-label>${esc(common.fold || '')}</span>${icon('i-chevron-down', 'icon--sm float-window__chevron')}</button>`,
    `<button type="button" class="btn btn--icon btn--quiet btn--round" data-action="dismiss-float" aria-label="${esc(common.closeFloat || '')}">${icon('i-x', 'icon--sm')}</button>`,
    '</div>',
    '</div>',
    `<div class="float-window__body" id="${esc(bodyId)}">`,
    '<div class="float-window__content">',
    `<p class="float-window__text">${esc(float.text)}</p>`,
    `<div class="float-window__actions"><button type="button" class="btn btn--ghost btn--small" data-action="dismiss-float">${esc(float.ok)}</button></div>`,
    '</div>',
    '</div>',
    '</div>',
  ].join('');
}

/**
 * 视口工具胶囊（tools）：一组带图标与文字的按钮。
 * @param {Array<{icon:string,label:string,toast?:string,action?:string,active?:boolean}>} tools 工具项。
 * @param {string} ariaLabel 组无障碍标签。
 * @param {string} [actionName] data-action 名称（默认 toast；display 页用 display）。
 * @returns {string} HTML。
 */
export function toolsHtml(tools, ariaLabel, actionName = 'toast') {
  const buttons = (Array.isArray(tools) ? tools : []).map((tool) => {
    if (actionName === 'display') {
      return `<button type="button" class="tools__btn${tool.active ? ' is-active' : ''}" data-action="display" data-display-action="${esc(tool.action)}">${icon(tool.icon, 'icon--sm')}${esc(tool.label)}</button>`;
    }
    return `<button type="button" class="tools__btn${tool.active ? ' is-active' : ''}" data-action="toast" data-toast="${esc(tool.toast || '')}">${icon(tool.icon, 'icon--sm')}${esc(tool.label)}</button>`;
  }).join('');
  return `<div class="tools" role="group" aria-label="${esc(ariaLabel)}">${buttons}</div>`;
}

/**
 * 特征胶囊行（decorative feature chips）。
 * @param {Array<{icon:string,text:string,accent?:boolean}>} features 特征项。
 * @param {string} className 行类名。
 * @param {string} ariaLabel 无障碍标签。
 * @returns {string} HTML。
 */
export function featuresHtml(features, className, ariaLabel) {
  const chips = (Array.isArray(features) ? features : []).map((feature) => (
    `<span class="feature-chip${feature.accent ? ' feature-chip--accent' : ''}">${icon(feature.icon, 'icon--sm')}${esc(feature.text)}</span>`
  )).join('');
  return `<div class="feature-row ${esc(className)}" aria-label="${esc(ariaLabel)}">${chips}</div>`;
}

/**
 * 数据驱动的操作按钮：支持 state:<name>、reload、retry、clear-search 等动作串。
 * @param {Array<{label:string,icon:string,action:string,primary?:boolean}>} actions 操作项。
 * @returns {string} HTML。
 */
export function actionButtonsHtml(actions) {
  return (Array.isArray(actions) ? actions : []).map((action) => {
    const raw = typeof action.action === 'string' ? action.action : '';
    let attrs;
    if (raw.startsWith('state:')) {
      attrs = `data-action="state" data-state="${esc(raw.slice(6))}"`;
    } else {
      attrs = `data-action="${esc(raw)}"`;
    }
    const cls = action.primary ? 'btn btn--primary' : 'btn btn--ghost';
    return `<button type="button" class="${cls}" ${attrs}>${icon(action.icon, 'icon--sm')}${esc(action.label)}</button>`;
  }).join('');
}
