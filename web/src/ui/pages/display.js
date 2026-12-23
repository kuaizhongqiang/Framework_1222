// 展示状态页（display）：阶段 3 的 Three.js 画中画由展示模块（web/src/display/index.js）挂载到 [data-display-host]。
// 本页只负责界面壳与控件映射：标题/说明/返回目录/切换条目/重试/重置视角/缩放；订阅展示模块状态更新加载、就绪、错误态。
// 容器为真实 [data-display-host]；展示模块未就绪或加载失败时显示可见错误卡（可重试），不白屏。

import { esc, icon, list } from '../dom.js';
import { floatWindowHtml, themeButtonHtml, toastHtml, toolsHtml } from './shared.js';

const PREFIX = 'display';

function optionHtml(items, activeId) {
  const options = list(items).map((item) => (
    `<option value="${esc(item.id)}"${item.id === activeId ? ' selected' : ''}>${esc(item.title)}</option>`
  )).join('');
  return options;
}

function overlayHtml(ctx, pageState) {
  const { display } = ctx.content;
  const mode = pageState.mode;
  if (mode === 'ready') return '';
  const error = pageState.error || {};
  const errCode = typeof error.code === 'string' ? error.code : '';
  const errMessage = typeof error.message === 'string' ? error.message : '';
  let data;
  let actions = '';
  if (mode === 'missing') {
    data = display.missing;
    actions = [
      `<button type="button" class="btn btn--primary" data-action="display" data-display-action="reload-module">${icon(data.retry.icon, 'icon--sm')}${esc(data.retry.label)}</button>`,
      `<button type="button" class="btn btn--ghost" data-action="state" data-state="catalog">${icon(data.catalog.icon, 'icon--sm')}${esc(data.catalog.label)}</button>`,
    ].join('');
  } else if (mode === 'error') {
    data = display.error;
    actions = [
      `<button type="button" class="btn btn--primary" data-action="display" data-display-action="retry">${icon(data.retry.icon, 'icon--sm')}${esc(data.retry.label)}</button>`,
      `<button type="button" class="btn btn--ghost" data-action="state" data-state="catalog">${icon(data.catalog.icon, 'icon--sm')}${esc(data.catalog.label)}</button>`,
    ].join('');
  } else if (mode === 'empty') {
    data = display.noItems;
    actions = [
      `<button type="button" class="btn btn--primary" data-action="reload">${icon('i-refresh', 'icon--sm')}${esc(ctx.content.common.retry)}</button>`,
      `<button type="button" class="btn btn--ghost" data-action="state" data-state="catalog">${icon(data.catalog.icon, 'icon--sm')}${esc(data.catalog.label)}</button>`,
    ].join('');
  } else {
    data = display.loading;
  }
  const metaParts = [data.meta];
  if (errCode && mode === 'error') metaParts.push(errCode);
  const text = mode === 'error' && errMessage ? `${data.text}（${errMessage}）` : data.text;
  const iconCls = mode === 'loading' ? 'icon--lg display-loading-spin' : 'icon--lg';
  return [
    `<div class="panel state-card display-card" role="${mode === 'loading' ? 'status' : 'alert'}" aria-live="${mode === 'loading' ? 'polite' : 'assertive'}">`,
    `<span class="state-card__icon" aria-hidden="true">${icon(data.icon || 'i-alert', iconCls)}</span>`,
    `<h2 class="state-card__title">${esc(data.title)}</h2>`,
    `<p class="state-card__text">${esc(text)}</p>`,
    `<span class="state-card__meta">${esc(metaParts.filter(Boolean).join(' · '))}</span>`,
    actions ? `<div class="state-card__actions">${actions}</div>` : '',
    '</div>',
  ].join('');
}

/**
 * 创建展示页。展示 controller 与挂载由界面控制器（index.js）编排，本页只渲染 DOM 并根据状态更新。
 * @param {{ content: Record<string, any>, items: Array<Record<string, any>> }} ctx 控制器上下文。
 * @param {{ itemId?: string|null }} [options] 目标条目。
 * @returns {{ html: string, variant: string, update: Function, destroy: Function }} 页面描述。
 */
export function createDisplayPage(ctx, options = {}) {
  const { display, common } = ctx.content;
  const items = Array.isArray(ctx.items) ? ctx.items : [];
  const activeId = typeof options.itemId === 'string' ? options.itemId : null;
  const initialItem = items.find((item) => item.id === activeId) || null;

  const selectOptions = optionHtml(items, activeId);
  const actions = [
    `<button type="button" class="btn btn--primary" data-action="display" data-display-action="reset" data-display-control>${icon(display.detail.reset.icon, 'icon--sm')}${esc(display.detail.reset.label)}</button>`,
    `<button type="button" class="btn btn--ghost" data-action="state" data-state="catalog">${icon(display.detail.catalog.icon, 'icon--sm')}${esc(display.detail.catalog.label)}</button>`,
  ].join('');

  const html = [
    `<section class="frame mockup mockup--display" data-frame="display" data-state="display" data-variant="default" data-display-state="loading">`,
    `<div class="stage-layer display-stage" data-display-host data-display-stage role="region" aria-label="${esc(display.stageLabel)}"></div>`,
    '<div class="hud">',
    '<div class="hud__bars">',
    '<div class="panel panel--hud-bar hud__bar--left">',
    `<button type="button" class="btn btn--icon btn--quiet btn--round" data-action="state" data-state="catalog" aria-label="${esc(display.backLabel)}">${icon('i-back')}</button>`,
    '<span class="divider" aria-hidden="true"></span>',
    `<div class="hud-bar__titles"><span class="hud-bar__title" data-display-bar-title>${esc(display.title)}</span><span class="hud-bar__sub">${esc(display.sub)}</span></div>`,
    '</div>',
    '<div class="panel panel--hud-bar hud__bar--right">',
    themeButtonHtml(common, 'hud-action--secondary'),
    `<button type="button" class="btn btn--icon btn--quiet btn--round hud-action--secondary" data-action="toggle-float" aria-expanded="false" aria-controls="${PREFIX}-float" aria-label="${esc(display.float.name)}">${icon('i-help')}</button>`,
    `<button type="button" class="btn btn--icon btn--quiet btn--round hud-action--more" data-action="toast" data-toast="${esc(display.moreToast)}" aria-label="${esc(display.moreLabel)}">${icon('i-more')}</button>`,
    '</div>',
    '</div>',
    toolsHtml(display.tools, display.toolsAria, 'display'),
    `<span class="stage-badge">${icon('i-component', 'icon--sm')}${esc(display.badge)}</span>`,
    `<aside class="panel panel--detail hud__detail" id="${PREFIX}-info-panel" aria-label="${esc(display.infoTitle)}">`,
    `<div class="panel__head"><span class="panel__title">${icon('i-cuboid', 'icon--sm')}${esc(display.infoTitle)}</span><span class="tag" data-display-status>${esc(display.status.idle)}</span></div>`,
    '<div class="detail__head"><div class="detail__section">',
    `<h2 class="detail__title" data-display-title>${esc(initialItem ? initialItem.title : display.title)}</h2>`,
    `<span class="detail__sub" data-display-sub>${esc(initialItem ? `${initialItem.id} · ${initialItem.subtitle}` : display.detail.subFallback)}</span>`,
    '</div></div>',
    `<p class="detail__text" data-display-summary>${esc(initialItem ? initialItem.summary : display.detail.summaryFallback)}</p>`,
    '<div class="detail__tags" data-display-tags></div>',
    '<div class="detail__section" data-display-highlights-wrap hidden>',
    `<span class="detail__section-title">${icon('i-sparkles', 'icon--sm')}${esc(display.detail.highlightsTitle)}</span>`,
    '<div class="detail__list" data-display-highlights></div>',
    '</div>',
    `<div class="detail__section" data-display-switch-wrap${items.length === 0 ? ' hidden' : ''}>`,
    `<label class="field__label" for="display-switch">${esc(display.detail.switchLabel)}</label>`,
    `<select class="input display-switcher" id="display-switch" data-display-switch>`,
    (items.length === 0 ? '' : `<option value="">${esc(display.detail.switchPlaceholder)}</option>${selectOptions}`),
    '</select>',
    '</div>',
    '<div class="detail__section">',
    `<span class="detail__section-title">${icon('i-info', 'icon--sm')}${esc(display.detail.metaTitle)}</span>`,
    '<div class="detail__list">',
    `<div class="detail__row"><span class="detail__label">${icon('i-dot', 'icon--sm')}${esc(display.detail.fieldId)}</span><span class="detail__value" data-display-field-id></span></div>`,
    `<div class="detail__row"><span class="detail__label">${icon('i-dot', 'icon--sm')}${esc(display.detail.fieldCategory)}</span><span class="detail__value" data-display-field-category></span></div>`,
    `<div class="detail__row"><span class="detail__label">${icon('i-dot', 'icon--sm')}${esc(display.detail.fieldStatus)}</span><span class="detail__value" data-display-field-status></span></div>`,
    '</div>',
    '</div>',
    `<p class="detail__note">${esc(display.detail.note)}</p>`,
    `<div class="detail__actions">${actions}</div>`,
    '</aside>',
    `<p class="stage-hint">${icon('i-mouse', 'icon--sm')}${esc(display.hint)}</p>`,
    `<div class="dock" role="group" aria-label="${esc(display.dockAria)}">`,
    `<button type="button" class="dock__btn" data-action="display" data-display-action="zoom-out" data-display-control aria-label="${esc(display.dock['zoom-out'].label)}">${icon(display.dock['zoom-out'].icon)}</button>`,
    `<button type="button" class="dock__btn" data-action="display" data-display-action="reset" data-display-control aria-label="${esc(display.dock.reset.label)}">${icon(display.dock.reset.icon)}</button>`,
    `<button type="button" class="dock__btn" data-action="toggle-float" aria-expanded="false" aria-controls="${PREFIX}-float" aria-label="${esc(display.dock.help.label)}">${icon(display.dock.help.icon)}</button>`,
    '<span class="dock__divider" aria-hidden="true"></span>',
    `<button type="button" class="dock__primary" data-action="display" data-display-action="zoom-in" data-display-control aria-label="${esc(display.dock.primary.label)}">${icon(display.dock.primary.icon)}</button>`,
    '</div>',
    `<div class="hud-mobile-bar"><span class="hud-mobile-bar__text">${esc(display.mobile.text)}</span><button type="button" class="btn btn--small btn--ghost" data-action="toggle-info" aria-expanded="false" aria-controls="${PREFIX}-info-panel" data-info-open="${esc(display.mobile.collapse)}" data-info-closed="${esc(display.mobile.expand)}">${esc(display.mobile.expand)}</button></div>`,
    floatWindowHtml({ prefix: PREFIX, float: display.float, common }),
    '</div>',
    `<div class="display-layer" data-display-overlay></div>`,
    toastHtml(common),
    '</section>',
  ].join('');

  let section = null;
  let refs = null;

  function queryData(name) {
    return section ? section.querySelector(`[data-display-${name}]`) : null;
  }

  function applyItem(item, displayState) {
    const active = item || null;
    const title = active ? active.title : display.title;
    const sub = active ? (active.subtitle ? `${active.id} · ${active.subtitle}` : active.id) : display.detail.subFallback;
    const summary = active ? (active.summary || '') : (displayState === 'error' ? display.error.text : display.detail.summaryFallback);
    refs.title.textContent = title;
    refs.sub.textContent = sub;
    refs.summary.textContent = summary;
    refs.barTitle.textContent = active ? active.title : display.title;
    refs.fieldId.textContent = active ? active.id : '—';
    refs.fieldCategory.textContent = active ? (active.category || '—') : '—';
    refs.fieldStatus.textContent = display.status[displayState] || display.status.idle;

    const tagParts = [];
    if (active && active.category) tagParts.push(`<span class="tag">${esc(active.category)}</span>`);
    if (active) {
      for (const highlight of active.highlights.slice(0, 2)) {
        tagParts.push(`<span class="tag tag--muted">${esc(highlight)}</span>`);
      }
    }
    refs.tags.innerHTML = tagParts.join('');

    if (active && active.highlights.length > 0) {
      refs.highlightsWrap.hidden = false;
      refs.highlights.innerHTML = active.highlights.map((highlight) => (
        `<div class="detail__row"><span class="detail__label">${icon('i-dot', 'icon--sm')}${esc(highlight)}</span></div>`
      )).join('');
    } else {
      refs.highlightsWrap.hidden = true;
      refs.highlights.innerHTML = '';
    }

    const hasSwitch = items.length > 0;
    refs.switchWrap.hidden = !hasSwitch;
    if (hasSwitch) {
      refs.switch.value = active && items.some((entry) => entry.id === active.id) ? active.id : '';
    }
  }

  function update(info = {}) {
    if (!section || !refs) return;
    const stateName = typeof info.state === 'string' ? info.state : 'idle';
    const error = info.error || null;
    if (typeof info.itemId === 'string' && info.itemId) currentItemId = info.itemId;
    const item = items.find((entry) => entry.id === currentItemId) || null;

    let mode;
    if (stateName === 'error') mode = 'error';
    else if (stateName === 'ready') mode = 'ready';
    else if (stateName === 'missing') mode = 'missing';
    else if (stateName === 'empty') mode = 'empty';
    else if (items.length === 0) mode = 'empty';
    else mode = 'loading';

    section.setAttribute('data-display-state', mode);
    const statusKey = mode === 'empty' ? 'empty' : (mode === 'missing' ? 'error' : (mode === 'loading' ? 'loading' : stateName));
    refs.status.textContent = display.status[statusKey] || display.status.idle;
    refs.overlay.hidden = mode === 'ready';
    refs.overlay.innerHTML = overlayHtml(ctx, { mode, error });
    applyItem(item, stateName);
    const ready = stateName === 'ready';
    for (const control of refs.controls) {
      if (control.tagName === 'BUTTON') control.disabled = !ready;
      else control.setAttribute('aria-disabled', ready ? 'false' : 'true');
    }
  }

  let currentItemId = activeId;

  function setup(sectionEl) {
    section = sectionEl;
    refs = {
      overlay: section.querySelector('[data-display-overlay]'),
      status: section.querySelector('[data-display-status]'),
      title: section.querySelector('[data-display-title]'),
      sub: section.querySelector('[data-display-sub]'),
      summary: section.querySelector('[data-display-summary]'),
      tags: section.querySelector('[data-display-tags]'),
      highlightsWrap: section.querySelector('[data-display-highlights-wrap]'),
      highlights: section.querySelector('[data-display-highlights]'),
      switchWrap: section.querySelector('[data-display-switch-wrap]'),
      switch: section.querySelector('[data-display-switch]'),
      barTitle: section.querySelector('[data-display-bar-title]'),
      fieldId: section.querySelector('[data-display-field-id]'),
      fieldCategory: section.querySelector('[data-display-field-category]'),
      fieldStatus: section.querySelector('[data-display-field-status]'),
      controls: section.querySelectorAll('[data-display-control]'),
    };
    // 初始为载入态（等待 index.js 创建展示模块并挂载）。
    update({ state: items.length === 0 ? 'empty' : 'loading', itemId: activeId });
  }

  function setActiveItemId(id) {
    if (typeof id === 'string' && id) currentItemId = id;
  }

  function getActiveItemId() {
    return currentItemId;
  }

  function destroy() {
    section = null;
    refs = null;
  }

  return { html, variant: 'default', setup, update, setActiveItemId, getActiveItemId, destroy };
}
