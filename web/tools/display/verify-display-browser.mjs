#!/usr/bin/env node
// 展示模块无头 Chrome 端到端自验（本地静态服务 + 原生 CDP，零 npm 依赖；仅开发验证，不进入运行时）。
// 设计依据：docs/design/03-non-electrical-business.md §5.2 A-01~A-06；#36 验收。
//
// 用法（仓库根目录）：
//   node web/tools/display/verify-display-browser.mjs             # 全量实测 + 截图 + JSON 报告
//   node web/tools/display/verify-display-browser.mjs --smoke     # 只做首屏加载与两张截图（调试字体/取景）
// 环境：Node.js 22+、本机 Chrome 或 Edge（按系统环境变量 ProgramFiles / LOCALAPPDATA 探测常见安装位置，
//       也可用环境变量 DISPLAY_VERIFY_CHROME 指定浏览器可执行文件路径）。
// 产物（全部写 .plan/display-verify/，已被 .gitignore 忽略）：
//   report.json、*.png 截图、chrome-stderr.log。
// 覆盖：正常加载与加载时序、四类贴图请求与材质证据、真实鼠标拖拽旋转与俯仰限位、重置视角、
//       zoomBy/滚轮 FOV 缩放与 clamp 且 cameraDistance 不变、快速切换丢弃过期回调、closeItem/destroy/重开资源释放、
//       按需渲染、ResizeObserver 与 DPR 上限、故障注入（缺 GLB / 缺贴图 / 数据失败 / 非法 schema / 未知条目）与 retry、
//       未 mount、卸载中取消、无外网请求、无未处理拒绝 / 未捕获异常 / 业务 console.error。

import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createServer as createNetServer } from 'node:net';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..', '..');
const OUT_DIR = resolve(ROOT, '.plan', 'display-verify');
mkdirSync(OUT_DIR, { recursive: true });
const SMOKE = process.argv.includes('--smoke');
// Chrome 路径不写死本机盘符：优先环境变量，其次按系统环境变量拼接常见安装位置（Chrome / Edge）。
function detectChrome() {
  if (process.env.DISPLAY_VERIFY_CHROME) {
    return process.env.DISPLAY_VERIFY_CHROME;
  }
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const candidates = [];
  for (const root of roots) {
    candidates.push(join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    candidates.push(join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
  }
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0] || 'chrome';
}
const CHROME = detectChrome();
const VIEWPORT = { width: 1440, height: 900 };

// ---------------------------------------------------------------------------
// 基础工具
// ---------------------------------------------------------------------------
const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
const round = (value, digits = 4) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const report = {
  startedAt: new Date().toISOString(),
  environment: {},
  counts: { checks: 0, failed: 0 },
  sections: [],
  failures: [],
  notes: {},
  network: {},
  timelineSamples: {},
};
let currentSection = null;

function section(title) {
  currentSection = { title, checks: 0, failed: 0 };
  report.sections.push(currentSection);
  console.log(`\n== ${title}`);
}
function check(name, condition, detail) {
  report.counts.checks += 1;
  currentSection.checks += 1;
  if (condition) {
    return true;
  }
  report.counts.failed += 1;
  currentSection.failed += 1;
  const entry = { section: currentSection.title, name, detail: detail === undefined ? null : detail };
  report.failures.push(entry);
  console.log(`FAIL ${name}${detail === undefined ? '' : ' :: ' + JSON.stringify(detail).slice(0, 600)}`);
  return false;
}
function note(text) {
  console.log(`     ${text}`);
}

function compactSnapshot(snap) {
  if (!snap) {
    return null;
  }
  return {
    state: snap.state, phase: snap.phase, itemId: snap.itemId, error: snap.error,
    fov: snap.fov, initialFov: snap.initialFov, minFov: snap.minFov, maxFov: snap.maxFov,
    yaw: snap.yaw, pitch: snap.pitch, initialYaw: snap.initialYaw, initialPitch: snap.initialPitch,
    minPitch: snap.minPitch, maxPitch: snap.maxPitch,
    cameraDistance: snap.cameraDistance, cameraPosition: snap.cameraPosition, cameraTarget: snap.cameraTarget,
    materialCount: snap.materialCount, textureCount: snap.textureCount, geometryCount: snap.geometryCount,
    loadedMapCount: snap.loadedMapCount, visible: snap.visible, generation: snap.generation, disposed: snap.disposed,
    renderCount: snap.renderCount,
    timelineTypes: Array.isArray(snap.loadTimeline) ? snap.loadTimeline.map((entry) => entry.type) : [],
    materials: Array.isArray(snap.materials) ? snap.materials.map((m) => ({ name: m.name, loadedMapCount: m.loadedMapCount })) : [],
    resources: snap.resources,
  };
}

// ---------------------------------------------------------------------------
// 本地静态服务（与 web/preview/serve.mjs 同一 URL 约定：/src → web/src，/StreamingAssets → Assets/StreamingAssets）
// 另加 /fixtures 注入与故障/延迟注入，仅用于本地验证。
// ---------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
};

function createHarnessServer() {
  const state = { requests: [], faults: new Map(), delays: new Map(), fixtures: new Map() };
  const webToolsDir = resolve(ROOT, 'web', 'tools', 'display');
  const webSrcDir = resolve(ROOT, 'web', 'src');
  const streamingDir = resolve(ROOT, 'Assets', 'StreamingAssets');

  function send(res, status, contentType, body) {
    const buffer = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
    res.writeHead(status, {
      'Content-Type': contentType || 'text/plain; charset=utf-8',
      'Content-Length': buffer.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(buffer);
  }

  const server = createServer((req, res) => {
    (async () => {
      const rawPath = (req.url || '/').split('?')[0];
      let pathname;
      try {
        pathname = decodeURIComponent(rawPath);
      } catch (error) {
        send(res, 400, null, 'Bad Request');
        return;
      }
      if (pathname === '/') {
        pathname = '/index.html';
      }
      if (pathname.split('/').some((segment) => segment === '..' || segment === '.')) {
        send(res, 403, null, 'Forbidden');
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        send(res, 405, null, 'Method Not Allowed');
        return;
      }
      if (pathname === '/favicon.ico') {
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      const isAsset = pathname.startsWith('/StreamingAssets/');
      if (isAsset) {
        res.setHeader('Access-Control-Allow-Origin', '*');
      }
      const entry = { path: pathname, method: req.method, start: round(performance.now(), 3), end: null, status: 0, bytes: 0 };
      state.requests.push(entry);
      for (const [needle, ms] of state.delays) {
        if (pathname.includes(needle)) {
          await sleep(ms);
          break;
        }
      }
      const fault = state.faults.get(pathname);
      if (fault && fault.remaining > 0) {
        fault.remaining -= 1;
        if (fault.remaining <= 0) {
          state.faults.delete(pathname);
        }
        entry.status = fault.status;
        entry.end = round(performance.now(), 3);
        send(res, fault.status, 'text/plain; charset=utf-8', `injected failure for ${pathname}`);
        return;
      }
      if (pathname.startsWith('/fixtures/')) {
        const body = state.fixtures.get(pathname);
        if (body === undefined) {
          entry.status = 404;
          entry.end = round(performance.now(), 3);
          send(res, 404, null, 'Fixture Not Found');
          return;
        }
        entry.status = 200;
        entry.bytes = Buffer.byteLength(body);
        entry.end = round(performance.now(), 3);
        send(res, 200, MIME['.json'], body);
        return;
      }
      let filePath = null;
      if (pathname === '/index.html') {
        filePath = resolve(webToolsDir, 'verify-harness.html');
      } else if (pathname.startsWith('/src/')) {
        filePath = resolve(webSrcDir, pathname.slice('/src/'.length));
        if (filePath !== webSrcDir && !filePath.startsWith(webSrcDir + sep)) {
          send(res, 403, null, 'Forbidden');
          return;
        }
      } else if (pathname.startsWith('/StreamingAssets/')) {
        filePath = resolve(streamingDir, pathname.slice('/StreamingAssets/'.length));
        if (filePath !== streamingDir && !filePath.startsWith(streamingDir + sep)) {
          send(res, 403, null, 'Forbidden');
          return;
        }
      }
      if (!filePath) {
        entry.status = 404;
        entry.end = round(performance.now(), 3);
        send(res, 404, null, 'Not Found');
        return;
      }
      let body;
      try {
        body = readFileSync(filePath);
      } catch (error) {
        entry.status = 404;
        entry.end = round(performance.now(), 3);
        send(res, 404, null, 'Not Found');
        return;
      }
      entry.status = 200;
      entry.bytes = body.length;
      entry.end = round(performance.now(), 3);
      send(res, 200, MIME[extname(filePath).toLowerCase()] || 'application/octet-stream', body);
    })().catch((error) => {
      try {
        send(res, 500, null, 'Harness server error: ' + (error && error.message ? error.message : String(error)));
      } catch (ignored) {
        // 连接已关闭。
      }
    });
  });

  return { server, state };
}

async function getFreePort() {
  return await new Promise((resolvePort, rejectPort) => {
    const probe = createNetServer();
    probe.once('error', rejectPort);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolvePort(port));
    });
  });
}

// ---------------------------------------------------------------------------
// 极简 CDP 客户端
// ---------------------------------------------------------------------------
class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    this.handlers = new Map();
    ws.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8'));
      } catch (error) {
        return;
      }
      if (message.id && this.pending.has(message.id)) {
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) {
          pending.reject(new Error(`CDP ${pending.method} 失败：${JSON.stringify(message.error)}`));
        } else {
          pending.resolve(message.result);
        }
      } else if (message.method) {
        const handlers = this.handlers.get(message.method);
        if (handlers) {
          for (const handler of handlers) {
            try {
              handler(message.params);
            } catch (error) {
              console.error('CDP event handler error', error);
            }
          }
        }
      }
    });
  }

  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolveOpen, rejectOpen) => {
      ws.addEventListener('open', () => resolveOpen(), { once: true });
      ws.addEventListener('error', (event) => rejectOpen(new Error(`WebSocket 连接失败：${event && event.message ? event.message : 'error'}`)), { once: true });
    });
    return new CdpClient(ws);
  }

  on(method, handler) {
    if (!this.handlers.has(method)) {
      this.handlers.set(method, new Set());
    }
    this.handlers.get(method).add(handler);
  }

  send(method, params = {}, timeoutMs = 30000) {
    const id = ++this.nextId;
    return new Promise((resolveCall, rejectCall) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          rejectCall(new Error(`CDP ${method} 超时（${timeoutMs}ms）`));
        }
      }, timeoutMs);
      this.pending.set(id, {
        method,
        resolve: (value) => {
          clearTimeout(timer);
          resolveCall(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          rejectCall(error);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch (error) {
      // 忽略。
    }
  }
}

async function waitForDevtools(port, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      // 继续等待。
    }
    await sleep(120);
  }
  throw new Error('Chrome DevTools endpoint 未在限定时间内就绪');
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------
let chromeProcess = null;
let cdp = null;
let profileDir = null;
let appServer = null;
let chromeStderr = '';

try {
  if (!existsSync(CHROME)) {
    throw new Error(`未找到 Chrome：${CHROME}（可用环境变量 DISPLAY_VERIFY_CHROME 指定）`);
  }
  const { server, state: serverState } = createHarnessServer();
  appServer = server;
  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const appPort = server.address().port;
  const appOrigin = `http://127.0.0.1:${appPort}`;
  const pageUrl = `${appOrigin}/index.html`;
  note(`静态 harness 服务：${appOrigin}`);

  // 测试夹具（仅内存，不写仓库）
  serverState.fixtures.set('/fixtures/items-v2.json', JSON.stringify({ schemaVersion: 2, items: [] }));
  serverState.fixtures.set('/fixtures/items-bad.json', JSON.stringify({ schemaVersion: 1, items: [{ id: 'broken-item' }] }));

  const debugPort = await getFreePort();
  profileDir = join(tmpdir(), `display-verify-${randomBytes(5).toString('hex')}`);
  mkdirSync(profileDir, { recursive: true });
  const chromeArgs = [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-features=Translate,MediaRouter,OptimizationHints',
    '--metrics-recording-only',
    '--mute-audio',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--no-sandbox',
    '--remote-allow-origins=*',
    `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
    'about:blank',
  ];
  chromeProcess = spawn(CHROME, chromeArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
  chromeProcess.stderr.on('data', (chunk) => {
    chromeStderr += chunk.toString('utf8');
    if (chromeStderr.length > 400000) {
      chromeStderr = chromeStderr.slice(-200000);
    }
  });
  chromeProcess.on('error', (error) => {
    chromeStderr += `\n[spawn error] ${error.message}`;
  });
  await waitForDevtools(debugPort);

  const targetResponse = await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' });
  const targetInfo = await targetResponse.json();
  cdp = await CdpClient.connect(targetInfo.webSocketDebuggerUrl);

  // ---- CDP 事件收集 ----
  const telemetry = {
    consoleErrors: [], consoleWarnings: [], exceptions: [], logErrors: [], logWarnings: [],
    requests: [], responses: [], loadingFailed: [],
  };
  cdp.on('Runtime.consoleAPICalled', (params) => {
    const text = (params.args || []).map((arg) => (arg.value !== undefined ? String(arg.value) : (arg.description || arg.type))).join(' ');
    if (params.type === 'error') {
      telemetry.consoleErrors.push({ text, at: Date.now() });
    } else if (params.type === 'warning' || params.type === 'warn') {
      telemetry.consoleWarnings.push({ text, at: Date.now() });
    }
  });
  cdp.on('Runtime.exceptionThrown', (params) => {
    const details = params.exceptionDetails || {};
    telemetry.exceptions.push({
      text: details.text,
      description: details.exception && (details.exception.description || details.exception.value),
    });
  });
  cdp.on('Log.entryAdded', (params) => {
    const entry = params.entry || {};
    const item = { source: entry.source, level: entry.level, text: entry.text, url: entry.url };
    if (entry.level === 'error') {
      telemetry.logErrors.push(item);
    } else if (entry.level === 'warning') {
      telemetry.logWarnings.push(item);
    }
  });
  cdp.on('Network.requestWillBeSent', (params) => {
    telemetry.requests.push({ url: params.request.url, method: params.request.method, type: params.type, at: Date.now() });
  });
  cdp.on('Network.responseReceived', (params) => {
    telemetry.responses.push({ url: params.response.url, status: params.response.status, mimeType: params.response.mimeType, at: Date.now() });
  });
  cdp.on('Network.loadingFailed', (params) => {
    telemetry.loadingFailed.push({ errorText: params.errorText, canceled: params.canceled, type: params.type, at: Date.now() });
  });

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: pageUrl });
  // 等待 harness 模块加载完成
  for (let i = 0; i < 200; i += 1) {
    const ready = await cdp.send('Runtime.evaluate', { expression: 'document.readyState === "complete" && !!window.__harness', returnByValue: true });
    if (ready.result && ready.result.value === true) {
      break;
    }
    await sleep(50);
  }
  await sleep(200);

  async function page(expression) {
    const result = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: false });
    if (result.exceptionDetails) {
      const details = result.exceptionDetails;
      const description = details.exception && (details.exception.description || details.exception.value);
      throw new Error(`页面执行失败：${description || details.text}`);
    }
    return result.result ? result.result.value : undefined;
  }

  async function screenshot(name, clip) {
    const params = { format: 'png', captureBeyondViewport: false };
    if (clip) {
      params.clip = { x: clip.x, y: clip.y, width: clip.width, height: clip.height, scale: clip.scale || 1 };
    }
    const shot = await cdp.send('Page.captureScreenshot', params);
    const file = join(OUT_DIR, name);
    writeFileSync(file, Buffer.from(shot.data, 'base64'));
    return file;
  }

  async function stageClip() {
    const rect = await page(`(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
  }

  async function canvasCenter() {
    return await page(`(() => { const r = document.querySelector('canvas.display-canvas').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width, height: r.height }; })()`);
  }

  async function dragMouse(startX, startY, dx, dy, steps = 10) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: startX, y: startY });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: startX, y: startY, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= steps; i += 1) {
      await sleep(14);
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: startX + (dx * i) / steps,
        y: startY + (dy * i) / steps,
        button: 'left',
        buttons: 1,
      });
    }
    await sleep(30);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: startX + dx, y: startY + dy, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(100);
  }

  async function wheelAt(x, y, deltaY) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
    await sleep(90);
  }

  const boot = await page(`({ harness: !!window.__harness, title: document.title, dpr: window.devicePixelRatio, viewport: [window.innerWidth, window.innerHeight] })`);
  report.environment = {
    chrome: CHROME,
    userAgent: await page('navigator.userAgent'),
    viewport: boot.viewport,
    dpr: boot.dpr,
    node: process.version,
  };
  note(`Chrome UA：${report.environment.userAgent}`);

  // 创建主控制器（订阅发生在 mount 之前，用于验证 mount 前订阅生效）
  await page(`(() => { const h = window.__harness; window.__main = h.createController({ baseUrl: location.origin + '/' }); return true; })()`);

  // =========================================================================
  section('T0 页面加载与运行环境');
  check('harness 页面加载完成且模块可导入', boot.harness === true);
  check('视口尺寸为 1440×900、DPR=1', boot.viewport[0] === VIEWPORT.width && boot.viewport[1] === VIEWPORT.height && boot.dpr === 1, boot);
  const webgl = await page(`(() => { const c = document.createElement('canvas'); const gl = c.getContext('webgl2'); return gl ? { webgl2: true, renderer: gl.getParameter(gl.RENDERER), vendor: gl.getParameter(gl.VENDOR) } : { webgl2: false }; })()`);
  report.environment.webgl = webgl;
  check('无头 Chrome 提供 WebGL2 上下文', webgl.webgl2 === true, webgl);
  note(`WebGL2 渲染器：${webgl.renderer}`);

  // =========================================================================
  section('T1 正常加载（glow-crystal）：loading → ready、事务显示时机、四类贴图与材质证据');
  const t1 = await page(`(async () => {
    const h = window.__harness;
    const c = window.__main;
    const stage = document.getElementById('stage');
    const promise = c.mount(stage);
    const during = c.getSnapshot();
    const snap = await promise;
    return { during, snap, events: h.events[0], items: c.getItems() };
  })()`);
  report.snapshots = report.snapshots || {};
  report.snapshots.glowReady = t1.snap;
  report.timelineSamples.glowReady = t1.snap.loadTimeline;
  report.eventsSamples = report.eventsSamples || {};
  report.eventsSamples.glow = t1.events;
  check('mount 调用后同步快照已处于 loading/model 且不可见', t1.during.state === 'loading' && t1.during.phase === 'model' && t1.during.visible === false && t1.during.materialCount === 0, compactSnapshot(t1.during));
  const s1 = t1.snap;
  check('mount 返回 ready 快照（itemId=glow-crystal）', s1.state === 'ready' && s1.itemId === 'glow-crystal' && s1.error === null, compactSnapshot(s1));
  check('ready 时 visible=true', s1.visible === true);
  check('材质数=2、贴图数=8、必需贴图加载数=8、几何体数=2', s1.materialCount === 2 && s1.textureCount === 8 && s1.loadedMapCount === 8 && s1.geometryCount === 2, { materialCount: s1.materialCount, textureCount: s1.textureCount, loadedMapCount: s1.loadedMapCount, geometryCount: s1.geometryCount });
  check('getItems 返回 2 个已加载条目（含 UI 消费字段）', Array.isArray(t1.items) && t1.items.length === 2 && t1.items.every((item) => item.id && item.title && item.subtitle && item.category && item.summary && item.glb && Array.isArray(item.materials)), t1.items.map((item) => item.id));
  const glowEvents = t1.events;
  check('状态事件从 loading 到 ready 且 loading 全程 visible=false', glowEvents.some((e) => e.state === 'loading') && glowEvents[glowEvents.length - 1].state === 'ready' && glowEvents.filter((e) => e.state === 'loading').every((e) => e.visible === false && e.loadedMapCount < 8), glowEvents);
  check('存在 loading/model 与 loading/textures 两个阶段事件', glowEvents.some((e) => e.state === 'loading' && e.phase === 'model') && glowEvents.some((e) => e.state === 'loading' && e.phase === 'textures' && e.itemId === 'glow-crystal'), glowEvents.map((e) => `${e.state}/${e.phase}/${e.itemId}`));
  check('ready 事件时 loadedMapCount=8、visible=true', glowEvents[glowEvents.length - 1].visible === true && glowEvents[glowEvents.length - 1].loadedMapCount === 8);
  const tl = s1.loadTimeline;
  const tlTypes = tl.map((entry) => entry.type);
  const loadedEntries = tl.filter((entry) => entry.type === 'texture-loaded');
  const allReadyEntry = tl.find((entry) => entry.type === 'all-ready');
  const shownEntry = tl.find((entry) => entry.type === 'shown');
  check('loadTimeline 顺序：glb-start → glb-loaded → 8×texture-loaded → all-ready → shown', tlTypes[0] === 'glb-start' && tlTypes[1] === 'glb-loaded' && tlTypes.filter((t) => t === 'texture-loaded').length === 8 && tlTypes[tlTypes.length - 2] === 'all-ready' && tlTypes[tlTypes.length - 1] === 'shown', tlTypes);
  const lastTextureAt = Math.max(...loadedEntries.map((entry) => entry.at));
  check('shown 不早于最后一张必需贴图就绪（时间戳与顺序双重证明）', Boolean(shownEntry && allReadyEntry && lastTextureAt <= allReadyEntry.at && allReadyEntry.at <= shownEntry.at && tl.indexOf(shownEntry) > tl.indexOf(loadedEntries[loadedEntries.length - 1])), { lastTextureAt, allReadyAt: allReadyEntry && allReadyEntry.at, shownAt: shownEntry && shownEntry.at });
  check('8 条 texture-loaded 覆盖两材质各四类贴图', (() => {
    const keys = new Set(loadedEntries.map((entry) => `${entry.material}:${entry.kind}`));
    const expected = ['LumenCrystal', 'AuricBasalt'].flatMap((name) => ['baseMap', 'maskMap', 'normalMap', 'emissiveMap'].map((kind) => `${name}:${kind}`));
    return expected.every((key) => keys.has(key)) && keys.size === 8;
  })(), loadedEntries.map((entry) => `${entry.material}:${entry.kind}`));
  check('glb-loaded 记录 bytes/materialCount/网格统计', tl[1] && tl[1].materialCount === 2 && tl[1].meshCount === 2 && tl[1].geometryCount === 2 && tl[1].bytes > 0, tl[1]);
  // 四类贴图 / 材质证据
  const glowMaterials = Object.fromEntries(s1.materials.map((material) => [material.name, material]));
  check('materials 证据包含 LumenCrystal 与 AuricBasalt', Object.keys(glowMaterials).sort().join(',') === 'AuricBasalt,LumenCrystal', Object.keys(glowMaterials));
  for (const name of ['LumenCrystal', 'AuricBasalt']) {
    const material = glowMaterials[name];
    if (!material) {
      check(`材质 ${name} 存在`, false);
      continue;
    }
    check(`${name} 四类贴图全部 loaded 且有尺寸/颜色空间`, ['baseMap', 'maskMap', 'normalMap', 'emissiveMap'].every((kind) => material.maps[kind].loaded === true && material.maps[kind].width > 0 && material.maps[kind].height > 0 && material.maps[kind].colorSpace === (kind === 'baseMap' || kind === 'emissiveMap' ? 'srgb' : 'linear')), Object.fromEntries(Object.entries(material.maps).map(([k, v]) => [k, { loaded: v.loaded, colorSpace: v.colorSpace, size: [v.width, v.height] }])));
    check(`${name} loadedMapCount=4 且通道映射证据齐全`, material.loadedMapCount === 4 && material.channels && material.channels.maskMap.sourceChannels.metalness.byteIndex === 'R' && material.channels.maskMap.sourceChannels.ao.byteIndex === 'G' && material.channels.maskMap.sourceChannels.detail.byteIndex === 'B' && material.channels.maskMap.sourceChannels.smoothness.byteIndex === 'A' && material.channels.maskMap.packedForThree.roughness.threeMap === 'roughnessMap' && material.channels.maskMap.packedForThree.metalness.threeMap === 'metalnessMap' && material.channels.maskMap.packedForThree.ao.threeMap === 'aoMap', material.channels && material.channels.maskMap);
  }
  const lumen = glowMaterials.LumenCrystal;
  const basalt = glowMaterials.AuricBasalt;
  if (lumen && basalt) {
    check('LumenCrystal：有效参数与数据一致（normalScale/metalness/smoothness/ao/tint/emissive）', lumen.effective.normalStrength === 1.2 && lumen.effective.materialOptions.normalScale[0] === 1.2 && lumen.effective.metalness.min === 0 && lumen.effective.metalness.max === 0.34 && lumen.effective.smoothness.min === 0.55 && lumen.effective.smoothness.max === 0.98 && lumen.effective.ao.min === 0.35 && lumen.effective.ao.max === 1 && lumen.effective.tint.blend === 0.08 && lumen.effective.saturation === 1.16 && lumen.effective.brightness === 1.06 && lumen.effective.emissive.intensity === 2.6, lumen.effective);
    check('LumenCrystal 的 BaseMap 全不透明：alpha.used=false、transparent=false', lumen.effective.alpha.used === false && lumen.effective.alpha.transparent === false && lumen.effective.materialOptions.transparent === false && lumen.effective.alpha.min === 1 && lumen.effective.alpha.max === 1, lumen.effective.alpha);
    check('LumenCrystal：BaseMap 调色前后统计发生变化且 Alpha 保持 1', lumen.maps.baseMap.stats.input.luminance[2] !== lumen.maps.baseMap.stats.output.luminance[2] && lumen.maps.baseMap.stats.input.a[0] === 1 && lumen.maps.baseMap.stats.output.a[0] === 1 && lumen.maps.baseMap.stats.alpha.preserved === true, { in: lumen.maps.baseMap.stats.input.luminance, out: lumen.maps.baseMap.stats.output.luminance });
    const lumenMaskStats = lumen.maps.maskMap.stats.semantic;
    check('LumenCrystal：MaskMap remap 后语义统计在 [0,1] 内、存在金属度响应、smoothness 与 roughness 互补', lumenMaskStats.metalness[0] >= 0 && lumenMaskStats.metalness[1] <= 1 && lumenMaskStats.metalness[1] > 0.3 && lumenMaskStats.ao[0] >= 0 && lumenMaskStats.ao[1] <= 1 && lumenMaskStats.smoothness[1] <= 1 && Math.abs(lumenMaskStats.roughness[0] + lumenMaskStats.smoothness[1] - 1) <= 0.001, lumenMaskStats);
    check('AuricBasalt：金属度/光滑度 remap 后出现显著的金属高值（矿脉）', basalt.maps.maskMap.stats.semantic.metalness[1] > 0.9 && basalt.maps.maskMap.stats.semantic.roughness[0] < 0.15 && basalt.maps.maskMap.stats.semantic.ao[0] < 0.9, basalt.maps.maskMap.stats.semantic);
    check('AuricBasalt：有效参数与数据一致', basalt.effective.normalStrength === 1.35 && basalt.effective.metalness.min === 0.02 && basalt.effective.metalness.max === 0.9 && basalt.effective.smoothness.min === 0.08 && basalt.effective.smoothness.max === 0.8 && basalt.effective.emissive.intensity === 0.55 && basalt.effective.alpha.used === false, basalt.effective);
  }
  const dom1 = await page(`(() => { const c = document.querySelector('canvas.display-canvas'); const stage = document.getElementById('stage'); return { canvasClass: c && c.className, canvasParentIsStage: c && c.parentElement === stage, canvasW: c && c.width, canvasH: c && c.height, rectW: c && c.getBoundingClientRect().width, rectH: c && c.getBoundingClientRect().height, canvasState: c && c.dataset.displayState, canvasItem: c && c.dataset.displayItem, containerState: stage.dataset.displayState, containerItem: stage.dataset.displayItem, containerVisible: stage.dataset.displayVisible, canvasCount: document.querySelectorAll('canvas.display-canvas').length }; })()`);
  check('canvas.display-canvas 挂载在容器内且 dataset 同步（ready/glow-crystal）', dom1.canvasClass === 'display-canvas' && dom1.canvasParentIsStage === true && dom1.canvasState === 'ready' && dom1.canvasItem === 'glow-crystal' && dom1.containerState === 'ready' && dom1.containerVisible === 'true' && dom1.canvasCount === 1, dom1);
  check('canvas 缓冲区尺寸与容器 CSS 尺寸匹配（DPR=1）', Math.abs(dom1.canvasW - dom1.rectW) <= 1 && Math.abs(dom1.canvasH - dom1.rectH) <= 1 && dom1.canvasW > 300 && dom1.canvasH > 300, dom1);
  check('渲染统计：ready 时 rendererInfo 存在且 renderCount>0', s1.renderCount > 0 && s1.rendererInfo && s1.rendererInfo.memory && s1.rendererInfo.memory.textures >= 8, { renderCount: s1.renderCount, rendererInfo: s1.rendererInfo });
  note(`ready 快照：fov=${s1.fov} yaw=${s1.yaw} pitch=${s1.pitch} cameraDistance=${s1.cameraDistance} renderCount=${s1.renderCount}`);
  await sleep(180);
  const clip1 = await stageClip();
  await screenshot('01-glow-crystal-ready.png');
  await screenshot('01-glow-crystal-pip.png', clip1);
  report.screenshots = ['01-glow-crystal-ready.png', '01-glow-crystal-pip.png'];

  // ---- 网络请求证据（首屏） ----
  section('T2 网络证据：先模型后贴图、四类贴图逐一请求、条目数据读取');
  const reqs = serverState.requests;
  const dataReq = reqs.filter((r) => r.path === '/StreamingAssets/Data/display-items.json');
  const glbReq = reqs.filter((r) => r.path === '/StreamingAssets/Display/models/glow-crystal.glb');
  const texReqs = reqs.filter((r) => r.path.startsWith('/StreamingAssets/Display/textures/glow-crystal/'));
  check('条目数据从 StreamingAssets/Data/display-items.json 读取一次（HTTP 200）', dataReq.length === 1 && dataReq[0].status === 200, dataReq);
  check('GLB 请求一次（HTTP 200）', glbReq.length === 1 && glbReq[0].status === 200, glbReq);
  check('首批恰好请求 8 张贴图（每个必需贴图一次，HTTP 200）', texReqs.length === 8 && texReqs.every((r) => r.status === 200), texReqs.map((r) => r.path));
  check('请求顺序：GLB 响应完成后才开始请求贴图（先模型后贴图）', Boolean(glbReq[0]) && texReqs.length > 0 && glbReq[0].end <= Math.min(...texReqs.map((r) => r.start)), { glbEnd: glbReq[0] && glbReq[0].end, firstTextureStart: Math.min(...texReqs.map((r) => r.start)) });
  const requestedKinds = new Set(texReqs.map((r) => r.path.replace('/StreamingAssets/Display/textures/glow-crystal/', '')));
  check('四类贴图（base/mask/normal/emissive）均被请求', ['crystal-base.png', 'crystal-mask.png', 'crystal-normal.png', 'crystal-emissive.png', 'basalt-base.png', 'basalt-mask.png', 'basalt-normal.png', 'basalt-emissive.png'].every((name) => requestedKinds.has(name)), [...requestedKinds]);
  note(`首屏请求：数据 1、GLB 1、贴图 ${texReqs.length}；页面其它模块请求 ${reqs.length - 1 - 1 - texReqs.length} 条（HTML/模块 JS）`);

  // =========================================================================
  section('T3 真实鼠标拖拽：yaw/pitch 改变、pitch 限位不翻转、resetView 恢复初始视角');
  await sleep(320);
  const beforeDrag = await page(`window.__main.getSnapshot()`);
  const renderBeforeIdle = beforeDrag.renderCount;
  await sleep(360);
  const idleRender = await page(`window.__main.getSnapshot()`);
  check('按需渲染：ready 后静置 360ms 不产生新的渲染帧', idleRender.renderCount === renderBeforeIdle, { before: renderBeforeIdle, after: idleRender.renderCount });
  const c0 = await canvasCenter();
  await dragMouse(c0.x, c0.y, 40, -20);
  const smallDrag = await page(`window.__main.getSnapshot()`);
  check('小幅拖拽改变 yaw 与 pitch', smallDrag.yaw !== beforeDrag.yaw && smallDrag.pitch !== beforeDrag.pitch && smallDrag.state === 'ready', { before: { yaw: beforeDrag.yaw, pitch: beforeDrag.pitch }, after: { yaw: smallDrag.yaw, pitch: smallDrag.pitch } });
  check('拖拽后 cameraDistance 保持不变（相机沿固定半径球面旋转）', Math.abs(smallDrag.cameraDistance - beforeDrag.cameraDistance) < 1e-6, { before: beforeDrag.cameraDistance, after: smallDrag.cameraDistance });
  check('拖拽后渲染计数增加（交互触发按需渲染）', smallDrag.renderCount > idleRender.renderCount, { before: idleRender.renderCount, after: smallDrag.renderCount });
  const reset1 = await page(`window.__main.resetView()`);
  await sleep(80);
  check('resetView：yaw/pitch/fov 恢复到条目初始值', reset1.yaw === beforeDrag.initialYaw && reset1.pitch === beforeDrag.initialPitch && reset1.fov === beforeDrag.initialFov && reset1.initialYaw === -28 && reset1.initialPitch === 12 && reset1.initialFov === 38, { yaw: reset1.yaw, pitch: reset1.pitch, fov: reset1.fov });
  // 大幅向下拖拽 → pitch 达到上限 70 并被夹住
  await dragMouse(c0.x, c0.y, 80, 400);
  const maxPitchSnap = await page(`window.__main.getSnapshot()`);
  check('向下大幅拖拽：pitch 被 clamp 到 maxPitch=70', maxPitchSnap.pitch === maxPitchSnap.maxPitch && maxPitchSnap.pitch === 70, { pitch: maxPitchSnap.pitch, maxPitch: maxPitchSnap.maxPitch });
  check('pitch 达到上限后相机距离仍不变', Math.abs(maxPitchSnap.cameraDistance - beforeDrag.cameraDistance) < 1e-6, { before: beforeDrag.cameraDistance, after: maxPitchSnap.cameraDistance });
  // 继续向下拖：仍不超过 maxPitch
  await dragMouse(c0.x, c0.y, -30, 260);
  const stillMax = await page(`window.__main.getSnapshot()`);
  check('继续向下拖拽 pitch 仍为 maxPitch，不越界', stillMax.pitch === stillMax.maxPitch, { pitch: stillMax.pitch });
  // 向上拖两次到 minPitch=-70
  await dragMouse(c0.x, c0.y, -50, -300);
  await dragMouse(c0.x, c0.y, -40, -300);
  const minPitchSnap = await page(`window.__main.getSnapshot()`);
  check('向上大幅拖拽：pitch 被 clamp 到 minPitch=-70', minPitchSnap.pitch === minPitchSnap.minPitch && minPitchSnap.pitch === -70, { pitch: minPitchSnap.pitch, minPitch: minPitchSnap.minPitch });
  check('上/下拖拽全过程中 cameraDistance 始终不变', Math.abs(minPitchSnap.cameraDistance - beforeDrag.cameraDistance) < 1e-6 && Math.abs(stillMax.cameraDistance - beforeDrag.cameraDistance) < 1e-6, { base: beforeDrag.cameraDistance, max: maxPitchSnap.cameraDistance, min: minPitchSnap.cameraDistance });
  check('拖拽过程中 yaw 有变化（水平拖拽生效）', stillMax.yaw !== maxPitchSnap.yaw && minPitchSnap.yaw !== maxPitchSnap.yaw, { max: maxPitchSnap.yaw, still: stillMax.yaw, min: minPitchSnap.yaw });
  const reset2 = await page(`window.__main.resetView()`);
  await sleep(90);
  check('第二次 resetView 恢复初始 yaw/pitch/fov（相机位置也回到初始）', reset2.yaw === -28 && reset2.pitch === 12 && reset2.fov === 38 && reset2.cameraPosition.every((value, i) => Math.abs(value - beforeDrag.cameraPosition[i]) < 1e-4), { yaw: reset2.yaw, pitch: reset2.pitch, position: reset2.cameraPosition });
  report.notes.drag = {
    initial: { yaw: beforeDrag.initialYaw, pitch: beforeDrag.initialPitch, fov: beforeDrag.initialFov, distance: beforeDrag.cameraDistance },
    smallDrag: { yaw: smallDrag.yaw, pitch: smallDrag.pitch, distance: smallDrag.cameraDistance },
    maxPitch: { pitch: maxPitchSnap.pitch, yaw: maxPitchSnap.yaw, distance: maxPitchSnap.cameraDistance },
    minPitch: { pitch: minPitchSnap.pitch, yaw: minPitchSnap.yaw, distance: minPitchSnap.cameraDistance },
  };

  // =========================================================================
  section('T4 FOV 缩放：zoomBy / setFov / 真实滚轮只改 fov 并 clamp，cameraDistance 与相机位置全程不变');
  const fovBefore = await page(`window.__main.getSnapshot()`);
  const fovRecords = [];
  async function fovStep(label, code) {
    const value = await page(code);
    await sleep(70);
    const snap = await page(`window.__main.getSnapshot()`);
    fovRecords.push({ label, returned: value, fov: snap.fov, distance: snap.cameraDistance, position: snap.cameraPosition, renderCount: snap.renderCount });
    return { value, snap };
  }
  const z1 = await fovStep('zoomBy(2)', `window.__main.zoomBy(2)`);
  check('zoomBy(2)：fov 从 38 减到 30（正值=放大）', z1.value === 30 && z1.snap.fov === 30, { returned: z1.value, fov: z1.snap.fov });
  const z2 = await fovStep('zoomBy(100)', `window.__main.zoomBy(100)`);
  check('zoomBy(100) 被 clamp 到 minFov=20', z2.value === 20 && z2.snap.fov === 20, { returned: z2.value });
  const z3 = await fovStep('zoomBy(-100)', `window.__main.zoomBy(-100)`);
  check('zoomBy(-100) 被 clamp 到 maxFov=65', z3.value === 65 && z3.snap.fov === 65, { returned: z3.value });
  const z4 = await fovStep('setFov(5)', `window.__main.setFov(5)`);
  check('setFov(5) 被 clamp 到 minFov=20', z4.value === 20 && z4.snap.fov === 20);
  const z5 = await fovStep('setFov(500)', `window.__main.setFov(500)`);
  check('setFov(500) 被 clamp 到 maxFov=65', z5.value === 65 && z5.snap.fov === 65);
  const z6 = await fovStep('setFov(45)', `window.__main.setFov(45)`);
  check('setFov(45) 生效', z6.value === 45 && z6.snap.fov === 45);
  const z7 = await fovStep('setFov(NaN)', `window.__main.setFov(NaN)`);
  check('setFov(NaN) 不改变 fov', z7.value === 45 && z7.snap.fov === 45);
  const c1 = await canvasCenter();
  await wheelAt(c1.x, c1.y, -120);
  const afterWheelIn = await page(`window.__main.getSnapshot()`);
  check('真实滚轮向上（deltaY=-120）放大：fov 减小且不越界', afterWheelIn.fov < 45 && afterWheelIn.fov >= afterWheelIn.minFov, { before: 45, after: afterWheelIn.fov });
  // 单次 wheel 事件最多折算 3 档（±12°），连续滚动直到上限以验证 clamp。
  const wheelOutFovs = [];
  for (let i = 0; i < 5; i += 1) {
    await wheelAt(c1.x, c1.y, 5000);
    wheelOutFovs.push((await page(`window.__main.getSnapshot()`)).fov);
  }
  const afterWheelOut = await page(`window.__main.getSnapshot()`);
  check('真实滚轮连续向下（deltaY=+5000）逐次增大 fov 并 clamp 到 maxFov=65', afterWheelOut.fov === 65 && wheelOutFovs[0] > afterWheelIn.fov && wheelOutFovs[wheelOutFovs.length - 1] === 65, { wheelOutFovs });
  const allFovDist = [...fovRecords.map((record) => record.distance), afterWheelIn.cameraDistance, afterWheelOut.cameraDistance];
  check('所有 FOV 操作后 cameraDistance 与初始完全一致', allFovDist.every((distance) => Math.abs(distance - fovBefore.cameraDistance) < 1e-6), { before: fovBefore.cameraDistance, values: allFovDist });
  const positions = [fovBefore.cameraPosition, ...fovRecords.map((record) => record.position), afterWheelIn.cameraPosition, afterWheelOut.cameraPosition];
  check('所有 FOV 操作后 cameraPosition 完全不变（无 dolly、无相机移动）', positions.every((position) => position.every((value, i) => Math.abs(value - fovBefore.cameraPosition[i]) < 1e-9)), { before: fovBefore.cameraPosition, after: afterWheelOut.cameraPosition });
  check('FOV 操作触发按需渲染（renderCount 增加）', afterWheelOut.renderCount > fovBefore.renderCount, { before: fovBefore.renderCount, after: afterWheelOut.renderCount });
  const reset3 = await page(`window.__main.resetView()`);
  await sleep(80);
  check('resetView 恢复 initialFov=38', reset3.fov === 38 && reset3.yaw === -28 && reset3.pitch === 12);
  report.notes.fov = fovRecords;
  report.notes.wheel = { before: 45, wheelIn: afterWheelIn.fov, wheelOut: afterWheelOut.fov, distance: afterWheelOut.cameraDistance };

  // =========================================================================
  section('T5 切换条目 ember-bloom：旧条目释放、新条目参数与半透明 Alpha 语义、截图');
  const t5 = await page(`(async () => {
    const c = window.__main;
    const beforeIndex = window.__harness.events[0].length;
    const before = c.getSnapshot();
    const promise = c.open('ember-bloom');
    const during = c.getSnapshot();
    const snap = await promise;
    return { before, during, snap, events: window.__harness.events[0].slice(beforeIndex) };
  })()`);
  report.snapshots.emberReady = t5.snap;
  report.timelineSamples.emberReady = t5.snap.loadTimeline;
  report.eventsSamples.switchToEmber = t5.events;
  check('open(ember-bloom) 调用瞬间进入 loading、旧条目资源已释放且不可见', t5.during.state === 'loading' && t5.during.itemId === 'ember-bloom' && t5.during.visible === false && t5.during.materialCount === 0 && t5.during.textureCount === 0 && t5.during.materials.length === 0, compactSnapshot(t5.during));
  const s5 = t5.snap;
  check('切换完成：ready、itemId=ember-bloom、error=null', s5.state === 'ready' && s5.itemId === 'ember-bloom' && s5.error === null, compactSnapshot(s5));
  check('切到 ember-bloom 后相机采用该条目 camera 配置', s5.fov === 42 && s5.initialFov === 42 && s5.minFov === 24 && s5.maxFov === 70 && s5.yaw === 32 && s5.pitch === 16 && s5.initialYaw === 32 && s5.initialPitch === 16 && s5.minPitch === -60 && s5.maxPitch === 72, { fov: s5.fov, yaw: s5.yaw, pitch: s5.pitch, minFov: s5.minFov, maxFov: s5.maxFov, minPitch: s5.minPitch, maxPitch: s5.maxPitch });
  check('切换后材质证据为 EmberCrystal/ChalkBase（没有旧条目材质残留）', s5.materials.map((m) => m.name).sort().join(',') === 'ChalkBase,EmberCrystal' && s5.materialCount === 2 && s5.textureCount === 8 && s5.loadedMapCount === 8 && s5.geometryCount === 2, { names: s5.materials.map((m) => m.name), materialCount: s5.materialCount, textureCount: s5.textureCount });
  const emberMaterials = Object.fromEntries(s5.materials.map((material) => [material.name, material]));
  const emberCrystal = emberMaterials.EmberCrystal;
  const chalkBase = emberMaterials.ChalkBase;
  check('EmberCrystal：BaseMap.a 渐降 → alpha.used=true、transparent=true、alphaRange 落在 (0.6,1]', emberCrystal && emberCrystal.effective.alpha.used === true && emberCrystal.effective.alpha.transparent === true && emberCrystal.effective.materialOptions.transparent === true && emberCrystal.effective.alpha.min > 0.6 && emberCrystal.effective.alpha.min < 0.9 && emberCrystal.effective.alpha.max === 1 && emberCrystal.maps.baseMap.stats.alpha.preserved === true, emberCrystal && emberCrystal.effective.alpha);
  check('ChalkBase：BaseMap 全不透明 → transparent=false', chalkBase && chalkBase.effective.alpha.used === false && chalkBase.effective.materialOptions.transparent === false, chalkBase && chalkBase.effective.alpha);
  check('EmberCrystal/ChalkBase 四类贴图全部加载且参数语义正确', Boolean(emberCrystal && chalkBase) && ['EmberCrystal', 'ChalkBase'].every((name) => ['baseMap', 'maskMap', 'normalMap', 'emissiveMap'].every((kind) => emberMaterials[name].maps[kind].loaded === true)) && emberCrystal.effective.normalStrength === 1.25 && emberCrystal.effective.emissive.intensity === 2.4 && chalkBase.effective.metalness.max === 0.5 && chalkBase.effective.smoothness.max === 0.7 && chalkBase.effective.emissive.intensity === 0.55, { crystal: emberCrystal && emberCrystal.effective, chalk: chalkBase && chalkBase.effective });
  check('ChalkBase 非金属/粗糙：mask 语义统计 metalness 低、整体光滑度明显低于晶体', chalkBase && emberCrystal && chalkBase.maps.maskMap.stats.semantic.metalness[1] < 0.2 && chalkBase.maps.maskMap.stats.semantic.smoothness[1] < 0.4 && chalkBase.maps.maskMap.stats.semantic.smoothness[2] < emberCrystal.maps.maskMap.stats.semantic.smoothness[2], { chalk: chalkBase && chalkBase.maps.maskMap.stats.semantic, crystal: emberCrystal && emberCrystal.maps.maskMap.stats.semantic });
  const tl5 = s5.loadTimeline;
  const loaded5 = tl5.filter((entry) => entry.type === 'texture-loaded');
  const shown5 = tl5.find((entry) => entry.type === 'shown');
  check('ember-bloom loadTimeline：glb 路径正确、8 条贴图、shown 在最后一张贴图与 all-ready 之后', tl5[0].type === 'glb-start' && tl5[0].path === 'Display/models/ember-bloom.glb' && loaded5.length === 8 && loaded5.every((entry) => entry.path.includes('ember-bloom')) && Math.max(...loaded5.map((entry) => entry.at)) <= tl5.find((entry) => entry.type === 'all-ready').at && tl5.find((entry) => entry.type === 'all-ready').at <= shown5.at && tl5[tl5.length - 1].type === 'shown', tl5.map((entry) => `${entry.type}@${entry.at}`));
  check('切换过程事件：loading（含 model 与 textures）→ ready，且无 error、loading 时均不可见', t5.events.some((e) => e.state === 'loading' && e.phase === 'model' && e.visible === false) && t5.events.some((e) => e.state === 'loading' && e.phase === 'textures' && e.visible === false) && t5.events[t5.events.length - 1].state === 'ready' && !t5.events.some((e) => e.state === 'error'), t5.events.map((e) => `${e.state}/${e.phase}/${e.itemId}`));
  const glbReq2 = serverState.requests.filter((r) => r.path === '/StreamingAssets/Display/models/ember-bloom.glb');
  const texReq2 = serverState.requests.filter((r) => r.path.startsWith('/StreamingAssets/Display/textures/ember-bloom/'));
  check('切换后请求：ember-bloom GLB 一次、8 张贴图一次，仍为先模型后贴图', glbReq2.length === 1 && texReq2.length === 8 && glbReq2[0].end <= Math.min(...texReq2.map((r) => r.start)), { glb: glbReq2.length, textures: texReq2.length });
  await sleep(200);
  const clip2 = await stageClip();
  await screenshot('03-ember-bloom-ready.png');
  await screenshot('03-ember-bloom-pip.png', clip2);
  report.screenshots.push('03-ember-bloom-ready.png', '03-ember-bloom-pip.png');

  // =========================================================================
  section('T6 自适应：ResizeObserver 尺寸变化、DPR 上限 2、重取景不改 FOV、按需渲染');
  const sizeBefore = await page(`({ stage: (() => { const r = document.getElementById('stage').getBoundingClientRect(); return [r.width, r.height]; })(), canvas: (() => { const c = document.querySelector('canvas.display-canvas'); return [c.width, c.height, c.getBoundingClientRect().width, c.getBoundingClientRect().height]; })(), snap: window.__main.getSnapshot() })`);
  check('切换后相机距离为 ember-bloom 的取景距离', sizeBefore.snap.itemId === 'ember-bloom' && sizeBefore.snap.cameraDistance > 1, { distance: sizeBefore.snap.cameraDistance });
  // 改为窄而高的容器（480×560，宽高比 0.857）：既验证缓冲区同步，也验证窄画幅下按包围球重算取景距离。
  await page(`window.__harness.setStageSize(480, 560)`);
  await sleep(380);
  const sizeChanged = await page(`({ stage: (() => { const r = document.getElementById('stage').getBoundingClientRect(); return [r.width, r.height]; })(), canvas: (() => { const c = document.querySelector('canvas.display-canvas'); return [c.width, c.height, c.getBoundingClientRect().width, c.getBoundingClientRect().height]; })(), snap: window.__main.getSnapshot() })`);
  check('容器改为 480×560 后 canvas 缓冲区同步为 480×560（DPR=1）', sizeChanged.canvas[0] === 480 && sizeChanged.canvas[1] === 560 && Math.abs(sizeChanged.canvas[2] - 480) <= 1 && Math.abs(sizeChanged.canvas[3] - 560) <= 1, { canvas: sizeChanged.canvas, stage: sizeChanged.stage });
  check('尺寸变化触发重取景但不改变 fov/yaw/pitch', sizeChanged.snap.fov === sizeBefore.snap.fov && sizeChanged.snap.yaw === sizeBefore.snap.yaw && sizeChanged.snap.pitch === sizeBefore.snap.pitch && sizeChanged.snap.fov === 42, { before: { fov: sizeBefore.snap.fov, yaw: sizeBefore.snap.yaw, pitch: sizeBefore.snap.pitch, distance: sizeBefore.snap.cameraDistance }, after: { fov: sizeChanged.snap.fov, yaw: sizeChanged.snap.yaw, pitch: sizeChanged.snap.pitch, distance: sizeChanged.snap.cameraDistance } });
  check('窄画幅重取景：cameraDistance 增大以容纳完整模型（非缩放操作）', sizeChanged.snap.cameraDistance > sizeBefore.snap.cameraDistance, { before: sizeBefore.snap.cameraDistance, after: sizeChanged.snap.cameraDistance });
  check('尺寸变化后按需渲染计数增加', sizeChanged.snap.renderCount > sizeBefore.snap.renderCount, { before: sizeBefore.snap.renderCount, after: sizeChanged.snap.renderCount });
  note(`宽高比变化重取景：cameraDistance ${sizeBefore.snap.cameraDistance} → ${sizeChanged.snap.cameraDistance}（仅取景重算，非缩放）`);
  await page(`window.__harness.setStageSize(null, null)`);
  await sleep(300);
  const sizeRestored = await page(`({ canvas: (() => { const c = document.querySelector('canvas.display-canvas'); const r = c.getBoundingClientRect(); return [c.width, c.height, r.width, r.height]; })(), snap: window.__main.getSnapshot() })`);
  check('恢复容器尺寸后 canvas 缓冲区随容器恢复', Math.abs(sizeRestored.canvas[0] - sizeRestored.canvas[2]) <= 1 && Math.abs(sizeRestored.canvas[1] - sizeRestored.canvas[3]) <= 1, sizeRestored.canvas);
  // DPR 上限 2
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: 3, mobile: false });
  await sleep(200);
  // CDP 的 DSF 覆盖只改变 devicePixelRatio，不会自动派发 window resize；真实浏览器换屏/缩放会派发。这里显式派发走同一条更新路径。
  await page(`window.dispatchEvent(new Event('resize'))`);
  await sleep(380);
  const dprTest = await page(`(() => { const c = document.querySelector('canvas.display-canvas'); const r = c.getBoundingClientRect(); return { dpr: window.devicePixelRatio, canvas: [c.width, c.height], css: [r.width, r.height] }; })()`);
  check('devicePixelRatio=3 时 canvas 缓冲区按上限 2 缩放（width≈CSS*2，不按 3 倍膨胀）', dprTest.dpr === 3 && Math.abs(dprTest.canvas[0] - Math.round(dprTest.css[0] * 2)) <= 1 && Math.abs(dprTest.canvas[1] - Math.round(dprTest.css[1] * 2)) <= 1, dprTest);
  note('DPR 变化通过 window resize 事件驱动（Emulation 覆盖本身不派发 resize，测试中显式派发）；模块内按 Math.min(2, devicePixelRatio) 截断');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: 1, mobile: false });
  await sleep(200);
  await page(`window.dispatchEvent(new Event('resize'))`);
  await sleep(380);
  const dprRestored = await page(`(() => { const c = document.querySelector('canvas.display-canvas'); const r = c.getBoundingClientRect(); return { dpr: window.devicePixelRatio, canvas: [c.width, c.height], css: [r.width, r.height], snap: window.__main.getSnapshot() }; })()`);
  check('恢复 DPR=1 后缓冲区与 CSS 对齐，且 FOV/视角未被尺寸事件改变', dprRestored.dpr === 1 && Math.abs(dprRestored.canvas[0] - Math.round(dprRestored.css[0])) <= 1 && dprRestored.snap.fov === 42 && dprRestored.snap.yaw === 32 && dprRestored.snap.pitch === 16, { dpr: dprRestored.dpr, canvas: dprRestored.canvas, css: dprRestored.css, fov: dprRestored.snap.fov });
  await sleep(380);
  const idle2 = await page(`window.__main.getSnapshot()`);
  const idle2b = await page(`(() => new Promise((resolve) => setTimeout(() => resolve(window.__main.getSnapshot()), 360)))()`);
  check('尺寸稳定后按需渲染：静置 360ms 无新增帧', idle2b.renderCount === idle2.renderCount, { before: idle2.renderCount, after: idle2b.renderCount });

  // =========================================================================
  section('T7 closeItem：释放条目资源、清空显示、状态 idle；重开无脏状态');
  const t7 = await page(`(async () => {
    const c = window.__main;
    const beforeIndex = window.__harness.events[0].length;
    const before = c.getSnapshot();
    const closed = c.closeItem();
    await new Promise((resolve) => setTimeout(resolve, 140));
    const after = c.getSnapshot();
    const canvas = document.querySelector('canvas.display-canvas');
    return { before, closed, after, events: window.__harness.events[0].slice(beforeIndex), dom: { canvasExists: !!canvas, canvasState: canvas && canvas.dataset.displayState, canvasItem: canvas && canvas.dataset.displayItem, containerState: document.getElementById('stage').dataset.displayState, containerVisible: document.getElementById('stage').dataset.displayVisible } };
  })()`);
  report.snapshots.closedIdle = t7.after;
  const closed = t7.after;
  check('closeItem 后状态回到 idle、itemId=null、error=null、phase=null', closed.state === 'idle' && closed.itemId === null && closed.phase === null && closed.error === null, compactSnapshot(closed));
  check('closeItem 后 visible=false、materialCount/textureCount/geometryCount/loadedMapCount 全为 0', closed.visible === false && closed.materialCount === 0 && closed.textureCount === 0 && closed.geometryCount === 0 && closed.loadedMapCount === 0, { visible: closed.visible, materialCount: closed.materialCount, textureCount: closed.textureCount, geometryCount: closed.geometryCount, loadedMapCount: closed.loadedMapCount });
  check('closeItem 后 materials 与 loadTimeline 清空，资源台账 live 全 0 且 created==disposed', closed.materials.length === 0 && closed.loadTimeline.length === 0 && Object.values(closed.resources.live).every((value) => value === 0) && Object.keys(closed.resources.live).every((key) => closed.resources.created[key] === closed.resources.disposed[key]), closed.resources);
  check('closeItem 后画布保留在容器内（renderer 保留至 destroy），dataset 同步 idle', t7.dom.canvasExists === true && t7.dom.canvasState === 'idle' && t7.dom.canvasItem === '' && t7.dom.containerState === 'idle' && t7.dom.containerVisible === 'false', t7.dom);
  check('closeItem 后视角回到默认（fov=38、yaw=0、pitch=0），disposed=false', closed.fov === 38 && closed.yaw === 0 && closed.pitch === 0 && closed.disposed === false && closed.initialFov === 38, { fov: closed.fov, yaw: closed.yaw, pitch: closed.pitch });
  check('closeItem 事件：statechange state=idle、itemId=null', t7.events.length >= 1 && t7.events[t7.events.length - 1].state === 'idle' && t7.events[t7.events.length - 1].itemId === null, t7.events.map((e) => `${e.state}/${e.itemId}`));
  const closePixels = await page(`(() => { const c = document.querySelector('canvas.display-canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); return { dataUrlLength: c.toDataURL('image/png').length, hasGl: !!gl }; })()`);
  note(`closeItem 后 canvas.toDataURL 长度 ${closePixels.dataUrlLength}（透明清空帧可用）`);
  await sleep(160);
  await screenshot('04-closed-idle.png');
  report.screenshots.push('04-closed-idle.png');
  const closeStableA = await page(`window.__main.getSnapshot()`);
  await sleep(340);
  const closeStableB = await page(`window.__main.getSnapshot()`);
  check('closeItem 后不会自动加载其它条目、静置不再渲染', closeStableB.state === 'idle' && closeStableB.itemId === null && closeStableB.renderCount === closeStableA.renderCount && closeStableB.materials.length === 0, { state: closeStableB.state, renderCount: [closeStableA.renderCount, closeStableB.renderCount] });
  const reopened = await page(`window.__main.open('glow-crystal')`);
  check('closeItem 后重开 glow-crystal：ready、计数恢复 2/8/2、材质为 LumenCrystal/AuricBasalt', reopened.state === 'ready' && reopened.itemId === 'glow-crystal' && reopened.materialCount === 2 && reopened.textureCount === 8 && reopened.geometryCount === 2 && reopened.materials.map((m) => m.name).sort().join(',') === 'AuricBasalt,LumenCrystal' && reopened.visible === true, compactSnapshot(reopened));
  check('重开后资源台账 live 等于当前条目计数、累计 created/disposed 单调增长且无泄漏', reopened.resources.live.materials === 2 && reopened.resources.live.textures === 8 && reopened.resources.live.geometries === 2 && reopened.resources.created.textures > t7.before.resources.created.textures && reopened.resources.disposed.textures === reopened.resources.created.textures - 8, reopened.resources);
  check('重开后 loadTimeline 为新 generation 的完整序列', reopened.loadTimeline[0].type === 'glb-start' && reopened.loadTimeline[reopened.loadTimeline.length - 1].type === 'shown' && reopened.loadTimeline.filter((entry) => entry.type === 'texture-loaded').length === 8, reopened.loadTimeline.map((entry) => entry.type));
  await page(`window.__main.closeItem()`);
  await sleep(120);

  // =========================================================================
  section('T8 并发/取消：A 加载中途切换到 B（延迟 A）→ 最终 B ready，旧回调不覆盖；加载中 closeItem 保持 idle');
  serverState.delays.set('Display/textures/glow-crystal/', 140);
  const t8 = await page(`(async () => {
    const c = window.__main;
    const h = window.__harness;
    const eventStart = h.events[0].length;
    const genStart = c.getSnapshot().generation;
    const pA = c.open('glow-crystal');
    await new Promise((resolve) => setTimeout(resolve, 110));
    const midA = c.getSnapshot();
    const pB = c.open('ember-bloom');
    const midB = c.getSnapshot();
    const aSnap = await pA;
    const bSnap = await pB;
    return { genStart, midA, midB, aSnap, bSnap, events: h.events[0].slice(eventStart) };
  })()`);
  report.notes.race = {
    midA: compactSnapshot(t8.midA), midB: compactSnapshot(t8.midB),
    aSnap: compactSnapshot(t8.aSnap), bSnap: compactSnapshot(t8.bSnap),
    events: t8.events.map((e) => `${e.state}/${e.phase}/${e.itemId}/${e.generation}/${e.error ? e.error.code : '-'}`),
  };
  check('A 延迟加载中快照：loading/glow-crystal、不可见、materialCount=0', t8.midA.state === 'loading' && t8.midA.itemId === 'glow-crystal' && t8.midA.visible === false && t8.midA.materialCount === 0, compactSnapshot(t8.midA));
  check('立即切到 B：调用瞬间 loading/ember-bloom、不可见、旧条目不再显示', t8.midB.state === 'loading' && t8.midB.itemId === 'ember-bloom' && t8.midB.visible === false && t8.midB.materialCount === 0 && t8.midB.error === null, compactSnapshot(t8.midB));
  check('被取代的 A Promise 也 resolve（非 reject），结果不是 ready 的 A', t8.aSnap.itemId !== 'glow-crystal' && (t8.aSnap.state === 'loading' || (t8.aSnap.state === 'ready' && t8.aSnap.itemId === 'ember-bloom')) && t8.aSnap.error === null, compactSnapshot(t8.aSnap));
  check('两个 Promise 完成后：state=ready、itemId=ember-bloom、error=null', t8.bSnap.state === 'ready' && t8.bSnap.itemId === 'ember-bloom' && t8.bSnap.error === null && t8.bSnap.visible === true, compactSnapshot(t8.bSnap));
  check('B ready 的材质/时间线只属于 ember-bloom（无 glow-crystal 残留）', t8.bSnap.materials.map((m) => m.name).sort().join(',') === 'ChalkBase,EmberCrystal' && t8.bSnap.loadTimeline[0].path === 'Display/models/ember-bloom.glb' && t8.bSnap.loadTimeline.filter((e) => e.type === 'texture-loaded').every((e) => e.path.includes('ember-bloom')) && t8.bSnap.textureCount === 8 && t8.bSnap.materialCount === 2, { materials: t8.bSnap.materials.map((m) => m.name), timeline: t8.bSnap.loadTimeline.map((e) => e.path || e.type) });
  check('并发事件流中没有 error、没有把过期 A 标成 ready', !t8.events.some((e) => e.state === 'error') && !t8.events.some((e) => e.state === 'ready' && e.itemId === 'glow-crystal') && t8.events[t8.events.length - 1].state === 'ready' && t8.events[t8.events.length - 1].itemId === 'ember-bloom', t8.events.map((e) => `${e.state}/${e.itemId}/${e.phase}`));
  await sleep(1500); // 等 A 的延迟响应全部到达（应被丢弃）
  const afterRace = await page(`window.__main.getSnapshot()`);
  report.notes.race.afterWait = compactSnapshot(afterRace);
  check('等待 A 的延迟响应全部到达后：仍为 B ready、generation/renderCount 不变、无多渲染', afterRace.state === 'ready' && afterRace.itemId === 'ember-bloom' && afterRace.generation === t8.bSnap.generation && afterRace.renderCount === t8.bSnap.renderCount && afterRace.materials.map((m) => m.name).sort().join(',') === 'ChalkBase,EmberCrystal', { state: afterRace.state, itemId: afterRace.itemId, generation: afterRace.generation, renderCount: [t8.bSnap.renderCount, afterRace.renderCount] });
  check('等待后资源 live 恰为当前条目（2 材质/8 贴图/2 几何体），旧 A 资源全部释放', afterRace.resources.live.materials === 2 && afterRace.resources.live.textures === 8 && afterRace.resources.live.geometries === 2, afterRace.resources);
  serverState.delays.clear();

  // 加载中 closeItem
  serverState.delays.set('Display/textures/glow-crystal/', 140);
  const t8b = await page(`(async () => {
    const c = window.__main;
    const h = window.__harness;
    const eventStart = h.events[0].length;
    const p = c.open('glow-crystal');
    await new Promise((resolve) => setTimeout(resolve, 110));
    const loading = c.getSnapshot();
    const closed = c.closeItem();
    const resolved = await p;
    await new Promise((resolve) => setTimeout(resolve, 220));
    const afterWait = c.getSnapshot();
    return { loading, closed, resolved, afterWait, events: h.events[0].slice(eventStart) };
  })()`);
  report.notes.closeMidLoad = { loading: compactSnapshot(t8b.loading), resolved: compactSnapshot(t8b.resolved), afterWait: compactSnapshot(t8b.afterWait), events: t8b.events.map((e) => `${e.state}/${e.phase}/${e.itemId}`) };
  check('closeItem 在加载中调用：调用前为 loading/glow-crystal；调用后立即 idle', t8b.loading.state === 'loading' && t8b.loading.itemId === 'glow-crystal' && t8b.closed.state === 'idle' && t8b.closed.itemId === null, { loading: t8b.loading.state, closed: t8b.closed.state });
  check('取消的 open Promise resolve 为 idle 快照（非 error）', t8b.resolved.state === 'idle' && t8b.resolved.error === null && t8b.resolved.visible === false, compactSnapshot(t8b.resolved));
  check('被取消的 A 响应到达后仍为 idle、无 ready/error 事件、无资源泄漏', t8b.afterWait.state === 'idle' && t8b.afterWait.visible === false && Object.values(t8b.afterWait.resources.live).every((v) => v === 0) && t8b.afterWait.resources.created.textures === t8b.afterWait.resources.disposed.textures && !t8b.events.some((e) => e.state === 'ready' || e.state === 'error'), { state: t8b.afterWait.state, resources: t8b.afterWait.resources, events: t8b.events.map((e) => e.state) });
  await sleep(1300);
  const afterCloseWait = await page(`window.__main.getSnapshot()`);
  check('等待延迟响应全部到达后仍为 idle、资源 live=0', afterCloseWait.state === 'idle' && afterCloseWait.itemId === null && Object.values(afterCloseWait.resources.live).every((v) => v === 0), { state: afterCloseWait.state, resources: afterCloseWait.resources });
  serverState.delays.clear();

  // =========================================================================
  section('T9 destroy：释放画布/监听/舞台，状态 released，幂等；销毁后调用返回错误；加载中 destroy 不回写');
  const openedForDestroy = await page(`window.__main.open('ember-bloom')`);
  check('destroy 前重新打开 ember-bloom 就绪', openedForDestroy.state === 'ready' && openedForDestroy.itemId === 'ember-bloom', compactSnapshot(openedForDestroy));
  const t9 = await page(`(async () => {
    const c = window.__main;
    const h = window.__harness;
    const eventStart = h.events[0].length;
    const before = c.getSnapshot();
    const oldCanvas = document.querySelector('canvas.display-canvas');
    const released = c.destroy();
    const relEvents1 = h.events[0].slice(eventStart);
    const again = c.destroy();
    const relEvents2 = h.events[0].slice(eventStart);
    const canvasGone = !document.querySelector('canvas.display-canvas');
    const container = document.getElementById('stage');
    const afterOpen = await c.open('glow-crystal');
    const afterRetry = await c.retry();
    const afterBadMount = await c.mount(container);
    // 已销毁后，向卸载下来的旧 canvas 派发滚轮/指针事件：监听器应已移除，状态/渲染/视角均不再变化。
    const preDispatch = c.getSnapshot();
    let dispatchError = null;
    try {
      oldCanvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
      oldCanvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100, bubbles: true, cancelable: true }));
      oldCanvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 7, pointerType: 'mouse', button: 0, clientX: 180, clientY: 140, bubbles: true, cancelable: true }));
      oldCanvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'mouse', button: 0, clientX: 180, clientY: 140, bubbles: true, cancelable: true }));
    } catch (error) {
      dispatchError = String(error && error.message ? error.message : error);
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
    const postDispatch = c.getSnapshot();
    return {
      before, released, relEvents1, relEvents2, again, canvasGone, containerState: container.dataset.displayState,
      afterOpen, afterRetry, afterBadMount,
      oldCanvasDetached: oldCanvas.parentNode === null,
      detached: {
        dispatchError,
        stateBefore: preDispatch.state, stateAfter: postDispatch.state,
        errorBefore: preDispatch.error, errorAfter: postDispatch.error,
        fovBefore: preDispatch.fov, fovAfter: postDispatch.fov,
        yawBefore: preDispatch.yaw, yawAfter: postDispatch.yaw,
        pitchBefore: preDispatch.pitch, pitchAfter: postDispatch.pitch,
        renderBefore: preDispatch.renderCount, renderAfter: postDispatch.renderCount,
        generationBefore: preDispatch.generation, generationAfter: postDispatch.generation,
      },
    };
  })()`);
  report.snapshots.released = t9.released;
  const rel = t9.released;
  check('destroy 后：state=released、disposed=true、visible=false、itemId=null', rel.state === 'released' && rel.disposed === true && rel.visible === false && rel.itemId === null && rel.error === null, compactSnapshot(rel));
  check('destroy 后：materialCount/textureCount/geometryCount/loadedMapCount 归零、materials/timeline 清空', rel.materialCount === 0 && rel.textureCount === 0 && rel.geometryCount === 0 && rel.loadedMapCount === 0 && rel.materials.length === 0 && rel.loadTimeline.length === 0, { counts: [rel.materialCount, rel.textureCount, rel.geometryCount], resources: rel.resources });
  check('destroy 后：资源台账 live 全 0 且 created==disposed；rendererInfo 为最后一次记录（舞台已释放）', Object.values(rel.resources.live).every((v) => v === 0) && Object.keys(rel.resources.live).every((k) => rel.resources.created[k] === rel.resources.disposed[k]), rel.resources);
  check('destroy 事件：恰好一次 released；再次 destroy 幂等不重复发事件', t9.relEvents1.length === 1 && t9.relEvents1[0].state === 'released' && t9.relEvents2.length === 1 && t9.again.state === 'released' && t9.again.disposed === true, { e1: t9.relEvents1, e2: t9.relEvents2 });
  check('destroy 后画布已从容器移除，容器 dataset.displayState=released', t9.canvasGone === true && t9.containerState === 'released', { canvasGone: t9.canvasGone, containerState: t9.containerState });
  check('destroy 后 open/retry/mount 返回错误状态（code=DESTROYED）且不抛未捕获异常', t9.afterOpen.state === 'error' && t9.afterOpen.error && t9.afterOpen.error.code === 'DESTROYED' && t9.afterRetry.error.code === 'DESTROYED' && t9.afterBadMount.error && t9.afterBadMount.error.code === 'DESTROYED', { open: t9.afterOpen.error, retry: t9.afterRetry.error, mount: t9.afterBadMount.error });
  // 旧 canvas 引用上的事件不应再触发状态/渲染变化
  const detached = t9.detached;
  check('destroy 后旧 canvas 已脱离 DOM；向其派发滚轮/指针事件不报错、不改状态/视角/generation/renderCount（监听器与渲染循环已移除）', t9.oldCanvasDetached === true && detached.dispatchError === null && detached.stateBefore === 'error' && detached.stateAfter === detached.stateBefore && JSON.stringify(detached.errorBefore) === JSON.stringify(detached.errorAfter) && detached.fovAfter === detached.fovBefore && detached.yawAfter === detached.yawBefore && detached.pitchAfter === detached.pitchBefore && detached.renderAfter === detached.renderBefore && detached.generationAfter === detached.generationBefore, detached);
  // 加载中 destroy（新控制器）
  serverState.delays.set('Display/textures/glow-crystal/', 140);
  const t9b = await page(`(async () => {
    const h = window.__harness;
    const c2 = h.createController({ baseUrl: location.origin + '/' });
    const index = h.currentIndex;
    const p = c2.mount(document.getElementById('stage'));
    await new Promise((resolve) => setTimeout(resolve, 120));
    const beforeDestroy = c2.getSnapshot();
    const released = c2.destroy();
    const resolved = await p;
    await new Promise((resolve) => setTimeout(resolve, 260));
    const afterWait = c2.getSnapshot();
    const events = h.events[index].map((e) => e.state);
    return { beforeDestroy, released, resolved, afterWait, events, canvasCount: document.querySelectorAll('canvas.display-canvas').length };
  })()`);
  report.notes.destroyMidLoad = { beforeDestroy: compactSnapshot(t9b.beforeDestroy), released: compactSnapshot(t9b.released), resolved: compactSnapshot(t9b.resolved), afterWait: compactSnapshot(t9b.afterWait), events: t9b.events };
  check('加载中 destroy：销毁前 loading、销毁后 released/disposed=true/计数 0', t9b.beforeDestroy.state === 'loading' && t9b.released.state === 'released' && t9b.released.disposed === true && t9b.released.materialCount === 0, { before: t9b.beforeDestroy.state, after: t9b.released.state });
  check('加载中 destroy：mount Promise resolve 为 released；延迟响应到达后仍为 released，无 ready/error 回写', t9b.resolved.state === 'released' && t9b.afterWait.state === 'released' && t9b.afterWait.disposed === true && Object.values(t9b.afterWait.resources.live).every((v) => v === 0) && t9b.afterWait.resources.created.textures === t9b.afterWait.resources.disposed.textures && !t9b.events.includes('ready') && !t9b.events.includes('error'), { resolved: t9b.resolved.state, after: t9b.afterWait.state, events: t9b.events, resources: t9b.afterWait.resources });
  check('加载中 destroy 后画布移除、未抛异常', t9b.canvasCount === 0, { canvasCount: t9b.canvasCount });
  await sleep(1200);
  serverState.delays.clear();
  const stillReleased = await page(`(async () => { const c = window.__harness.current; return c.getSnapshot(); })()`);
  check('延迟响应全部到达后控制器仍为 released', stillReleased.state === 'released' && stillReleased.disposed === true, compactSnapshot(stillReleased));

  // =========================================================================
  section('T9b API 细节：mount({itemId})、on 取消订阅、getItems/getSnapshot 深拷贝、非法入参、initialItems 数组');
  const t9api = await page(`(async () => {
    const h = window.__harness;
    const c = h.createController({ baseUrl: location.origin + '/' });
    let seen = 0;
    const unsub = c.on('statechange', () => { seen += 1; });
    const snap = await c.mount(document.getElementById('stage'), { itemId: 'ember-bloom' });
    const seenAfterMount = seen;
    unsub();
    const reopened = await c.open('glow-crystal');
    const seenAfterUnsub = seen;
    // 同一控制器再次 mount（重新挂载）：释放当前条目、复用舞台与渲染器，重新打开指定条目且只保留一张画布。
    const remounted = await c.mount(document.getElementById('stage'), { itemId: 'glow-crystal' });
    const remountInfo = { state: remounted.state, itemId: remounted.itemId, visible: remounted.visible, materialCount: remounted.materialCount, textureCount: remounted.textureCount, canvasCount: document.querySelectorAll('canvas.display-canvas').length };
    let unknownEventError = null;
    try { c.on('not-an-event', () => {}); } catch (error) { unknownEventError = String(error && error.name); }
    let badHandlerError = null;
    try { c.on('statechange', 'nope'); } catch (error) { badHandlerError = String(error && error.name); }
    const itemsCopy1 = c.getItems();
    itemsCopy1[0].title = 'CALLER_MUTATED_TITLE';
    itemsCopy1[0].materials[0].name = 'CALLER_MUTATED_MATERIAL';
    const itemsCopy2 = c.getItems();
    const snapshotCopy = c.getSnapshot();
    snapshotCopy.materials[0].name = 'CALLER_MUTATED_EVIDENCE';
    snapshotCopy.loadTimeline.push({ type: 'CALLER_MUTATED_TIMELINE' });
    const snapshotAgain = c.getSnapshot();
    const result = {
      state: snap.state,
      itemId: snap.itemId,
      materialsAfterMount: snap.materials.map((m) => m.name).sort().join(','),
      seenAfterMount,
      seenAfterUnsub,
      reopenedState: reopened.state,
      reopenedItemId: reopened.itemId,
      remountInfo,
      unknownEventError,
      badHandlerError,
      itemsStillOriginal: itemsCopy2[0].title !== 'CALLER_MUTATED_TITLE' && itemsCopy2[0].materials[0].name !== 'CALLER_MUTATED_MATERIAL',
      snapshotStillOriginal: snapshotAgain.materials[0].name !== 'CALLER_MUTATED_EVIDENCE' && !snapshotAgain.loadTimeline.some((entry) => entry.type === 'CALLER_MUTATED_TIMELINE'),
      serializable: (() => { try { JSON.parse(JSON.stringify(snapshotAgain)); return true; } catch (error) { return false; } })(),
    };
    c.destroy();
    return result;
  })()`);
  check('mount({itemId}) 直接打开指定条目 ember-bloom（未落到首个条目 glow-crystal）', t9api.state === 'ready' && t9api.itemId === 'ember-bloom' && t9api.materialsAfterMount === 'ChalkBase,EmberCrystal', t9api);
  check('mount 前注册的 statechange 监听在加载期间被调用（loading/model、loading/textures、ready ≥ 3 次）', t9api.seenAfterMount >= 3, t9api.seenAfterMount);
  check('on 返回的取消订阅函数生效：取消后再次 open 不再回调，且 open 正常 ready', t9api.seenAfterUnsub === t9api.seenAfterMount && t9api.reopenedState === 'ready' && t9api.reopenedItemId === 'glow-crystal', { before: t9api.seenAfterMount, after: t9api.seenAfterUnsub, reopened: t9api.reopenedState });
  check('on(未知事件) 抛 RangeError；on(非函数处理器) 抛 TypeError', t9api.unknownEventError === 'RangeError' && t9api.badHandlerError === 'TypeError', { unknownEvent: t9api.unknownEventError, badHandler: t9api.badHandlerError });
  check('getItems()/getSnapshot() 返回深拷贝：调用方修改返回值不影响后续读取，快照可 JSON 序列化', t9api.itemsStillOriginal === true && t9api.snapshotStillOriginal === true && t9api.serializable === true, t9api);
  check('同一控制器重复 mount：复用舞台/渲染器重新挂载，就绪且容器内只保留一张 canvas.display-canvas', t9api.remountInfo.state === 'ready' && t9api.remountInfo.itemId === 'glow-crystal' && t9api.remountInfo.visible === true && t9api.remountInfo.materialCount === 2 && t9api.remountInfo.textureCount === 8 && t9api.remountInfo.canvasCount === 1, t9api.remountInfo);
  const t9c = await page(`(async () => {
    const h = window.__harness;
    const payload = await (await fetch('/StreamingAssets/Data/display-items.json')).json();
    const c = h.createController({ baseUrl: location.origin + '/' });
    const snap = await c.mount(document.getElementById('stage'), { initialItems: payload.items });
    c.destroy();
    return { state: snap.state, itemId: snap.itemId, materials: snap.materials.map((m) => m.name).sort().join(',') };
  })()`);
  check('initialItems 直接传 items 数组（视为 schemaVersion:1，不请求条目接口）可正常 ready', t9c.state === 'ready' && t9c.itemId === 'glow-crystal' && t9c.materials === 'AuricBasalt,LumenCrystal', t9c);
  report.notes.consoleBeforeFailures = {
    consoleErrors: telemetry.consoleErrors.length, exceptions: telemetry.exceptions.length, logErrors: telemetry.logErrors.length,
    logErrorSamples: telemetry.logErrors.slice(0, 5), consoleErrorSamples: telemetry.consoleErrors.slice(0, 5), exceptionSamples: telemetry.exceptions.slice(0, 5),
  };
  check('正常路径（T0–T9）无 console.error、无未捕获异常、无错误级 Log', telemetry.consoleErrors.length === 0 && telemetry.exceptions.length === 0 && telemetry.logErrors.length === 0, report.notes.consoleBeforeFailures);

  if (SMOKE) {
    note('--smoke 模式：跳过故障注入测试');
  } else {
    // =======================================================================
    section('T10 失败路径与 retry：未知条目 / 缺 GLB / 缺贴图 / 列表失败 / 非法 schema / 未 mount / 卸载中错误');
    const failuresBefore = telemetry.logErrors.length;

    // --- 10a 未知条目 ---
    const t10a = await page(`(async () => {
      const h = window.__harness;
      const c = h.createController({ baseUrl: location.origin + '/' });
      const idx = h.currentIndex;
      const bad = await c.mount(document.getElementById('stage'), { itemId: 'no-such-item' });
      const badDom = { canvasState: document.querySelector('canvas.display-canvas') && document.querySelector('canvas.display-canvas').dataset.displayState, containerState: document.getElementById('stage').dataset.displayState };
      const events1 = h.events[idx].slice();
      const retried = await c.retry();
      const events2 = h.events[idx].slice();
      const ok = await c.open('glow-crystal');
      const bad2 = await c.open('still-missing');
      const afterBad2Dom = { canvasState: document.querySelector('canvas.display-canvas') && document.querySelector('canvas.display-canvas').dataset.displayState };
      const eventsAll = h.events[idx].map((e) => ({ state: e.state, phase: e.phase, itemId: e.itemId, visible: e.visible, code: e.error ? e.error.code : null }));
      c.destroy();
      return { bad, badDom, events1: events1.map((e) => e.state + '/' + (e.error ? e.error.code : '-')), retried: { state: retried.state, itemId: retried.itemId, error: retried.error }, ok: { state: ok.state, itemId: ok.itemId, visible: ok.visible }, bad2: { state: bad2.state, itemId: bad2.itemId, error: bad2.error, visible: bad2.visible, materialCount: bad2.materialCount, textureCount: bad2.textureCount, materials: bad2.materials.length }, afterBad2Dom, eventsAll };
    })()`);
    check('未知条目：error=ITEM_NOT_FOUND、itemId 保留、visible=false、无半成品资源', t10a.bad.state === 'error' && t10a.bad.error && t10a.bad.error.code === 'ITEM_NOT_FOUND' && t10a.bad.itemId === 'no-such-item' && t10a.bad.visible === false && t10a.bad.materialCount === 0 && t10a.bad.textureCount === 0 && t10a.bad.materials.length === 0, { state: t10a.bad.state, error: t10a.bad.error, itemId: t10a.bad.itemId });
    check('未知条目：canvas/容器 dataset=error', t10a.badDom.canvasState === 'error' && t10a.badDom.containerState === 'error', t10a.badDom);
    check('未知条目 retry：保留 itemId 并再次报 ITEM_NOT_FOUND', t10a.retried.state === 'error' && t10a.retried.itemId === 'no-such-item' && t10a.retried.error.code === 'ITEM_NOT_FOUND', t10a.retried);
    check('未知条目后 open 有效条目可恢复 ready；再次 open 未知条目进入 error 且旧模型释放', t10a.ok.state === 'ready' && t10a.ok.itemId === 'glow-crystal' && t10a.bad2.state === 'error' && t10a.bad2.error.code === 'ITEM_NOT_FOUND' && t10a.bad2.visible === false && t10a.bad2.materialCount === 0 && t10a.bad2.materials === 0 && t10a.afterBad2Dom.canvasState === 'error', { ok: t10a.ok, bad2: t10a.bad2 });
    check('未知条目事件流：loading → error/ITEM_NOT_FOUND，无 ready', t10a.events1[0] === 'loading/-' && t10a.events1[t10a.events1.length - 1] === 'error/ITEM_NOT_FOUND' && !t10a.events1.includes('ready/-'), t10a.events1);

    // --- 10b 缺 GLB（首次 404，retry 成功） ---
    serverState.faults.set('/StreamingAssets/Display/models/glow-crystal.glb', { status: 404, remaining: 1 });
    const t10b = await page(`(async () => {
      const h = window.__harness;
      const c = h.createController({ baseUrl: location.origin + '/' });
      const idx = h.currentIndex;
      const bad = await c.mount(document.getElementById('stage'));
      await new Promise((r) => setTimeout(r, 160));
      const badSnapshot = c.getSnapshot();
      const badDom = { canvasState: document.querySelector('canvas.display-canvas') && document.querySelector('canvas.display-canvas').dataset.displayState };
      const badTimeline = badSnapshot.loadTimeline.map((e) => e.type);
      const ev1 = h.events[idx].map((e) => e.state + '/' + (e.error ? e.error.code : '-'));
      const good = await c.retry();
      const goodTimeline = good.loadTimeline.map((e) => e.type);
      const ev2 = h.events[idx].map((e) => e.state + '/' + (e.error ? e.error.code : '-'));
      c.destroy();
      return { bad, badSnapshot, badDom, badTimeline, ev1, good: { state: good.state, itemId: good.itemId, visible: good.visible, materialCount: good.materialCount, textureCount: good.textureCount, loadedMapCount: good.loadedMapCount, error: good.error }, goodTimeline, ev2 };
    })()`);
    check('缺 GLB（404）：state=error、code=MODEL_HTTP、message 含 404 与路径、visible=false', t10b.bad.state === 'error' && t10b.bad.error.code === 'MODEL_HTTP' && t10b.bad.error.message.includes('404') && t10b.bad.error.message.includes('glow-crystal.glb') && t10b.bad.visible === false && t10b.bad.materialCount === 0 && t10b.bad.textureCount === 0 && t10b.bad.materials.length === 0, t10b.bad.error);
    check('缺 GLB：时间线只有 glb-start→error，无 shown/all-ready；资源台账 live=0', t10b.badTimeline.join(',') === 'glb-start,error' && Object.values(t10b.badSnapshot.resources.live).every((v) => v === 0) && t10b.badDom.canvasState === 'error', { timeline: t10b.badTimeline, live: t10b.badSnapshot.resources.live });
    check('缺 GLB 后 retry：重新完整加载 → ready、计数 2/8/2、时间线完整', t10b.good.state === 'ready' && t10b.good.itemId === 'glow-crystal' && t10b.good.visible === true && t10b.good.materialCount === 2 && t10b.good.textureCount === 8 && t10b.good.loadedMapCount === 8 && t10b.good.error === null && t10b.goodTimeline[0] === 'glb-start' && t10b.goodTimeline[t10b.goodTimeline.length - 1] === 'shown' && t10b.goodTimeline.includes('all-ready'), { good: t10b.good, timeline: t10b.goodTimeline });
    check('缺 GLB 事件：首轮 loading→error，retry 后 loading→ready', t10b.ev1.includes('error/MODEL_HTTP') && t10b.ev2.slice(t10b.ev1.length).some((e) => e === 'ready/-'), { first: t10b.ev1, all: t10b.ev2 });

    // --- 10c 缺贴图（最后一张 503，error 态截图后 retry 成功） ---
    serverState.faults.set('/StreamingAssets/Display/textures/glow-crystal/basalt-emissive.png', { status: 503, remaining: 1 });
    const t10c = await page(`(async () => {
      const h = window.__harness;
      const c = h.createController({ baseUrl: location.origin + '/' });
      const idx = h.currentIndex;
      const bad = await c.mount(document.getElementById('stage'));
      await new Promise((r) => setTimeout(r, 200));
      const badSnapshot = c.getSnapshot();
      window.__failController = c;
      return { bad, badSnapshot, badTimeline: badSnapshot.loadTimeline.map((e) => e.type + (e.kind ? ':' + e.kind : '')), events: h.events[idx].map((e) => e.state + '/' + (e.error ? e.error.code : '-')), materialsSummary: badSnapshot.materials.map((m) => ({ name: m.name, loadedMapCount: m.loadedMapCount, flags: Object.fromEntries(Object.entries(m.maps).map(([k, v]) => [k, v.loaded])) })) };
    })()`);
    report.snapshots.textureError = t10c.badSnapshot;
    report.screenshots.push('05-texture-error.png');
    await sleep(150);
    await screenshot('05-texture-error.png');
    check('缺贴图（503，最后一张）：state=error、code=TEXTURE_HTTP、message 含 503/文件名', t10c.bad.state === 'error' && t10c.bad.error.code === 'TEXTURE_HTTP' && t10c.bad.error.message.includes('503') && t10c.bad.error.message.includes('basalt-emissive.png'), t10c.bad.error);
    check('缺贴图失败后：visible=false、materialCount/textureCount/geometryCount=0（已释放），loadedMapCount=7 仅为诊断', t10c.bad.visible === false && t10c.bad.materialCount === 0 && t10c.bad.textureCount === 0 && t10c.bad.geometryCount === 0 && t10c.bad.loadedMapCount === 7, { visible: t10c.bad.visible, materialCount: t10c.bad.materialCount, textureCount: t10c.bad.textureCount, geometryCount: t10c.bad.geometryCount, loadedMapCount: t10c.bad.loadedMapCount });
    check('缺贴图失败后：已加载的 7 张贴图与 2 个几何体全部释放（created==disposed，live=0）', t10c.badSnapshot.resources.live.textures === 0 && t10c.badSnapshot.resources.live.geometries === 0 && t10c.badSnapshot.resources.live.materials === 0 && t10c.badSnapshot.resources.created.textures === 7 && t10c.badSnapshot.resources.disposed.textures === 7 && t10c.badSnapshot.resources.created.geometries === 2 && t10c.badSnapshot.resources.disposed.geometries === 2 && t10c.badSnapshot.resources.created.materials === 0, t10c.badSnapshot.resources);
    check('缺贴图失败：时间线 7 条 texture-loaded 后 error，无 all-ready/shown', t10c.badTimeline.filter((t) => t.startsWith('texture-loaded')).length === 7 && t10c.badTimeline[t10c.badTimeline.length - 1] === 'error' && !t10c.badTimeline.includes('all-ready') && !t10c.badTimeline.includes('shown'), t10c.badTimeline);
    check('失败快照 materials 仍保留诊断：AuricBasalt 3/4 贴图 loaded、emissiveMap 未加载', t10c.materialsSummary.length === 2 && t10c.materialsSummary[1].loadedMapCount === 3 && t10c.materialsSummary[1].flags.emissiveMap === false && t10c.materialsSummary[0].loadedMapCount === 4, t10c.materialsSummary);
    check('失败事件流以 error/TEXTURE_HTTP 结束、无 ready', t10c.events[t10c.events.length - 1] === 'error/TEXTURE_HTTP' && !t10c.events.includes('ready/-'), t10c.events);
    const t10cRetry = await page(`(async () => { const c = window.__failController; const h = window.__harness; const idx = h.currentIndex; const before = h.events[idx].length; const snap = await c.retry(); return { snap, events: h.events[idx].slice(before).map((e) => e.state + '/' + (e.error ? e.error.code : '-')) }; })()`);
    check('缺贴图后 retry（故障已消失）：ready、计数 2/8/2、visible=true、错误清空、8 张贴图齐备', t10cRetry.snap.state === 'ready' && t10cRetry.snap.itemId === 'glow-crystal' && t10cRetry.snap.visible === true && t10cRetry.snap.error === null && t10cRetry.snap.materialCount === 2 && t10cRetry.snap.textureCount === 8 && t10cRetry.snap.loadedMapCount === 8 && t10cRetry.snap.materials.every((m) => m.loadedMapCount === 4), compactSnapshot(t10cRetry.snap));
    check('retry 事件流：loading（model、textures）→ ready', t10cRetry.events.some((e) => e.startsWith('loading/')) && t10cRetry.events[t10cRetry.events.length - 1] === 'ready/-', t10cRetry.events);
    await page(`window.__failController.destroy()`);

    // --- 10d 条目列表失败一次（500）→ retry 重新读取列表并打开首条 ---
    serverState.faults.set('/StreamingAssets/Data/display-items.json', { status: 500, remaining: 1 });
    const t10d = await page(`(async () => {
      const h = window.__harness;
      const c = h.createController({ baseUrl: location.origin + '/' });
      const idx = h.currentIndex;
      const bad = await c.mount(document.getElementById('stage'));
      const badSnapshot = c.getSnapshot();
      const badItems = c.getItems();
      const badEvents = h.events[idx].map((e) => e.state + '/' + (e.error ? e.error.code : '-'));
      const good = await c.retry();
      const goodEvents = h.events[idx].map((e) => e.state + '/' + (e.error ? e.error.code : '-'));
      c.destroy();
      return { bad, badSnapshot: { itemId: badSnapshot.itemId, visible: badSnapshot.visible, materials: badSnapshot.materials.length, timeline: badSnapshot.loadTimeline.map((e) => e.type) }, badItems, badEvents, good: { state: good.state, itemId: good.itemId, visible: good.visible, materialCount: good.materialCount, textureCount: good.textureCount }, goodEvents };
    })()`);
    check('条目列表 500：state=error、code=DATA_HTTP、message 含 display-items.json；itemId=null、无资源', t10d.bad.state === 'error' && t10d.bad.error.code === 'DATA_HTTP' && t10d.bad.error.message.includes('display-items.json') && t10d.badSnapshot.itemId === null && t10d.badSnapshot.visible === false && t10d.badSnapshot.materials === 0 && t10d.badSnapshot.timeline.join(',') === 'error', { error: t10d.bad.error, snapshot: t10d.badSnapshot });
    check('列表失败时 getItems() 返回 []', Array.isArray(t10d.badItems) && t10d.badItems.length === 0);
    check('列表失败后 retry：重新读取列表并打开首个条目 glow-crystal → ready', t10d.good.state === 'ready' && t10d.good.itemId === 'glow-crystal' && t10d.good.visible === true && t10d.good.materialCount === 2 && t10d.good.textureCount === 8, t10d.good);
    check('列表失败事件 loading→error，retry 后 loading→ready', t10d.badEvents.includes('error/DATA_HTTP') && t10d.goodEvents.slice(t10d.badEvents.length).includes('ready/-'), { bad: t10d.badEvents, all: t10d.goodEvents });

    // --- 10e initialItems：永久缺贴图（最后一类）+ 可切换去未受影响的条目 ---
    const t10e = await page(`(async () => {
      const h = window.__harness;
      const payload = await (await fetch('/StreamingAssets/Data/display-items.json')).json();
      const broken = JSON.parse(JSON.stringify(payload));
      broken.items[0].materials[1].maps.emissiveMap = 'Display/textures/glow-crystal/missing-map.png';
      const c = h.createController({ baseUrl: location.origin + '/' });
      const idx = h.currentIndex;
      const bad = await c.mount(document.getElementById('stage'), { initialItems: broken });
      const badSnapshot = c.getSnapshot();
      const badDom = { canvasState: document.querySelector('canvas.display-canvas') && document.querySelector('canvas.display-canvas').dataset.displayState };
      const retried = await c.retry();
      const other = await c.open('ember-bloom');
      c.destroy();
      return { bad, badSnapshot, badResources: badSnapshot.resources, badTimeline: badSnapshot.loadTimeline.map((e) => e.type), badDom, retried: { state: retried.state, itemId: retried.itemId, error: retried.error, visible: retried.visible, materialCount: retried.materialCount }, other: { state: other.state, itemId: other.itemId, visible: other.visible, materialCount: other.materialCount, materials: other.materials.map((m) => m.name) } };
    })()`);
    check('initialItems 注入缺贴图（最后一张）：error/TEXTURE_HTTP，message 含 missing-map.png，visible=false、无半成品', t10e.bad.state === 'error' && t10e.bad.error.code === 'TEXTURE_HTTP' && t10e.bad.error.message.includes('missing-map.png') && t10e.bad.visible === false && t10e.bad.materialCount === 0 && t10e.bad.textureCount === 0 && t10e.badDom.canvasState === 'error', t10e.bad.error);
    check('initialItems 缺贴图：7 张已创建贴图全部释放、live 全 0、时间线无 shown', t10e.badResources.live.textures === 0 && t10e.badResources.created.textures === 7 && t10e.badResources.disposed.textures === 7 && t10e.badResources.live.geometries === 0 && t10e.badTimeline[t10e.badTimeline.length - 1] === 'error' && !t10e.badTimeline.includes('shown'), { resources: t10e.badResources, timeline: t10e.badTimeline });
    check('initialItems 仍缺贴图时 retry 继续 error（保留 itemId）', t10e.retried.state === 'error' && t10e.retried.itemId === 'glow-crystal' && t10e.retried.error.code === 'TEXTURE_HTTP' && t10e.retried.materialCount === 0);
    check('initialItems 中未受影响的 ember-bloom 可正常打开 ready', t10e.other.state === 'ready' && t10e.other.itemId === 'ember-bloom' && t10e.other.visible === true && t10e.other.materialCount === 2 && t10e.other.materials.sort().join(',') === 'ChalkBase,EmberCrystal', t10e.other);

    // --- 10f 数据 schema / 条目字段 / 数据源 404 ---
    const fixtures = [
      { name: 'schemaVersion=2', url: '/fixtures/items-v2.json', code: 'SCHEMA_UNSUPPORTED' },
      { name: '条目字段缺失', url: '/fixtures/items-bad.json', code: 'ITEM_INVALID' },
      { name: '数据源 404', url: '/fixtures/does-not-exist.json', code: 'DATA_HTTP' },
    ];
    for (const fixture of fixtures) {
      const fx = await page(`(async () => {
        const h = window.__harness;
        const c = h.createController({ baseUrl: location.origin + '/', itemsUrl: ${JSON.stringify(fixture.url)} });
        const snap = await c.mount(document.getElementById('stage'));
        c.destroy();
        return { state: snap.state, error: snap.error, visible: snap.visible, itemId: snap.itemId, materialCount: snap.materialCount, materials: snap.materials.length };
      })()`);
      check(`itemsUrl 夹具「${fixture.name}」：error code=${fixture.code}、visible=false、无资源`, fx.state === 'error' && fx.error && fx.error.code === fixture.code && fx.visible === false && fx.itemId === null && fx.materialCount === 0 && fx.materials === 0, fx.error || fx);
    }
    const badInitial = await page(`(async () => {
      const h = window.__harness;
      const c = h.createController({ baseUrl: location.origin + '/' });
      const snap = await c.mount(document.getElementById('stage'), { initialItems: { schemaVersion: 1, items: [] } });
      const r = await c.retry();
      c.destroy();
      return { state: snap.state, error: snap.error, retryState: r.state, retryError: r.error };
    })()`);
    check('initialItems.items 为空：error/ITEMS_INVALID；retry 仍为 error', badInitial.state === 'error' && badInitial.error.code === 'ITEMS_INVALID' && badInitial.retryState === 'error' && badInitial.retryError.code === 'ITEMS_INVALID', badInitial);

    // --- 10g 未 mount / 非法容器 ---
    const t10g = await page(`(async () => {
      const h = window.__harness;
      const c = h.createController({ baseUrl: location.origin + '/' });
      const opened = await c.open('glow-crystal');
      const retried = await c.retry();
      const badContainer = await c.mount(null);
      const good = await c.mount(document.getElementById('stage'));
      c.destroy();
      return { opened: { state: opened.state, error: opened.error, visible: opened.visible }, retried: { state: retried.state, error: retried.error }, badContainer: { state: badContainer.state, error: badContainer.error }, good: { state: good.state, itemId: good.itemId, visible: good.visible, materialCount: good.materialCount } };
    })()`);
    check('未 mount 时 open/retry 返回 error/NOT_MOUNTED（resolve，不抛）', t10g.opened.state === 'error' && t10g.opened.error.code === 'NOT_MOUNTED' && t10g.opened.visible === false && t10g.retried.state === 'error' && t10g.retried.error.code === 'NOT_MOUNTED', { opened: t10g.opened, retried: t10g.retried });
    check('mount(null) 返回 error/INVALID_CONTAINER', t10g.badContainer.state === 'error' && t10g.badContainer.error.code === 'INVALID_CONTAINER', t10g.badContainer);
    check('未 mount 调用之后仍可正常 mount 并打开条目', t10g.good.state === 'ready' && t10g.good.itemId === 'glow-crystal' && t10g.good.visible === true && t10g.good.materialCount === 2, t10g.good);
    const failuresAfter = telemetry.logErrors.length;
    report.notes.expectedNetworkErrors = telemetry.logErrors.slice(failuresBefore).map((entry) => `${entry.source}:${entry.text}`.slice(0, 200));
    note(`故障注入阶段新增 Log error 级条目 ${failuresAfter - failuresBefore} 条（应为浏览器对注入的 404/500/503 的资源加载日志，source=network）`);
    check('故障注入阶段的错误级 Log 仅来自预期网络失败（source=network），无脚本/模块错误', telemetry.logErrors.slice(failuresBefore).every((entry) => entry.source === 'network'), telemetry.logErrors.slice(failuresBefore).map((entry) => entry.source));
    check('故障注入阶段仍无未捕获 JS 异常 / console.error', telemetry.exceptions.length === 0 && telemetry.consoleErrors.length === 0, { exceptions: telemetry.exceptions.slice(0, 3), consoleErrors: telemetry.consoleErrors.slice(0, 3) });
  }

  // =========================================================================
  section('T11 全局：无未处理 Promise 拒绝、无未捕获异常、无外网/非本地请求');
  const finalState = await page(`({ unhandled: window.__unhandledRejections.slice(), windowErrors: window.__windowErrors.slice(), resourceEntries: performance.getEntriesByType('resource').map((entry) => entry.name), canvases: document.querySelectorAll('canvas.display-canvas').length })`);
  check('页面 unhandledrejection 记录为 0', finalState.unhandled.length === 0, finalState.unhandled);
  check('页面 window error 记录为 0', finalState.windowErrors.length === 0, finalState.windowErrors);
  check('运行时 exceptionThrown 为 0', telemetry.exceptions.length === 0, telemetry.exceptions);
  const requestUrls = telemetry.requests.map((entry) => entry.url);
  const external = requestUrls.filter((url) => !url.startsWith(appOrigin) && !url.startsWith('data:') && !url.startsWith('blob:'));
  report.network = {
    appOrigin,
    totalRequests: requestUrls.length,
    externalRequests: external,
    distinctHosts: [...new Set(requestUrls.map((url) => { try { return new URL(url).host; } catch (e) { return '(non-url)'; } }))],
    resourceEntryHosts: [...new Set(finalState.resourceEntries.map((url) => { try { return new URL(url, appOrigin).host; } catch (e) { return '(non-url)'; } }))],
    serverRequests: serverState.requests.length,
    samples: requestUrls.slice(0, 12),
    consoleWarnings: telemetry.consoleWarnings.slice(0, 12),
    logWarnings: telemetry.logWarnings.slice(0, 12),
  };
  check('所有 CDP 捕获的网络请求都指向本地 harness 服务（无任何外网/CDN 主机）', external.length === 0 && report.network.distinctHosts.length === 1 && report.network.distinctHosts[0] === `127.0.0.1:${appPort}`, { external, hosts: report.network.distinctHosts });
  check('performance resource 条目全部同源（无外网字体/图片/脚本）', report.network.resourceEntryHosts.length === 1 && report.network.resourceEntryHosts[0] === `127.0.0.1:${appPort}`, report.network.resourceEntryHosts);
  note(`CDP 捕获请求 ${requestUrls.length} 条，主机：${report.network.distinctHosts.join(', ')}；server 收到 ${serverState.requests.length} 条`);
  report.notes.consoleWarnings = telemetry.consoleWarnings.length;
  report.notes.logWarnings = telemetry.logWarnings.length;
  if (telemetry.consoleWarnings.length > 0) {
    note(`console.warn ${telemetry.consoleWarnings.length} 条（非错误）：${telemetry.consoleWarnings.slice(0, 5).map((entry) => entry.text).join(' | ').slice(0, 500)}`);
  }

  // 最终收尾：把仍挂载的控制器都销毁（只留截图与报告）
  await page(`(() => { for (const c of window.__harness.controllers) { try { c.destroy(); } catch (e) {} } return true; })()`);
  await sleep(120);

  report.finishedAt = new Date().toISOString();
  report.ok = report.counts.failed === 0;
  report.totalTimeMs = new Date(report.finishedAt) - new Date(report.startedAt);
  writeFileSync(join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
  writeFileSync(join(OUT_DIR, 'chrome-stderr.log'), chromeStderr, 'utf8');
  writeFileSync(join(OUT_DIR, 'network-server.log'), JSON.stringify(serverState.requests, null, 2), 'utf8');
  writeFileSync(join(OUT_DIR, 'cdp-network.json'), JSON.stringify({ requests: telemetry.requests, responses: telemetry.responses, loadingFailed: telemetry.loadingFailed, logErrors: telemetry.logErrors, exceptions: telemetry.exceptions, consoleErrors: telemetry.consoleErrors, consoleWarnings: telemetry.consoleWarnings, logWarnings: telemetry.logWarnings }, null, 2), 'utf8');
  console.log(`\n==== 共 ${report.counts.checks} 项检查，失败 ${report.counts.failed} 项 ====`);
  if (report.counts.failed > 0) {
    for (const failure of report.failures) {
      console.log(`FAILED: [${failure.section}] ${failure.name}`);
    }
  }
  console.log(`报告：${join(OUT_DIR, 'report.json')}`);
  console.log(`截图：${(report.screenshots || []).join(', ')}`);
  process.exitCode = report.ok ? 0 : 1;
} catch (error) {
  console.error('\n[verify-display-browser] 运行失败：', error && error.stack ? error.stack : error);
  report.crash = String(error && error.stack ? error.stack : error);
  try {
    writeFileSync(join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
    writeFileSync(join(OUT_DIR, 'chrome-stderr.log'), chromeStderr, 'utf8');
  } catch (ignored) {
    // 忽略写报告失败。
  }
  process.exitCode = 1;
} finally {
  try {
    if (cdp) {
      cdp.close();
    }
  } catch (error) {
    // 忽略。
  }
  try {
    if (chromeProcess && !chromeProcess.killed) {
      chromeProcess.kill();
    }
  } catch (error) {
    // 忽略。
  }
  await sleep(350);
  try {
    if (profileDir) {
      rmSync(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
    }
  } catch (error) {
    // Windows 下偶发占用导致临时 profile 删不掉，属本地临时目录，忽略。
  }
  try {
    if (appServer) {
      await new Promise((resolveClose) => appServer.close(() => resolveClose()));
    }
  } catch (error) {
    // 忽略。
  }
}
