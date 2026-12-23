// 载入状态页（loading）：progress（主态）/ failed（失败子态）。
// 界面状态演示：展示环、进度条、状态文案、页脚元信息；失败子态提供重试（重新读取界面数据）与返回入口。
// 不接真实 WebGL / 资源加载器；进度数值来自 ui-content.json 的演示值。

import { esc, icon, list } from '../dom.js';
import { actionButtonsHtml, brandlineHtml, featuresHtml, orbitHtml, toastHtml } from './shared.js';

function clampPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function footGroupHtml(items) {
  return list(items).map((item) => (
    `<span class="loading__foot-item">${icon(item.icon, 'icon--sm')}${esc(item.text)}</span>`
  )).join('');
}

function progressHtml(content) {
  const data = content.loading.progress;
  const value = clampPercent(data.ringValue);
  const orbit = orbitHtml([
    { icon: 'i-database' },
    { icon: 'i-layers', accent: true },
    { icon: 'i-shield' },
    { icon: 'i-cpu', accent: true },
  ], 'loading__orbit');
  return [
    `<section class="frame mockup mockup--loading" data-frame="loading-progress" data-state="loading" data-variant="progress">`,
    '<div class="screen">',
    '<div class="stage-layer" aria-hidden="true"></div>',
    orbit,
    `<div class="loading__brandline">${brandlineHtml(data.brandTitle, data.brandSub)}</div>`,
    '<div class="loading__content">',
    '<div class="panel loading__card">',
    '<div class="loading__ring-wrap">',
    `<div class="ring" style="--ring-value: ${value}%" aria-hidden="true">`,
    `<div class="ring__content"><span class="ring__value">${value}%</span><span class="ring__label">${esc(data.ringLabel)}</span></div>`,
    '</div>',
    `<span class="loading__ring-badge" aria-hidden="true">${icon('i-loader', 'icon--sm')}</span>`,
    '</div>',
    `<p class="loading__eyebrow">${icon('i-sparkles', 'icon--sm')}${esc(data.eyebrow)}</p>`,
    `<h1 class="loading__title">${esc(data.title)}</h1>`,
    `<p class="loading__text">${esc(data.text)}</p>`,
    featuresHtml(data.features, 'loading__features', data.progressLabel),
    '<div class="loading__progress-wrap">',
    `<div class="progress progress--flow" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value}" aria-label="${esc(data.progressLabel)}">`,
    `<div class="progress__fill" style="--progress-value: ${value}%"></div>`,
    '</div>',
    `<div class="loading__status"><span>${esc(data.statusText)}</span><span class="loading__status-value">${esc(data.statusValue)}</span></div>`,
    '</div>',
    `<div class="loading__actions">${actionButtonsHtml(data.actions)}</div>`,
    '</div>',
    '</div>',
    '<footer class="loading__foot">',
    `<div class="loading__foot-group">${footGroupHtml(data.footLeft)}</div>`,
    `<div class="loading__foot-group">${footGroupHtml(data.footRight)}</div>`,
    '</footer>',
    '</div>',
    toastHtml(content.common),
    '</section>',
  ].join('');
}

function failedHtml(content) {
  const data = content.loading.failed;
  const orbit = orbitHtml([
    { icon: 'i-alert' },
    { icon: 'i-refresh', accent: true },
    { icon: 'i-monitor' },
    { icon: 'i-shield-lock', accent: true },
  ], 'loading__orbit');
  return [
    `<section class="frame mockup mockup--loading" data-frame="loading-failed" data-state="loading" data-variant="failed">`,
    '<div class="screen">',
    '<div class="stage-layer" aria-hidden="true"></div>',
    orbit,
    `<div class="loading__brandline">${brandlineHtml(data.brandTitle, data.brandSub)}</div>`,
    '<div class="loading__content">',
    '<div class="panel loading__card loading__card--error">',
    `<div class="loading__icon-orbit" aria-hidden="true"><span class="loading__icon">${icon('i-alert', 'icon--lg')}</span></div>`,
    `<p class="loading__eyebrow">${icon('i-sparkles', 'icon--sm')}${esc(data.eyebrow)}</p>`,
    `<h1 class="loading__title">${esc(data.title)}</h1>`,
    `<p class="loading__text">${esc(data.text)}</p>`,
    `<span class="loading__code">${icon('i-command', 'icon--sm')}${esc(data.code)}</span>`,
    `<div class="loading__actions">${actionButtonsHtml(data.actions)}</div>`,
    '</div>',
    '</div>',
    '<footer class="loading__foot">',
    `<div class="loading__foot-group">${footGroupHtml(data.footLeft)}</div>`,
    `<div class="loading__foot-group">${footGroupHtml(data.footRight)}</div>`,
    '</footer>',
    '</div>',
    toastHtml(content.common),
    '</section>',
  ].join('');
}

/**
 * 创建载入页。
 * @param {{ content: Record<string, any> }} ctx 控制器上下文。
 * @param {{ variant?: string }} [options] variant: progress | failed。
 * @returns {{ html: string }} 页面描述。
 */
export function createLoadingPage(ctx, options = {}) {
  const variant = options.variant === 'failed' ? 'failed' : 'progress';
  return {
    html: variant === 'failed' ? failedHtml(ctx.content) : progressHtml(ctx.content),
    variant,
  };
}
