#!/usr/bin/env node
/* 阶段 4 Web 壳本地复核脚本（仅用 node: 内置模块与浏览器内置 WebSocket）。
   覆盖 W1 静态构建、W2 相对路径子路径部署、W3 StreamingAssets 同源只读映射、W8 纯浏览器 CLI 状态。
   运行：node .github/scripts/verify-stage4.mjs
   W4 真实 Unity WebGL、W5/W6/W7/W9 Electron 与 CLI 链路依赖打包/协议拍板，单列 UNVERIFIED。 */

import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '..', '..');
const webDir = join(root, 'web');
const distDir = join(webDir, 'dist');
const assetsRoot = join(root, 'Assets', 'StreamingAssets');
const results = [];
let exitCode = 0;

function fmt(detail) {
  if (detail === undefined) return '';
  return ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail));
}
function check(name, ok, detail) {
  results.push({ status: ok ? 'ok' : 'FAIL', name, detail });
  if (!ok) exitCode = 1;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + fmt(detail));
}
function info(name, detail) {
  results.push({ status: 'info', name, detail });
  console.log('info ' + name + fmt(detail));
}
function unverified(name, reason) {
  results.push({ status: 'UNVERIFIED', name, reason });
  console.log('UNV  ' + name + ' :: ' + reason);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function httpRequest(url, method = 'GET') {
  return new Promise((resolveReq, reject) => {
    const req = get(url, { method }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolveReq({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    req.on('error', reject);
    req.setTimeout(8000, () => req.destroy(new Error('http timeout')));
  });
}
function walkFiles(dir, base = dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
    else out.push(relative(base, full).split(sep).join('/'));
  }
  return out;
}
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2', '.png': 'image/png', '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary', '.data': 'application/octet-stream',
  '.unityweb': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8',
};

// ── A. 构建产物静态检查 ────────────────────────────────────────────────
function checkBuild() {
  const files = walkFiles(distDir);
  check('web/dist 存在且含 index.html', files.includes('index.html'), files.length);
  const html = readFileSync(join(distDir, 'index.html'), 'utf8');
  check('dist/index.html 引用均为相对路径', !/(?:src|href)="\/(?:assets|unity|src)\//.test(html) && !html.includes('http://localhost'));
  check('dist 无 StreamingAssets/Data 副本', !files.some((f) => f.startsWith('StreamingAssets/')));
  check('dist 无评审样张或预览入口', !files.some((f) => f.includes('mockups') || f.startsWith('preview/')));
  let absoluteRefs = 0;
  for (const file of files.filter((f) => f.endsWith('.js') || f.endsWith('.css'))) {
    const text = readFileSync(join(distDir, file), 'utf8');
    if (/\/(?:assets|unity)\/[a-z0-9._-]+\.(?:js|css|wasm|data)/i.test(text)) absoluteRefs += 1;
  }
  check('构建资源无写死 /assets/、/unity/ 绝对引用', absoluteRefs === 0, absoluteRefs);
  const unityCanvasMatches = (html.match(/id="unity-canvas"/g) || []).length;
  check('#unity-canvas 全站唯一', unityCanvasMatches === 1, unityCanvasMatches);
}

// ── B. Vite dev 同源只读映射 ───────────────────────────────────────────
async function pickPort() {
  const probe = createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  return port;
}
function startViteDev(port) {
  const viteBin = join(webDir, 'node_modules', 'vite', 'bin', 'vite.js');
  const proc = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: webDir, stdio: 'ignore', windowsHide: true,
  });
  return proc;
}
async function checkDevMapping(base) {
  let ready = false;
  for (let i = 0; i < 40; i += 1) {
    try {
      await httpRequest(base + '/');
      ready = true;
      break;
    } catch {
      await sleep(250);
    }
  }
  check('Vite dev 服务启动', ready, base);
  if (!ready) return;
  const cfg = await httpRequest(base + '/StreamingAssets/Data/framework-config.json');
  check('dev 同源读取权威 framework-config.json', cfg.status === 200 && cfg.body.includes('"cliEnabled": false'));
  check('dev 响应 Cache-Control: no-store', cfg.headers['cache-control'] === 'no-store');
  const traversal = (await httpRequest(base + '/StreamingAssets/%2e%2e/%2e%2e/package.json')).status;
  check('dev 越界路径被拒（403/404）', traversal === 403 || traversal === 404, traversal);
  check('dev 缺失文件返回 404', (await httpRequest(base + '/StreamingAssets/Data/not-found.json')).status === 404);
  check('dev 不提供写方法（405）', (await httpRequest(base + '/StreamingAssets/Data/framework-config.json', 'POST')).status === 405);
}

// ── C. 子路径部署 + 无头 Chrome 端到端 ─────────────────────────────────
function startSubpathServer(cliEnabledOverride) {
  return createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let pathname = decodeURIComponent(url.pathname);
    const prefix = '/sub/app/';
    if (pathname.startsWith(prefix + 'StreamingAssets/')) {
      const rel = pathname.slice((prefix + 'StreamingAssets/').length);
      const target = resolve(assetsRoot, rel);
      const within = relative(assetsRoot, target);
      if (!within || within.startsWith('..')) {
        res.writeHead(403, { 'Cache-Control': 'no-store' });
        res.end('forbidden');
        return;
      }
      if (rel === 'Data/framework-config.json' && cliEnabledOverride !== undefined) {
        res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ schemaVersion: 1, webConfig: { cliEnabled: cliEnabledOverride } }));
        return;
      }
      try {
        const data = readFileSync(target);
        res.writeHead(200, { 'Content-Type': MIME[extname(target)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(req.method === 'HEAD' ? undefined : data);
      } catch {
        res.writeHead(404, { 'Cache-Control': 'no-store' });
        res.end('not-found');
      }
      return;
    }
    if (!pathname.startsWith(prefix)) {
      res.writeHead(404);
      res.end('not-found');
      return;
    }
    const rel = pathname.slice(prefix.length) || 'index.html';
    const target = resolve(distDir, rel);
    if (!relative(distDir, target) || relative(distDir, target).startsWith('..')) {
      res.writeHead(403);
      res.end('forbidden');
      return;
    }
    try {
      const data = readFileSync(target);
      res.writeHead(200, { 'Content-Type': MIME[extname(target)] ?? 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('not-found');
    }
  });
}

function findBrowser() {
  const candidates = [
    process.env.MOCKUP_BROWSER, process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  return candidates.find((c) => existsSync(c)) ?? null;
}

async function browserPhase(port, label, expectedCli, expectedWebgl) {
  const browser = findBrowser();
  if (!browser) {
    unverified(label + ' 浏览器端到端', '未找到本机 Chrome/Edge');
    return;
  }
  const profile = join(tmpdir(), 'fw1222-stage4-' + Date.now() + '-' + Math.random().toString(36).slice(2));
  const debugPort = 9333 + Math.floor(Math.random() * 400);
  const proc = spawn(browser, [
    '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu',
    '--remote-debugging-port=' + debugPort, '--user-data-dir=' + profile,
    '--window-size=1280,720', 'about:blank',
  ], { stdio: 'ignore', windowsHide: true });
  let ws;
  try {
    let target;
    for (let i = 0; i < 60; i += 1) {
      try {
        const list = await new Promise((res, rej) => {
          get('http://127.0.0.1:' + debugPort + '/json/list', (r) => {
            let body = '';
            r.on('data', (c) => { body += c; });
            r.on('end', () => res(JSON.parse(body)));
          }).on('error', rej);
        });
        target = list.find((t) => t.type === 'page');
        if (target) break;
      } catch { /* retry */ }
      await sleep(200);
    }
    if (!target) throw new Error('Chrome CDP 未就绪');
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let seq = 0;
    const pending = new Map();
    const logs = [];
    const requests = [];
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
      } else if (msg.method === 'Log.entryAdded') logs.push(msg.params.entry);
      else if (msg.method === 'Network.requestWillBeSent') requests.push(msg.params.request.url);
      else if (msg.method === 'Runtime.exceptionThrown') logs.push({ level: 'error', text: 'exception' });
    };
    const send = (method, params = {}) => new Promise((resolveSend, rejectSend) => {
      const id = ++seq;
      pending.set(id, { resolve: resolveSend, reject: rejectSend });
      ws.send(JSON.stringify({ id, method, params }));
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Network.enable');
    await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/sub/app/' });
    let snapshot = null;
    for (let i = 0; i < 60; i += 1) {
      const evalResult = await send('Runtime.evaluate', {
        expression: `JSON.stringify({
          webgl: document.querySelector('.status-overlay')?.dataset.webgl,
          cli: document.querySelector('.status-overlay')?.dataset.cli,
          text: document.querySelector('.status-overlay__webgl')?.textContent,
          configErrorShown: document.querySelector('.status-overlay__config')?.hidden === false,
          canvases: document.querySelectorAll('#unity-canvas').length,
          uiChildren: document.querySelector('#ui-root')?.children.length ?? 0
        })`,
        returnByValue: true,
      });
      snapshot = JSON.parse(evalResult.result.value);
      if (snapshot.webgl === expectedWebgl && snapshot.cli === expectedCli) break;
      await sleep(200);
    }
    check(label + ' 子路径页面 WebGL 状态', snapshot.webgl === expectedWebgl, snapshot);
    check(label + ' 子路径页面 CLI 状态', snapshot.cli === expectedCli, snapshot.cli);
    check(label + ' 配置读取无错误', snapshot.configErrorShown === false, snapshot.configErrorShown);
    check(label + ' 单一 #unity-canvas 且阶段 3 UI 已装配', snapshot.canvases === 1 && snapshot.uiChildren > 0, snapshot);
    const external = requests.filter((u) => !u.startsWith('http://127.0.0.1:' + port + '/sub/app/') && !u.startsWith('data:') && !u.startsWith('about:'));
    check(label + ' 全程无外网请求', external.length === 0, external.slice(0, 5));
    // 产物未就位用例下，build-info.json 与 loader.js 的 404 是预期探测，其余 error 日志不允许。
    const unexpected = logs.filter((l) => l.level === 'error' && !String(l.url ?? '').includes('/unity/framework/'));
    check(label + ' 无未捕获异常或非预期 error 日志', unexpected.length === 0, unexpected.slice(0, 5));
  } finally {
    try { ws?.close(); } catch { /* ignore */ }
    try { proc.kill(); } catch { /* ignore */ }
    await sleep(300);
  }
}

async function main() {
  checkBuild();
  const devPort = await pickPort();
  const vite = startViteDev(devPort);
  try {
    await checkDevMapping('http://127.0.0.1:' + devPort);
  } finally {
    if (vite.pid && process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(vite.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    }
    try { vite.kill(); } catch { /* ignore */ }
    await sleep(300);
  }
  const server = startSubpathServer(undefined);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  try {
    await browserPhase(port, '默认配置(cliEnabled=false)', 'Disabled', 'absent');
  } finally {
    await new Promise((r) => server.close(r));
  }
  const serverOn = startSubpathServer(true);
  await new Promise((r) => serverOn.listen(0, '127.0.0.1', r));
  const portOn = serverOn.address().port;
  try {
    await browserPhase(portOn, '开关 true 纯浏览器', 'HostUnavailable', 'absent');
  } finally {
    await new Promise((r) => serverOn.close(r));
  }
  unverified('W4 浏览器真实加载 Unity WebGL', '未产出 Unity WebGL 构建；已验证产物缺失时 absent 错误分类');
  unverified('W5/W6/W7/W9 Electron EXE 与 CLI 链路', '依赖 #102 加载目标/打包拍板、#101 线协议拍板及 Unity WebGL 构建');
  const ok = results.filter((r) => r.status === 'ok').length;
  const fail = results.filter((r) => r.status === 'FAIL').length;
  const unv = results.filter((r) => r.status === 'UNVERIFIED').length;
  console.log(`\n== 汇总 == 通过：${ok}；失败：${fail}；未验证：${unv}`);
  process.exitCode = fail > 0 ? 1 : 0;
}

await main();
