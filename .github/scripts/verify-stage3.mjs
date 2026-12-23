#!/usr/bin/env node
/* 阶段 3 Web 侧本地复核脚本（需要 Node.js 22+ 与本机 Chrome/Edge，不依赖 npm 包）。
   覆盖：
   A. 静态审计：必需文件、阶段 4 产物禁入、文本编码、数据与资产路径、外链扫描、令牌一致性与字体/许可；
   B. shared 纯函数断言：路径归一化、StreamingAssets URL 解析、schemaVersion 校验、释放袋、JSON 读取；
   C. 预览服务边界：只读映射、GET/HEAD、越界 403、缺失 404、写方法 405、Cache-Control: no-store；
   D. 无头 Chrome + CDP 端到端：页面加载、字体、七状态、主题、响应式、数据驱动、展示加载/旋转/FOV/错误重试/释放。
   运行：node .github/scripts/verify-stage3.mjs
   证据（截图）写入 .plan/stage3/shots/（已忽略，不提交）；不修改仓库内任何文件，不启动外部服务。
   约束：仅使用 node: 内置模块与浏览器内置 WebSocket；失败时 exitCode=1，未测项单列 UNVERIFIED 不计为 ok。 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

import {
  STAGE3_SCHEMA_VERSION, normalizeRelativePath, resolveStreamingUrl, validateSchemaVersion,
  fetchJsonData, createDisposeBag, Stage3Error,
} from '../../web/src/shared/index.js';
import { startPreviewServer } from '../../web/preview/serve.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '..', '..');
const shotsDir = join(root, '.plan', 'stage3', 'shots');
mkdirSync(shotsDir, { recursive: true });

/* ------------------------------------------------------------------ 汇总工具 */

const results = [];

function fmtDetail(detail) {
  if (detail === undefined) return '';
  let text;
  try {
    text = typeof detail === 'string' ? detail : JSON.stringify(detail);
  } catch {
    text = String(detail);
  }
  if (text.length > 600) text = text.slice(0, 600) + '…';
  return ' :: ' + text;
}

function check(name, pass, detail) {
  const entry = { name, status: pass ? 'ok' : 'FAIL', detail };
  results.push(entry);
  console.log((pass ? 'ok   ' : 'FAIL ') + name + (pass ? '' : fmtDetail(detail)));
  return Boolean(pass);
}

function info(message, detail) {
  console.log('info ' + message + (detail !== undefined ? fmtDetail(detail) : ''));
}

function unverified(name, reason) {
  results.push({ name, status: 'UNVERIFIED', reason });
  console.log('UNVERIFIED ' + name + ' :: ' + reason);
}

function section(title) {
  console.log('\n== ' + title + ' ==');
}

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

function readUtf8(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

function walkFiles(dirRel, predicate = () => true) {
  const out = [];
  const base = join(root, dirRel);
  if (!existsSync(base)) return out;
  const visit = (absolute) => {
    for (const entry of readdirSync(absolute, { withFileTypes: true })) {
      const full = join(absolute, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === 'vendor') continue;
        visit(full);
      } else {
        const rel = relative(root, full).split(sep).join('/');
        if (predicate(rel)) out.push(rel);
      }
    }
  };
  visit(base);
  return out.sort();
}

function extractDeclaredNames(css) {
  return [...new Set([...css.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)].map((match) => match[1]))];
}

/* ------------------------------------------------------------------ A. 静态审计 */

section('A. 静态审计');

const requiredFiles = [
  'web/src/styles/index.css',
  'web/src/styles/tokens.css',
  'web/src/ui/index.js',
  'web/src/display/index.js',
  'web/src/shared/index.js',
  'web/preview/index.html',
  'web/preview/preview.js',
  'web/preview/serve.mjs',
  'Assets/StreamingAssets/Data/ui-content.json',
  'Assets/StreamingAssets/Data/display-items.json',
];

for (const rel of requiredFiles) {
  const full = join(root, rel);
  const present = existsSync(full) && statSync(full).isFile() && statSync(full).size > 0;
  check('A1 必需文件存在且非空：' + rel, present, present ? undefined : 'missing or empty');
}

const fontFiles = walkFiles('web/src/styles/fonts', (rel) => rel.toLowerCase().endsWith('.woff2'));
const fontsLic = 'web/src/styles/fonts/LICENSE';
check('A1 自托管字体 woff2 存在且非空', fontFiles.length > 0 && fontFiles.every((rel) => statSync(join(root, rel)).size > 0), { count: fontFiles.length });
check('A1 字体许可文件非空', existsSync(join(root, fontsLic)) && statSync(join(root, fontsLic)).size > 100, fontsLic);

const threeLicense = 'web/src/display/vendor/three/LICENSE';
check('A1 three.js LICENSE 存在且非空', existsSync(join(root, threeLicense)) && statSync(join(root, threeLicense)).size > 100, threeLicense);

const displayReadme = 'web/src/display/README.md';
check('A1 展示模块 README 存在', existsSync(join(root, displayReadme)), displayReadme);

const displayTools = walkFiles('web/tools/display', (rel) => /\.(mjs|js|py)$/i.test(rel));
const displayToolsAlt = walkFiles('web/src/tools/display', (rel) => /\.(mjs|js|py)$/i.test(rel));
check('A1 展示资产生成脚本存在', displayTools.length + displayToolsAlt.length > 0, { primary: displayTools.length, alt: displayToolsAlt.length });

const roamDir = 'Assets/Scripts/Roam';
const roamFiles = walkFiles(roamDir, (rel) => rel.endsWith('.cs'));
info('A1 漫游 C# 文件清单（Unity 侧另行验证，不在本脚本浏览器范围）', { dir: existsSync(join(root, roamDir)), cs: roamFiles.length });

// A2 阶段 4 产物禁入
const forbiddenStage4 = [
  'web/package.json', 'web/tsconfig.json', 'web/index.html', 'web/src/main.ts',
  'web/src/unity', 'web/src/cli', 'web/src/config', 'web/src/storage',
  'desktop', 'web/node_modules', 'web/dist',
];
const foundForbidden = forbiddenStage4.filter((rel) => existsSync(join(root, rel)));
const viteConfigs = existsSync(join(root, 'web'))
  ? readdirSync(join(root, 'web')).filter((name) => /^vite\.config\./.test(name))
  : [];
check('A2 未出现阶段 4 工程文件/目录', foundForbidden.length === 0 && viteConfigs.length === 0, { foundForbidden, viteConfigs });

// A3 新增文本文件编码与数据
const webTextFiles = walkFiles('web', (rel) => /\.(js|mjs|css|html|json|md)$/i.test(rel));
const encodingIssues = [];
for (const rel of webTextFiles) {
  const bytes = readFileSync(join(root, rel));
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const crlf = bytes.includes(0x0d);
  const invalid = bytes.toString('utf8').includes('\uFFFD');
  if (bom || crlf || invalid) encodingIssues.push({ rel, bom, crlf, invalid });
}
check('A3 web/** 文本文件 UTF-8 无 BOM、LF、无替换字符', encodingIssues.length === 0, { scanned: webTextFiles.length, issues: encodingIssues.slice(0, 10) });

const dataTextFiles = ['Assets/StreamingAssets/Data/ui-content.json', 'Assets/StreamingAssets/Data/display-items.json'];
const dataEncodingIssues = [];
for (const rel of dataTextFiles) {
  if (!existsSync(join(root, rel))) {
    dataEncodingIssues.push({ rel, missing: true });
    continue;
  }
  const bytes = readFileSync(join(root, rel));
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const crlf = bytes.includes(0x0d);
  const invalid = bytes.toString('utf8').includes('\uFFFD');
  if (bom || crlf || invalid) dataEncodingIssues.push({ rel, bom, crlf, invalid });
}
check('A3 Data 业务 JSON UTF-8 无 BOM、LF、无替换字符', dataEncodingIssues.length === 0, dataEncodingIssues);

let uiContent = null;
let displayItems = null;
for (const rel of dataTextFiles) {
  let parsed = null;
  let parseError = null;
  try {
    parsed = JSON.parse(readUtf8(rel));
  } catch (error) {
    parseError = String(error.message);
  }
  check('A3 JSON 可解析且 schemaVersion===1：' + rel, parsed !== null && parsed.schemaVersion === 1, parseError ?? (parsed ? { schemaVersion: parsed.schemaVersion } : 'null'));
  if (rel.endsWith('ui-content.json')) uiContent = parsed;
  if (rel.endsWith('display-items.json')) displayItems = parsed;
}

// ui-content 关键结构
const uiKeys = ['common', 'loading', 'welcome', 'login', 'catalog', 'roam', 'task', 'display'];
const missingUiKeys = uiContent && typeof uiContent === 'object' ? uiKeys.filter((key) => !(key in uiContent)) : uiKeys;
const welcomeShapeOk = Boolean(uiContent && uiContent.welcome && typeof uiContent.welcome.title === 'string' && uiContent.welcome.title.length > 0
  && uiContent.welcome.enter && typeof uiContent.welcome.enter.to === 'string');
check('A3 ui-content 含七状态关键结构', missingUiKeys.length === 0 && welcomeShapeOk, { missingUiKeys, welcomeShapeOk });

// display-items 结构与资产路径：递归收集 glb 与 maps 下四类贴图路径
const mapKinds = ['baseMap', 'maskMap', 'normalMap', 'emissiveMap'];
function toPathString(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    for (const key of ['path', 'file', 'src', 'url']) {
      if (typeof value[key] === 'string') return value[key];
    }
  }
  return null;
}
const glbPaths = [];
const mapPaths = [];
const itemIds = [];
const itemTitles = [];
const itemTitlesById = new Map();
let materialRefCount = 0;
if (displayItems && Array.isArray(displayItems.items)) {
  for (const item of displayItems.items) {
    if (!item || typeof item !== 'object') continue;
    itemIds.push(item.id);
    itemTitles.push(item.title);
    if (typeof item.title === 'string' && typeof item.id === 'string') itemTitlesById.set(item.id, item.title);
    const glb = toPathString(item.glb) ?? toPathString(item.model) ?? toPathString(item.modelPath) ?? toPathString(item.modelFile);
    if (glb) glbPaths.push({ item: item.id, path: glb });
    const materials = Array.isArray(item.materials) ? item.materials : [];
    for (const material of materials) {
      if (!material || typeof material !== 'object') continue;
      materialRefCount += 1;
      const maps = material.maps || material.textures || material;
      for (const kind of mapKinds) {
        const raw = maps[kind] ?? material[kind];
        const path = toPathString(raw);
        if (path) mapPaths.push({ item: item.id, material: material.name ?? material.id ?? '?', kind, path });
      }
    }
  }
}
const itemStructureOk = Boolean(displayItems && Array.isArray(displayItems.items) && displayItems.items.length > 0
  && itemIds.every((id) => typeof id === 'string' && id.length > 0));
check('A3 display-items 含非空 items 且每条有 id', itemStructureOk, { items: displayItems && Array.isArray(displayItems.items) ? displayItems.items.length : null });

const pathProblems = [];
function validateAssetPath(entry, label) {
  const value = entry.path;
  if (typeof value !== 'string' || value.length === 0) { pathProblems.push({ label, item: entry.item, problem: 'empty path' }); return; }
  if (value.startsWith('/') || value.startsWith('\\') || value.includes('..') || value.includes('\\') || /^[a-z][a-z0-9+.-]*:/i.test(value)) {
    pathProblems.push({ label, item: entry.item, path: value, problem: 'absolute/traversal/backslash/scheme' });
    return;
  }
  const full = join(root, 'Assets', 'StreamingAssets', value);
  if (!existsSync(full) || !statSync(full).isFile() || statSync(full).size === 0) {
    pathProblems.push({ label, item: entry.item, path: value, problem: 'missing or empty on disk' });
  }
}
for (const glb of glbPaths) validateAssetPath(glb, 'glb');
for (const map of mapPaths) validateAssetPath(map, 'map');
const assetCountsOk = glbPaths.length >= itemIds.length && glbPaths.length > 0
  && mapPaths.length >= mapKinds.length && mapPaths.length >= materialRefCount * mapKinds.length;
check('A3 display-items 的 glb 与四类贴图路径均存在且为相对路径', pathProblems.length === 0 && assetCountsOk, {
  items: itemIds.length, materials: materialRefCount, glbs: glbPaths.length, maps: mapPaths.length, problems: pathProblems.slice(0, 12),
});

// A4 外链扫描（自研源码与 preview；排除 vendor/README/许可证/字体与许可目录；忽略注释）
function stripJsComments(source) {
  let out = '';
  let state = 'normal';
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];
    if (state === 'normal') {
      if (ch === '/' && next === '/') { state = 'line'; i += 1; } else if (ch === '/' && next === '*') { state = 'block'; i += 1; } else if (ch === "'") { state = 'single'; out += ch; } else if (ch === '"') { state = 'double'; out += ch; } else if (ch === '`') { state = 'template'; out += ch; } else { out += ch; }
    } else if (state === 'line') {
      if (ch === '\n') { state = 'normal'; out += ch; }
    } else if (state === 'block') {
      if (ch === '*' && next === '/') { state = 'normal'; i += 1; } else if (ch === '\n') { out += ch; }
    } else if (state === 'single' || state === 'double' || state === 'template') {
      out += ch;
      if (ch === '\\') { out += next ?? ''; i += 1; continue; }
      if ((state === 'single' && ch === "'") || (state === 'double' && ch === '"') || (state === 'template' && ch === '`')) state = 'normal';
    }
  }
  return out;
}
const scanFiles = [
  ...walkFiles('web/src', (rel) => /\.(js|mjs|css|html)$/i.test(rel)
    && !rel.includes('/vendor/') && !rel.includes('/licenses/') && !rel.includes('/fonts/')
    && !/README|LICENSE/i.test(rel)),
  ...walkFiles('web/preview', (rel) => /\.(js|mjs|css|html)$/i.test(rel) && !rel.includes('/vendor/')),
];
const urlHits = [];
for (const rel of [...new Set(scanFiles)]) {
  let text = readUtf8(rel);
  if (/\.(js|mjs)$/i.test(rel)) text = stripJsComments(text);
  const matches = text.match(/https?:\/\/[^\s"'`<>)\]}]+/g) || [];
  const external = matches.filter((url) => {
    if (url.includes('${')) return false;
    const hostMatch = url.match(/^https?:\/\/([^/:]+)/i);
    const host = hostMatch ? hostMatch[1].toLowerCase() : '';
    return host !== 'www.w3.org' && host !== '127.0.0.1' && host !== 'localhost';
  });
  if (external.length > 0) urlHits.push({ rel, urls: [...new Set(external)] });
}
check('A4 自研 Web 源码与预览无外网 URL（忽略注释/命名空间/本地预览地址）', urlHits.length === 0, { scanned: scanFiles.length, hits: urlHits });

// A5 令牌一致性、Noto @font-face 与 --font-sans 首位
const mockupTokensPath = 'docs/design/mockups/styles/tokens.css';
const webTokensPath = 'web/src/styles/tokens.css';
let tokenDetail = {};
let tokenOk = false;
if (existsSync(join(root, mockupTokensPath)) && existsSync(join(root, webTokensPath))) {
  const mockupCss = readUtf8(mockupTokensPath);
  const webCss = readUtf8(webTokensPath);
  const mockupNames = extractDeclaredNames(mockupCss);
  const webNames = extractDeclaredNames(webCss);
  const missing = mockupNames.filter((name) => !webNames.includes(name));
  const extra = webNames.filter((name) => !mockupNames.includes(name));
  tokenOk = missing.length === 0 && mockupNames.length > 0;
  tokenDetail = { mockup: mockupNames.length, web: webNames.length, missing, extraCount: extra.length };
  check('A5 Web 令牌覆盖 mockup 全部变量名（不缺失）', tokenOk, tokenDetail);

  const fontFaces = [...webCss.matchAll(/@font-face\s*\{([\s\S]*?)\}/g)].map((match) => match[1]);
  const notoFaces = fontFaces.filter((block) => /font-family\s*:\s*['"]?Noto Sans SC['"]?/i.test(block));
  const localSrc = notoFaces.length > 0 && notoFaces.every((block) => /url\((['"]?)[^)]*fonts\/[^)]*\.woff2\1\)/i.test(block) && !/https?:\/\//i.test(block));
  check('A5 tokens.css 含 Noto Sans SC @font-face 且引用本地 woff2', notoFaces.length > 0 && localSrc, { fontFaces: fontFaces.length, notoFaces: notoFaces.length, localSrc });

  const fontSansMatch = webCss.match(/--font-sans\s*:\s*([^;]+);/);
  const firstFamily = fontSansMatch ? fontSansMatch[1].split(',')[0].trim().replace(/^['"]|['"]$/g, '') : '';
  check('A5 --font-sans 首位为 Noto Sans SC', firstFamily === 'Noto Sans SC', { firstFamily });
} else {
  check('A5 令牌文件存在可比对', false, { mockup: existsSync(join(root, mockupTokensPath)), web: existsSync(join(root, webTokensPath)) });
}

/* ------------------------------------------------------------------ B. shared 纯函数 */

section('B. shared 纯函数断言');

function throwsCode(fn, code) {
  try { fn(); } catch (error) { return Boolean(error && error.code === code); }
  return false;
}

check('B1 STAGE3_SCHEMA_VERSION === 1', STAGE3_SCHEMA_VERSION === 1, STAGE3_SCHEMA_VERSION);
check('B1 normalizeRelativePath 合法相对路径原样返回', normalizeRelativePath('Display/models/a.glb') === 'Display/models/a.glb');
check('B1 normalizeRelativePath 拒绝前导斜杠', throwsCode(() => normalizeRelativePath('/Display/models/a.glb'), 'PATH_INVALID'));
check('B1 normalizeRelativePath 拒绝 .. 段', throwsCode(() => normalizeRelativePath('Display/../Data/x.json'), 'PATH_INVALID'));
check('B1 normalizeRelativePath 拒绝开头 ..', throwsCode(() => normalizeRelativePath('../x.json'), 'PATH_INVALID'));
check('B1 normalizeRelativePath 拒绝反斜杠', throwsCode(() => normalizeRelativePath('Display\\models\\a.glb'), 'PATH_INVALID'));
check('B1 normalizeRelativePath 拒绝协议', throwsCode(() => normalizeRelativePath('http://example.com/x.glb'), 'PATH_INVALID'));
check('B1 normalizeRelativePath 拒绝查询串', throwsCode(() => normalizeRelativePath('Data/x.json?v=1'), 'PATH_INVALID'));
check('B1 normalizeRelativePath 拒绝片段', throwsCode(() => normalizeRelativePath('Data/x.json#frag'), 'PATH_INVALID'));

const urlBaseRoot = 'http://127.0.0.1:9/';
const urlBaseSub = 'http://127.0.0.1:9/sub/index.html';
check('B2 resolveStreamingUrl 相对站点根', resolveStreamingUrl('Data/ui-content.json', urlBaseRoot) === 'http://127.0.0.1:9/StreamingAssets/Data/ui-content.json', resolveStreamingUrl('Data/ui-content.json', urlBaseRoot));
check('B2 resolveStreamingUrl 子路径部署 /sub/index.html 基准', resolveStreamingUrl('Data/ui-content.json', urlBaseSub) === 'http://127.0.0.1:9/sub/StreamingAssets/Data/ui-content.json', resolveStreamingUrl('Data/ui-content.json', urlBaseSub));
check('B2 resolveStreamingUrl 拒绝越界路径', throwsCode(() => resolveStreamingUrl('../x', urlBaseRoot), 'PATH_INVALID'));

const goodSchema = { schemaVersion: 1, items: [] };
check('B3 validateSchemaVersion 通过并返回原对象', validateSchemaVersion(goodSchema) === goodSchema);
check('B3 validateSchemaVersion 拒绝缺失 schemaVersion', throwsCode(() => validateSchemaVersion({}), 'SCHEMA_INVALID'));
check('B3 validateSchemaVersion 拒绝非整数 schemaVersion', throwsCode(() => validateSchemaVersion({ schemaVersion: 1.5 }), 'SCHEMA_INVALID') && throwsCode(() => validateSchemaVersion({ schemaVersion: '1' }), 'SCHEMA_INVALID'));
check('B3 validateSchemaVersion 拒绝不匹配版本', throwsCode(() => validateSchemaVersion({ schemaVersion: 2 }), 'SCHEMA_UNSUPPORTED'));
check('B3 validateSchemaVersion 拒绝数组/空值根', throwsCode(() => validateSchemaVersion([]), 'SCHEMA_INVALID') && throwsCode(() => validateSchemaVersion(null), 'SCHEMA_INVALID'));

const bagOrder = [];
const bag = createDisposeBag();
const removeSecond = bag.add(() => bagOrder.push('first-added'));
bag.add(() => bagOrder.push('second-added'));
removeSecond();
bag.dispose();
bag.dispose();
check('B4 createDisposeBag 逆序执行、移除的回调不执行且仅执行一次', bagOrder.join(',') === 'second-added', { order: bagOrder, disposed: bag.disposed });
const lateBag = createDisposeBag();
let lateRan = 0;
lateBag.dispose();
lateBag.add(() => { lateRan += 1; });
check('B4 createDisposeBag 释放后新增回调立即执行一次', lateRan === 1);
const isolateBag = createDisposeBag();
const isolateOrder = [];
isolateBag.add(() => isolateOrder.push('last'));
isolateBag.add(() => { throw new Error('expected-dispose-error'); });
isolateBag.add(() => isolateOrder.push('first'));
const originalWarn = console.warn;
console.warn = () => {};
try { isolateBag.dispose(); } finally { console.warn = originalWarn; }
check('B4 createDisposeBag 单任务异常不阻断其余任务', isolateOrder.join(',') === 'first,last', isolateOrder);

/* ------------------------------------------------------------------ C. 预览服务边界 */

section('C. 预览服务边界');

function rawRequest(baseUrl, method, rawPath) {
  return new Promise((resolveRequest, rejectRequest) => {
    const base = new URL(baseUrl);
    const req = request({ host: base.hostname, port: base.port, method, path: rawPath }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolveRequest({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', rejectRequest);
    req.end();
  });
}

let preview = null;
let exitCode = 0;
let fatalError = null;

try {
  preview = await startPreviewServer({ port: 0 });
  const previewUrl = preview.url;

  const getRoot = await rawRequest(previewUrl, 'GET', '/');
  check('C1 GET / 返回 200 HTML、no-store 且引用 preview.js', getRoot.status === 200
    && String(getRoot.headers['content-type']).startsWith('text/html')
    && getRoot.headers['cache-control'] === 'no-store'
    && getRoot.body.includes('preview.js'), { status: getRoot.status, type: getRoot.headers['content-type'], cache: getRoot.headers['cache-control'] });
  const getIndex = await rawRequest(previewUrl, 'GET', '/index.html');
  check('C1 GET /index.html 与 / 返回同一预览页', getIndex.status === 200 && getIndex.body === getRoot.body, { status: getIndex.status });
  const headRoot = await rawRequest(previewUrl, 'HEAD', '/');
  check('C1 HEAD / 返回 200 且无响应体', headRoot.status === 200 && headRoot.body.length === 0 && Number(headRoot.headers['content-length']) > 0, { status: headRoot.status, bodyLength: headRoot.body.length });

  const getData = await rawRequest(previewUrl, 'GET', '/StreamingAssets/Data/ui-content.json');
  check('C2 GET /StreamingAssets/Data/ui-content.json 200 JSON UTF-8 + no-store', getData.status === 200
    && getData.headers['content-type'] === 'application/json; charset=utf-8'
    && getData.headers['cache-control'] === 'no-store', { status: getData.status, type: getData.headers['content-type'], cache: getData.headers['cache-control'] });
  let dataParsed = null;
  try { dataParsed = JSON.parse(getData.body); } catch { dataParsed = null; }
  check('C2 预览服务返回的 ui-content.json 可解析且 schemaVersion===1', dataParsed !== null && dataParsed.schemaVersion === 1);
  const getItems = await rawRequest(previewUrl, 'GET', '/StreamingAssets/Data/display-items.json');
  let itemsParsed = null;
  try { itemsParsed = JSON.parse(getItems.body); } catch { itemsParsed = null; }
  check('C2 GET /StreamingAssets/Data/display-items.json 200 JSON + no-store 且 schemaVersion===1', getItems.status === 200
    && getItems.headers['content-type'] === 'application/json; charset=utf-8'
    && getItems.headers['cache-control'] === 'no-store'
    && itemsParsed !== null && itemsParsed.schemaVersion === 1, { status: getItems.status, schemaVersion: itemsParsed && itemsParsed.schemaVersion });

  const headData = await rawRequest(previewUrl, 'HEAD', '/StreamingAssets/Data/ui-content.json');
  check('C2 HEAD 数据文件 200 且无响应体', headData.status === 200 && headData.body.length === 0 && Number(headData.headers['content-length']) === Buffer.byteLength(getData.body), { status: headData.status, bodyLength: headData.body.length });

  const getSrc = await rawRequest(previewUrl, 'GET', '/src/shared/index.js');
  check('C2 GET /src/shared/index.js 200 JS + no-store', getSrc.status === 200
    && String(getSrc.headers['content-type']).startsWith('text/javascript')
    && getSrc.headers['cache-control'] === 'no-store', { status: getSrc.status, type: getSrc.headers['content-type'] });
  const getCss = await rawRequest(previewUrl, 'GET', '/src/styles/index.css');
  check('C2 GET /src/styles/index.css 200 CSS', getCss.status === 200 && String(getCss.headers['content-type']).startsWith('text/css'), { status: getCss.status, type: getCss.headers['content-type'] });
  const getPreviewJs = await rawRequest(previewUrl, 'GET', '/preview.js');
  check('C2 GET /preview.js 200 JS 且引用 ui/index.js', getPreviewJs.status === 200 && getPreviewJs.body.includes('src/ui/index.js'), { status: getPreviewJs.status });

  const missingData = await rawRequest(previewUrl, 'GET', '/StreamingAssets/Data/definitely-missing-stage3.json');
  check('C3 缺失 StreamingAssets 文件 404 + no-store', missingData.status === 404 && missingData.headers['cache-control'] === 'no-store', { status: missingData.status });
  const missingSrc = await rawRequest(previewUrl, 'GET', '/src/ui/definitely-missing.js');
  check('C3 缺失 src 文件 404', missingSrc.status === 404, { status: missingSrc.status });
  const unknownRoute = await rawRequest(previewUrl, 'GET', '/definitely-unknown-route');
  check('C3 未知路由 404', unknownRoute.status === 404, { status: unknownRoute.status });
  const dirData = await rawRequest(previewUrl, 'GET', '/StreamingAssets/Data/');
  check('C3 目录请求（/StreamingAssets/Data/）404', dirData.status === 404, { status: dirData.status });
  const favicon = await rawRequest(previewUrl, 'GET', '/favicon.ico');
  check('C3 favicon 204 + no-store', favicon.status === 204 && favicon.headers['cache-control'] === 'no-store', { status: favicon.status });

  const postData = await rawRequest(previewUrl, 'POST', '/StreamingAssets/Data/ui-content.json');
  check('C4 POST 返回 405 + Allow: GET, HEAD', postData.status === 405 && postData.headers.allow === 'GET, HEAD', { status: postData.status, allow: postData.headers.allow });
  const putSrc = await rawRequest(previewUrl, 'PUT', '/src/shared/index.js');
  check('C4 PUT 返回 405 + Allow: GET, HEAD', putSrc.status === 405 && putSrc.headers.allow === 'GET, HEAD', { status: putSrc.status, allow: putSrc.headers.allow });
  const deleteRoot = await rawRequest(previewUrl, 'DELETE', '/');
  check('C4 DELETE 返回 405 + Allow: GET, HEAD', deleteRoot.status === 405 && deleteRoot.headers.allow === 'GET, HEAD', { status: deleteRoot.status, allow: deleteRoot.headers.allow });

  const traversals = [
    ['原始 .. 段（StreamingAssets → 上级 Data）', '/StreamingAssets/../Data/ui-content.json'],
    ['百分号编码 %2e%2e', '/StreamingAssets/%2e%2e/Data/ui-content.json'],
    ['编码斜杠 ..%2f', '/StreamingAssets/..%2fData/ui-content.json'],
    ['src 越界 package.json', '/src/../package.json'],
    ['src 编码越界 preview', '/src/%2e%2e/preview/serve.mjs'],
    ['根越界', '/../package.json'],
  ];
  for (const [label, rawPath] of traversals) {
    const res = await rawRequest(previewUrl, 'GET', rawPath);
    check('C5 越界路径 403：' + label + '（' + rawPath + '）', res.status === 403, { status: res.status });
  }

  // B/C 共用服务：fetchJsonData 成功、缺失 → DATA_HTTP、版本不匹配与非法 JSON 的错误码
  try {
    const payload = await fetchJsonData('ui-content.json', { baseUrl: previewUrl });
    check('B5 fetchJsonData 成功读取并校验 ui-content.json', payload && payload.schemaVersion === 1 && typeof payload.welcome.title === 'string');
  } catch (error) {
    check('B5 fetchJsonData 成功读取并校验 ui-content.json', false, String(error));
  }
  let missingCode = null;
  try {
    await fetchJsonData('definitely-missing-stage3.json', { baseUrl: previewUrl });
  } catch (error) {
    missingCode = error && error.code;
    check('B5 fetchJsonData 缺失文件抛出 Stage3Error(DATA_HTTP)', error instanceof Stage3Error && error.code === 'DATA_HTTP', { code: missingCode, name: error && error.name });
  }
  if (missingCode === null) check('B5 fetchJsonData 缺失文件抛出 Stage3Error(DATA_HTTP)', false, 'no error thrown');
  let mismatchCode = null;
  try {
    await fetchJsonData('ui-content.json', { baseUrl: previewUrl, expectedSchemaVersion: 2 });
  } catch (error) {
    mismatchCode = error && error.code;
  }
  check('B5 fetchJsonData expectedSchemaVersion 不匹配 → SCHEMA_UNSUPPORTED', mismatchCode === 'SCHEMA_UNSUPPORTED', { code: mismatchCode });
} catch (error) {
  fatalError = error;
  console.log('FAIL C 预览服务阶段异常：' + (error && error.stack ? error.stack : String(error)));
  results.push({ name: 'C 预览服务阶段未捕获异常', status: 'FAIL', detail: String(error) });
} finally {
  if (preview && preview.server) {
    await new Promise((resolveClose) => preview.server.close(resolveClose));
  }
}

/* ------------------------------------------------------------------ 汇总 */

/* ------------------------------------------------------------------ D. 无头 Chrome + CDP 端到端 */

const D_STATES = ['loading', 'welcome', 'login', 'catalog', 'roam', 'task', 'display'];
const D_CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.STAGE3_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

function findFreePort() {
  return new Promise((resolvePort, rejectPort) => {
    const probe = createServer();
    probe.once('error', rejectPort);
    probe.listen(0, '127.0.0.1', () => {
      const chosen = probe.address().port;
      probe.close(() => resolvePort(chosen));
    });
  });
}

function isAllowedPreviewUrl(url, port) {
  if (typeof url !== 'string') return false;
  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' && parsed.hostname === '127.0.0.1' && parsed.port === String(port);
  } catch {
    return false;
  }
}

function remoteObjectText(obj) {
  if (!obj || typeof obj !== 'object') return '';
  if (typeof obj.value === 'string') return obj.value;
  if (obj.description) return String(obj.description);
  if (obj.value !== undefined) return String(obj.value);
  return obj.type || '';
}

function createEventLog() {
  return {
    phase: 'init',
    startedAt: Date.now(),
    requests: [],
    responses: [],
    loadingFailed: [],
    consoleErrors: [],
    consoleWarnings: [],
    exceptions: [],
    logErrors: [],
    logWarnings: [],
    requestUrls: new Map(),
    fetchHandler: null,
    fetchHandlerErrors: [],
  };
}

function markOf(events, phase) {
  events.phase = phase;
  return {
    phase,
    startedAt: Date.now(),
    requests: events.requests.length,
    responses: events.responses.length,
    consoleErrors: events.consoleErrors.length,
    exceptions: events.exceptions.length,
    logErrors: events.logErrors.length,
  };
}

function windowErrors(events, mark) {
  return {
    consoleErrors: events.consoleErrors.slice(mark.consoleErrors),
    exceptions: events.exceptions.slice(mark.exceptions),
    logErrors: events.logErrors.slice(mark.logErrors),
  };
}

class CdpConnection {
  constructor(wsUrl, events) {
    this.wsUrl = wsUrl;
    this.events = events;
    this.ws = null;
    this.nextId = 0;
    this.pending = new Map();
    this.closed = false;
  }

  connect() {
    return new Promise((resolveConnect, rejectConnect) => {
      let settled = false;
      let socket;
      try {
        socket = new WebSocket(this.wsUrl);
      } catch (error) {
        rejectConnect(error);
        return;
      }
      this.ws = socket;
      socket.addEventListener('open', () => {
        if (!settled) { settled = true; resolveConnect(); }
      });
      socket.addEventListener('error', () => {
        if (!settled) { settled = true; rejectConnect(new Error('CDP WebSocket 连接失败')); }
      });
      socket.addEventListener('message', (event) => this.onMessage(event));
      socket.addEventListener('close', () => {
        this.closed = true;
        for (const pending of this.pending.values()) pending.reject(new Error('CDP 连接已关闭'));
        this.pending.clear();
      });
    });
  }

  send(method, params = {}, timeoutMs = 90000) {
    if (!this.ws || this.closed) return Promise.reject(new Error('CDP 未连接：' + method));
    const id = ++this.nextId;
    return new Promise((resolveSend, rejectSend) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          rejectSend(new Error('CDP 调用超时：' + method));
        }
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolveSend(value); },
        reject: (error) => { clearTimeout(timer); rejectSend(error); },
      });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (error) {
        this.pending.delete(id);
        clearTimeout(timer);
        rejectSend(error);
      }
    });
  }

  onMessage(event) {
    let message;
    try {
      message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
    } catch {
      return;
    }
    if (message.id) {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message || JSON.stringify(message.error)));
      else pending.resolve(message.result || {});
      return;
    }
    if (message.method) this.dispatch(message.method, message.params || {});
  }

  dispatch(method, params) {
    const events = this.events;
    const at = Date.now() - events.startedAt;
    if (method === 'Network.requestWillBeSent') {
      const url = params.request.url;
      events.requestUrls.set(params.requestId, url);
      events.requests.push({ url, method: params.request.method, type: params.type || '', phase: events.phase, at });
      return;
    }
    if (method === 'Network.responseReceived') {
      events.responses.push({
        url: params.response.url,
        status: params.response.status,
        mimeType: params.response.mimeType || '',
        type: params.type || '',
        phase: events.phase,
        at,
      });
      return;
    }
    if (method === 'Network.loadingFailed') {
      events.loadingFailed.push({
        url: events.requestUrls.get(params.requestId) || '',
        errorText: params.errorText || '',
        canceled: Boolean(params.canceled),
        phase: events.phase,
        at,
      });
      return;
    }
    if (method === 'Runtime.consoleAPICalled') {
      const text = (params.args || []).map(remoteObjectText).join(' ');
      const entry = { type: params.type, text, phase: events.phase, at };
      if (params.type === 'error' || params.type === 'assert') events.consoleErrors.push(entry);
      else if (params.type === 'warning') events.consoleWarnings.push(entry);
      return;
    }
    if (method === 'Runtime.exceptionThrown') {
      const details = params.exceptionDetails || {};
      const text = (details.exception && (details.exception.description || details.exception.value)) || details.text || 'exception';
      events.exceptions.push({ text: String(text), phase: events.phase, at });
      return;
    }
    if (method === 'Log.entryAdded') {
      const entry = params.entry || {};
      const item = { level: entry.level, source: entry.source || '', text: entry.text || '', url: entry.url || '', phase: events.phase, at };
      if (entry.level === 'error') events.logErrors.push(item);
      else if (entry.level === 'warning') events.logWarnings.push(item);
      return;
    }
    if (method === 'Fetch.requestPaused') {
      const handler = events.fetchHandler;
      if (handler) {
        Promise.resolve()
          .then(() => handler(params))
          .catch((error) => events.fetchHandlerErrors.push(String(error && error.message ? error.message : error)));
      } else {
        this.send('Fetch.continueRequest', { requestId: params.requestId }).catch(() => {});
      }
    }
  }

  close() {
    this.closed = true;
    try { if (this.ws) this.ws.close(); } catch { /* 已关闭 */ }
  }
}

async function runBrowserPhase() {
  section('D. 无头 Chrome + CDP 端到端');

  const chromePath = D_CHROME_CANDIDATES.find((candidate) => existsSync(candidate));
  if (!chromePath) {
    unverified('D 无头 Chrome 端到端', '未找到本机 Chrome/Edge（可用 CHROME_PATH 指定），未运行浏览器检查');
    return;
  }

  const events = createEventLog();
  const profileDirs = [];
  let cdp = null;
  let child = null;
  let previewD = null;
  let browserArgs = [];
  let gpuFallback = false;
  let chromePid = null;
  let cdpPort = null;

  async function launchBrowser(extraArgs) {
    const profileDir = join(tmpdir(), 'stage3-verify-' + randomBytes(5).toString('hex'));
    mkdirSync(profileDir, { recursive: true });
    profileDirs.push(profileDir);
    const args = [
      '--headless=new',
      '--remote-debugging-port=' + cdpPort,
      '--remote-allow-origins=*',
      '--user-data-dir=' + profileDir,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--mute-audio',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--window-size=1920,1080',
      ...extraArgs,
      'about:blank',
    ];
    browserArgs = args;
    const proc = spawn(chromePath, args, { stdio: 'ignore', windowsHide: true });
    child = proc;
    chromePid = proc.pid;
    let endpointReady = false;
    for (let attempt = 0; attempt < 160; attempt += 1) {
      if (proc.exitCode !== null) break;
      try {
        const response = await fetch('http://127.0.0.1:' + cdpPort + '/json/version');
        if (response.ok) { endpointReady = true; break; }
      } catch { /* 端口尚未就绪 */ }
      await sleep(150);
    }
    if (!endpointReady) throw new Error('Chrome 调试端口未就绪（exitCode=' + proc.exitCode + '）');
    const targets = await (await fetch('http://127.0.0.1:' + cdpPort + '/json/list')).json();
    const pageTarget = targets.find((target) => target.type === 'page') || targets[0];
    if (!pageTarget || !pageTarget.webSocketDebuggerUrl) throw new Error('未找到可调试的页面 target');
    const connection = new CdpConnection(pageTarget.webSocketDebuggerUrl, events);
    await connection.connect();
    cdp = connection;
  }

  async function stopBrowser() {
    if (cdp) {
      try { cdp.close(); } catch { /* 忽略 */ }
      cdp = null;
    }
    const proc = child;
    child = null;
    if (proc && proc.exitCode === null) {
      if (process.platform === 'win32') {
        await new Promise((resolveKill) => {
          let done = false;
          const finish = () => { if (!done) { done = true; resolveKill(); } };
          try {
            const killer = spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
            killer.once('exit', finish);
            killer.once('error', finish);
            setTimeout(finish, 6000);
          } catch { finish(); }
        });
      } else {
        try { proc.kill('SIGKILL'); } catch { /* 忽略 */ }
      }
      await Promise.race([
        new Promise((resolveExit) => {
          if (proc.exitCode !== null) resolveExit();
          else proc.once('exit', resolveExit);
        }),
        sleep(3000),
      ]);
    }
    // 等待 Chrome 子进程与文件句柄完全释放，再由 finally 清理临时 profile。
    if (proc) await sleep(300);
  }

  let initialTheme = 'dark';
  let targetItem = null;
  let secondaryItem = null;

  try {
    previewD = await startPreviewServer({ port: 0 });
    const previewUrl = previewD.url;
    const dPort = previewD.port;

    cdpPort = await findFreePort();
    await launchBrowser([]);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });

    const evaluate = async (expression, options = {}) => {
      const result = await cdp.send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: options.awaitPromise !== false,
        userGesture: false,
      }, options.timeoutMs || 90000);
      if (result.exceptionDetails) {
        const details = result.exceptionDetails;
        const description = (details.exception && (details.exception.description || details.exception.value)) || details.text || 'Runtime.evaluate 异常';
        throw new Error(String(description));
      }
      return result.result ? result.result.value : undefined;
    };

    const waitForValue = async (expression, predicate, timeoutMs, label, interval = 120) => {
      const deadline = Date.now() + timeoutMs;
      let last;
      while (Date.now() < deadline) {
        try {
          last = await evaluate(expression);
          if (predicate(last)) return last;
        } catch (error) {
          last = 'ERR:' + String(error && error.message ? error.message : error);
        }
        await sleep(interval);
      }
      throw new Error('等待超时（' + label + '），最后观察：' + JSON.stringify(last));
    };

    const setViewport = async (width, height) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor: 1, mobile: false, screenWidth: width, screenHeight: height,
      });
      await sleep(220);
    };

    const capture = async (fileName) => {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      writeFileSync(join(shotsDir, fileName), Buffer.from(shot.data, 'base64'));
      return '.plan/stage3/shots/' + fileName;
    };

    const webglExpression = "(() => { const c = document.createElement('canvas'); const g2 = c.getContext('webgl2'); const g = g2 || c.getContext('webgl'); let renderer = null; if (g) { try { const ext = g.getExtension('WEBGL_debug_renderer_info'); renderer = ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); } catch (error) { renderer = null; } } return { webgl2: Boolean(g2), webgl: Boolean(g), renderer }; })()";
    let webgl = await evaluate(webglExpression, { awaitPromise: false });
    if (!webgl || !webgl.webgl2) {
      await stopBrowser();
      gpuFallback = true;
      await launchBrowser(['--disable-gpu']);
      await cdp.send('Page.enable');
      await cdp.send('Runtime.enable');
      await cdp.send('Network.enable');
      await cdp.send('Log.enable');
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
      webgl = await evaluate(webglExpression, { awaitPromise: false });
    }
    info('D 浏览器环境', { chromePath, pid: chromePid, gpuFallback, webgl, args: browserArgs.slice(0, 20) });

    /* ---------- D1 页面加载 ---------- */
    const markLoad = markOf(events, 'load');
    await setViewport(1920, 1080);
    await cdp.send('Page.navigate', { url: previewUrl });
    await waitForValue('document.readyState', (value) => value === 'complete', 30000, '页面加载完成');
    await waitForValue('Boolean(window.__stage3Preview && window.__stage3Preview.ui)', (value) => value === true, 15000, '预览句柄可用');
    await evaluate('(async () => { await window.__stage3Preview.ui.ready; return true; })()', { timeoutMs: 40000 });
    await sleep(300);

    const loadInfo = await evaluate(`(() => {
      const ui = window.__stage3Preview.ui;
      const s = ui.getSnapshot();
      const root = document.getElementById('app-root');
      const sec = root ? root.querySelector('.mockup') : null;
      const rect = sec ? sec.getBoundingClientRect() : null;
      return {
        state: s.state, theme: s.theme, contentReady: s.contentReady, error: s.error, itemsCount: s.itemsCount,
        textLen: ((root && root.innerText) || '').trim().length,
        rootAttr: root ? root.dataset.uiState : null,
        width: rect ? rect.width : 0, height: rect ? rect.height : 0,
        title: document.title,
        canvases: document.querySelectorAll('canvas').length,
      };
    })()`);
    initialTheme = loadInfo.theme === 'light' ? 'light' : 'dark';
    check('D1 页面加载完成：ui.ready 已解决、初始状态渲染且数据就绪',
      loadInfo.state === 'welcome' && loadInfo.contentReady === true && loadInfo.error === null
      && loadInfo.textLen > 20 && loadInfo.width > 0 && loadInfo.height > 0,
      loadInfo);
    const loadRequests = events.requests.slice(markLoad.requests);
    const hasUiData = loadRequests.some((request) => request.url.endsWith('/StreamingAssets/Data/ui-content.json'));
    const hasItemsData = loadRequests.some((request) => request.url.endsWith('/StreamingAssets/Data/display-items.json'));
    check('D1 页面加载请求包含 ui-content.json 与 display-items.json', hasUiData && hasItemsData, { hasUiData, hasItemsData, count: loadRequests.length });
    const externalAtLoad = events.requests.filter((request) => !isAllowedPreviewUrl(request.url, dPort)).map((request) => request.url);
    check('D1 页面加载仅请求本地预览源（允许 data:/blob:），无外网请求', externalAtLoad.length === 0, { externalAtLoad, totalRequests: events.requests.length });
    const loadErrors = windowErrors(events, markLoad);
    check('D1 页面加载无未捕获异常/console error/错误日志',
      loadErrors.consoleErrors.length === 0 && loadErrors.exceptions.length === 0 && loadErrors.logErrors.length === 0,
      loadErrors);
    info('D1 加载请求路径摘要', [...new Set(loadRequests.map((request) => { try { return new URL(request.url).pathname; } catch { return request.url; } }))]);

    /* ---------- D2 字体 ---------- */
    events.phase = 'fonts';
    const fontsInfo = await evaluate(`(async () => {
      await document.fonts.ready;
      try {
        await document.fonts.load('400 16px "Noto Sans SC"', '界面展示目录');
        await document.fonts.load('500 16px "Noto Sans SC"', '界面展示目录');
        await document.fonts.load('700 16px "Noto Sans SC"', '界面展示目录');
      } catch (error) { /* 字体加载 API 不可用时仍按 document.fonts 现状判断 */ }
      await document.fonts.ready;
      const faces = [...document.fonts].map((face) => ({ family: face.family, weight: face.weight, status: face.status }));
      const family = (el) => (el ? getComputedStyle(el).fontFamily : '');
      return {
        faces,
        body: family(document.body),
        root: family(document.getElementById('app-root')),
        mockup: family(document.querySelector('#app-root .mockup')),
        heading: family(document.querySelector('#app-root .welcome__title')),
      };
    })()`);
    await sleep(200);
    const notoFaces = fontsInfo.faces.filter((face) => /Noto Sans SC/i.test(face.family));
    const loadedNoto = notoFaces.filter((face) => face.status === 'loaded');
    const computedUsesNoto = [fontsInfo.body, fontsInfo.root, fontsInfo.mockup, fontsInfo.heading].some((value) => /Noto Sans SC/i.test(value || ''));
    check('D2 Noto Sans SC 字体已实际加载（document.fonts 至少一个 loaded）', notoFaces.length > 0 && loadedNoto.length >= 1, {
      notoFaces: notoFaces.length, loaded: loadedNoto.length, weights: loadedNoto.map((face) => face.weight),
    });
    check('D2 可见页面计算 font-family 含 Noto Sans SC', computedUsesNoto, { body: fontsInfo.body, mockup: fontsInfo.mockup, heading: fontsInfo.heading });
    const fontRequests = events.requests.filter((request) => /\.woff2(\?|$)/i.test(request.url));
    const localWoff2 = fontRequests.filter((request) => request.url.includes('/src/styles/fonts/')).map((request) => decodeURIComponent(request.url.split('/').pop() || ''));
    const externalFonts = fontRequests.filter((request) => !isAllowedPreviewUrl(request.url, dPort));
    check('D2 网络请求含本地 /src/styles/fonts/*.woff2 且无外部字体', localWoff2.length >= 1 && externalFonts.length === 0, {
      woff2: [...new Set(localWoff2)], externalFonts: externalFonts.map((request) => request.url),
    });

    /* ---------- D3 七状态可达可返回 ---------- */
    await evaluate("window.__stage3Preview.ui.setTheme('dark')");
    const markStates = markOf(events, 'states');
    const stateInfoExpr = (name) => `(() => {
      const ui = window.__stage3Preview.ui;
      const root = document.getElementById('app-root');
      const sec = root ? root.querySelector('[data-state="${name}"]') : null;
      const rect = sec ? sec.getBoundingClientRect() : null;
      const text = root && root.innerText ? root.innerText.trim() : '';
      const s = ui.getSnapshot();
      return {
        snapState: s.state, rootAttr: root ? root.dataset.uiState : null, theme: s.theme,
        textLen: text.length, section: Boolean(sec),
        width: rect ? rect.width : 0, height: rect ? rect.height : 0,
        contentError: s.error, itemsError: s.itemsError,
        displayState: s.display ? s.display.state : null, displayError: s.display ? s.display.error : null,
      };
    })()`;
    for (const stateName of D_STATES) {
      events.phase = 'state-' + stateName;
      try {
        await evaluate('window.__stage3Preview.ui.openState(' + JSON.stringify(stateName) + ')', { timeoutMs: 120000 });
        await sleep(160);
        const stateInfo = await evaluate(stateInfoExpr(stateName));
        const pass = stateInfo.snapState === stateName && stateInfo.rootAttr === stateName
          && stateInfo.theme === 'dark' && stateInfo.textLen > 20 && stateInfo.section
          && stateInfo.width > 0 && stateInfo.height > 0 && stateInfo.contentError === null;
        check('D3 七状态可达且根元素非空可见：' + stateName, pass, pass ? undefined : stateInfo);
        await capture(stateName + '-' + stateInfo.theme + '.png');
      } catch (error) {
        check('D3 七状态可达且根元素非空可见：' + stateName, false, String(error && error.message ? error.message : error));
      }
    }
    await evaluate("window.__stage3Preview.ui.openState('welcome')", { timeoutMs: 30000 });
    await sleep(150);
    const backToWelcome = await evaluate(stateInfoExpr('welcome'));
    check('D3 七状态遍历后可返回 welcome', backToWelcome.snapState === 'welcome' && backToWelcome.rootAttr === 'welcome' && backToWelcome.textLen > 20, backToWelcome);
    const stateErrors = windowErrors(events, markStates);
    check('D3 七状态切换期间无 console error / 未捕获异常 / 错误日志',
      stateErrors.consoleErrors.length === 0 && stateErrors.exceptions.length === 0 && stateErrors.logErrors.length === 0,
      stateErrors);

    /* ---------- D4 主题 ---------- */
    events.phase = 'theme';
    const markTheme = markOf(events, 'theme');
    const themeExpr = `(() => {
      const ui = window.__stage3Preview.ui;
      const root = document.getElementById('app-root');
      const html = document.documentElement;
      const mock = root ? root.querySelector('.mockup') : null;
      const bg = (el) => (el ? getComputedStyle(el).backgroundColor : null);
      const fg = (el) => (el ? getComputedStyle(el).color : null);
      return {
        theme: ui.getTheme(), snapTheme: ui.getSnapshot().theme,
        rootTheme: root ? root.getAttribute('data-theme') : null, htmlTheme: html.getAttribute('data-theme'),
        stored: localStorage.getItem('theme'),
        rootBg: bg(root), htmlBg: bg(html), bodyBg: bg(document.body), mockBg: bg(mock),
        mockColor: fg(mock),
      };
    })()`;
    await evaluate("window.__stage3Preview.ui.setTheme('light')");
    await sleep(150);
    const lightInfo = await evaluate(themeExpr);
    check('D4 setTheme(light)：主题状态/data-theme/localStorage 同步',
      lightInfo.theme === 'light' && lightInfo.snapTheme === 'light' && lightInfo.rootTheme === 'light'
      && lightInfo.htmlTheme === 'light' && lightInfo.stored === 'light', lightInfo);
    await capture('welcome-light.png');
    await evaluate("window.__stage3Preview.ui.setTheme('dark')");
    await sleep(150);
    const darkInfo = await evaluate(themeExpr);
    check('D4 setTheme(dark)：主题状态/data-theme/localStorage 同步',
      darkInfo.theme === 'dark' && darkInfo.snapTheme === 'dark' && darkInfo.rootTheme === 'dark'
      && darkInfo.htmlTheme === 'dark' && darkInfo.stored === 'dark', darkInfo);
    await capture('welcome-dark.png');
    const bgChanged = [lightInfo.rootBg, lightInfo.htmlBg, lightInfo.bodyBg, lightInfo.mockBg].join('|')
      !== [darkInfo.rootBg, darkInfo.htmlBg, darkInfo.bodyBg, darkInfo.mockBg].join('|');
    check('D4 明暗主题切换后计算背景色发生变化', bgChanged, {
      light: { rootBg: lightInfo.rootBg, mockBg: lightInfo.mockBg, color: lightInfo.mockColor },
      dark: { rootBg: darkInfo.rootBg, mockBg: darkInfo.mockBg, color: darkInfo.mockColor },
    });
    await evaluate('window.__stage3Preview.ui.setTheme(' + JSON.stringify(initialTheme) + ')');
    await sleep(150);
    const restoredTheme = await evaluate(themeExpr);
    check('D4 恢复初始主题并写入 localStorage', restoredTheme.theme === initialTheme && restoredTheme.stored === initialTheme
      && restoredTheme.rootTheme === initialTheme, { initialTheme, restored: restoredTheme.theme, stored: restoredTheme.stored });
    await capture('welcome-restored-' + initialTheme + '.png');
    const themeErrors = windowErrors(events, markTheme);
    check('D4 主题切换期间无 console error / 未捕获异常', themeErrors.consoleErrors.length === 0 && themeErrors.exceptions.length === 0 && themeErrors.logErrors.length === 0, themeErrors);

    /* ---------- D5 响应式 ---------- */
    events.phase = 'responsive';
    const markResponsive = markOf(events, 'responsive');
    const responsiveExpr = (name) => `(() => {
      const root = document.getElementById('app-root');
      const sec = root ? root.querySelector('[data-state="${name}"]') : null;
      const rect = sec ? sec.getBoundingClientRect() : null;
      const bar = sec ? sec.querySelector('.hud-mobile-bar') : null;
      const isVisible = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      };
      const rail = sec ? sec.querySelector('.hud > .hud__rail') : null;
      const detail = sec ? sec.querySelector('.hud > .hud__detail') : null;
      const tips = sec ? sec.querySelector('.hud > .hud__tips') : null;
      const app = sec ? sec.querySelector('.app') : null;
      const sidebar = sec ? sec.querySelector('.app__sidebar') : null;
      const drawerBtn = sec ? sec.querySelector('.topbar__drawer-btn') : null;
      return {
        innerW: window.innerWidth, innerH: window.innerHeight,
        docScrollW: document.documentElement.scrollWidth, bodyScrollW: document.body.scrollWidth, rootScrollW: root ? root.scrollWidth : 0,
        secW: rect ? rect.width : 0, secH: rect ? rect.height : 0,
        textLen: root && root.innerText ? root.innerText.trim().length : 0,
        bar: bar ? { visible: isVisible(bar), display: getComputedStyle(bar).display, hasToggle: Boolean(bar.querySelector('[data-action="toggle-info"]')) } : null,
        railDisplay: rail ? getComputedStyle(rail).display : null,
        detailDisplay: detail ? getComputedStyle(detail).display : null,
        tipsDisplay: tips ? getComputedStyle(tips).display : null,
        info: sec ? sec.getAttribute('data-info') : null,
        drawer: app ? app.getAttribute('data-drawer') : null,
        sidebar: sidebar ? { display: getComputedStyle(sidebar).display, visibility: getComputedStyle(sidebar).visibility, visible: isVisible(sidebar), width: sidebar.getBoundingClientRect().width } : null,
        drawerBtnVisible: isVisible(drawerBtn),
      };
    })()`;
    const viewports = [
      { width: 1024, height: 768, label: '1024x768' },
      { width: 720, height: 1280, label: '720x1280' },
    ];
    for (const viewport of viewports) {
      await setViewport(viewport.width, viewport.height);
      for (const stateName of ['welcome', 'catalog', 'roam', 'display']) {
        events.phase = 'responsive-' + viewport.label + '-' + stateName;
        try {
          await evaluate('window.__stage3Preview.ui.openState(' + JSON.stringify(stateName) + ')', { timeoutMs: 120000 });
          await sleep(260);
          const metrics = await evaluate(responsiveExpr(stateName));
          const noOverflow = metrics.docScrollW <= metrics.innerW + 1 && metrics.bodyScrollW <= metrics.innerW + 1;
          const contentVisible = metrics.secW > 0 && metrics.secH > 0 && metrics.textLen >= 10;
          check('D5 响应式 ' + viewport.label + ' ' + stateName + '：无横向滚动且主内容可见', noOverflow && contentVisible, metrics);
          await capture(viewport.label + '-' + stateName + '.png');
          if (viewport.label === '720x1280' && stateName === 'catalog') {
            check('D5 竖屏 catalog：左侧索引默认隐藏、抽屉按钮可见',
              Boolean(metrics.sidebar) && metrics.sidebar.visibility === 'hidden' && !metrics.sidebar.visible && metrics.drawerBtnVisible && metrics.drawer !== 'open',
              { sidebar: metrics.sidebar, drawerBtnVisible: metrics.drawerBtnVisible, drawer: metrics.drawer });
            await evaluate(`(() => { const btn = document.querySelector('#app-root [data-frame="catalog"] .topbar__drawer-btn'); if (btn) btn.click(); return Boolean(btn); })()`);
            await sleep(380);
            const drawerOpen = await evaluate(responsiveExpr('catalog'));
            check('D5 竖屏 catalog：点击抽屉按钮后可展开索引', drawerOpen.drawer === 'open' && drawerOpen.sidebar
              && drawerOpen.sidebar.visibility === 'visible' && drawerOpen.sidebar.visible && drawerOpen.sidebar.width > 0,
              { drawer: drawerOpen.drawer, sidebar: drawerOpen.sidebar });
            await capture('720x1280-catalog-drawer-open.png');
          }
          if (viewport.label === '720x1280' && (stateName === 'roam' || stateName === 'display')) {
            const hiddenTargetsOk = stateName === 'roam'
              ? metrics.railDisplay === 'none' && metrics.bar && metrics.bar.visible && metrics.bar.hasToggle
              : metrics.detailDisplay === 'none' && metrics.bar && metrics.bar.visible && metrics.bar.hasToggle;
            check('D5 竖屏 ' + stateName + '：HUD 侧面板/工具栏默认隐藏，底部信息条可见', Boolean(hiddenTargetsOk), {
              railDisplay: metrics.railDisplay, detailDisplay: metrics.detailDisplay, bar: metrics.bar, tipsDisplay: metrics.tipsDisplay,
            });
            await evaluate(`(() => { const sec = document.querySelector('#app-root [data-frame="${stateName}"]'); const btn = sec ? sec.querySelector('.hud-mobile-bar [data-action="toggle-info"]') : null; if (btn) btn.click(); return Boolean(btn); })()`);
            await sleep(260);
            const infoOpen = await evaluate(responsiveExpr(stateName));
            const targetDisplay = stateName === 'roam' ? infoOpen.tipsDisplay : infoOpen.detailDisplay;
            check('D5 竖屏 ' + stateName + '：点击信息条按钮可展开对应面板', infoOpen.info === 'open' && targetDisplay !== 'none' && targetDisplay !== null, {
              info: infoOpen.info, tipsDisplay: infoOpen.tipsDisplay, detailDisplay: infoOpen.detailDisplay,
            });
            await capture('720x1280-' + stateName + '-info-open.png');
          }
        } catch (error) {
          check('D5 响应式 ' + viewport.label + ' ' + stateName + '：无横向滚动且主内容可见', false, String(error && error.message ? error.message : error));
        }
      }
    }
    await setViewport(1920, 1080);
    await evaluate("window.__stage3Preview.ui.openState('welcome')", { timeoutMs: 30000 });
    await sleep(200);
    const responsiveErrors = windowErrors(events, markResponsive);
    check('D5 响应式测试期间无 console error / 未捕获异常', responsiveErrors.consoleErrors.length === 0 && responsiveErrors.exceptions.length === 0 && responsiveErrors.logErrors.length === 0, responsiveErrors);

    /* ---------- D6 数据驱动 ---------- */
    events.phase = 'data-driven';
    const markData = markOf(events, 'data-driven');
    const itemList = displayItems && Array.isArray(displayItems.items) ? displayItems.items : [];
    const expectedItemIds = itemList.map((item) => item.id).filter((id) => typeof id === 'string');
    const expectedItemTitles = itemList.map((item) => item.title).filter((title) => typeof title === 'string');
    const welcomeData = await evaluate(`(() => { const text = document.getElementById('app-root').innerText || ''; return { title: text.includes(${JSON.stringify(uiContent && uiContent.welcome ? uiContent.welcome.title : '')}), subtitle: text.includes(${JSON.stringify(uiContent && uiContent.welcome ? uiContent.welcome.subtitle : '')}) }; })()`);
    check('D6 欢迎页标题/副标题来自 ui-content.json', welcomeData.title && welcomeData.subtitle, welcomeData);
    await evaluate("window.__stage3Preview.ui.openState('catalog')", { timeoutMs: 30000 });
    await sleep(220);
    const catalogData = await evaluate(`(() => {
      const ui = window.__stage3Preview.ui;
      const root = document.getElementById('app-root');
      const text = root.innerText || '';
      const cards = [...root.querySelectorAll('.deck-card[data-item-id]')];
      const rails = [...root.querySelectorAll('.menu-rail__item')];
      const s = ui.getSnapshot();
      return {
        cardIds: cards.map((card) => card.getAttribute('data-item-id')),
        railCount: rails.length,
        catalogTitle: text.includes(${JSON.stringify(uiContent && uiContent.catalog ? uiContent.catalog.title : '')}),
        allTitles: ${JSON.stringify(expectedItemTitles)}.every((title) => text.includes(title)),
        itemsCount: s.itemsCount, itemsError: s.itemsError, state: s.state,
      };
    })()`);
    check('D6 目录卡片/索引项数量与 display-items.json 一致，ID 与标题均出现',
      expectedItemIds.length > 0 && catalogData.cardIds.length === expectedItemIds.length && catalogData.railCount === expectedItemIds.length
      && expectedItemIds.every((id) => catalogData.cardIds.includes(id)) && catalogData.allTitles && catalogData.catalogTitle
      && catalogData.itemsCount === expectedItemIds.length && catalogData.itemsError === null,
      { expectedItemIds, ...catalogData });
    const dataErrors = windowErrors(events, markData);
    check('D6 数据驱动阶段无 console error / 未捕获异常', dataErrors.consoleErrors.length === 0 && dataErrors.exceptions.length === 0 && dataErrors.logErrors.length === 0, dataErrors);

    /* ---------- D7 目录 -> 展示 ---------- */
    events.phase = 'display-load';
    const markDisplay = markOf(events, 'display-load');
    targetItem = itemList[0] || null;
    secondaryItem = itemList[1] || null;
    if (!targetItem || !secondaryItem) {
      unverified('D7 目录卡片 -> 展示加载就绪', 'display-items.json 条目少于 2 条，无法同时验证条目切换与加载');
      return;
    }
    const expectedTexturePaths = [];
    for (const material of targetItem.materials || []) {
      for (const kind of ['baseMap', 'maskMap', 'normalMap', 'emissiveMap']) {
        const path = material.maps ? material.maps[kind] : null;
        if (typeof path === 'string') expectedTexturePaths.push({ material: material.name, kind, path });
      }
    }
    await evaluate(`(() => {
      window.__verifyDisplayEvents = [];
      if (window.__verifyDisplayUnsub) { try { window.__verifyDisplayUnsub(); } catch (error) { /* 忽略 */ } }
      window.__verifyDisplayUnsub = window.__stage3Preview.ui.on('displaychange', (payload) => {
        window.__verifyDisplayEvents.push({ at: Date.now(), state: payload && payload.state, phase: payload && payload.phase, itemId: payload && payload.itemId, error: payload && payload.error ? payload.error.code : null });
      });
      return true;
    })()`);
    const clickCardExpr = `(() => { const card = document.querySelector('#app-root .deck-card.is-active'); if (!card) return { ok: false }; const id = card.getAttribute('data-item-id'); card.click(); return { ok: true, id }; })()`;
    const clicked = await evaluate(clickCardExpr);
    check('D7 真实点击目录当前卡片触发展示', clicked && clicked.ok === true && clicked.id === targetItem.id, clicked);
    const displayObservations = [];
    let displayTerminal = null;
    const displayDeadline = Date.now() + 120000;
    while (Date.now() < displayDeadline) {
      const obs = await evaluate(`(() => {
        const ui = window.__stage3Preview.ui;
        const s = ui.getSnapshot();
        const d = ui.getDisplay();
        const ds = d ? d.getSnapshot() : null;
        const c = document.querySelector('canvas.display-canvas');
        return {
          uiState: s.state, dstate: ds ? ds.state : null, visible: ds ? ds.visible : null,
          itemId: ds ? ds.itemId : null, error: ds ? ds.error : null, phase: ds ? ds.phase : null,
          timelineLen: ds && Array.isArray(ds.loadTimeline) ? ds.loadTimeline.length : 0,
          canvasCount: document.querySelectorAll('canvas.display-canvas').length,
          canvasState: c ? c.dataset.displayState : null,
          canvasDisplay: c ? getComputedStyle(c).display : null,
        };
      })()`);
      displayObservations.push(obs);
      if (obs.uiState === 'display' && (obs.dstate === 'ready' || obs.dstate === 'error' || obs.dstate === 'missing')) { displayTerminal = obs; break; }
      await sleep(45);
    }
    if (!displayTerminal) {
      check('D7 点击目录卡片后展示进入终态（ready/error）', false, { last: displayObservations[displayObservations.length - 1] || null });
    } else {
      check('D7 点击目录卡片后展示加载就绪（state=ready, itemId 匹配）',
        displayTerminal.uiState === 'display' && displayTerminal.dstate === 'ready' && displayTerminal.itemId === targetItem.id && displayTerminal.error === null,
        displayTerminal);
    }
    const displayFull = await evaluate(`(() => {
      const ui = window.__stage3Preview.ui;
      const d = ui.getDisplay();
      const c = document.querySelector('canvas.display-canvas');
      const host = c ? c.parentElement : null;
      const sec = document.querySelector('#app-root [data-frame="display"]');
      const rect = c ? c.getBoundingClientRect() : null;
      return {
        display: d ? d.getSnapshot() : null,
        canvases: document.querySelectorAll('canvas.display-canvas').length,
        canvas: c ? { state: c.dataset.displayState, item: c.dataset.displayItem, width: rect.width, height: rect.height, display: getComputedStyle(c).display, visibility: getComputedStyle(c).visibility } : null,
        host: host ? { state: host.dataset.displayState, visible: host.dataset.displayVisible } : null,
        sectionState: sec ? sec.getAttribute('data-display-state') : null,
        overlayHidden: sec ? Boolean(sec.querySelector('[data-display-overlay]') && sec.querySelector('[data-display-overlay]').hidden) : null,
        displayEvents: window.__verifyDisplayEvents || [],
        ui: { state: ui.getSnapshot().state, theme: ui.getTheme() },
      };
    })()`);
    const ds = displayFull.display;
    if (!ds) {
      check('D7 展示快照可读取', false, 'ui.getDisplay() 为 null');
    } else {
      check('D7 就绪态快照：visible=true、仅 1 个 canvas 且 canvas/host/页面状态均为 ready',
        ds.state === 'ready' && ds.visible === true && displayFull.canvases === 1
        && displayFull.canvas && displayFull.canvas.state === 'ready' && displayFull.canvas.display !== 'none'
        && displayFull.canvas.visibility !== 'hidden' && displayFull.canvas.width > 0 && displayFull.canvas.height > 0
        && displayFull.host && displayFull.host.state === 'ready' && displayFull.host.visible === 'true'
        && displayFull.sectionState === 'ready' && displayFull.overlayHidden === true,
        { dsState: ds.state, visible: ds.visible, canvases: displayFull.canvases, canvas: displayFull.canvas, host: displayFull.host, sectionState: displayFull.sectionState, overlayHidden: displayFull.overlayHidden });
      const materialCount = ds.materialCount;
      const expectedMaterialCount = (targetItem.materials || []).length;
      check('D7 材质数与必需贴图计数完整（四类贴图均加载）',
        materialCount === expectedMaterialCount && materialCount >= 2 && ds.loadedMapCount === expectedTexturePaths.length
        && ds.textureCount === expectedTexturePaths.length,
        { materialCount, expectedMaterialCount, loadedMapCount: ds.loadedMapCount, textureCount: ds.textureCount, expectedTexturePaths: expectedTexturePaths.length });
      const timeline = Array.isArray(ds.loadTimeline) ? ds.loadTimeline : [];
      const shownIdx = timeline.findIndex((entry) => entry.type === 'shown');
      const allReadyIdx = timeline.findIndex((entry) => entry.type === 'all-ready');
      const glbLoadedIdx = timeline.findIndex((entry) => entry.type === 'glb-loaded');
      const textureEntries = timeline.filter((entry) => entry.type === 'texture-loaded');
      const shownEntry = shownIdx >= 0 ? timeline[shownIdx] : null;
      const lastTextureAt = textureEntries.length ? Math.max(...textureEntries.map((entry) => entry.at)) : -1;
      const expectedKeys = new Set(expectedTexturePaths.map((item) => item.material + '|' + item.kind));
      const actualKeys = new Set(textureEntries.map((entry) => entry.material + '|' + entry.kind));
      const timelineOk = Boolean(shownEntry) && textureEntries.length === expectedTexturePaths.length
        && expectedTexturePaths.every((item) => actualKeys.has(item.material + '|' + item.kind))
        && expectedKeys.size === actualKeys.size
        && allReadyIdx >= 0 && allReadyIdx < shownIdx && glbLoadedIdx >= 0 && glbLoadedIdx < allReadyIdx
        && shownEntry.at >= lastTextureAt && shownEntry.visible === true && shownEntry.loadedMapCount === expectedTexturePaths.length
        && timeline.every((entry) => typeof entry.at === 'number');
      check('D7 loadTimeline：四类贴图全部 texture-loaded -> all-ready -> shown，且 shown 不早于最后一张贴图',
        timelineOk, { shownIdx, allReadyIdx, glbLoadedIdx, lastTextureAt, shownAt: shownEntry ? shownEntry.at : null, textureLoaded: textureEntries.length, shown: shownEntry, timeline: timeline.map((entry) => ({ at: entry.at, type: entry.type, material: entry.material, kind: entry.kind })) });
      const textureResponses = events.responses.slice(markDisplay.responses);
      const missingResponses = expectedTexturePaths.filter((expected) => !textureResponses.some((response) => {
        if (response.status !== 200) return false;
        let pathname = response.url;
        try { pathname = decodeURIComponent(new URL(response.url).pathname); } catch { /* 保持原值 */ }
        return pathname.endsWith('/StreamingAssets/' + expected.path);
      }));
      const glbRequestsOk = events.requests.slice(markDisplay.requests).some((request) => {
        let pathname = request.url;
        try { pathname = decodeURIComponent(new URL(request.url).pathname); } catch { /* 保持原值 */ }
        return pathname.endsWith('/StreamingAssets/' + targetItem.glb);
      });
      check('D7 网络请求覆盖 GLB 与每个材质四类贴图且均 200', missingResponses.length === 0 && glbRequestsOk,
        { missing: missingResponses.map((item) => item.path), glbRequestsOk, responsesSinceClick: textureResponses.filter((response) => response.url.endsWith('.png')).length });
      const d0 = ds.cameraDistance;
      const computedDistance = Math.sqrt(
        Math.pow(ds.cameraPosition[0] - ds.cameraTarget[0], 2)
        + Math.pow(ds.cameraPosition[1] - ds.cameraTarget[1], 2)
        + Math.pow(ds.cameraPosition[2] - ds.cameraTarget[2], 2),
      );
      check('D7 初始 FOV 在 [minFov,maxFov] 内、cameraDistance(D0) 已记录且与相机位置一致',
        Number.isFinite(d0) && d0 > 0 && Math.abs(d0 - computedDistance) < 1e-3
        && Number.isFinite(ds.fov) && ds.fov >= ds.minFov && ds.fov <= ds.maxFov && Math.abs(ds.fov - ds.initialFov) < 1e-6,
        { fov: ds.fov, initialFov: ds.initialFov, minFov: ds.minFov, maxFov: ds.maxFov, D0: d0, computedDistance });
      info('D7 就绪态证据', { itemId: ds.itemId, generation: ds.generation, materialCount, textureCount: ds.textureCount, loadedMapCount: ds.loadedMapCount, D0: d0, fov: ds.fov, shownAt: shownEntry ? shownEntry.at : null, lastTextureAt });
      const loadingObservations = displayObservations.filter((obs) => obs.dstate === 'loading');
      const prematureVisible = displayObservations.filter((obs) => obs.dstate !== 'ready' && obs.visible === true);
      const displayEvents = displayFull.displayEvents || [];
      const sawLoadingEvent = displayEvents.some((entry) => entry.state === 'loading');
      check('D7 加载中 visible=false 且状态事件经历 loading 后再 ready',
        prematureVisible.length === 0 && sawLoadingEvent && displayEvents.length > 0
        && displayEvents[displayEvents.length - 1].state === 'ready',
        { sampled: displayObservations.length, loadingSamples: loadingObservations.length, prematureVisible, events: displayEvents.map((entry) => entry.state + (entry.phase ? ':' + entry.phase : '')) });
      await capture('display-ready-' + displayFull.ui.theme + '.png');
    }
    const displayErrors = windowErrors(events, markDisplay);
    check('D7 展示加载期间无 console error / 未捕获异常 / 错误日志',
      displayErrors.consoleErrors.length === 0 && displayErrors.exceptions.length === 0 && displayErrors.logErrors.length === 0, displayErrors);

    if (!ds || ds.state !== 'ready') {
      unverified('D8-D11 旋转/FOV/错误重试/快速切换', 'D7 未达到 ready，无法继续交互断言');
      return;
    }

    /* ---------- D8 旋转与重置 ---------- */
    events.phase = 'rotate';
    const markRotate = markOf(events, 'rotate');
    const findCanvasPoint = async () => evaluate(`(() => {
      const c = document.querySelector('canvas.display-canvas');
      if (!c) return null;
      const r = c.getBoundingClientRect();
      const candidates = [[0.5, 0.5], [0.4, 0.5], [0.6, 0.5], [0.5, 0.4], [0.5, 0.6], [0.3, 0.35], [0.7, 0.65], [0.25, 0.5]];
      for (const pair of candidates) {
        const x = Math.round(r.left + r.width * pair[0]);
        const y = Math.round(r.top + r.height * pair[1]);
        if (x < 1 || y < 1 || x > window.innerWidth - 1 || y > window.innerHeight - 1) continue;
        const el = document.elementFromPoint(x, y);
        if (el === c) return { x, y, hit: c.tagName + '.' + c.className };
      }
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), hit: 'fallback' };
    })()`);
    const canvasPoint = await findCanvasPoint();
    info('D8 画布拖拽命中点', canvasPoint);
    const snapshotExpr = `(() => { const d = window.__stage3Preview.ui.getDisplay(); const s = d.getSnapshot(); return { state: s.state, itemId: s.itemId, visible: s.visible, error: s.error, fov: s.fov, initialFov: s.initialFov, minFov: s.minFov, maxFov: s.maxFov, yaw: s.yaw, pitch: s.pitch, initialYaw: s.initialYaw, initialPitch: s.initialPitch, minPitch: s.minPitch, maxPitch: s.maxPitch, cameraDistance: s.cameraDistance, materialCount: s.materialCount, textureCount: s.textureCount, loadedMapCount: s.loadedMapCount, generation: s.generation }; })()`;
    const dragCanvas = async (from, dx, dy, steps = 8) => {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y, button: 'none', buttons: 0, pointerType: 'mouse' });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1, pointerType: 'mouse' });
      for (let step = 1; step <= steps; step += 1) {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(from.x + (dx * step) / steps), y: Math.round(from.y + (dy * step) / steps), button: 'none', buttons: 1, pointerType: 'mouse' });
      }
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Math.round(from.x + dx), y: Math.round(from.y + dy), button: 'left', buttons: 0, clickCount: 1, pointerType: 'mouse' });
      await sleep(140);
    };
    const beforeRotate = await evaluate(snapshotExpr);
    await dragCanvas(canvasPoint, 180, 70, 9);
    const afterRotate = await evaluate(snapshotExpr);
    const rotateChanged = Math.abs(afterRotate.yaw - beforeRotate.yaw) > 0.5 || Math.abs(afterRotate.pitch - beforeRotate.pitch) > 0.5;
    check('D8 画布拖拽旋转：yaw/pitch 发生变化', rotateChanged, {
      before: { yaw: beforeRotate.yaw, pitch: beforeRotate.pitch }, after: { yaw: afterRotate.yaw, pitch: afterRotate.pitch },
    });
    await dragCanvas(canvasPoint, 0, 1400, 10);
    const afterBigDown = await evaluate(snapshotExpr);
    await dragCanvas(canvasPoint, 0, -1600, 10);
    const afterBigUp = await evaluate(snapshotExpr);
    const pitchClamped = [afterBigDown.pitch, afterBigUp.pitch].every((pitch) => pitch <= afterBigUp.maxPitch + 1e-6 && pitch >= afterBigUp.minPitch - 1e-6);
    check('D8 大幅纵向拖拽后 pitch 仍限制在 [minPitch,maxPitch] 且未倒置',
      pitchClamped && afterBigUp.maxPitch > afterBigUp.minPitch, {
        minPitch: afterBigUp.minPitch, maxPitch: afterBigUp.maxPitch,
        pitchAfterDown: afterBigDown.pitch, pitchAfterUp: afterBigUp.pitch,
      });
    await evaluate('window.__stage3Preview.ui.getDisplay().resetView()');
    await sleep(160);
    const afterReset = await evaluate(snapshotExpr);
    check('D8 resetView：yaw/pitch/fov 回到 initial，cameraDistance 仍为 D0',
      Math.abs(afterReset.yaw - afterReset.initialYaw) < 1e-3 && Math.abs(afterReset.pitch - afterReset.initialPitch) < 1e-3
      && Math.abs(afterReset.fov - afterReset.initialFov) < 1e-3 && Math.abs(afterReset.cameraDistance - afterRotate.cameraDistance) < 1e-4,
      { afterReset, D0: afterRotate.cameraDistance });
    info('D8 旋转/角度限制/重置证据', {
      before: { yaw: beforeRotate.yaw, pitch: beforeRotate.pitch },
      afterDrag: { yaw: afterRotate.yaw, pitch: afterRotate.pitch },
      minPitch: afterBigUp.minPitch, maxPitch: afterBigUp.maxPitch,
      pitchAfterBigDown: afterBigDown.pitch, pitchAfterBigUp: afterBigUp.pitch,
      reset: { yaw: afterReset.yaw, pitch: afterReset.pitch, fov: afterReset.fov, initialYaw: afterReset.initialYaw, initialPitch: afterReset.initialPitch, initialFov: afterReset.initialFov, cameraDistance: afterReset.cameraDistance },
    });
    const rotateErrors = windowErrors(events, markRotate);
    check('D8 旋转/重置期间无 console error / 未捕获异常', rotateErrors.consoleErrors.length === 0 && rotateErrors.exceptions.length === 0 && rotateErrors.logErrors.length === 0, rotateErrors);

    /* ---------- D9 FOV 缩放 ---------- */
    events.phase = 'fov';
    const markFov = markOf(events, 'fov');
    const fovBefore = await evaluate(snapshotExpr);
    const d0Locked = fovBefore.cameraDistance;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: canvasPoint.x, y: canvasPoint.y, deltaX: 0, deltaY: -120, pointerType: 'mouse' });
    await sleep(300);
    let fovAfter = await evaluate(snapshotExpr);
    let zoomMethod = 'wheel(deltaY=-120)';
    if (Math.abs(fovAfter.fov - fovBefore.fov) < 1e-3) {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: canvasPoint.x, y: canvasPoint.y, deltaX: 0, deltaY: -240, pointerType: 'mouse' });
      await sleep(300);
      fovAfter = await evaluate(snapshotExpr);
      zoomMethod = 'wheel(deltaY=-240)';
    }
    if (Math.abs(fovAfter.fov - fovBefore.fov) < 1e-3) {
      const clickedZoom = await evaluate(`(() => { const btn = [...document.querySelectorAll('#app-root [data-display-action="zoom-in"]')].find((el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return !el.disabled && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; }); if (!btn) return false; btn.click(); return true; })()`);
      await sleep(250);
      fovAfter = await evaluate(snapshotExpr);
      zoomMethod = clickedZoom ? 'ui-button(zoom-in, data-action=display)' : 'none';
    }
    check('D9 缩放由 FOV 数值变化实现：' + zoomMethod + ' 后 fov 改变且 cameraDistance 仍为 D0',
      Math.abs(fovAfter.fov - fovBefore.fov) >= 1e-3 && Math.abs(fovAfter.cameraDistance - d0Locked) < 1e-4
      && fovAfter.fov >= fovAfter.minFov - 1e-6 && fovAfter.fov <= fovAfter.maxFov + 1e-6,
      { method: zoomMethod, fovBefore: fovBefore.fov, fovAfter: fovAfter.fov, distanceBefore: d0Locked, distanceAfter: fovAfter.cameraDistance });
    const fovMaxClamped = await evaluate(`(() => { const d = window.__stage3Preview.ui.getDisplay(); const actual = d.setFov(9999); const s = d.getSnapshot(); return { actual, fov: s.fov, maxFov: s.maxFov, minFov: s.minFov, cameraDistance: s.cameraDistance }; })()`);
    check('D9 setFov(9999) 被 clamp 到 maxFov 且距离不变',
      fovMaxClamped.fov <= fovMaxClamped.maxFov + 1e-6 && fovMaxClamped.fov >= fovMaxClamped.minFov - 1e-6
      && Math.abs(fovMaxClamped.cameraDistance - d0Locked) < 1e-4,
      { ...fovMaxClamped, D0: d0Locked });
    const fovMinClamped = await evaluate(`(() => { const d = window.__stage3Preview.ui.getDisplay(); const actual = d.setFov(-999); const s = d.getSnapshot(); return { actual, fov: s.fov, maxFov: s.maxFov, minFov: s.minFov, cameraDistance: s.cameraDistance }; })()`);
    check('D9 setFov(-999) 被 clamp 到 minFov 且距离不变',
      fovMinClamped.fov >= fovMinClamped.minFov - 1e-6 && fovMinClamped.fov <= fovMinClamped.maxFov + 1e-6
      && Math.abs(fovMinClamped.cameraDistance - d0Locked) < 1e-4,
      { ...fovMinClamped, D0: d0Locked });
    await evaluate('window.__stage3Preview.ui.getDisplay().resetView()');
    await sleep(160);
    const fovReset = await evaluate(snapshotExpr);
    check('D9 resetView 恢复 initialFov 且 cameraDistance 仍为 D0',
      Math.abs(fovReset.fov - fovReset.initialFov) < 1e-3 && Math.abs(fovReset.cameraDistance - d0Locked) < 1e-4,
      { fov: fovReset.fov, initialFov: fovReset.initialFov, cameraDistance: fovReset.cameraDistance, D0: d0Locked });
    info('D9 FOV 缩放证据', {
      method: zoomMethod,
      fovBefore: fovBefore.fov, fovAfterWheelOrButton: fovAfter.fov,
      distanceBefore: d0Locked, distanceAfterWheelOrButton: fovAfter.cameraDistance,
      setFov9999: { fov: fovMaxClamped.fov, maxFov: fovMaxClamped.maxFov, cameraDistance: fovMaxClamped.cameraDistance },
      setFovMinus999: { fov: fovMinClamped.fov, minFov: fovMinClamped.minFov, cameraDistance: fovMinClamped.cameraDistance },
      afterReset: { fov: fovReset.fov, initialFov: fovReset.initialFov, cameraDistance: fovReset.cameraDistance },
    });
    const fovErrors = windowErrors(events, markFov);
    check('D9 FOV 缩放期间无 console error / 未捕获异常', fovErrors.consoleErrors.length === 0 && fovErrors.exceptions.length === 0 && fovErrors.logErrors.length === 0, fovErrors);

    /* ---------- D10 失败与错误态（拦截必需贴图 404 -> 重试恢复） ---------- */
    await evaluate("window.__stage3Preview.ui.openState('catalog')", { timeoutMs: 30000 });
    await sleep(200);
    const afterCatalog = await evaluate(`(() => { const ui = window.__stage3Preview.ui; return { state: ui.getSnapshot().state, display: ui.getDisplay() === null ? null : 'non-null', canvases: document.querySelectorAll('canvas.display-canvas').length }; })()`);
    info('D10 故障注入前：已切回 catalog 并销毁展示', afterCatalog);
    await cdp.send('Network.clearBrowserCache');
    const blockedTexture = expectedTexturePaths.find((item) => item.kind === 'baseMap') || expectedTexturePaths[0];
    const blockedSuffix = '/StreamingAssets/' + blockedTexture.path;
    let blockedRequest = null;
    events.fetchHandler = async (params) => {
      let pathname = params.request.url;
      try { pathname = decodeURIComponent(new URL(params.request.url).pathname); } catch { /* 保持原值 */ }
      if (!blockedRequest && pathname.endsWith(blockedSuffix)) {
        blockedRequest = { url: params.request.url, method: params.request.method, resourceType: params.resourceType || '' };
        await cdp.send('Fetch.fulfillRequest', {
          requestId: params.requestId,
          responseCode: 404,
          responsePhrase: 'Not Found',
          responseHeaders: [
            { name: 'Content-Type', value: 'text/plain; charset=utf-8' },
            { name: 'Cache-Control', value: 'no-store' },
          ],
          body: Buffer.from('stage3 verify injected missing texture\n', 'utf8').toString('base64'),
        });
      } else {
        await cdp.send('Fetch.continueRequest', { requestId: params.requestId });
      }
    };
    const blockedPattern = '*' + blockedTexture.path.split('/').pop() + '*';
    await cdp.send('Fetch.enable', { patterns: [{ urlPattern: blockedPattern, requestStage: 'Request' }] });
    const markFail = markOf(events, 'failure-inject');
    await evaluate(clickCardExpr);
    const failDeadline = Date.now() + 90000;
    let failObs = null;
    while (Date.now() < failDeadline) {
      failObs = await evaluate(`(() => {
        const ui = window.__stage3Preview.ui;
        const d = ui.getDisplay();
        const ds = d ? d.getSnapshot() : null;
        const sec = document.querySelector('#app-root [data-frame="display"]');
        return { uiState: ui.getSnapshot().state, dstate: ds ? ds.state : null, visible: ds ? ds.visible : null, itemId: ds ? ds.itemId : null, error: ds ? ds.error : null, sectionState: sec ? sec.getAttribute('data-display-state') : null };
      })()`);
      if (failObs.uiState === 'display' && failObs.dstate === 'error') break;
      if (failObs.uiState === 'display' && failObs.dstate === 'ready') break;
      await sleep(80);
    }
    check('D10 拦截必需 BaseMap 贴图返回 404 后展示进入 error 态（未显示半成品）',
      failObs && failObs.dstate === 'error' && blockedRequest !== null, { failObs, blockedRequest, blockedSuffix, blockedPattern });
    const failFull = await evaluate(`(() => {
      const ui = window.__stage3Preview.ui;
      const d = ui.getDisplay();
      const ds = d ? d.getSnapshot() : null;
      const sec = document.querySelector('#app-root [data-frame="display"]');
      const overlay = sec ? sec.querySelector('[data-display-overlay]') : null;
      const c = document.querySelector('canvas.display-canvas');
      const host = c ? c.parentElement : null;
      const isVisible = (el) => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && !el.hidden; };
      const buttons = sec ? [...sec.querySelectorAll('button')].filter(isVisible).map((b) => ({ text: (b.innerText || '').trim(), action: b.getAttribute('data-action'), displayAction: b.getAttribute('data-display-action'), disabled: b.disabled })) : [];
      return {
        dstate: ds ? ds.state : null, visible: ds ? ds.visible : null, error: ds ? ds.error : null,
        materialCount: ds ? ds.materialCount : null, textureCount: ds ? ds.textureCount : null, geometryCount: ds ? ds.geometryCount : null,
        loadedMapCount: ds ? ds.loadedMapCount : null, timelineTail: ds && Array.isArray(ds.loadTimeline) ? ds.loadTimeline.slice(-2) : [],
        sectionState: sec ? sec.getAttribute('data-display-state') : null,
        overlayHidden: overlay ? overlay.hidden : null, overlayVisible: isVisible(overlay),
        overlayText: overlay ? (overlay.innerText || '').trim().slice(0, 300) : '',
        overlayHasErrorCard: Boolean(overlay && overlay.querySelector('.state-card')),
        canvases: document.querySelectorAll('canvas.display-canvas').length,
        canvasState: c ? c.getAttribute('data-display-state') : null,
        canvasDatasetState: c ? c.dataset.displayState : null,
        canvasDatasetItem: c ? c.dataset.displayItem : null,
        canvasVisibility: c ? getComputedStyle(c).visibility : null, canvasDisplay: c ? getComputedStyle(c).display : null,
        hostState: host ? host.dataset.displayState : null, hostVisible: host ? host.dataset.displayVisible : null,
        buttons,
      };
    })()`);
    const retryButton = (failFull.buttons || []).find((button) => button.action === 'display' && button.displayAction === 'retry' && !button.disabled);
    check('D10 error 态快照：error 非空、visible=false、material/texture/geometry 归零',
      failFull.dstate === 'error' && failFull.visible === false && failFull.error && typeof failFull.error.message === 'string' && failFull.error.message.length > 0
      && failFull.error.code === 'TEXTURE_HTTP' && failFull.materialCount === 0 && failFull.textureCount === 0 && failFull.geometryCount === 0,
      { dstate: failFull.dstate, visible: failFull.visible, error: failFull.error, materialCount: failFull.materialCount, textureCount: failFull.textureCount, geometryCount: failFull.geometryCount, loadedMapCount: failFull.loadedMapCount });
    check('D10 error 态不显示半成品：canvas/host 标记为 error 且 host 可见标记为 false',
      failFull.canvases === 1 && failFull.canvasDatasetState === 'error' && failFull.hostState === 'error' && failFull.hostVisible === 'false',
      { canvases: failFull.canvases, canvasDatasetState: failFull.canvasDatasetState, hostState: failFull.hostState, hostVisible: failFull.hostVisible });
    check('D10 UI 显示可见错误卡与可用重试控件（data-display-action=retry）',
      failFull.sectionState === 'error' && failFull.overlayVisible === true && failFull.overlayHidden === false && failFull.overlayHasErrorCard
      && failFull.overlayText.includes(uiContent.display.error.title) && Boolean(retryButton),
      { sectionState: failFull.sectionState, overlayVisible: failFull.overlayVisible, overlayHidden: failFull.overlayHidden, overlayHasErrorCard: failFull.overlayHasErrorCard, overlayText: failFull.overlayText, retryButton });
    const failWindow = windowErrors(events, markFail);
    const expectedLogErrors = failWindow.logErrors.filter((entry) => !entry.url || entry.url.includes(blockedTexture.path.split('/').pop()));
    const unexpectedLogErrors = failWindow.logErrors.filter((entry) => entry.url && !entry.url.includes(blockedTexture.path.split('/').pop()));
    check('D10 故障注入期间仅出现被拦截贴图的预期 404 网络日志（无 console error / 未捕获异常 / 其他错误日志）',
      failWindow.consoleErrors.length === 0 && failWindow.exceptions.length === 0 && unexpectedLogErrors.length === 0,
      { consoleErrors: failWindow.consoleErrors, exceptions: failWindow.exceptions, expectedLogErrors, unexpectedLogErrors, note: '404 网络日志来自注入的缺贴图，属预期' });
    info('D10 故障注入期间预期错误日志', { expectedLogCount: expectedLogErrors.length, sample: expectedLogErrors.slice(0, 2) });
    await capture('display-error.png');

    /* ---------- D11 取消拦截并重试恢复 ---------- */
    events.fetchHandler = null;
    await cdp.send('Fetch.disable');
    const markRetry = markOf(events, 'retry');
    const clickedRetry = await evaluate(`(() => { const btn = document.querySelector('#app-root [data-frame="display"] [data-display-action="retry"]'); if (!btn) return false; btn.click(); return true; })()`);
    const retryDeadline = Date.now() + 120000;
    let retryObs = null;
    while (Date.now() < retryDeadline) {
      retryObs = await evaluate(`(() => {
        const ui = window.__stage3Preview.ui;
        const d = ui.getDisplay();
        const ds = d ? d.getSnapshot() : null;
        const c = document.querySelector('canvas.display-canvas');
        const sec = document.querySelector('#app-root [data-frame="display"]');
        return { dstate: ds ? ds.state : null, visible: ds ? ds.visible : null, itemId: ds ? ds.itemId : null, error: ds ? ds.error : null, materialCount: ds ? ds.materialCount : null, loadedMapCount: ds ? ds.loadedMapCount : null, canvases: document.querySelectorAll('canvas.display-canvas').length, canvasState: c ? c.dataset.displayState : null, sectionState: sec ? sec.getAttribute('data-display-state') : null, overlayHidden: sec && sec.querySelector('[data-display-overlay]') ? sec.querySelector('[data-display-overlay]').hidden : null };
      })()`);
      if (retryObs.dstate === 'ready') break;
      await sleep(120);
    }
    const retryResponses = events.responses.slice(markRetry.responses);
    const retriedTextureOk = retryResponses.some((response) => {
      if (response.status !== 200) return false;
      let pathname = response.url;
      try { pathname = decodeURIComponent(new URL(response.url).pathname); } catch { /* 保持原值 */ }
      return pathname.endsWith(blockedSuffix);
    });
    check('D11 取消拦截并点击 UI 重试按钮后恢复 ready：visible=true、error=null、资源计数恢复',
      clickedRetry && retryObs && retryObs.dstate === 'ready' && retryObs.visible === true && retryObs.error === null
      && retryObs.itemId === targetItem.id && retryObs.materialCount === (targetItem.materials || []).length
      && retryObs.loadedMapCount === expectedTexturePaths.length,
      { clickedRetry, retryObs, retriedTextureOk });
    check('D11 重试成功后仅 1 个 canvas、UI 遮罩隐藏、无残留额外 canvas',
      retryObs && retryObs.canvases === 1 && retryObs.canvasState === 'ready' && retryObs.sectionState === 'ready' && retryObs.overlayHidden === true,
      retryObs);
    check('D11 重试时被拦截贴图重新请求并返回 200', retriedTextureOk, { blockedSuffix, retryResponses: retryResponses.filter((response) => response.url.endsWith('.png')).map((response) => ({ status: response.status, file: response.url.split('/').pop() })) });
    const retryErrors = windowErrors(events, markRetry);
    check('D11 重试恢复期间无 console error / 未捕获异常 / 错误日志',
      retryErrors.consoleErrors.length === 0 && retryErrors.exceptions.length === 0 && retryErrors.logErrors.length === 0, retryErrors);
    await capture('display-ready-after-retry.png');

    /* ---------- D12 快速切换与释放 ---------- */
    events.phase = 'rapid';
    const markRapid = markOf(events, 'rapid');
    const beforeRapid = await evaluate(snapshotExpr);
    const rapid = await evaluate(`(async () => {
      const ui = window.__stage3Preview.ui;
      const d = ui.getDisplay();
      if (!d) return { ok: false, reason: 'no display' };
      const a = d.open(${JSON.stringify(targetItem.id)});
      const b = d.open(${JSON.stringify(secondaryItem.id)});
      const results = await Promise.allSettled([a, b]);
      const s = d.getSnapshot();
      return { ok: true, statuses: results.map((r) => r.status), state: s.state, itemId: s.itemId, visible: s.visible, error: s.error, generation: s.generation, materialCount: s.materialCount, loadedMapCount: s.loadedMapCount, materials: (s.materials || []).map((m) => m.name || m.material || null) };
    })()`, { timeoutMs: 120000 });
    const rapidDeadline = Date.now() + 30000;
    let rapidFinal = null;
    while (Date.now() < rapidDeadline) {
      rapidFinal = await evaluate(snapshotExpr);
      if (rapidFinal.state === 'ready' && rapidFinal.itemId === secondaryItem.id) break;
      await sleep(120);
    }
    const secondaryMaterialNames = (secondaryItem.materials || []).map((material) => material.name);
    const rapidMaterialsOk = rapidFinal && rapidFinal.materialCount === secondaryMaterialNames.length
      && typeof rapidFinal.materialCount === 'number' && rapidFinal.loadedMapCount === secondaryMaterialNames.length * 4;
    check('D12 快速连续 open(A)、open(B)：全部落定后最终 ready 且 itemId=B、资源仅属于 B',
      rapid && rapid.ok === true && rapidFinal && rapidFinal.state === 'ready' && rapidFinal.itemId === secondaryItem.id
      && rapidFinal.visible === true && rapidFinal.error === null && rapidMaterialsOk
      && (rapid.materials || []).every((name) => name === null || secondaryMaterialNames.includes(name)),
      { rapid, rapidFinal, secondaryMaterialNames, beforeGeneration: beforeRapid.generation });
    info('D12 快速切换证据', {
      beforeGeneration: beforeRapid.generation, quickStatuses: rapid ? rapid.statuses : null,
      final: rapidFinal ? { state: rapidFinal.state, itemId: rapidFinal.itemId, generation: rapidFinal.generation, materialCount: rapidFinal.materialCount, loadedMapCount: rapidFinal.loadedMapCount } : null,
      secondaryItemMaterials: secondaryMaterialNames,
    });
    const rapidErrors = windowErrors(events, markRapid);
    check('D12 快速切换期间无 console error / 未捕获异常',
      rapidErrors.consoleErrors.length === 0 && rapidErrors.exceptions.length === 0 && rapidErrors.logErrors.length === 0, rapidErrors);
    events.phase = 'release';
    const markRelease = markOf(events, 'release');
    await evaluate("window.__stage3Preview.ui.openState('catalog')", { timeoutMs: 30000 });
    await sleep(220);
    const released = await evaluate(`(() => { const ui = window.__stage3Preview.ui; return { state: ui.getSnapshot().state, getDisplayIsNull: ui.getDisplay() === null, displaySnapshot: ui.getSnapshot().display, canvases: document.querySelectorAll('canvas.display-canvas').length, hosts: document.querySelectorAll('[data-display-host]').length }; })()`);
    check('D12 离开 display 进入 catalog：旧 controller 已释放、画布移除（0 个 canvas.display-canvas）',
      released.state === 'catalog' && released.getDisplayIsNull === true && released.displaySnapshot === null && released.canvases === 0,
      released);
    await evaluate(clickCardExpr);
    const reDeadline = Date.now() + 120000;
    let reentered = null;
    while (Date.now() < reDeadline) {
      reentered = await evaluate(`(() => { const ui = window.__stage3Preview.ui; const d = ui.getDisplay(); const ds = d ? d.getSnapshot() : null; return { uiState: ui.getSnapshot().state, dstate: ds ? ds.state : null, itemId: ds ? ds.itemId : null, visible: ds ? ds.visible : null, canvases: document.querySelectorAll('canvas.display-canvas').length, canvasState: (() => { const c = document.querySelector('canvas.display-canvas'); return c ? c.dataset.displayState : null; })() }; })()`);
      if (reentered.uiState === 'display' && (reentered.dstate === 'ready' || reentered.dstate === 'error')) break;
      await sleep(120);
    }
    check('D12 重新进入 display：canvas 数回到 1 且状态 ready',
      reentered && reentered.uiState === 'display' && reentered.dstate === 'ready' && reentered.itemId === targetItem.id
      && reentered.visible === true && reentered.canvases === 1 && reentered.canvasState === 'ready',
      reentered);
    const releaseErrors = windowErrors(events, markRelease);
    check('D12 释放与重入期间无 console error / 未捕获异常',
      releaseErrors.consoleErrors.length === 0 && releaseErrors.exceptions.length === 0 && releaseErrors.logErrors.length === 0, releaseErrors);
    await capture('display-reentered.png');

    /* ---------- D13 全程汇总性约束 ---------- */
    const externalAll = events.requests.filter((request) => !isAllowedPreviewUrl(request.url, dPort)).map((request) => request.url);
    check('D13 全程请求仅限本地预览源（无任何外网请求）', externalAll.length === 0, { externalAll, totalRequests: events.requests.length, unique: [...new Set(events.requests.map((request) => { try { return new URL(request.url).pathname; } catch { return request.url; } }))].length });
    check('D13 全程无未捕获异常 / 无 Runtime console error', events.exceptions.length === 0 && events.consoleErrors.length === 0, { exceptions: events.exceptions, consoleErrors: events.consoleErrors });
    const unexpectedLogs = events.logErrors.filter((entry) => entry.phase !== 'failure-inject');
    check('D13 全程错误日志仅出现在故障注入窗口（预期 404）', unexpectedLogs.length === 0, { unexpectedLogs, totalLogErrors: events.logErrors.length, duringInjection: events.logErrors.length - unexpectedLogs.length });
    info('D13 全程请求清单（唯一路径）', [...new Set(events.requests.map((request) => { try { return new URL(request.url).pathname; } catch { return request.url; } }))].sort());
    const allPaths = [...new Set(events.requests.map((request) => { try { return decodeURIComponent(new URL(request.url).pathname); } catch { return request.url; } }))];
    info('D13 请求摘要', {
      counts: { total: events.requests.length, unique: allPaths.length },
      data: allPaths.filter((path) => path.startsWith('/StreamingAssets/Data/')),
      models: allPaths.filter((path) => path.startsWith('/StreamingAssets/Display/models/')),
      textureFiles: allPaths.filter((path) => path.startsWith('/StreamingAssets/Display/textures/')).length,
      fonts: allPaths.filter((path) => path.includes('/src/styles/fonts/')),
      external: externalAll.length,
    });
    info('D 截图输出目录', '.plan/stage3/shots/');
  } catch (error) {
    console.log('FAIL D 浏览器阶段异常：' + (error && error.stack ? error.stack : String(error)));
    results.push({ name: 'D 浏览器阶段未捕获异常', status: 'FAIL', detail: String(error && error.message ? error.message : error) });
  } finally {
    await stopBrowser();
    if (previewD) {
      try { previewD.server.closeAllConnections?.(); } catch { /* 忽略 */ }
      try { await new Promise((resolveClose) => previewD.server.close(resolveClose)); } catch { /* 忽略 */ }
    }
    for (const dir of profileDirs) {
      let removed = false;
      for (let attempt = 0; attempt < 40 && !removed; attempt += 1) {
        try {
          rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
          removed = true;
        } catch {
          await sleep(300);
        }
      }
    }
  }
}

await runBrowserPhase();

section('汇总');
const okCount = results.filter((entry) => entry.status === 'ok').length;
const failCount = results.filter((entry) => entry.status === 'FAIL').length;
const unverifiedCount = results.filter((entry) => entry.status === 'UNVERIFIED').length;
console.log('检查总数：' + results.length + '；通过：' + okCount + '；失败：' + failCount + '；未验证：' + unverifiedCount);
if (failCount > 0) {
  console.log('失败项清单：');
  for (const entry of results.filter((item) => item.status === 'FAIL')) {
    console.log('  - ' + entry.name + fmtDetail(entry.detail));
  }
}
if (unverifiedCount > 0) {
  console.log('未验证项清单：');
  for (const entry of results.filter((item) => item.status === 'UNVERIFIED')) {
    console.log('  - ' + entry.name + ' :: ' + entry.reason);
  }
}
if (fatalError) exitCode = 1;
if (failCount > 0) exitCode = 1;
console.log(exitCode === 0 ? '[STAGE3-VERIFY] ' + (unverifiedCount === 0 ? '全部检查通过' : '已检查项全部通过，但存在未验证项') : '[STAGE3-VERIFY] 存在失败项');
process.exitCode = exitCode;
