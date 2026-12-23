// 欢迎状态页（welcome）：全屏舞台 + 居中品牌徽章/标题/主次按钮 + 底部提示 + 右上主题与版本。
// 主按钮进入目录，次按钮进入登录占位（#86：登录仅中性视觉占位）。

import { esc, icon } from '../dom.js';
import { brandlineHtml, featuresHtml, orbitHtml, themeButtonHtml, toastHtml } from './shared.js';

/**
 * 创建欢迎页。
 * @param {{ content: Record<string, any> }} ctx 控制器上下文。
 * @returns {{ html: string }} 页面描述。
 */
export function createWelcomePage(ctx) {
  const { welcome, common } = ctx.content;
  const orbit = orbitHtml([
    { icon: 'i-cube' },
    { icon: 'i-layers', accent: true },
    { icon: 'i-monitor' },
    { icon: 'i-sparkles', accent: true },
  ], 'welcome__orbit');
  const html = [
    '<section class="frame mockup mockup--welcome" data-frame="welcome" data-state="welcome" data-variant="default">',
    `<div class="welcome__brand">${brandlineHtml(welcome.brandTitle, welcome.brandSub)}</div>`,
    '<div class="welcome__corner">',
    `<span class="watermark">${esc(welcome.watermark)}</span>`,
    themeButtonHtml(common),
    '</div>',
    '<div class="screen">',
    '<div class="stage-layer" aria-hidden="true"></div>',
    orbit,
    '<div class="welcome__content">',
    `<div class="welcome__emblem" aria-hidden="true"><span class="brand-mark brand-mark--xl">${icon('i-orbit', 'icon--xl')}</span></div>`,
    `<p class="welcome__eyebrow">${icon('i-sparkles', 'icon--sm')}${esc(welcome.eyebrow)}</p>`,
    `<h1 class="welcome__title">${esc(welcome.title)}</h1>`,
    `<p class="welcome__subtitle">${esc(welcome.subtitle)}</p>`,
    '<div class="welcome__actions">',
    `<button type="button" class="btn btn--primary btn--large welcome__enter" data-action="state" data-state="${esc(welcome.enter.to)}"><span>${esc(welcome.enter.label)}</span>${icon(welcome.enter.icon)}</button>`,
    `<button type="button" class="btn btn--ghost btn--large welcome__secondary" data-action="state" data-state="${esc(welcome.secondary.to)}">${icon(welcome.secondary.icon)}<span>${esc(welcome.secondary.label)}</span></button>`,
    '</div>',
    featuresHtml(welcome.features, 'welcome__features', welcome.title),
    '</div>',
    `<p class="welcome__hint">${icon('i-mouse', 'icon--sm')}${esc(welcome.hint)}</p>`,
    '</div>',
    toastHtml(common),
    '</section>',
  ].join('');
  return { html, variant: 'default' };
}
