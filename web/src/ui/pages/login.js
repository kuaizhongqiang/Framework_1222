// 登录状态页（login）：default（主态）/ error（错误子态）。
// #86：仅中性视觉占位与错误态样式演示；不实现输入校验、认证、账号体系或页面跳转。
// 主按钮只触发“仅界面演示”提示；行内“查看错误态 / 返回默认态”按钮仅切换静态样式。

import { esc, icon, list } from '../dom.js';
import { brandlineHtml, orbitHtml, themeButtonHtml, toastHtml } from './shared.js';

function fieldsHtml(login, isError) {
  return list(login.fields).map((field, index) => {
    const id = esc(field.id);
    const describedBy = isError ? ' aria-describedby="login-field-error"' : '';
    const invalid = isError ? ' aria-invalid="true"' : '';
    const errorText = isError && index === login.fields.length - 1
      ? `<p class="field__error" id="login-field-error">${icon('i-alert', 'icon--sm')}${esc(login.fieldError)}</p>`
      : '';
    return [
      '<div class="field">',
      `<label class="field__label" for="${id}">${esc(field.label)}</label>`,
      '<div class="field__control">',
      icon(field.icon, 'field__icon'),
      `<input class="input input--with-icon" id="${id}" name="${id}" type="${esc(field.type === 'password' ? 'password' : 'text')}" autocomplete="off" placeholder="${esc(field.placeholder)}"${invalid}${describedBy}>`,
      '</div>',
      errorText,
      '</div>',
    ].join('');
  }).join('');
}

function featuresHtml(login) {
  return list(login.features).map((feature) => [
    '<li class="login__feature">',
    `<span class="icon-badge${feature.accent ? ' icon-badge--accent' : ''}" aria-hidden="true">${icon(feature.icon)}</span>`,
    `<span class="login__feature-text"><span class="login__feature-title">${esc(feature.title)}</span><span class="login__feature-sub">${esc(feature.sub)}</span></span>`,
    '</li>',
  ].join('')).join('');
}

/**
 * 创建登录页。
 * @param {{ content: Record<string, any> }} ctx 控制器上下文。
 * @param {{ variant?: string }} [options] variant: default | error。
 * @returns {{ html: string, variant: string }} 页面描述。
 */
export function createLoginPage(ctx, options = {}) {
  const { login, common } = ctx.content;
  const isError = options.variant === 'error';
  const variant = isError ? 'error' : 'default';
  const orbit = orbitHtml([
    { icon: 'i-shield' },
    { icon: 'i-key', accent: true },
    { icon: isError ? 'i-alert' : 'i-layers' },
    { icon: isError ? 'i-refresh' : 'i-sparkles', accent: true },
  ], 'login__aside-orbit', 'icon--sm');
  const primary = isError ? login.primaryError : login.primary;
  const toggleLabel = isError ? login.toggleDefault : login.toggleError;
  const toggleTarget = isError ? 'default' : 'error';
  const html = [
    `<section class="frame mockup mockup--login" data-frame="${isError ? 'login-error' : 'login'}" data-state="login" data-variant="${variant}">`,
    '<div class="screen">',
    '<div class="stage-layer" aria-hidden="true"></div>',
    '<div class="login__wrap">',
    `<div class="panel login__card${isError ? ' login__card--error' : ''}">`,
    `<aside class="login__aside" aria-label="${esc(login.asideAria)}">`,
    `<div class="login__brand">${brandlineHtml(login.brandTitle, isError ? login.brandSubError : login.brandSub, 'brand-mark brand-mark--lg', 'brand-text__title')}</div>`,
    orbit,
    `<p class="login__aside-lead">${esc(login.asideLead)}</p>`,
    `<ul class="login__features" aria-label="${esc(login.featuresAria)}">${featuresHtml(login)}</ul>`,
    '</aside>',
    '<div class="login__form-col">',
    '<div class="login__head">',
    `<h1 class="login__title">${esc(login.title)}</h1>`,
    `<p class="login__text">${esc(isError ? login.textError : login.text)}</p>`,
    '</div>',
    isError ? `<div class="login__alert" role="alert">${icon('i-alert')}<span>${esc(login.alert)}</span></div>` : '',
    `<div class="form" role="group" aria-label="${esc(isError ? login.formAriaError : login.formAria)}">`,
    fieldsHtml(login, isError),
    '<div class="login__row">',
    `<label class="check"><input class="check__box" type="checkbox"> ${esc(login.remember)}</label>`,
    '<div class="hud-bar__actions">',
    `<button type="button" class="btn btn--quiet btn--small" data-action="toast" data-toast="${esc(login.help.toast)}">${icon(login.help.icon, 'icon--sm')}${esc(login.help.label)}</button>`,
    `<button type="button" class="btn btn--quiet btn--small" data-action="variant" data-variant="${toggleTarget}">${icon('i-refresh', 'icon--sm')}${esc(toggleLabel)}</button>`,
    '</div>',
    '</div>',
    '<div class="login__actions">',
    `<button type="button" class="btn btn--primary btn--large" data-action="login-primary" data-toast="${esc(isError ? login.primaryErrorToast : login.primaryToast)}">${icon(primary.icon)}${esc(primary.label)}</button>`,
    `<button type="button" class="btn btn--ghost btn--large" data-action="state" data-state="${esc(login.secondary.to)}">${icon(login.secondary.icon)}${esc(login.secondary.label)}</button>`,
    '</div>',
    '</div>',
    '</div>',
    '</div>',
    '</div>',
    '<footer class="login__foot">',
    `<span class="login__foot-group">${icon('i-shield-lock', 'icon--sm')}${esc(login.foot)}</span>`,
    themeButtonHtml(common),
    '</footer>',
    '</div>',
    toastHtml(common),
    '</section>',
  ].join('');
  return { html, variant };
}
