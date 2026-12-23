// 漫游状态页（roam）：Unity WebGL 实例的 Web 侧 HUD 静态外壳（阶段 3 不创建 Unity 壳）。
// 内容：顶部左右玻璃栏、视口工具、位置列表、信息面板、提示面板、底部提示、操作坞、竖屏信息条、帮助浮窗；
// 全部 HUD 浮层可折叠/再展开（#92）；舞台区仅提供 [data-roam-host] 宿主占位，供后续阶段 4 / Unity 接入，不接相机或碰撞逻辑。

import { esc, icon, list } from '../dom.js';
import { floatWindowHtml, themeButtonHtml, toastHtml, toolsHtml } from './shared.js';

function actionAttrs(action) {
  if (action === 'toggle-float') return 'data-action="toggle-float" aria-expanded="false"';
  return `data-action="toast" data-toast="${esc(action || '')}"`;
}

/**
 * 创建漫游页。
 * @param {{ content: Record<string, any> }} ctx 控制器上下文。
 * @returns {{ html: string }} 页面描述。
 */
export function createRoamPage(ctx) {
  const { roam, common } = ctx.content;
  const prefix = 'roam';
  const secondaryActions = list(roam.topActions).map((action) => (
    `<button type="button" class="btn btn--icon btn--quiet btn--round hud-action--secondary${action.thick ? ' is-thick' : ''}" data-action="toast" data-toast="${esc(action.toast || '')}" aria-label="${esc(action.label)}">${icon(action.icon, action.thick ? 'icon--thick' : '')}</button>`
  )).join('');

  const railItems = list(roam.rail.items).map((item, index) => (
    `<button type="button" class="tree__item${index === 0 ? ' tree__item--active' : ''}" data-action="toast" data-toast="${esc(roam.rail.itemToast || '')}"><span class="tree__index">${esc(item.index)}</span><span class="tree__label">${esc(item.label)}</span></button>`
  )).join('');

  const readoutRows = list(roam.readout.rows).map((row) => (
    `<div class="detail__row"><span class="detail__label">${icon('i-dot', 'icon--sm')}${esc(row.label)}</span><span class="detail__value${row.text ? ' detail__value--text' : ''}">${esc(row.value)}</span></div>`
  )).join('');

  const dockButtons = list(roam.dock).map((item) => {
    const attrs = item.action === 'toggle-float'
      ? `data-action="toggle-float" aria-expanded="false" aria-controls="${prefix}-float"`
      : `data-action="toast" data-toast="${esc(item.toast || '')}"`;
    return `<button type="button" class="dock__btn" ${attrs} aria-label="${esc(item.label)}">${icon(item.icon)}</button>`;
  }).join('');

  const html = [
    '<section class="frame mockup mockup--roam" data-frame="roam" data-state="roam" data-variant="default">',
    '<div class="stage-layer stage-layer--host" data-roam-host="unity-webgl">',
    '<div class="host-placeholder">',
    `<span class="host-placeholder__mark" aria-hidden="true">${icon('i-compass', 'icon--xl')}</span>`,
    `<p class="host-placeholder__title">${esc(roam.host.title)}</p>`,
    `<p class="host-placeholder__text">${esc(roam.host.text)}</p>`,
    '</div>',
    '</div>',
    '<div class="hud">',
    '<div class="hud__bars">',
    '<div class="panel panel--hud-bar hud__bar--left">',
    `<button type="button" class="btn btn--icon btn--quiet btn--round" data-action="state" data-state="catalog" aria-label="${esc(roam.backLabel)}">${icon('i-back')}</button>`,
    '<span class="divider" aria-hidden="true"></span>',
    `<div class="hud-bar__titles"><span class="hud-bar__title">${esc(roam.title)}</span><span class="hud-bar__sub">${esc(roam.sub)}</span></div>`,
    '</div>',
    '<div class="panel panel--hud-bar hud__bar--right">',
    secondaryActions,
    themeButtonHtml(common, 'hud-action--secondary'),
    `<button type="button" class="btn btn--icon btn--quiet btn--round hud-action--secondary" data-action="toggle-float" aria-expanded="false" aria-controls="${prefix}-float" aria-label="${esc(roam.float.name)}">${icon('i-help')}</button>`,
    `<button type="button" class="btn btn--icon btn--quiet btn--round hud-action--more" data-action="toast" data-toast="${esc(roam.moreToast)}" aria-label="${esc(roam.moreLabel)}">${icon('i-more')}</button>`,
    '</div>',
    '</div>',
    toolsHtml(roam.tools, roam.toolsAria),
    `<span class="stage-badge">${icon('i-cube', 'icon--sm')}${esc(roam.badge)}</span>`,
    `<aside class="panel panel--rail hud__rail" aria-label="${esc(roam.rail.aria)}">`,
    `<div class="panel__head"><span class="panel__title">${icon('i-map-pin', 'icon--sm')}${esc(roam.rail.title)}</span><span class="panel__hint">${esc(roam.rail.hint)}</span></div>`,
    `<div class="tree"><div class="tree__group"><span class="tree__group-title">${esc(roam.rail.groupTitle)}</span>${railItems}</div></div>`,
    '<div class="panel__foot"><div class="rail__progress">',
    `<div class="rail__progress-meta"><span>${esc(roam.rail.footLabel)}</span><span>${esc(roam.rail.footValue)}</span></div>`,
    `<div class="progress progress--thin"><div class="progress__fill" style="--progress-value: ${Number(roam.rail.progress) || 0}%"></div></div>`,
    '</div></div>',
    '</aside>',
    `<aside class="panel panel--readout hud__readout" aria-label="${esc(roam.readout.aria)}">`,
    `<div class="panel__head"><span class="panel__title">${icon('i-info', 'icon--sm')}${esc(roam.readout.title)}</span><span class="panel__hint">${esc(roam.readout.hint)}</span></div>`,
    `<div class="detail__list">${readoutRows}</div>`,
    `<p class="detail__text">${esc(roam.readout.text)}</p>`,
    '</aside>',
    `<aside class="panel panel--tips hud__tips" id="${prefix}-info-panel" aria-label="${esc(roam.tips.aria)}">`,
    `<div class="tips__head"><span class="tips__kind">${icon('i-lightbulb', 'icon--sm')}${esc(roam.tips.kind)}</span><span class="tag tag--muted">${esc(roam.tips.tag)}</span></div>`,
    `<h2 class="tips__title">${esc(roam.tips.title)}</h2>`,
    `<p class="tips__text">${esc(roam.tips.text)}</p>`,
    `<div class="tips__actions"><button type="button" class="btn btn--ghost btn--small" data-action="toast" data-toast="${esc(roam.tips.action.toast)}">${icon(roam.tips.action.icon, 'icon--sm')}${esc(roam.tips.action.label)}</button></div>`,
    '</aside>',
    `<p class="stage-hint">${icon('i-mouse', 'icon--sm')}${esc(roam.hint)}</p>`,
    `<div class="dock" role="group" aria-label="${esc(roam.dockAria)}">${dockButtons}<span class="dock__divider" aria-hidden="true"></span><button type="button" class="dock__primary" data-action="toast" data-toast="${esc(roam.dockPrimary.toast)}" aria-label="${esc(roam.dockPrimary.label)}">${icon(roam.dockPrimary.icon)}</button></div>`,
    `<div class="hud-mobile-bar"><span class="hud-mobile-bar__text">${esc(roam.mobile.text)}</span><button type="button" class="btn btn--small btn--ghost" data-action="toggle-info" aria-expanded="false" aria-controls="${prefix}-info-panel" data-info-open="${esc(roam.mobile.collapse)}" data-info-closed="${esc(roam.mobile.expand)}">${esc(roam.mobile.expand)}</button></div>`,
    floatWindowHtml({ prefix, float: roam.float, common }),
    '</div>',
    toastHtml(common),
    '</section>',
  ].join('');
  return { html, variant: 'default' };
}
