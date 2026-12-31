#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
process.chdir(root);
const errors = [];
let passed = 0;

function check(condition, message) {
  if (condition) {
    passed += 1;
    return;
  }
  errors.push(message);
}

function norm(p) {
  return p.split(sep).join('/');
}

function readBytes(rel) {
  return readFileSync(join(root, rel));
}

function readText(rel) {
  return readBytes(rel).toString('utf8').replace(/^\uFEFF/, '');
}

function exists(rel) {
  return existsSync(join(root, rel));
}

let tracked = [];
try {
  tracked = execFileSync('git', ['ls-files', '-z'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\0')
    .filter(Boolean)
    .map(norm);
} catch (error) {
  errors.push('git ls-files failed: ' + error.message);
}
const trackedSet = new Set(tracked);

const requiredFiles = [
  'AGENTS.md',
  'CLAUDE.md',
  'CODEBUDDY.md',
  'README.md',
  'LICENSE',
  '.gitignore',
  '.gitattributes',
  'ignore.conf',
  '.github/README.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  '.github/MILESTONE_TEMPLATE.md',
  '.github/ISSUE_TEMPLATE/config.yml',
  '.github/ISSUE_TEMPLATE/task.yml',
  '.github/ISSUE_TEMPLATE/bug.yml',
  '.github/ISSUE_TEMPLATE/decision.yml',
  '.github/workflows/gate.yml',
  '.github/scripts/check.mjs',
  '.github/scripts/check-pr.mjs',
  '.agents/README.md',
  '.agents/skills/dual-repo.md',
  'docs/AGENTS.md',
  'docs/design/AGENTS.md',
  'docs/raw/requirement.md',
  'docs/research/README.md',
  'docs/research/01-initial-research.md',
  'docs/research/02-reference-reuse.md',
  'Assets/Scripts/AGENTS.md',
  'Assets/Scripts/AGENTS.md.meta',
  'Assets/Scripts/Framework.Runtime.asmdef',
  'web/AGENTS.md',
  'cli/AGENTS.md',
  'assistant/AGENTS.md',
];

for (const rel of requiredFiles) {
  check(exists(rel), 'missing required file: ' + rel);
  check(trackedSet.has(rel), 'required file is not tracked by git: ' + rel);
}

const forbiddenTracked = [
  /(^|\/)(?:Library|Temp|Logs|obj|UserSettings|MemoryCaptures|\.plastic|\.git|\.vscode|\.vs|\.idea|\.plan|\.tmp|node_modules)(\/|$)/,
  /(^|\/)[^/]+\.(?:csproj|sln|suo|user|userprefs|pidb|booproj|dll|exe|apk|aab|unitypackage)$/i,
  /(^|\/)dist\//,
  /(^|\/)Builds?\//,
];
for (const rel of tracked) {
  for (const pattern of forbiddenTracked) {
    if (pattern.test(rel)) {
      errors.push('forbidden generated/local file is tracked: ' + rel);
      break;
    }
  }
}
passed += 1;

const processLedgerName = /^(?:TODO|DECISION|DECISIONS|ROADMAP|RECORD|PROGRESS|BACKLOG)\.md$/i;
for (const rel of tracked) {
  if (processLedgerName.test(rel.split('/').pop() || '')) {
    errors.push('process ledger document must be a GitHub issue instead of a tracked file: ' + rel);
  }
}

for (const pointer of ['CLAUDE.md', 'CODEBUDDY.md']) {
  const value = readText(pointer);
  check(value.includes('AGENTS.md'), pointer + ' must point at AGENTS.md');
  check(value.length <= 240, pointer + ' must stay a short pointer file');
  check(value.split('\n').filter((line) => line.trim()).length <= 6, pointer + ' must not carry separate rules');
}

check(
  !tracked.some((rel) => rel === '.claude' || rel.startsWith('.claude/') || rel === '.codebuddy' || rel.startsWith('.codebuddy/')),
  '.claude/ and .codebuddy/ must not contain tracked material; use .agents/ and AGENTS.md instead',
);

const rootHandbook = readText('AGENTS.md');
for (const marker of ['唯一协作手册', '先读与路由', '红线', 'GitHub（先）', 'PlasticSCM（后）', 'static-gate', '过程记录只进 GitHub issue']) {
  check(rootHandbook.includes(marker), 'root AGENTS.md is missing marker: ' + marker);
}

const badgeImage = 'https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white';
for (const rel of ['README.md', '.github/PULL_REQUEST_TEMPLATE.md']) {
  if (!exists(rel)) continue;
  const value = readText(rel);
  check(value.includes(badgeImage), rel + ' must carry the official dsh badge');
  check(value.includes('https://github.com/deepseek-ai/deepseek-harness'), rel + ' must link the dsh badge to the official project');
}
check(rootHandbook.includes('dsh 徽章'), 'root AGENTS.md must record the official dsh badge rule');

for (const rel of [
  'docs/AGENTS.md',
  'docs/design/AGENTS.md',
  'Assets/Scripts/AGENTS.md',
  'web/AGENTS.md',
  'cli/AGENTS.md',
  'assistant/AGENTS.md',
]) {
  if (exists(rel)) {
    const value = readText(rel);
    check(value.includes('AGENTS.md') || value.includes('AGENTS'), rel + ' does not identify itself as an AGENTS handbook');
    check(value.length >= 200, rel + ' is too small to state local rules');
  }
}

for (const rel of ['Packages/manifest.json', 'Packages/packages-lock.json', 'Assets/Scripts/Framework.Runtime.asmdef']) {
  if (!exists(rel)) continue;
  try {
    const json = JSON.parse(readText(rel));
    check(true, 'valid JSON: ' + rel);
    if (rel.endsWith('.asmdef')) {
      check(json.name === 'Framework.Runtime', 'asmdef name must stay Framework.Runtime');
    }
  } catch (error) {
    errors.push('invalid JSON in ' + rel + ': ' + error.message);
  }
}

const workflow = exists('.github/workflows/gate.yml') ? readText('.github/workflows/gate.yml') : '';
check(workflow.includes('pull_request:'), 'gate workflow must run on pull_request');
check(workflow.includes('static-gate:'), 'gate workflow must define the static-gate job');
check(workflow.includes('check-pr.mjs'), 'gate workflow must run the PR policy check');

const formNames = ['task.yml', 'bug.yml', 'decision.yml'];
for (const name of formNames) {
  const rel = '.github/ISSUE_TEMPLATE/' + name;
  const value = exists(rel) ? readText(rel) : '';
  check(/labels:\s*\n\s+-\s+type\//.test(value), rel + ' must assign a type/* label');
  check(value.includes('type: textarea'), rel + ' must contain issue form fields');
}
const config = exists('.github/ISSUE_TEMPLATE/config.yml') ? readText('.github/ISSUE_TEMPLATE/config.yml') : '';
check(config.includes('blank_issues_enabled: false'), 'blank issues must stay disabled');

const textExt = /\.(md|markdown|json|ya?ml|mjs|cjs|js|ts|cs|asmdef|meta|asset|scene|txt|conf|shader|hlsl|css|html|xml|props|targets)$/i;
const textNames = new Set(['LICENSE', '.gitignore', '.gitattributes', 'ignore.conf', 'README']);
// WHY: Unity 烘焙产物 LightingData.asset 是二进制文件（且必须随场景入库），
// 不适用文本编码检查；此处按文件名白名单跳过，不是放宽其它检查点。
const binaryAssetNames = new Set(['LightingData.asset']);
for (const rel of tracked) {
  const base = rel.split('/').pop() || '';
  if (binaryAssetNames.has(base)) continue;
  if (!textExt.test(rel) && !textNames.has(base)) continue;
  const bytes = readBytes(rel);
  const value = bytes.toString('utf8');
  check(!(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf), 'UTF-8 BOM is not allowed: ' + rel);
  check(!bytes.includes(0x0d), 'CRLF line endings are not allowed: ' + rel);
  check(!value.includes('\uFFFD'), 'invalid UTF-8 replacement character: ' + rel);
}

const assetsRoot = join(root, 'Assets');
const assetTexts = [];

function walkAssets(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    const rel = norm(relative(root, full));
    if (entry.isDirectory()) {
      check(existsSync(full + '.meta'), 'Unity directory has no .meta: ' + rel);
      walkAssets(full);
    } else {
      assetTexts.push(rel);
      if (entry.name.endsWith('.meta')) {
        check(existsSync(full.slice(0, -5)), 'orphan Unity .meta: ' + rel);
      } else {
        check(existsSync(full + '.meta'), 'Unity asset has no .meta: ' + rel);
      }
    }
  }
}

if (existsSync(assetsRoot)) {
  walkAssets(assetsRoot);
}

const guids = new Map();
for (const rel of assetTexts.filter((p) => p.endsWith('.meta'))) {
  const value = readText(rel);
  const match = value.match(/^guid:\s*(\S+)\s*$/m);
  check(Boolean(match), 'Unity .meta has no guid: ' + rel);
  if (match) {
    if (guids.has(match[1])) {
      errors.push('duplicate Unity guid in ' + rel + ' and ' + guids.get(match[1]));
    } else {
      guids.set(match[1], rel);
    }
  }
}

const marked = tracked.filter((rel) => rel.endsWith('.md'));
const linkPattern = /\[[^\]\n]*\]\(([^)\n]+)\)/g;
for (const rel of marked) {
  const value = readText(rel);
  const baseDir = dirname(join(root, rel));
  let match;
  while ((match = linkPattern.exec(value)) !== null) {
    let target = match[1].trim();
    if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1);
    if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(target)) continue;
    target = target.split('#')[0];
    if (!target) continue;
    let decoded = target;
    try {
      decoded = decodeURIComponent(target);
    } catch (error) {
      errors.push('invalid URL encoding in link inside ' + rel + ': ' + target);
      continue;
    }
    const targetPath = resolve(baseDir, decoded);
    check(existsSync(targetPath), 'broken relative markdown link in ' + rel + ': ' + match[1]);
  }
}

check(exists('docs/research/01-initial-research.md'), 'initial research report must exist');
if (exists('docs/research/01-initial-research.md')) {
  const report = readText('docs/research/01-initial-research.md');
  check(report.includes('初步调研'), 'initial research report must identify its type');
  check(report.length >= 4000, 'initial research report is unexpectedly short');
}

check(exists('docs/research/02-reference-reuse.md'), 'reference reuse report must exist');
if (exists('docs/research/02-reference-reuse.md')) {
  const report = readText('docs/research/02-reference-reuse.md');
  check(report.includes('参考项目'), 'reference reuse report must identify reference-project scope');
  check(report.includes('直接'), 'reference reuse report must grade reuse candidates');
  check(report.length >= 3000, 'reference reuse report is unexpectedly short');
  check(report.length <= 20000, 'reference reuse report must stay concise');
}

const protocolCs = exists('Assets/Scripts/Foundation/Bridge/IBridgeService.cs')
  ? readText('Assets/Scripts/Foundation/Bridge/IBridgeService.cs')
  : '';
const bridgeJslib = exists('Assets/Plugins/WebGL/FrameworkBridge.jslib')
  ? readText('Assets/Plugins/WebGL/FrameworkBridge.jslib')
  : '';
if (protocolCs && bridgeJslib) {
  for (const name of ['FrameworkBridgeEmit', 'FrameworkBridge', 'onMessage']) {
    check(protocolCs.includes(name) && bridgeJslib.includes(name),
      'bridge contract name mismatch for ' + name);
  }
  check(bridgeJslib.includes('FrameworkBridgeEmit: function') &&
    bridgeJslib.includes('window.FrameworkBridge') &&
    bridgeJslib.includes('host.onMessage(text)'),
  'bridge jslib must export FrameworkBridgeEmit and invoke window.FrameworkBridge.onMessage');
}

function walkScriptFiles(dir) {
  const result = [];
  if (!existsSync(dir)) return result;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...walkScriptFiles(full));
    } else if (entry.name.endsWith('.cs')) {
      result.push(full);
    }
  }
  return result;
}
const runtimeScripts = walkScriptFiles(join(root, 'Assets', 'Scripts'));
for (const full of runtimeScripts) {
  const rel = norm(relative(root, full));
  const value = readText(rel);
  check(!/\bTask\b|\basync\b|\bawait\b|\bCancellationToken\b/.test(value),
    'Unity runtime script must use coroutines, not Task/async-await: ' + rel);
  check(!/\bProcess\.Start\b/.test(value),
    'Unity runtime script must not start local processes: ' + rel);
}

if (errors.length > 0) {
  for (const message of errors) console.error('[FAIL] ' + message);
  console.error('[FAIL] gate: ' + errors.length + ' failure(s), ' + passed + ' passed');
  process.exit(1);
}

console.log('[OK] gate: ' + passed + ' checks passed');
