// 目录 / 主菜单（catalog）：读取 display-items.json 的 items 生成左侧索引轨 + 伪三维卡片轮转 + 底部刻度。
// 交互：点击侧卡/索引、上一张/下一张、← → 键、滚轮、指针左右拖拽切换当前卡；点击当前卡（或 Enter/Space）打开对应展示条目。
// 数据为空时进入空态；display-items.json 读取/校验失败时进入可见错误态（可重试）。搜索框按标题/副标/分类过滤当前条目。
// 参考阶段 2 样张的伪三维卡组（docs/design/mockups/styles/screens/catalog.css 与 mockups.js），不绑定真实路由或权限。

import { esc, icon, list } from '../dom.js';
import { actionButtonsHtml, featuresHtml, orbitHtml, themeButtonHtml, toastHtml } from './shared.js';

const GLYPHS = ['i-compass', 'i-gauge', 'i-radar', 'i-target', 'i-cuboid', 'i-cubes', 'i-workflow', 'i-blocks', 'i-presentation', 'i-monitor', 'i-scroll', 'i-sparkles'];
const RAIL_ICONS = ['i-compass', 'i-gauge', 'i-radar', 'i-target', 'i-cuboid', 'i-cubes', 'i-workflow', 'i-blocks', 'i-presentation', 'i-monitor', 'i-scroll', 'i-sparkles'];

function pad2(value) {
  return value < 10 ? '0' + value : String(value);
}

function glyphFor(index) {
  return GLYPHS[index % GLYPHS.length];
}

function deckWrap(distance, total) {
  if (distance > total / 2) return distance - total;
  if (distance < -total / 2) return distance + total;
  return distance;
}

// 相对当前卡的伪三维位移（% / px / deg / scale），与阶段 2 样张同一组几何值。
function deckConfig(distance) {
  const abs = Math.abs(distance);
  if (abs === 0) return { x: 0, z: 0, ry: 0, scale: 1 };
  if (abs === 1) return { x: distance > 0 ? 72 : -72, z: -110, ry: distance > 0 ? -30 : 30, scale: 0.84 };
  if (abs === 2) return { x: distance > 0 ? 126 : -126, z: -240, ry: distance > 0 ? -38 : 38, scale: 0.72 };
  return { x: distance > 0 ? 168 : -168, z: -360, ry: 0, scale: 0.68 };
}

function topbarHtml(catalog, common, { showDrawer, brandSub, search }) {
  return [
    '<header class="panel panel--topbar app__topbar">',
    '<div class="topbar__brand">',
    showDrawer
      ? `<button type="button" class="btn btn--icon btn--quiet btn--round topbar__drawer-btn" data-action="toggle-drawer" aria-expanded="false" aria-controls="catalog-sidebar" aria-label="${esc(catalog.drawerOpen)}">${icon('i-menu')}</button>`
      : '',
    `<span class="brand-mark" aria-hidden="true">${icon('i-orbit')}</span>`,
    `<div class="brand-text"><span class="brand-text__title">${esc(catalog.brandTitle)}</span><span class="brand-text__sub">${esc(brandSub)}</span></div>`,
    '</div>',
    '<div class="topbar__actions">',
    search
      ? `<label class="topbar__search" aria-label="${esc(catalog.searchLabel)}">${icon('i-search')}<input class="input" type="search" id="catalog-search" data-catalog-search placeholder="${esc(catalog.searchPlaceholder)}" autocomplete="off"></label>`
      : '',
    themeButtonHtml(common),
    '<button type="button" class="btn btn--icon btn--quiet btn--round" data-action="toast" data-toast="' + esc(catalog.moreActions?.[0]?.toast || common.toastDefault || '') + '" aria-label="' + esc(catalog.moreActions?.[0]?.label || common.help || '') + '">' + icon(catalog.moreActions?.[0]?.icon || 'i-help') + '</button>',
    `<span class="avatar" aria-hidden="true">${esc(catalog.avatar || '')}</span>`,
    '</div>',
    '</header>',
  ].join('');
}

function statusbarHtml(catalog) {
  const status = catalog.status || {};
  return [
    '<footer class="statusbar app__statusbar">',
    `<div class="statusbar__group"><span class="statusbar__dot" aria-hidden="true"></span><span class="statusbar__item">${icon('i-activity', 'icon--sm')}<span>${esc(status.version)}</span></span></div>`,
    '<div class="statusbar__group">',
    `<span class="statusbar__item statusbar__item--optional">${icon('i-database', 'icon--sm')}<span>${esc(status.source)}</span></span>`,
    `<span class="statusbar__item">${icon('i-cpu', 'icon--sm')}<span>${esc(status.state)}</span></span>`,
    '</div>',
    '</footer>',
  ].join('');
}

function demoNavItemsHtml(demoNav) {
  return list(demoNav?.items).map((item) => (
    `<button type="button" class="btn btn--ghost btn--small" data-action="state" data-state="${esc(item.to)}">${icon(item.icon, 'icon--sm')}${esc(item.label)}</button>`
  )).join('');
}

function emptyViewHtml(catalog) {
  const empty = catalog.empty;
  const orbit = orbitHtml([
    { icon: 'i-refresh' },
    { icon: 'i-search', accent: true },
    { icon: 'i-cubes' },
    { icon: 'i-sparkles', accent: true },
  ], 'menu-empty__orbit', 'icon--sm');
  return [
    '<div class="menu-empty" data-catalog-empty hidden>',
    orbit,
    `<span class="menu-empty__core" aria-hidden="true">${icon('i-cubes', 'icon--xl')}</span>`,
    `<p class="menu-empty__eyebrow">${icon('i-radar', 'icon--sm')}${esc(empty.eyebrow)}</p>`,
    `<h1 class="menu-empty__title">${esc(empty.title)}</h1>`,
    `<p class="menu-empty__text">${esc(empty.text)}</p>`,
    `<div class="menu-empty__actions">${actionButtonsHtml(empty.actions)}</div>`,
    featuresHtml(empty.features, 'menu-empty__features', empty.title),
    '</div>',
  ].join('');
}

/**
 * 空态 / 错误态应用壳（与主菜单同一视觉壳，无侧栏与卡组）。
 * @param {Record<string, any>} catalog 目录文案。
 * @param {Record<string, any>} common 通用文案。
 * @param {'empty'|'error'} mode 模式。
 * @returns {string} HTML。
 */
function shellStateHtml(catalog, common, mode) {
  const data = mode === 'error' ? catalog.error : catalog.empty;
  const orbit = orbitHtml([
    { icon: 'i-refresh' },
    { icon: mode === 'error' ? 'i-alert' : 'i-search', accent: true },
    { icon: mode === 'error' ? 'i-database' : 'i-cubes' },
    { icon: 'i-sparkles', accent: true },
  ], 'menu-empty__orbit', 'icon--sm');
  const demoNav = catalog.demoNav || {};
  return [
    `<section class="frame mockup mockup--catalog" data-frame="catalog-${mode}" data-state="catalog" data-variant="${mode}">`,
    '<div class="app app--menu app--menu-empty">',
    topbarHtml(catalog, common, { showDrawer: false, brandSub: catalog.brandSubEmpty || catalog.brandSub, search: false }),
    '<div class="app__body">',
    '<main class="panel app__main menu-empty">',
    orbit,
    `<span class="menu-empty__core" aria-hidden="true">${icon(mode === 'error' ? 'i-alert' : 'i-cubes', 'icon--xl')}</span>`,
    `<p class="menu-empty__eyebrow">${icon(mode === 'error' ? 'i-alert' : 'i-radar', 'icon--sm')}${esc(data.eyebrow)}</p>`,
    `<h1 class="menu-empty__title">${esc(data.title)}</h1>`,
    `<p class="menu-empty__text">${esc(data.text)}</p>`,
    `<div class="menu-empty__actions">${actionButtonsHtml(data.actions)}</div>`,
    featuresHtml(data.features, 'menu-empty__features', data.title),
    `<div class="menu-empty__actions" role="group" aria-label="${esc(demoNav.aria || '')}">${demoNavItemsHtml(demoNav)}</div>`,
    '</main>',
    '</div>',
    statusbarHtml(catalog),
    '</div>',
    toastHtml(common),
    '</section>',
  ].join('');
}

/**
 * 创建目录页。
 * @param {{ content: Record<string, any>, items: Array<Record<string, any>>, itemsError?: (null|{code:string,message:string}) }} ctx 控制器上下文。
 * @returns {{ html: string, variant: string, setup?: Function, handleAction?: Function, handleKeydown?: Function, setQuery?: Function, destroy?: Function }} 页面描述。
 */
export function createCatalogPage(ctx) {
  const { catalog, common } = ctx.content;
  const items = Array.isArray(ctx.items) ? ctx.items.slice() : [];

  if (ctx.itemsError) {
    return { html: shellStateHtml(catalog, common, 'error'), variant: 'error' };
  }
  if (items.length === 0) {
    return { html: shellStateHtml(catalog, common, 'empty'), variant: 'empty' };
  }

  const state = {
    query: '',
    visible: items.slice(),
    current: 0,
  };
  let section = null;
  let refs = null;
  let abort = new AbortController();
  let suppressClickUntil = 0;
  let wheelLock = 0;

  const orbit = orbitHtml([
    { icon: 'i-compass' },
    { icon: 'i-cube', accent: true },
    { icon: 'i-cubes' },
    { icon: 'i-sparkles', accent: true },
  ], 'deck__orbit', 'icon--sm');
  const hints = list(catalog.hints).map((hint) => `<span>${icon(hint.icon, 'icon--sm')}${esc(hint.text)}</span>`).join('');
  const demoNav = catalog.demoNav || {};
  const demoButtons = demoNavItemsHtml(demoNav);

  const html = [
    '<section class="frame mockup mockup--catalog" data-frame="catalog" data-state="catalog" data-variant="default">',
    '<div class="app app--menu">',
    topbarHtml(catalog, common, { showDrawer: true, brandSub: catalog.brandSub, search: true }),
    '<div class="app__body">',
    `<aside class="panel panel--rail app__sidebar menu__rail" id="catalog-sidebar" aria-label="${esc(catalog.indexAria)}">`,
    '<div class="panel__head">',
    `<span class="panel__title">${icon('i-grid', 'icon--sm')}${esc(catalog.indexTitle)}</span>`,
    '<div class="hud-bar__actions">',
    '<span class="panel__hint" data-catalog-count></span>',
    `<button type="button" class="btn btn--icon btn--quiet btn--round sidebar__close" data-action="toggle-drawer" aria-expanded="false" aria-controls="catalog-sidebar" aria-label="${esc(catalog.drawerClose)}">${icon('i-x', 'icon--sm')}</button>`,
    '</div>',
    '</div>',
    '<div class="menu-rail">',
    '<div class="menu-rail__track" aria-hidden="true"><span class="menu-rail__fill" data-menu-rail-fill></span></div>',
    `<div class="menu-rail__list" role="group" aria-label="${esc(catalog.indexAria)}" data-catalog-rail></div>`,
    '</div>',
    `<div class="menu-demo" role="group" aria-label="${esc(demoNav.aria || '')}">`,
    `<span class="menu-demo__title">${esc(demoNav.title || '')}</span>`,
    `<div class="menu-demo__list">${demoButtons}</div>`,
    '</div>',
    '<div class="panel__foot menu__rail-foot">',
    '<div class="rail__progress">',
    `<div class="rail__progress-meta"><span>${esc(catalog.railPosition)}</span><span data-menu-position></span></div>`,
    '<div class="progress progress--thin"><div class="progress__fill" data-menu-progress></div></div>',
    '</div>',
    '</div>',
    '</aside>',
    '<main class="panel app__main menu__main">',
    '<div class="menu__head" data-catalog-head>',
    '<div class="menu__heading">',
    `<p class="menu__eyebrow">${icon('i-sparkles', 'icon--sm')}${esc(catalog.eyebrow)}</p>`,
    `<h1 class="menu__title">${esc(catalog.title)}</h1>`,
    '</div>',
    '<div class="menu__controls">',
    `<button type="button" class="btn btn--icon btn--ghost btn--round" data-action="deck-prev" aria-label="上一张展示卡片">${icon('i-chevron-left')}</button>`,
    `<span class="menu__counter" aria-live="polite"><span data-deck-current></span><span class="menu__counter-sep">/</span><span data-deck-total></span></span>`,
    `<button type="button" class="btn btn--icon btn--ghost btn--round" data-action="deck-next" aria-label="下一张展示卡片">${icon('i-chevron-right')}</button>`,
    '</div>',
    '</div>',
    '<div class="deck" data-deck-viewport>',
    '<div class="deck__glow" aria-hidden="true"></div>',
    '<div class="deck__floor" aria-hidden="true"></div>',
    orbit,
    '<div class="deck__stage" data-deck-stage></div>',
    '<div class="deck__ticks" data-deck-ticks aria-hidden="true"></div>',
    '</div>',
    `<p class="menu__hint">${hints}</p>`,
    emptyViewHtml(catalog),
    '</main>',
    '</div>',
    statusbarHtml(catalog),
    '</div>',
    toastHtml(common),
    '</section>',
  ].join('');

  function filteredItems() {
    const query = state.query.trim().toLowerCase();
    if (!query) return items.slice();
    return items.filter((item) => (
      [item.title, item.subtitle, item.category, item.summary, item.id]
        .some((field) => typeof field === 'string' && field.toLowerCase().includes(query))
    ));
  }

  function cardHtml(item, index) {
    const no = pad2(index + 1);
    const kind = item.category || catalog.cardKindFallback || '';
    const meta = item.subtitle || item.category || catalog.cardMetaFallback || '';
    const glyph = glyphFor(index);
    return [
      `<button type="button" class="deck-card" data-deck-index="${index}" data-action="deck-open" data-item-id="${esc(item.id)}" tabindex="-1" aria-hidden="true">`,
      '<span class="deck-card__inner">',
      '<span class="deck-card__top">',
      `<span class="deck-card__no" aria-hidden="true">${no}</span>`,
      `<span class="deck-card__signature"><span class="deck-card__kind">${esc(kind)}</span><span class="deck-card__glyph" aria-hidden="true">${icon(glyph, 'icon--xl')}</span></span>`,
      '</span>',
      '<span class="deck-card__body">',
      `<span class="deck-card__title">${esc(item.title)}</span>`,
      `<span class="deck-card__meta">${esc(meta)}</span>`,
      `<span class="deck-card__enter">${esc(catalog.cardEnter || '')}${icon('i-arrow-up-right', 'icon--sm')}</span>`,
      '</span>',
      '</span>',
      '</button>',
    ].join('');
  }

  function railItemHtml(item, index) {
    return [
      `<button type="button" class="menu-rail__item" data-deck-jump="${index}">`,
      `<span class="menu-rail__no">${pad2(index + 1)}</span>`,
      `<span class="menu-rail__icon" aria-hidden="true">${icon(RAIL_ICONS[index % RAIL_ICONS.length], 'icon--sm')}</span>`,
      `<span class="menu-rail__name">${esc(item.title)}</span>`,
      '</button>',
    ].join('');
  }

  function rebuild() {
    if (!section || !refs) return;
    state.visible = filteredItems();
    if (state.current >= state.visible.length) state.current = 0;
    if (state.current < 0) state.current = 0;
    const hasItems = state.visible.length > 0;
    refs.head.hidden = !hasItems;
    refs.deck.hidden = !hasItems;
    refs.hint.hidden = !hasItems;
    refs.empty.hidden = hasItems;
    refs.count.textContent = String(state.visible.length);
    refs.stage.innerHTML = state.visible.map(cardHtml).join('');
    refs.ticks.innerHTML = state.visible.map(() => '<span class="deck__tick" data-deck-tick></span>').join('');
    refs.rail.innerHTML = state.visible.map(railItemHtml).join('');
    layoutDeck();
  }

  function layoutDeck() {
    if (!section || !refs) return;
    const total = state.visible.length;
    if (total === 0) {
      refs.current.textContent = '00';
      refs.total.textContent = '0';
      refs.position.textContent = '00 / 0';
      refs.railFill.style.height = '0%';
      refs.progress.style.setProperty('--progress-value', '0%');
      return;
    }
    const cards = refs.stage.querySelectorAll('.deck-card');
    for (let i = 0; i < cards.length; i += 1) {
      const card = cards[i];
      const distance = deckWrap(i - state.current, total);
      const config = deckConfig(distance);
      const abs = Math.abs(distance);
      card.style.transform = 'translate(-50%, -50%) translateX(' + config.x + '%) translateZ(' + config.z + 'px) rotateY(' + config.ry + 'deg) scale(' + config.scale + ')';
      card.style.zIndex = String(40 - abs * 10);
      card.classList.toggle('is-active', distance === 0);
      card.classList.toggle('is-near', abs === 1);
      card.classList.toggle('is-far', abs === 2);
      card.setAttribute('aria-hidden', abs > 2 ? 'true' : 'false');
      card.tabIndex = distance === 0 ? 0 : -1;
    }
    const ticks = refs.ticks.querySelectorAll('[data-deck-tick]');
    for (let t = 0; t < ticks.length; t += 1) {
      ticks[t].classList.toggle('is-on', t === state.current);
    }
    const railItems = refs.rail.querySelectorAll('[data-deck-jump]');
    for (let r = 0; r < railItems.length; r += 1) {
      const isCurrent = r === state.current;
      railItems[r].classList.toggle('is-active', isCurrent);
      if (isCurrent) railItems[r].setAttribute('aria-current', 'true');
      else railItems[r].removeAttribute('aria-current');
    }
    refs.railFill.style.height = (((state.current + 0.5) / total) * 100).toFixed(2) + '%';
    refs.progress.style.setProperty('--progress-value', (((state.current + 1) / total) * 100).toFixed(2) + '%');
    refs.position.textContent = pad2(state.current + 1) + ' / ' + total;
    refs.current.textContent = pad2(state.current + 1);
    refs.total.textContent = String(total);
  }

  function moveDeck(delta) {
    const total = state.visible.length;
    if (total === 0) return;
    state.current = (state.current + delta + total) % total;
    layoutDeck();
  }

  function jumpDeck(index) {
    if (!Number.isInteger(index) || index < 0 || index >= state.visible.length) return;
    state.current = index;
    layoutDeck();
  }

  function setQuery(value) {
    state.query = typeof value === 'string' ? value : '';
    state.current = 0;
    rebuild();
  }

  function setup(sectionEl) {
    section = sectionEl;
    refs = {
      head: section.querySelector('[data-catalog-head]'),
      deck: section.querySelector('[data-deck-viewport]'),
      hint: section.querySelector('.menu__hint'),
      empty: section.querySelector('[data-catalog-empty]'),
      count: section.querySelector('[data-catalog-count]'),
      stage: section.querySelector('[data-deck-stage]'),
      ticks: section.querySelector('[data-deck-ticks]'),
      rail: section.querySelector('[data-catalog-rail]'),
      railFill: section.querySelector('[data-menu-rail-fill]'),
      progress: section.querySelector('[data-menu-progress]'),
      position: section.querySelector('[data-menu-position]'),
      current: section.querySelector('[data-deck-current]'),
      total: section.querySelector('[data-deck-total]'),
    };
    rebuild();

    const viewport = refs.deck;
    let drag = null;
    viewport.addEventListener('pointerdown', (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      // 仅卡组空白/卡面区域触发拖拽；避免影响键盘焦点按钮的点击语义。
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      viewport.classList.add('is-dragging');
      try { viewport.setPointerCapture(event.pointerId); } catch { /* 某些合成事件环境不支持捕获 */ }
    }, { signal: abort.signal });
    viewport.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      if (Math.abs(event.clientX - drag.x) > 8 || Math.abs(event.clientY - drag.y) > 8) drag.moved = true;
    }, { signal: abort.signal });
    viewport.addEventListener('pointerup', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      const moved = drag.moved || Math.abs(dx) > 8;
      drag = null;
      viewport.classList.remove('is-dragging');
      try { viewport.releasePointerCapture(event.pointerId); } catch { /* 同上 */ }
      if (moved) {
        suppressClickUntil = Date.now() + 350;
        if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)) moveDeck(dx < 0 ? 1 : -1);
      }
    }, { signal: abort.signal });
    viewport.addEventListener('pointercancel', () => {
      drag = null;
      viewport.classList.remove('is-dragging');
    }, { signal: abort.signal });
    viewport.addEventListener('wheel', (event) => {
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(delta) < 12) return;
      event.preventDefault();
      const now = Date.now();
      if (now - wheelLock < 420) return;
      wheelLock = now;
      moveDeck(delta > 0 ? 1 : -1);
    }, { passive: false, signal: abort.signal });
  }

  function handleAction(trigger, action) {
    if (Date.now() < suppressClickUntil) return true;
    if (action === 'deck-prev') {
      moveDeck(-1);
      return true;
    }
    if (action === 'deck-next') {
      moveDeck(1);
      return true;
    }
    if (action === 'deck-open') {
      const index = Number.parseInt(trigger.getAttribute('data-deck-index') || '', 10);
      if (!Number.isInteger(index) || index < 0 || index >= state.visible.length) return true;
      if (index !== state.current) {
        jumpDeck(index);
        return true;
      }
      const item = state.visible[index];
      if (item) {
        Promise.resolve(ctx.openDisplay(item.id)).catch(() => { /* 展示页内部进入错误态，不向外冒泡 */ });
      }
      return true;
    }
    if (action === 'clear-search') {
      state.query = '';
      state.current = 0;
      if (section) {
        const input = section.querySelector('[data-catalog-search]');
        if (input) {
          input.value = '';
          if (typeof input.focus === 'function') input.focus();
        }
      }
      rebuild();
      return true;
    }
    return false;
  }

  function handleDeckJump(trigger) {
    if (Date.now() < suppressClickUntil) return;
    const index = Number.parseInt(trigger.getAttribute('data-deck-jump') || '', 10);
    jumpDeck(index);
  }

  function handleKeydown(event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return false;
    const tag = (event.target && event.target.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return false;
    if (event.ctrlKey || event.altKey || event.metaKey) return false;
    event.preventDefault();
    moveDeck(event.key === 'ArrowLeft' ? -1 : 1);
    return true;
  }

  function destroy() {
    abort.abort();
    abort = new AbortController();
    section = null;
    refs = null;
  }

  return { html, variant: 'default', setup, handleAction, handleDeckJump, handleKeydown, setQuery, destroy };
}
