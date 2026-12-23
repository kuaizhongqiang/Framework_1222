// 任务状态页（task）：running（主态）/ paused / done 三个静态外壳。
// 阶段 3 只提供任务 HUD 骨架与占位：步骤轨、提示、读数、字幕、操作坞、状态卡均由 ui-content.json 的占位文案驱动，
// 不实现步骤条件、步骤状态机、任务推进或计分；暂停/完成只是可切换的静态变体（供界面评审），按钮不推进任何业务。

import { esc, icon, list } from '../dom.js';
import { floatWindowHtml, themeButtonHtml, toastHtml, toolsHtml } from './shared.js';

const VARIANTS = new Set(['running', 'paused', 'done']);

function actionButtonHtml(action, primary) {
  const raw = typeof action.action === 'string' ? action.action : '';
  let attrs;
  if (raw.startsWith('task-variant:')) {
    attrs = `data-action="variant" data-variant="${esc(raw.slice('task-variant:'.length))}"`;
  } else if (raw.startsWith('state:')) {
    attrs = `data-action="state" data-state="${esc(raw.slice(6))}"`;
  } else {
    attrs = `data-action="toast" data-toast="${esc(action.toast || '')}"`;
  }
  return `<button type="button" class="${primary ? 'btn btn--primary' : 'btn btn--ghost'}" ${attrs}>${icon(action.icon, 'icon--sm')}${esc(action.label)}</button>`;
}

function stepsHtml(task, variant) {
  const meta = task.rail.meta || {};
  return list(task.rail.steps).map((step, index) => {
    let status;
    let metaText;
    if (variant === 'done') {
      status = 'done';
      metaText = meta.done;
    } else if (index === 0) {
      status = 'done';
      metaText = meta.done;
    } else if (index === 1) {
      status = 'current';
      metaText = variant === 'paused' ? meta.paused : meta.current;
    } else {
      status = 'todo';
      metaText = meta.todo;
    }
    const dot = status === 'done' ? icon('i-check', 'icon--sm') : String(index + 1);
    const current = status === 'current' ? ' aria-current="step"' : '';
    return `<div class="step step--${status}"${current}><span class="step__dot">${dot}</span><div class="step__body"><span class="step__title">${esc(step.title)}</span><span class="step__meta">${esc(metaText || '')}</span></div></div>`;
  }).join('');
}

function rightBarHtml(task, common, { variant, prefix }) {
  const parts = [];
  const timer = `<span class="hud-bar__timer hud-action--secondary">${icon('i-clock', 'icon--sm')}${esc(task.timer)}</span>`;
  if (variant === 'running') {
    for (const action of list(task.topActions)) {
      parts.push(`<button type="button" class="btn btn--icon btn--quiet btn--round hud-action--secondary" data-action="toast" data-toast="${esc(action.toast || '')}" aria-label="${esc(action.label)}">${icon(action.icon, action.thick ? 'icon--thick' : '')}</button>`);
    }
    parts.push(timer);
    parts.push('<span class="divider hud-action--secondary" aria-hidden="true"></span>');
    parts.push(themeButtonHtml(common, 'hud-action--secondary'));
    parts.push(`<button type="button" class="btn btn--icon btn--quiet btn--round hud-action--secondary" data-action="toggle-float" aria-expanded="false" aria-controls="${prefix}-float" aria-label="${esc(task.float.name)}">${icon('i-help')}</button>`);
  } else {
    if (variant === 'paused' && task.resume) {
      parts.push(`<button type="button" class="btn btn--icon btn--quiet btn--round hud-action--secondary" data-action="toast" data-toast="${esc(task.resume.toast || '')}" aria-label="${esc(task.resume.label)}">${icon(task.resume.icon)}</button>`);
    }
    parts.push(timer);
    if (variant === 'paused') {
      parts.push('<span class="divider hud-action--secondary" aria-hidden="true"></span>');
    }
    parts.push(themeButtonHtml(common, 'hud-action--secondary'));
  }
  parts.push(`<button type="button" class="btn btn--icon btn--quiet btn--round hud-action--more" data-action="toast" data-toast="${esc(task.moreToast)}" aria-label="${esc(task.moreLabel)}">${icon('i-more')}</button>`);
  return parts.join('');
}

function dockHtml(task, variant, dockAria) {
  const dock = task.dock || {};
  const buttons = [];
  buttons.push(`<button type="button" class="dock__btn" data-action="toast" data-toast="${esc(dock.layers.toast)}" aria-label="${esc(dock.layers.label)}">${icon(dock.layers.icon)}</button>`);
  if (variant === 'running') {
    buttons.push(`<button type="button" class="dock__btn" data-action="toast" data-toast="${esc(dock.tips.toast)}" aria-label="${esc(dock.tips.label)}">${icon(dock.tips.icon)}</button>`);
  }
  if (variant !== 'done') {
    buttons.push(`<button type="button" class="dock__btn" data-action="toast" data-toast="${esc(dock.settings.toast)}" aria-label="${esc(dock.settings.label)}">${icon(dock.settings.icon)}</button>`);
  }
  buttons.push('<span class="dock__divider" aria-hidden="true"></span>');
  const primary = task.dockPrimary[variant];
  buttons.push(`<button type="button" class="dock__primary" data-action="toast" data-toast="${esc(primary.toast)}" aria-label="${esc(primary.label)}">${icon(primary.icon)}</button>`);
  return `<div class="dock" role="group" aria-label="${esc(dockAria)}">${buttons.join('')}</div>`;
}

/**
 * 创建任务页。
 * @param {{ content: Record<string, any> }} ctx 控制器上下文。
 * @param {{ variant?: string }} [options] variant: running | paused | done。
 * @returns {{ html: string, variant: string }} 页面描述。
 */
export function createTaskPage(ctx, options = {}) {
  const { task, common } = ctx.content;
  const variant = VARIANTS.has(options.variant) ? options.variant : 'running';
  const prefix = `task-${variant}`;
  const readout = task.readout;
  const tips = task.tips;
  const mobile = task.mobile;
  const railProgress = Number(variant === 'done' ? task.rail.progressDone : task.rail.progress) || 0;
  const railProgressText = variant === 'done' ? task.rail.progressDoneValue : task.rail.progressValue;

  const readoutLegend = list(readout.legend).map((label, index) => (
    `<span class="readout__swatch${index === 1 ? ' readout__swatch--muted' : ''}" aria-hidden="true"></span><span>${esc(label)}</span>`
  )).join('');
  const readoutRows = list(readout.rows).map((row) => (
    `<div class="detail__row"><span class="detail__label">${icon('i-dot', 'icon--sm')}${esc(row.label)}</span><span class="detail__value">${esc(row.value)}</span></div>`
  )).join('');
  const legendHtml = variant === 'running'
    ? readoutLegend
    : `<span class="readout__swatch" aria-hidden="true"></span><span>${esc(list(readout.legend)[0] || '')}</span>`;

  const readoutParts = [];
  if (variant === 'running') {
    readoutParts.push(`<div class="readout__wave" aria-hidden="true">${icon('i-activity', 'icon--xl')}<span class="readout__wave-line"></span></div>`);
  }
  readoutParts.push(`<div class="task__readout"><div class="readout__value-row"><span class="readout__number">${esc(readout.number)}</span><span class="readout__unit">${esc(readout.unit)}</span></div><div class="readout__range">${esc(readout.range)}</div></div>`);
  readoutParts.push(`<div class="readout__legend">${legendHtml}</div>`);
  if (variant === 'running') {
    readoutParts.push(`<div class="detail__list">${readoutRows}</div>`);
  }

  let stateLayer = '';
  if (variant !== 'running' && task.stateCards && task.stateCards[variant]) {
    const card = task.stateCards[variant];
    stateLayer = [
      '<div class="state-layer">',
      `<div class="panel state-card" role="dialog" aria-modal="true" aria-labelledby="${prefix}-state-title">`,
      `<span class="state-card__icon" aria-hidden="true">${icon(card.icon, 'icon--lg')}</span>`,
      `<h2 class="state-card__title" id="${prefix}-state-title">${esc(card.title)}</h2>`,
      `<p class="state-card__text">${esc(card.text)}</p>`,
      `<span class="state-card__meta">${esc(card.meta)}</span>`,
      `<div class="state-card__actions">${actionButtonHtml(card.primary, true)}${actionButtonHtml(card.secondary, false)}</div>`,
      '</div>',
      '</div>',
    ].join('');
  }

  const html = [
    `<section class="frame mockup mockup--task" data-frame="task-${variant}" data-state="task" data-variant="${variant}" data-task-state="${variant}">`,
    '<div class="stage-layer stage-layer--host" data-task-host="unity-webgl">',
    '<div class="host-placeholder">',
    `<span class="host-placeholder__mark" aria-hidden="true">${icon('i-clipboard', 'icon--xl')}</span>`,
    `<p class="host-placeholder__title">${esc(task.host.title)}</p>`,
    `<p class="host-placeholder__text">${esc(task.host.text)}</p>`,
    '</div>',
    '</div>',
    `<div class="hud"${variant === 'running' ? '' : ' inert'}>`,
    '<div class="hud__bars">',
    '<div class="panel panel--hud-bar hud__bar--left">',
    `<button type="button" class="btn btn--icon btn--quiet btn--round" data-action="state" data-state="catalog" aria-label="${esc(task.backLabel)}">${icon('i-back')}</button>`,
    '<span class="divider" aria-hidden="true"></span>',
    `<div class="hud-bar__titles"><span class="hud-bar__title">${esc(task.title)}</span><span class="hud-bar__sub">${esc(task.sub[variant])}</span></div>`,
    '</div>',
    `<div class="panel panel--hud-bar hud__bar--right">${rightBarHtml(task, common, { variant, prefix })}</div>`,
    '</div>',
    variant === 'running' ? toolsHtml(task.tools, task.toolsAria) : '',
    `<span class="stage-badge">${icon('i-cube', 'icon--sm')}${esc(task.badge)}</span>`,
    `<aside class="panel panel--rail hud__rail" aria-label="${esc(task.rail.aria)}">`,
    `<div class="panel__head"><span class="panel__title">${icon('i-clipboard', 'icon--sm')}${esc(task.rail.title)}</span><span class="panel__hint">${variant === 'done' ? '3 / 3' : '1 / 3'}</span></div>`,
    variant !== 'done'
      ? `<div class="rail__progress"><div class="rail__progress-meta"><span>${esc(task.rail.progressLabel)}</span><span>${esc(railProgressText)}</span></div><div class="progress progress--thin"><div class="progress__fill" style="--progress-value: ${railProgress}%"></div></div></div>`
      : '',
    `<div class="steps">${stepsHtml(task, variant)}</div>`,
    '</aside>',
    `<aside class="panel panel--readout hud__readout" aria-label="${esc(readout.aria)}">`,
    `<div class="panel__head"><span class="panel__title">${icon('i-gauge', 'icon--sm')}${esc(readout.title)}</span><span class="panel__hint">${esc(readout.hints[variant])}</span></div>`,
    readoutParts.join(''),
    '</aside>',
    `<aside class="panel panel--tips hud__tips" id="${prefix}-info-panel" aria-label="${esc(tips.aria)}">`,
    `<div class="tips__head"><span class="tips__kind">${icon('i-lightbulb', 'icon--sm')}${esc(tips.kind)}</span><span class="tag tag--muted">${esc(tips.tags[variant])}</span></div>`,
    `<h2 class="tips__title">${esc(tips.title)}</h2>`,
    `<p class="tips__text">${esc(tips.texts[variant])}</p>`,
    variant === 'running'
      ? `<div class="tips__answer">${icon('i-book', 'icon--sm')}<span>${esc(tips.answer)}</span></div><div class="tips__actions"><button type="button" class="btn btn--ghost btn--small" data-action="toast" data-toast="${esc(tips.action.toast)}">${icon(tips.action.icon, 'icon--sm')}${esc(tips.action.label)}</button></div>`
      : '',
    '</aside>',
    `<p class="caption"><span class="caption__text">${esc(task.captions[variant])}</span></p>`,
    dockHtml(task, variant, task.dockAria),
    `<div class="hud-mobile-bar"><span class="hud-mobile-bar__text">${esc(mobile.texts[variant])}</span><button type="button" class="btn btn--small btn--ghost" data-action="toggle-info" aria-expanded="false" aria-controls="${prefix}-info-panel" data-info-open="${esc(mobile.collapse)}" data-info-closed="${esc(mobile.expand)}">${esc(mobile.expand)}</button></div>`,
    variant === 'running' ? floatWindowHtml({ prefix: 'task', float: task.float, common }) : '',
    '</div>',
    stateLayer,
    toastHtml(common),
    '</section>',
  ].join('');
  return { html, variant };
}
