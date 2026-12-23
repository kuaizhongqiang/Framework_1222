#!/usr/bin/env node
/* 阶段 2 UI 样张本地复核脚本（需要 Node.js 22+ 与本机 Chrome/Edge，不依赖 npm 包）。
   作用：
   1) 用 Chrome DevTools Protocol 在 6 个视口下逐帧测量：文档溢出、元素越界、点击目标尺寸、文本裁切；
   2) 验证 URL 参数 / 主题持久化 / 轻提示 / 浮窗 / 竖屏抽屉 / 竖屏信息条 / Esc 焦点归还 / 状态卡焦点与 inert；
   3) 记录全部请求与浏览器日志，确认仅本地 file 请求、无异常、无 error 日志。
   截图写入 .plan/vp/（已忽略，不进入仓库）；本脚本不属于产品构建，也不放在样张目录内以避免与 A8 检索混淆。 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes } from 'node:crypto';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '..', '..');
const mockupDir = join(root, 'docs', 'design', 'mockups');
const base = 'file:///' + join(mockupDir, 'mockups.html').replace(/\\/g, '/');
const indexUri = 'file:///' + join(mockupDir, 'index.html').replace(/\\/g, '/');
const outDir = join(root, '.plan', 'vp');
mkdirSync(outDir, { recursive: true });

const browserCandidates = [
  process.env.MOCKUP_BROWSER,
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const chromePath = browserCandidates.find((candidate) => existsSync(candidate));
if (!chromePath) {
  console.error('No Chromium browser found. Set MOCKUP_BROWSER to chrome.exe / msedge.exe.');
  process.exit(1);
}

const port = 9351;
const profile = join(tmpdir(), 'mockup-verify-' + randomBytes(4).toString('hex'));
mkdirSync(profile, { recursive: true });
const chrome = spawn(chromePath, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--force-prefers-reduced-motion',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-background-networking',
  '--force-device-scale-factor=1',
  '--remote-debugging-port=' + port,
  '--remote-allow-origins=*',
  '--user-data-dir=' + profile,
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
const results = [];
let failures = 0;
function check(name, pass, detail) {
  results.push({ name, pass, detail });
  if (!pass) failures += 1;
  console.log((pass ? 'ok   ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : ''));
}

async function waitForEndpoint() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const res = await fetch('http://127.0.0.1:' + port + '/json/version');
      if (res.ok) return;
    } catch (error) {
      /* 等待调试端口就绪 */
    }
    await sleep(100);
  }
  throw new Error('Chrome DevTools endpoint not ready');
}

let ws;
let msgId = 0;
const pending = new Map();
const events = { requests: [], exceptions: [], logs: [] };

function send(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolveSend, reject) => {
    pending.set(id, { resolve: resolveSend, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error('Evaluation failed: ' + JSON.stringify(res.exceptionDetails));
  }
  return res.result.value;
}

async function navigate(url, width, height, scale = 0.5) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
  await send('Page.navigate', { url });
  for (let i = 0; i < 80; i += 1) {
    await sleep(50);
    try {
      if ((await evaluate('document.readyState')) === 'complete') break;
    } catch (error) {
      /* 页面切换中重新求值 */
    }
  }
  await sleep(120);
}

async function screenshot(name) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(outDir, name), Buffer.from(shot.data, 'base64'));
}

const frames = [
  'loading-progress', 'loading-failed', 'welcome', 'login', 'login-error',
  'catalog', 'catalog-empty', 'roam', 'task', 'task-paused', 'task-done', 'display',
];
const mainFrames = ['loading-progress', 'welcome', 'login', 'catalog', 'roam', 'task', 'display'];
const viewports = [
  { w: 1920, h: 1080, label: '1920x1080' },
  { w: 1440, h: 900, label: '1440x900' },
  { w: 1280, h: 800, label: '1280x800' },
  { w: 1024, h: 768, label: '1024x768' },
  { w: 1080, h: 1920, label: '1080x1920' },
  { w: 720, h: 1280, label: '720x1280' },
];

const measureScript = `(() => {
  const active = document.querySelector('.frame:not([hidden])');
  const de = document.documentElement;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out = {
    frame: active ? active.getAttribute('data-frame') : null,
    theme: de.getAttribute('data-theme'), vw, vh,
    docSW: de.scrollWidth, docSH: de.scrollHeight, docCW: de.clientWidth, docCH: de.clientHeight,
    outside: [], tiny: [], overflowX: [], textClip: [], hudOverlaps: [],
  };
  if (!active) return JSON.stringify(out);
  const extra = {
    icons: active.querySelectorAll('svg.icon').length,
    deco: active.querySelectorAll('.deco').length,
    photos: [],
    deckCount: active.querySelectorAll('.deck-card').length,
    activeDeckInView: true,
  };
  for (const im of active.querySelectorAll('.instance-photo')) {
    if (getComputedStyle(im).display !== 'none') extra.photos.push(im.getAttribute('src'));
  }
  const activeDeck = active.querySelector('.deck-card.is-active');
  if (activeDeck) {
    const dr = activeDeck.getBoundingClientRect();
    extra.activeDeckRect = [Math.round(dr.left), Math.round(dr.top), Math.round(dr.right), Math.round(dr.bottom)];
    extra.activeDeckInView = dr.left >= -1.5 && dr.top >= -1.5 && dr.right <= vw + 1.5 && dr.bottom <= vh + 1.5;
  }
  out.extra = extra;
  const isPortrait = window.matchMedia('(orientation: portrait)').matches || vw / vh <= 1;
  const clsOf = (el) => {
    if (!el) return '';
    if (typeof el.className === 'string') return el.className;
    if (el.className && typeof el.className.baseVal === 'string') return el.className.baseVal;
    return (el.getAttribute && el.getAttribute('class')) || '';
  };
  const vis = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const skip = (el) => {
    if (el.closest('.stage-layer') || el.closest('.deco')) return true;
    if (isPortrait && el.closest('.app__sidebar') && !el.closest('.app[data-drawer="open"]')) return true;
    return false;
  };
  const rectOf = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
  for (const el of active.querySelectorAll('*')) {
    if (!vis(el) || skip(el)) continue;
    if (el.closest('.deck')) continue;
    const r = el.getBoundingClientRect();
    const tol = 1.5;
    if (r.left < -tol || r.top < -tol || r.right > vw + tol || r.bottom > vh + tol) {
      out.outside.push({ tag: el.tagName, cls: clsOf(el).slice(0, 90), r: rectOf(r) });
    }
  }
  for (const el of active.querySelectorAll('button, a[href], input, [role="button"]')) {
    if (!vis(el) || skip(el)) continue;
    if (el.matches('input[type="checkbox"]') || el.matches('input[type="radio"]')) continue;
    if (el.matches('.deck-card:not(.is-active)')) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 30 || r.width < 30) {
      out.tiny.push({ tag: el.tagName, cls: clsOf(el).slice(0, 90), w: Math.round(r.width), h: Math.round(r.height) });
    }
  }
  for (const el of active.querySelectorAll('.panel, .app, .hud, .screen, .catalog-card, .btn, .tag, .detail__title, .tips__title')) {
    if (!vis(el) || skip(el)) continue;
    const cs = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll' && cs.textOverflow !== 'ellipsis') {
      out.overflowX.push({ cls: clsOf(el).slice(0, 90), sw: el.scrollWidth, cw: el.clientWidth });
    }
  }
  for (const el of active.querySelectorAll('.btn, .tag, .detail__title, .tips__title, .menu__title, .overview__title, .hud-bar__title, .readout__number, .tips__kind, .tips__text, .deck-card__title, .deck-card__meta, .menu-rail__name, .login__title, .welcome__title')) {
    if (!vis(el) || skip(el)) continue;
    const cs = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && !(cs.overflowX === 'hidden' && cs.textOverflow === 'ellipsis') && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll') {
      out.textClip.push({ cls: clsOf(el).slice(0, 90), sw: el.scrollWidth, cw: el.clientWidth });
    }
  }
  const hudBoxes = [...active.querySelectorAll('.hud__bars > *, .hud > .tools, .hud > .hud__rail, .hud > .hud__readout, .hud > .hud__tips, .hud > .hud__detail')].filter((el) => vis(el) && !skip(el)).map((el) => ({ cls: clsOf(el).split(' ').filter((n) => n.startsWith('hud') || n === 'tools').slice(0, 2).join(' '), r: el.getBoundingClientRect() }));
  for (let i = 0; i < hudBoxes.length; i += 1) {
    for (let j = i + 1; j < hudBoxes.length; j += 1) {
      const a = hudBoxes[i].r; const b = hudBoxes[j].r;
      if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) {
        out.hudOverlaps.push([hudBoxes[i].cls, hudBoxes[j].cls]);
      }
    }
  }
  return JSON.stringify(out);
})()`;

async function runViewportPhase() {
  const plan = [];
  for (const vp of viewports) {
    for (const frame of frames) plan.push({ vp, frame, theme: 'dark' });
  }
  for (const frame of frames) plan.push({ vp: viewports[0], frame, theme: 'light' });
  for (const frame of mainFrames) plan.push({ vp: viewports[3], frame, theme: 'light' });
  for (const frame of mainFrames) plan.push({ vp: viewports[4], frame, theme: 'light' });

  for (const { vp, frame, theme } of plan) {
    const url = base + '?shot=' + frame + '&theme=' + theme;
    await navigate(url, vp.w, vp.h, 0.5);
    const data = JSON.parse(await evaluate(measureScript));
    await screenshot(frame + '-' + vp.label + '-' + theme + '.png');
    const problems = [];
    if (data.frame !== frame) problems.push({ selectedFrame: data.frame });
    if (data.theme !== theme) problems.push({ theme: data.theme });
    if (data.docSW > data.docCW + 1 || data.docSH > data.docCH + 1) {
      problems.push({ docOverflow: { sw: data.docSW, cw: data.docCW, sh: data.docSH, ch: data.docCH } });
    }
    if (data.outside.length) problems.push({ outside: data.outside });
    if (data.tiny.length) problems.push({ tiny: data.tiny });
    if (data.overflowX.length) problems.push({ overflowX: data.overflowX });
    if (data.textClip.length) problems.push({ textClip: data.textClip });
    if (data.hudOverlaps.length) problems.push({ hudOverlaps: data.hudOverlaps });
    const extra = data.extra || {};
    if ((extra.icons || 0) < 4) problems.push({ icons: extra.icons });
    if ((extra.deco || 0) < 1) problems.push({ deco: extra.deco });
    if (frame === 'catalog' && extra.deckCount !== 12) problems.push({ deckCount: extra.deckCount });
    if (extra.activeDeckInView === false) problems.push({ activeDeckOut: extra.activeDeckRect });
    const stageFrames = ['roam', 'task', 'task-paused', 'task-done', 'display'];
    if (stageFrames.includes(frame)) {
      const expectedPhoto = 'assets/images/' + (theme === 'dark' ? 'start-dark.webp' : 'start-light.webp');
      if ((extra.photos || []).length !== 1 || extra.photos[0] !== expectedPhoto) {
        problems.push({ photos: extra.photos, expectedPhoto });
      }
    } else if ((extra.photos || []).length !== 0) {
      problems.push({ unexpectedPhotos: extra.photos });
    }
    check('viewport ' + frame + ' ' + vp.label + ' ' + theme, problems.length === 0, problems.length ? problems[0] : undefined);
  }
}

async function runInteractionPhase() {
  let v;
  let p;

  await navigate(base + '?state=loading&theme=light', 1280, 800, 1);
  v = await evaluate(`JSON.stringify({
    frame: document.querySelector('.frame:not([hidden])').dataset.frame,
    theme: document.documentElement.dataset.theme,
    mode: document.body.dataset.mode,
    activeTab: document.querySelector('.spec-tab.is-active')?.dataset.tab,
    tabsVisible: [...document.querySelectorAll('.spec-tab')].filter(el => getComputedStyle(el).display !== 'none').length,
    noteFrame: document.querySelector('[data-spec="frame"]').textContent,
    noteTheme: document.querySelector('[data-spec="theme"]').textContent
  })`);
  p = JSON.parse(v);
  check('URL ?state=loading&theme=light selects main frame with light theme',
    p.frame === 'loading-progress' && p.theme === 'light' && p.mode === 'review' && p.activeTab === 'loading' && p.tabsVisible === 7 && p.noteFrame === 'loading-progress' && p.noteTheme === 'light', p);

  await navigate(base + '?state=task&variant=paused&theme=dark', 1024, 768, 1);
  v = await evaluate(`JSON.stringify({
    frame: document.querySelector('.frame:not([hidden])').dataset.frame,
    state: document.querySelector('.frame:not([hidden])').dataset.taskState,
    overlay: getComputedStyle(document.querySelector('.frame:not([hidden]) .state-layer')).display
  })`);
  p = JSON.parse(v);
  check('URL ?state=task&variant=paused selects task-paused with visible state layer', p.frame === 'task-paused' && p.state === 'paused' && p.overlay === 'flex', p);

  await navigate(base + '?only=roam&theme=dark', 1280, 800, 1);
  v = await evaluate(`JSON.stringify({
    frame: document.querySelector('.frame:not([hidden])').dataset.frame,
    only: document.body.dataset.only,
    visibleTabs: [...document.querySelectorAll('.spec-tab')].filter(el => getComputedStyle(el).display !== 'none').length
  })`);
  p = JSON.parse(v);
  check('URL ?only=roam shows only the roam tab and frame', p.frame === 'roam' && p.only === 'roam' && p.visibleTabs === 1, p);

  await navigate(base + '?shot=login-error&theme=dark', 1920, 1080, 1);
  v = await evaluate(`JSON.stringify({
    frame: document.querySelector('.frame:not([hidden])').dataset.frame,
    mode: document.body.dataset.mode,
    bar: getComputedStyle(document.querySelector('.spec-bar')).display,
    note: getComputedStyle(document.querySelector('.spec-note')).display,
    viewportTop: Math.round(document.querySelector('.mock-viewport').getBoundingClientRect().top),
    viewportBottom: Math.round(document.querySelector('.mock-viewport').getBoundingClientRect().bottom)
  })`);
  p = JSON.parse(v);
  check('URL ?shot=login-error enters shot mode hiding review chrome', p.frame === 'login-error' && p.mode === 'shot' && p.bar === 'none' && p.note === 'none' && p.viewportTop === 0 && p.viewportBottom === 1080, p);

  const stateMap = { loading: 'loading-progress', welcome: 'welcome', login: 'login', catalog: 'catalog', roam: 'roam', task: 'task', display: 'display' };
  for (const [state, expected] of Object.entries(stateMap)) {
    await navigate(base + '?state=' + state + '&theme=dark', 1280, 800, 1);
    const actual = await evaluate(`document.querySelector('.frame:not([hidden])').dataset.frame`);
    check('URL ?state=' + state + ' selects ' + expected, actual === expected, actual);
  }

  await navigate(base + '?shot=roam&theme=dark', 1920, 1080, 1);
  await evaluate(`document.querySelector('.frame:not([hidden]) [data-action="toggle-float"]').click()`);
  v = await evaluate(`JSON.stringify({
    hidden: document.querySelector('#roam-float').hidden,
    expanded: document.querySelector('.frame:not([hidden]) [data-action="toggle-float"]').getAttribute('aria-expanded'),
    focusInFloat: document.querySelector('#roam-float').contains(document.activeElement),
    motionReduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    animations: document.querySelector('#roam-float').getAnimations().length
  })`);
  p = JSON.parse(v);
  check('float window opens, aria-expanded true, focus moves inside', p.hidden === false && p.expanded === 'true' && p.focusInFloat === true, p);
  check('float opening respects reduced-motion mode (no running transition)', p.motionReduced === true && p.animations === 0, p);
  await screenshot('interact-roam-float.png');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(100);
  v = await evaluate(`JSON.stringify({
    hidden: document.querySelector('#roam-float').hidden,
    expanded: document.querySelector('.frame:not([hidden]) [data-action="toggle-float"]').getAttribute('aria-expanded'),
    focusReturned: document.activeElement === document.querySelector('.frame:not([hidden]) [data-action="toggle-float"]')
  })`);
  p = JSON.parse(v);
  check('Escape closes float window and returns focus to trigger', p.hidden === true && p.expanded === 'false' && p.focusReturned === true, p);

  await evaluate(`document.querySelector('.frame:not([hidden]) .tools__btn').click()`);
  v = await evaluate(`JSON.stringify({
    toastHidden: document.querySelector('.frame:not([hidden]) .toast').hidden,
    text: document.querySelector('.frame:not([hidden]) .toast [data-toast-text]').textContent
  })`);
  p = JSON.parse(v);
  check('tool action shows toast with placeholder text', p.toastHidden === false && p.text === '旋转视图（占位）', p);
  await screenshot('interact-roam-toast.png');
  await evaluate(`document.querySelector('.frame:not([hidden]) .toast [data-action="dismiss-toast"]').click()`);
  v = await evaluate(`document.querySelector('.frame:not([hidden]) .toast').hidden`);
  check('toast dismiss button hides toast', v === true, v);

  await evaluate(`document.querySelector('.frame:not([hidden]) [data-action="toggle-theme"]').click()`);
  v = await evaluate(`JSON.stringify({
    theme: document.documentElement.dataset.theme,
    stored: window.localStorage.getItem('theme'),
    label: document.querySelector('[data-theme-label]').textContent
  })`);
  p = JSON.parse(v);
  check('product theme toggle switches to light, persists theme key, updates label', p.theme === 'light' && p.stored === 'light' && p.label === '浅色', p);
  await evaluate(`document.querySelector('.frame:not([hidden]) [data-action="toggle-theme"]').click()`);
  await evaluate(`localStorage.removeItem('theme')`);

  await navigate(base + '?shot=catalog&theme=dark', 1080, 1920, 1);
  v = await evaluate(`JSON.stringify({
    toggleVisible: (() => {
      const el = document.querySelector('.frame:not([hidden]) .topbar__drawer-btn');
      const r = el.getBoundingClientRect();
      return getComputedStyle(el).display !== 'none' && r.width > 0;
    })(),
    sidebarVisibility: getComputedStyle(document.querySelector('#catalog-sidebar')).visibility,
    drawerTransformBefore: getComputedStyle(document.querySelector('#catalog-sidebar')).transform
  })`);
  p = JSON.parse(v);
  check('portrait catalog shows drawer toggle and hides sidebar offscreen', p.toggleVisible === true && p.sidebarVisibility === 'hidden' && p.drawerTransformBefore !== 'none', p);
  await evaluate(`document.querySelector('.frame:not([hidden]) .topbar__drawer-btn').click()`);
  await sleep(120);
  v = await evaluate(`JSON.stringify({
    open: document.querySelector('.frame:not([hidden]) .app').getAttribute('data-drawer'),
    expanded: document.querySelector('.frame:not([hidden]) .topbar__drawer-btn').getAttribute('aria-expanded'),
    transform: getComputedStyle(document.querySelector('#catalog-sidebar')).transform,
    visibility: getComputedStyle(document.querySelector('#catalog-sidebar')).visibility,
    sidebarRect: (() => {
      const r = document.querySelector('#catalog-sidebar').getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
    })(),
    focusInside: document.querySelector('#catalog-sidebar').contains(document.activeElement)
  })`);
  p = JSON.parse(v);
  check('portrait drawer opens inside viewport and focuses close control',
    p.open === 'open' && p.expanded === 'true' && p.visibility === 'visible' && p.sidebarRect[2] <= 1080 && p.sidebarRect[3] <= 1920 && p.sidebarRect[1] >= 0 && p.focusInside === true, p);
  await screenshot('interact-catalog-drawer.png');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(120);
  v = await evaluate(`JSON.stringify({ open: document.querySelector('.frame:not([hidden]) .app').hasAttribute('data-drawer') })`);
  p = JSON.parse(v);
  check('Escape closes portrait drawer', p.open === false, p);

  await navigate(base + '?shot=roam&theme=dark', 1080, 1920, 1);
  await evaluate(`document.querySelector('.frame:not([hidden]) [data-action="toggle-info"]').click()`);
  await sleep(80);
  v = await evaluate(`JSON.stringify({
    info: document.querySelector('.frame:not([hidden])').dataset.info,
    expanded: document.querySelector('.frame:not([hidden]) [data-action="toggle-info"]').getAttribute('aria-expanded'),
    tipsDisplay: getComputedStyle(document.querySelector('.frame:not([hidden]) .hud__tips')).display,
    tipsRect: (() => {
      const r = document.querySelector('.frame:not([hidden]) .hud__tips').getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
    })(),
    label: document.querySelector('.frame:not([hidden]) [data-action="toggle-info"]').textContent
  })`);
  p = JSON.parse(v);
  check('portrait info bar expands tips panel within viewport',
    p.info === 'open' && p.expanded === 'true' && p.tipsDisplay === 'flex' && p.tipsRect[0] >= 0 && p.tipsRect[2] <= 1080 && p.tipsRect[3] <= 1920 && p.label === '收起信息条', p);
  await screenshot('interact-roam-info.png');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(80);
  v = await evaluate(`document.querySelector('.frame:not([hidden])').hasAttribute('data-info')`);
  check('Escape collapses portrait info panel', v === false, v);

  await navigate(base + '?shot=display&theme=dark', 1080, 1920, 1);
  await evaluate(`document.querySelector('.frame:not([hidden]) [data-action="toggle-info"]').click()`);
  await sleep(80);
  v = await evaluate(`JSON.stringify({
    display: getComputedStyle(document.querySelector('.frame:not([hidden]) .hud__detail')).display,
    rect: (() => {
      const r = document.querySelector('.frame:not([hidden]) .hud__detail').getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
    })()
  })`);
  p = JSON.parse(v);
  check('portrait display info bar reveals detail panel within viewport',
    p.display === 'flex' && p.rect[0] >= 0 && p.rect[2] <= 1080 && p.rect[3] <= 1920, p);
  await screenshot('interact-display-info.png');

  await navigate(base + '?shot=task-paused&theme=dark', 1920, 1080, 1);
  v = await evaluate(`JSON.stringify({
    hudInert: document.querySelector('.frame:not([hidden]) .hud').hasAttribute('inert'),
    focusInCard: document.querySelector('.frame:not([hidden]) .state-card').contains(document.activeElement),
    focusTag: document.activeElement ? document.activeElement.tagName : null
  })`);
  p = JSON.parse(v);
  check('paused frame makes HUD inert and moves initial focus into state card', p.hudInert === true && p.focusInCard === true, p);
  await evaluate(`document.querySelector('.frame:not([hidden]) .state-card .btn--primary').click()`);
  await sleep(80);
  v = await evaluate(`(() => {
    const toast = document.querySelector('.frame:not([hidden]) .toast');
    const r = toast.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return JSON.stringify({
      hidden: toast.hidden,
      text: toast.querySelector('[data-toast-text]').textContent,
      topInsideToast: toast.contains(top)
    });
  })()`);
  p = JSON.parse(v);
  check('paused state card action shows toast above overlay',
    p.hidden === false && p.text === '继续任务（占位）' && p.topInsideToast === true, p);
  await screenshot('interact-task-paused-toast.png');

  await navigate(base + '?shot=catalog&theme=dark', 1920, 1080, 1);
  const deckStateExpr = "JSON.stringify((() => { const f = document.querySelector('.frame:not([hidden])'); const cards = Array.from(f.querySelectorAll('.deck-card')); const active = cards.findIndex(c => c.classList.contains('is-active')); const near = cards.find(c => c.classList.contains('is-near')); return { total: cards.length, current: f.querySelector('[data-deck-current]').textContent, active, near: near ? near.className : '', nearCount: cards.filter(c => c.classList.contains('is-near')).length, activeTransform: cards[active].style.transform, nearTransform: near ? near.style.transform : '', perspective: getComputedStyle(f.querySelector('.deck__stage')).perspective, rail: Array.from(f.querySelectorAll('.menu-rail__item')).findIndex(b => b.getAttribute('aria-current') === 'true'), ticks: f.querySelectorAll('.deck__tick.is-on').length, toastHidden: f.querySelector('.toast').hidden, toastText: f.querySelector('[data-toast-text]').textContent }; })())";
  p = JSON.parse(await evaluate(deckStateExpr));
  check('catalog renders a 12-card pseudo-3D deck with perspective, near cards and synced ticks',
    p.total === 12 && p.current === '01' && p.active === 0 && /rotateY|translateZ/.test(p.activeTransform) && /rotateY/.test(p.nearTransform) && p.perspective !== 'none' && p.rail === 0 && p.ticks === 1 && p.nearCount >= 1, p);

  await evaluate("document.querySelectorAll('.frame:not([hidden]) .menu-rail__item')[2].click()");
  p = JSON.parse(await evaluate(deckStateExpr));
  check('catalog index rail click jumps to card 03 and syncs active/ticks',
    p.current === '03' && p.active === 2 && p.rail === 2 && p.ticks === 1, p);

  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  p = JSON.parse(await evaluate(deckStateExpr));
  check('catalog ArrowRight moves the deck to card 04', p.current === '04' && p.active === 3 && p.rail === 3, p);

  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
  p = JSON.parse(await evaluate(deckStateExpr));
  check('catalog ArrowLeft moves the deck back to card 03', p.current === '03' && p.active === 2 && p.rail === 2, p);

  await evaluate("document.querySelectorAll('.frame:not([hidden]) .menu__controls button')[1].click()");
  p = JSON.parse(await evaluate(deckStateExpr));
  check('catalog next control advances the deck to card 04', p.current === '04' && p.active === 3, p);

  await evaluate("document.querySelectorAll('.frame:not([hidden]) .deck-card')[4].click()");
  p = JSON.parse(await evaluate(deckStateExpr));
  check('clicking a side card focuses card 05', p.current === '05' && p.active === 4 && p.rail === 4 && p.ticks === 1, p);

  await evaluate("document.querySelectorAll('.frame:not([hidden]) .deck-card')[4].click()");
  p = JSON.parse(await evaluate(deckStateExpr));
  check('clicking the active card shows its placeholder toast',
    p.toastHidden === false && p.toastText === '打开模块名称占位 05（占位）', p);
  await screenshot('interact-catalog-deck.png');

  await evaluate("document.querySelector('.frame:not([hidden]) .deck').dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }))");
  p = JSON.parse(await evaluate(deckStateExpr));
  check('catalog wheel advances the deck to card 06', p.current === '06' && p.active === 5 && p.rail === 5, p);

  await evaluate("document.querySelectorAll('.frame:not([hidden]) .menu__controls button')[0].click()");
  p = JSON.parse(await evaluate(deckStateExpr));
  check('catalog prev control returns the deck to card 05', p.current === '05' && p.active === 4, p);

  await navigate(base + '?shot=catalog&theme=dark', 1024, 768, 1);
  v = await evaluate("JSON.stringify({ sidebar: getComputedStyle(document.querySelector('.frame:not([hidden]) .app__sidebar')).display, current: document.querySelector('.frame:not([hidden]) [data-deck-current]').textContent, deckCount: document.querySelectorAll('.frame:not([hidden]) .deck-card').length })");
  p = JSON.parse(v);
  check('1024x768 catalog keeps index rail and shows the 12-card deck',
    p.sidebar !== 'none' && p.current === '01' && p.deckCount === 12, p);

  await navigate(base + '?shot=catalog&theme=dark', 800, 600, 1);
  v = await evaluate("JSON.stringify({ search: getComputedStyle(document.querySelector('.frame:not([hidden]) .topbar__search')).display, sidebar: getComputedStyle(document.querySelector('.frame:not([hidden]) .app__sidebar')).display, controls: getComputedStyle(document.querySelector('.frame:not([hidden]) .menu__controls')).display, deckCount: document.querySelectorAll('.frame:not([hidden]) .deck-card').length })");
  p = JSON.parse(v);
  check('800x600 landscape catalog hides search/sidebar and keeps menu controls + deck',
    p.search === 'none' && p.sidebar === 'none' && p.controls !== 'none' && p.deckCount === 12, p);

  await navigate(base + '?shot=catalog&theme=dark', 720, 1280, 1);
  v = await evaluate("JSON.stringify({ search: getComputedStyle(document.querySelector('.frame:not([hidden]) .topbar__search')).display, drawerToggle: getComputedStyle(document.querySelector('.frame:not([hidden]) .topbar__drawer-btn')).display, sidebarVisibility: getComputedStyle(document.querySelector('.frame:not([hidden]) .app__sidebar')).visibility, deckCount: document.querySelectorAll('.frame:not([hidden]) .deck-card').length })");
  p = JSON.parse(v);
  check('720x1280 portrait catalog hides search, keeps drawer toggle and off-canvas index',
    p.search === 'none' && p.drawerToggle !== 'none' && p.sidebarVisibility === 'hidden' && p.deckCount === 12, p);

  await navigate(indexUri, 1920, 1080, 1);
  v = await evaluate(`JSON.stringify({
    cards: document.querySelectorAll('#states .overview__card').length,
    title: document.querySelector('.overview__title').textContent,
    bodyScrollH: document.documentElement.scrollHeight,
    docScrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth
  })`);
  p = JSON.parse(v);
  check('overview index renders 7 state cards without horizontal overflow',
    p.cards === 7 && p.title.includes('阶段 2') && p.docScrollW <= p.clientW, p);
  const before = JSON.parse(await evaluate(`JSON.stringify({
    theme: document.documentElement.dataset.theme,
    label: document.querySelector('[data-theme-label]').textContent
  })`));
  await evaluate(`document.querySelector('.overview__bar [data-action="toggle-theme"]').click()`);
  v = await evaluate(`JSON.stringify({
    theme: document.documentElement.dataset.theme,
    label: document.querySelector('[data-theme-label]').textContent,
    stored: window.localStorage.getItem('theme')
  })`);
  p = JSON.parse(v);
  const expectedTheme = before.theme === 'dark' ? 'light' : 'dark';
  const expectedLabel = expectedTheme === 'light' ? '浅色' : '深色';
  check('overview theme toggle switches theme and label',
    p.theme === expectedTheme && p.label === expectedLabel && p.stored === expectedTheme, { before, after: p });
  await evaluate(`localStorage.removeItem('theme')`);
}

function readFloatState(id) {
  const frame = document.querySelector('.frame:not([hidden])');
  const f = frame.querySelector('#' + id);
  const body = f.querySelector('.float-window__body');
  const fold = f.querySelector('[data-action="toggle-float-fold"]');
  const trigger = frame.querySelector('[data-action="toggle-float"]');
  const r = f.getBoundingClientRect();
  const br = body.getBoundingClientRect();
  const anims = f.getAnimations().map((a) => a.transitionProperty || a.animationName || a.constructor.name);
  const animStates = f.getAnimations().map((a) => a.playState);
  const bodyAnims = body.getAnimations().map((a) => a.transitionProperty || a.animationName || a.constructor.name);
  const bodyAnimStates = body.getAnimations().map((a) => a.playState);
  return {
    hidden: f.hidden,
    state: f.getAttribute('data-float-state'),
    width: Math.round(r.width),
    height: Math.round(r.height),
    bodyHeight: Math.round(br.height),
    foldAria: fold.getAttribute('aria-expanded'),
    foldLabel: fold.querySelector('[data-float-fold-label]').textContent,
    foldAriaLabel: fold.getAttribute('aria-label'),
    controls: fold.getAttribute('aria-controls'),
    bodyInert: body.hasAttribute('inert'),
    triggerAria: trigger.getAttribute('aria-expanded'),
    focusIn: f.contains(document.activeElement),
    focusOnFold: document.activeElement === fold,
    focusOnTrigger: document.activeElement === trigger,
    animations: anims,
    animStates,
    bodyAnimations: bodyAnims,
    bodyAnimStates,
    reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    transitionDuration: getComputedStyle(f).transitionDuration,
    transitionProperty: getComputedStyle(f).transitionProperty,
    bodyTransitionProperty: getComputedStyle(body).transitionProperty,
    eyebrowDisplay: getComputedStyle(f.querySelector('.float-window__eyebrow')).display,
    opacity: getComputedStyle(f).opacity,
    transform: getComputedStyle(f).transform
  };
}

async function floatState(id) {
  return JSON.parse(await evaluate('JSON.stringify((' + readFloatState.toString() + ')(' + JSON.stringify(id) + '))'));
}

async function runFloatFoldPhase() {
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  const nextFrame = () => evaluate('new Promise((resolve) => requestAnimationFrame(() => resolve(true)))');
  const click = (selector) => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const cases = [
    { frame: 'roam', id: 'roam-float' },
    { frame: 'task', id: 'task-float' },
    { frame: 'display', id: 'display-float' },
  ];
  for (const fp of cases) {
    const foldSelector = '#' + fp.id + ' [data-action="toggle-float-fold"]';
    const dismissSelector = '#' + fp.id + ' .float-window__controls [data-action="dismiss-float"]';
    await navigate(base + '?shot=' + fp.frame + '&theme=dark', 1920, 1080, 1);
    let s = await floatState(fp.id);
    check(fp.frame + ' float exposes a fold control and transition styles before opening',
      s.hidden === true && s.state === 'expanded' && s.foldAria === 'true' && s.foldLabel === '折叠' &&
      s.foldAriaLabel === '折叠浮窗' && s.controls === fp.id + '-body' && s.reduced === false &&
      s.transitionDuration !== '0s' && /width/.test(s.transitionProperty) && /grid-template-rows/.test(s.bodyTransitionProperty), s);

    await click('.frame:not([hidden]) [data-action="toggle-float"]');
    await nextFrame();
    s = await floatState(fp.id);
    check(fp.frame + ' float opens with opacity/transform transition, aria-expanded true and focus inside',
      s.hidden === false && s.state === 'expanded' && s.triggerAria === 'true' && s.focusIn === true &&
      s.animations.includes('opacity') && s.animations.includes('transform') && s.animStates.includes('running'), s);
    await sleep(420);
    s = await floatState(fp.id);
    check(fp.frame + ' float settles expanded at 320px with visible content',
      s.hidden === false && s.state === 'expanded' && s.foldAria === 'true' && s.width === 320 && s.bodyHeight > 20 &&
      s.eyebrowDisplay !== 'none' && s.bodyInert === false && s.focusOnFold === true && s.animations.length === 0 && s.opacity === '1', s);
    await screenshot('interact-' + fp.frame + '-float-expanded.png');

    await click(foldSelector);
    await nextFrame();
    s = await floatState(fp.id);
    check(fp.frame + ' float fold starts width, content-row and radius transitions with safe aria',
      s.state === 'collapsed' && s.foldAria === 'false' && s.foldLabel === '展开' && s.foldAriaLabel === '展开浮窗' &&
      s.bodyInert === true && s.focusOnFold === true && s.animStates.includes('running') &&
      s.animations.includes('width') && s.bodyAnimations.includes('grid-template-rows') && s.bodyAnimStates.includes('running') &&
      s.animations.some((name) => /radius/.test(name)), s);
    await sleep(420);
    s = await floatState(fp.id);
    check(fp.frame + ' float collapsed pill is 280px, hides its eyebrow and content row',
      s.state === 'collapsed' && s.width === 280 && s.height >= 40 && s.height < 80 && s.bodyHeight === 0 &&
      s.eyebrowDisplay === 'none' && s.bodyInert === true && s.foldLabel === '展开' && s.animations.length === 0, s);
    await screenshot('interact-' + fp.frame + '-float-collapsed.png');

    await click(foldSelector);
    await nextFrame();
    s = await floatState(fp.id);
    check(fp.frame + ' float expands back with width and content-row transitions',
      s.state === 'expanded' && s.foldAria === 'true' && s.foldLabel === '折叠' && s.bodyInert === false &&
      s.animStates.includes('running') && s.animations.includes('width') &&
      s.bodyAnimStates.includes('running') && s.bodyAnimations.includes('grid-template-rows'), s);
    await sleep(420);
    s = await floatState(fp.id);
    check(fp.frame + ' float settles expanded again with all content reachable',
      s.state === 'expanded' && s.width === 320 && s.bodyHeight > 20 && s.bodyInert === false &&
      s.eyebrowDisplay !== 'none' && s.animations.length === 0 && s.focusOnFold === true, s);

    await click(foldSelector);
    await sleep(420);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(420);
    s = await floatState(fp.id);
    check(fp.frame + ' Escape closes a collapsed float, returns focus to its trigger and resets fold state',
      s.hidden === true && s.triggerAria === 'false' && s.focusOnTrigger === true && s.state === 'expanded' &&
      s.foldAria === 'true' && s.foldLabel === '折叠' && s.bodyInert === false, s);

    await click('.frame:not([hidden]) [data-action="toggle-float"]');
    await sleep(420);
    s = await floatState(fp.id);
    check(fp.frame + ' float reopens expanded after a collapsed close',
      s.hidden === false && s.state === 'expanded' && s.width === 320 && s.bodyHeight > 20 && s.bodyInert === false && s.focusIn === true, s);
    await click(dismissSelector);
    await sleep(420);
    s = await floatState(fp.id);
    check(fp.frame + ' float close control hides it and returns focus to its trigger',
      s.hidden === true && s.triggerAria === 'false' && s.focusOnTrigger === true && s.foldAria === 'true' && s.bodyInert === false, s);
  }

  await navigate(base + '?shot=roam&theme=dark&float=collapsed', 1920, 1080, 1);
  let qs = await floatState('roam-float');
  check('URL ?float=collapsed opens the compact float for review screenshots',
    qs.hidden === false && qs.state === 'collapsed' && qs.triggerAria === 'true' && qs.width === 280 &&
    qs.bodyHeight === 0 && qs.bodyInert === true && qs.foldLabel === '展开' && qs.foldAria === 'false', qs);
  await navigate(base + '?shot=roam&theme=light&float=expanded', 1920, 1080, 1);
  qs = await floatState('roam-float');
  check('URL ?float=expanded opens the full float for review screenshots',
    qs.hidden === false && qs.state === 'expanded' && qs.triggerAria === 'true' && qs.width === 320 &&
    qs.bodyHeight > 20 && qs.bodyInert === false && qs.foldLabel === '折叠' && qs.foldAria === 'true', qs);
}


function readHudFoldState(selector) {
  const frame = document.querySelector('.frame:not([hidden])');
  const el = frame ? frame.querySelector(selector) : null;
  if (!el) return { found: false };
  const toggle = el.querySelector('.hud-fold__toggle');
  const body = el.querySelector('.hud-fold__body');
  const r = el.getBoundingClientRect();
  const bodyRect = body ? body.getBoundingClientRect() : null;
  const toggleRect = toggle ? toggle.getBoundingClientRect() : null;
  const anims = [];
  const animStates = [];
  for (const src of [el, body].filter(Boolean)) {
    for (const anim of src.getAnimations()) {
      anims.push(anim.transitionProperty || anim.animationName || anim.constructor.name);
      animStates.push(anim.playState);
    }
  }
  const meta = el.querySelector('.hud-fold__meta');
  return {
    found: true,
    state: el.getAttribute('data-hud-fold'),
    width: Math.round(r.width),
    height: Math.round(r.height),
    bodyWidth: bodyRect ? Math.round(bodyRect.width) : -1,
    bodyHeight: bodyRect ? Math.round(bodyRect.height) : -1,
    bodyInert: Boolean(body && body.hasAttribute('inert')),
    toggleVisible: Boolean(toggleRect && toggleRect.width > 0 && toggleRect.height > 0),
    toggleWidth: toggleRect ? Math.round(toggleRect.width) : 0,
    toggleHeight: toggleRect ? Math.round(toggleRect.height) : 0,
    ariaExpanded: toggle ? toggle.getAttribute('aria-expanded') : null,
    ariaLabel: toggle ? toggle.getAttribute('aria-label') : null,
    controls: toggle ? toggle.getAttribute('aria-controls') : null,
    controlsResolve: Boolean(toggle && body && document.getElementById(toggle.getAttribute('aria-controls') || '') === body),
    focusOnToggle: document.activeElement === toggle,
    collapsedInFrame: frame.querySelectorAll('.hud-fold[data-hud-fold="collapsed"]').length,
    animations: anims,
    animationStates: animStates,
    transitionProperty: getComputedStyle(el).transitionProperty,
    bodyTransitionProperty: body ? getComputedStyle(body).transitionProperty : '',
    metaDisplay: meta ? getComputedStyle(meta).display : null,
    reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches
  };
}

async function hudFoldState(selector) {
  return JSON.parse(await evaluate('JSON.stringify((' + readHudFoldState.toString() + ')(' + JSON.stringify(selector) + '))'));
}

function readHudFoldSummary() {
  const active = document.querySelector('.frame:not([hidden])');
  const folds = [...active.querySelectorAll('.hud-fold')];
  return {
    total: folds.length,
    collapsed: folds.filter((el) => el.getAttribute('data-hud-fold') === 'collapsed').length,
    inert: folds.filter((el) => el.querySelector('.hud-fold__body').hasAttribute('inert')).length,
    help: active.querySelector('.float-window').getAttribute('data-float-state')
  };
}

async function runHudFoldPhase() {
  const nextFrame = () => evaluate('new Promise((resolve) => requestAnimationFrame(() => resolve(true)))');
  const click = (selector) => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const focus = (selector) => evaluate('document.querySelector(' + JSON.stringify(selector) + ').focus()');
  const expectedCounts = { roam: 6, task: 6, 'task-paused': 5, 'task-done': 5, display: 4 };

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await navigate(base + '?shot=roam&theme=dark', 1920, 1080, 1);
  await click('.frame:not([hidden]) .hud__bar--left .hud-fold__toggle');
  let rs = await hudFoldState('.hud__bar--left');
  check('HUD top bar fold obeys reduced motion (state changes without running transition)',
    rs.found && rs.reduced === true && rs.state === 'collapsed' && rs.animations.length === 0 && rs.bodyInert === true &&
    rs.ariaExpanded === 'false' && rs.width < 250, rs);

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await navigate(base + '?shot=roam&theme=dark', 1920, 1080, 1);
  const counts = JSON.parse(await evaluate('JSON.stringify([...document.querySelectorAll(".frame")].map((f) => ({ frame: f.dataset.frame, folds: f.querySelectorAll(".hud-fold").length, toggles: f.querySelectorAll(".hud-fold__toggle").length, bodies: f.querySelectorAll(".hud-fold__body").length })).filter((x) => x.folds > 0))'));
  check('HUD fold initialization covers all immersive frames and every floating panel, bar and tools group',
    counts.length === Object.keys(expectedCounts).length &&
    counts.every((c) => expectedCounts[c.frame] === c.folds && c.folds === c.toggles && c.folds === c.bodies), counts);

  const hudCases = [
    { frame: 'roam', targets: ['.hud__bar--left', '.hud__bar--right', '.tools', '.hud__rail', '.hud__readout', '.hud__tips'] },
    { frame: 'task', targets: ['.hud__bar--left', '.hud__bar--right', '.tools', '.hud__rail', '.hud__readout', '.hud__tips'] },
    { frame: 'display', targets: ['.hud__bar--left', '.hud__bar--right', '.tools', '.hud__detail'] },
  ];
  for (const hc of hudCases) {
    await navigate(base + '?shot=' + hc.frame + '&theme=dark', 1920, 1080, 1);
    for (const target of hc.targets) {
      const isPanel = ['.hud__rail', '.hud__readout', '.hud__tips', '.hud__detail'].includes(target);
      const toggleSelector = '.frame:not([hidden]) ' + target + ' .hud-fold__toggle';
      const a = await hudFoldState(target);
      await focus(toggleSelector);
      await click(toggleSelector);
      await nextFrame();
      const cAnim = await hudFoldState(target);
      await sleep(420);
      const c = await hudFoldState(target);
      await click(toggleSelector);
      await nextFrame();
      const eAnim = await hudFoldState(target);
      await sleep(420);
      const e = await hudFoldState(target);
      const ok = a.found && a.state === 'expanded' && a.ariaExpanded === 'true' && a.ariaLabel.startsWith('折叠') &&
        a.bodyInert === false && a.bodyHeight > 0 && a.controlsResolve && a.toggleVisible && a.toggleWidth >= 32 &&
        a.transitionProperty.includes('width') &&
        (a.bodyTransitionProperty.includes('grid-template-rows') || a.bodyTransitionProperty.includes('grid-template-columns')) &&
        cAnim.state === 'collapsed' && cAnim.ariaExpanded === 'false' && cAnim.ariaLabel.startsWith('展开') &&
        cAnim.bodyInert === true && cAnim.collapsedInFrame === 1 && cAnim.animations.length > 0 && cAnim.animationStates.includes('running') &&
        cAnim.toggleVisible && cAnim.toggleWidth >= 32 && cAnim.focusOnToggle === true &&
        c.state === 'collapsed' && c.ariaExpanded === 'false' && c.bodyInert === true && c.collapsedInFrame === 1 &&
        c.width < a.width && c.focusOnToggle === true && c.animations.length === 0 && c.controlsResolve &&
        (isPanel
          ? (c.width === 212 && c.bodyHeight === 0 && c.height < a.height && (c.metaDisplay === null || c.metaDisplay === 'none'))
          : (c.bodyWidth === 0)) &&
        eAnim.state === 'expanded' && eAnim.ariaExpanded === 'true' && eAnim.ariaLabel.startsWith('折叠') &&
        eAnim.bodyInert === false && eAnim.animations.length > 0 && eAnim.animationStates.includes('running') &&
        e.state === 'expanded' && e.ariaExpanded === 'true' && e.bodyInert === false && e.collapsedInFrame === 0 &&
        e.width === a.width && e.height === a.height && e.bodyHeight === a.bodyHeight &&
        e.focusOnToggle === true && e.animations.length === 0;
      check(hc.frame + ' ' + target + ' folds with animated width/rows and expands back independently', ok, { a, cAnim, c, eAnim, e });
    }
  }

  await navigate(base + '?shot=roam&theme=dark&float=collapsed', 1920, 1080, 1);
  let q = JSON.parse(await evaluate('JSON.stringify((' + readHudFoldSummary.toString() + ')())'));
  check('URL ?float=collapsed puts every HUD float and the help float into collapsed state',
    q.total === 6 && q.collapsed === 6 && q.inert === 6 && q.help === 'collapsed', q);

  await navigate(base + '?shot=roam&theme=light&float=expanded', 1920, 1080, 1);
  q = JSON.parse(await evaluate('JSON.stringify((' + readHudFoldSummary.toString() + ')())'));
  check('URL ?float=expanded keeps every HUD float expanded and opens the help float expanded',
    q.total === 6 && q.collapsed === 0 && q.inert === 0 && q.help === 'expanded', q);
}

function runStaticAudit() {
  const html = readFileSync(join(mockupDir, 'mockups.html'), 'utf8');
  const ids = new Set([...html.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]));
  const refs = [...html.matchAll(/<use href="#([^"]+)"/g)].map((m) => m[1]);
  const missing = [...new Set(refs.filter((ref) => !ids.has(ref)))];
  check('all inline SVG symbol references resolve', refs.length > 100 && missing.length === 0, missing);

  const manifest = JSON.parse(readFileSync(join(mockupDir, 'assets/icons/lucide-icons.json'), 'utf8'));
  const manifestIds = new Set(manifest.icons.map((icon) => icon.id));
  check('sprite symbols come from the Lucide 1.94.0 icon manifest',
    manifest.source === 'lucide' && manifest.version === '1.94.0' && manifest.license.startsWith('ISC') && [...ids].every((id) => manifestIds.has(id)),
    { symbols: ids.size, manifest: manifest.icons.length });

  const outsideSprite = (source) => source.replace(/<svg class="sprite"[\s\S]*?<\/svg>/, '');
  const rawShapes = (source) => (outsideSprite(source).match(/<(path|circle|ellipse|line|polyline|polygon|rect)\b/g) || []).length;
  check('mockups.html has no hand-drawn vector shapes outside the Lucide sprite', rawShapes(html) === 0, rawShapes(html));
  const svgs = [...outsideSprite(html).matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/g)].map((m) => m[0]);
  check('every visible mockup SVG is a Lucide <use> reference', svgs.every((svg) => /<use\b/.test(svg)), svgs.filter((svg) => !/<use\b/.test(svg)).length);

  const indexHtml = readFileSync(join(mockupDir, 'index.html'), 'utf8');
  check('overview index also uses only Lucide icon references (no hand-drawn shapes)',
    rawShapes(indexHtml) === 0 && [...outsideSprite(indexHtml).matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/g)].every((m) => /<use\b/.test(m[0])),
    rawShapes(indexHtml));

  const emojiHits = [];
  const textFiles = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'preview') walk(full);
      } else if (/\.(html|css|js|md|ps1|json|txt)$/i.test(entry.name)) {
        textFiles.push(full);
      }
    }
  };
  walk(mockupDir);
  for (const file of textFiles) {
    const matches = readFileSync(file, 'utf8').match(/\p{Extended_Pictographic}/gu) || [];
    if (matches.length) emojiHits.push({ file: relative(root, file), count: matches.length });
  }
  check('mockup HTML/CSS/JS/docs contain no emoji pictographs', emojiHits.length === 0, emojiHits);

  const hash = (rel) => createHash('sha256').update(readFileSync(join(mockupDir, rel))).digest('hex');
  check('start-dark.webp matches the licensed source hash',
    hash('assets/images/start-dark.webp') === 'e4dfe1844f9a7c2b2c86d89d6ddc911be0697e9f4347b79f138551303324d2c4', hash('assets/images/start-dark.webp'));
  check('start-light.webp matches the licensed source hash',
    hash('assets/images/start-light.webp') === '45b5d59a55a436392f412e02b522bfd36d5a0af987aa6322ba4cb0c7e8f3f229', hash('assets/images/start-light.webp'));
  for (const rel of ['assets/licenses/Lucide-ISC.txt', 'assets/licenses/Grand-View-Garden-MIT.txt']) {
    check('license notice exists: ' + rel, existsSync(join(mockupDir, rel)) && statSync(join(mockupDir, rel)).size > 200, rel);
  }
}

try {
  await waitForEndpoint();
  const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolveOpen, rejectOpen) => {
    ws.onopen = resolveOpen;
    ws.onerror = rejectOpen;
  });
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    } else if (msg.method === 'Network.requestWillBeSent') {
      events.requests.push(msg.params.request.url);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      events.exceptions.push(msg.params.exceptionDetails.text || 'exception');
    } else if (msg.method === 'Log.entryAdded') {
      events.logs.push(msg.params.entry.level + ': ' + msg.params.entry.text);
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');

  runStaticAudit();

  const viewportStart = results.length;
  await runViewportPhase();
  const viewportChecks = results.length - viewportStart;
  await runInteractionPhase();
  await runFloatFoldPhase();
  await runHudFoldPhase();

  const remote = events.requests.filter((u) => !u.startsWith('file://') && !u.startsWith('data:') && !u.startsWith('about:'));
  const fileRequests = events.requests.filter((u) => u.startsWith('file:///'));
  check('no network requests outside local files', remote.length === 0, remote.slice(0, 5));
  check('no uncaught exceptions during verification', events.exceptions.length === 0, events.exceptions.slice(0, 5));
  check('no browser error logs', events.logs.filter((l) => l.startsWith('error')).length === 0, events.logs.slice(0, 5));
  check('all requests are local file URLs', fileRequests.length > 0 && events.requests.every((u) => u.startsWith('file:///') || u.startsWith('data:') || u.startsWith('about:')), { fileRequests: fileRequests.length });

  console.log('\nSUMMARY viewportChecks=' + viewportChecks + ' totalChecks=' + results.length + ' failed=' + failures);
} finally {
  try { if (ws) ws.close(); } catch (error) { /* ignore */ }
  try { chrome.kill(); } catch (error) { /* ignore */ }
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch (error) { /* ignore */ }
}

writeFileSync(join(outDir, 'verify-result.json'), JSON.stringify(results, null, 2));
process.exit(failures > 0 ? 1 : 0);
