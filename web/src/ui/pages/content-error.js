// 界面内容数据加载失败时的兜底错误屏。
// 此时 ui-content.json 不可用（缺失 / 非法 JSON / schemaVersion 不符 / 结构不合法），无法从数据取文案，
// 因此这里保留最小必要的兜底文案；错误代码与说明来自 shared 抛出的 Stage3Error，重试按钮重新读取数据。
// 这是唯一允许出现固定中文提示的页面模板，其余页面的可见文案全部来自 ui-content.json。

import { esc, icon } from '../dom.js';
import { orbitHtml, toastHtml } from './shared.js';

/**
 * 创建内容数据错误屏。
 * @param {{ error: {code?: string, message?: string}|null }} ctx 控制器上下文。
 * @returns {{ html: string }} 页面描述。
 */
export function createContentErrorPage(ctx) {
  const error = ctx.error || {};
  const code = typeof error.code === 'string' ? error.code : 'CONTENT_ERROR';
  const message = typeof error.message === 'string' && error.message.trim()
    ? error.message
    : '未能读取或校验界面内容数据。';
  const orbit = orbitHtml([
    { icon: 'i-alert' },
    { icon: 'i-refresh', accent: true },
    { icon: 'i-database' },
    { icon: 'i-shield-lock', accent: true },
  ], 'loading__orbit');
  const html = [
    '<section class="frame mockup mockup--loading" data-frame="content-error" data-state="content-error" data-variant="failed">',
    '<div class="screen">',
    '<div class="stage-layer" aria-hidden="true"></div>',
    orbit,
    '<div class="loading__brandline"><span class="brand-mark" aria-hidden="true">' + icon('i-orbit') + '</span><div class="brand-text"><span class="brand-text__title">Framework Runtime</span><span class="brand-text__sub">STAGE 3 · CONTENT DATA ERROR</span></div></div>',
    '<div class="loading__content">',
    '<div class="panel loading__card loading__card--error" role="alert">',
    `<div class="loading__icon-orbit" aria-hidden="true"><span class="loading__icon">${icon('i-alert', 'icon--lg')}</span></div>`,
    `<h1 class="loading__title">界面内容加载失败</h1>`,
    `<p class="loading__text">未能读取或校验界面内容数据（ui-content.json）；请检查数据文件后重试。</p>`,
    `<p class="loading__text">${esc(message)}</p>`,
    `<span class="loading__code">${icon('i-command', 'icon--sm')}${esc(code)}</span>`,
    `<div class="loading__actions"><button type="button" class="btn btn--primary" data-action="reload">${icon('i-refresh', 'icon--sm')}重新加载界面数据</button></div>`,
    '</div>',
    '</div>',
    '</div>',
    toastHtml({ dismissToast: '关闭提示', toastDefault: '操作已触发（界面演示）' }),
    '</section>',
  ].join('');
  return { html, variant: 'failed' };
}
