#!/usr/bin/env node
// 阶段 3 静态预览服务（仅本地预览工具，不进入产品构建或发布）。
// 设计依据：docs/design/03-non-electrical-business.md §3.8；docs/design/04-web-baseline.md §3.2、§4.4。
// 职责：零依赖提供预览页与 web/src 静态文件；把 URL 前缀 StreamingAssets/ 只读映射到仓库 Assets/StreamingAssets/。
// 规则：仅 GET/HEAD；路径归一化后必须留在映射根内（越界 403）；缺失 404；响应 Cache-Control: no-store；不提供写方法。

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const WEB_DIR = resolve(SCRIPT_DIR, '..');
const DEFAULT_REPO_ROOT = resolve(WEB_DIR, '..');

const MIME_TYPES = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
}));

class HttpFailure extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function contentTypeFor(filePath) {
  return MIME_TYPES.get(extname(filePath).toLowerCase()) ?? 'application/octet-stream';
}

function sendText(res, status, message, extraHeaders = {}) {
  const body = Buffer.from(message + '\n', 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

/**
 * 把解码后的相对路径解析到指定静态根内；任何试图越界或含 . / .. 的路径都按 403 拒绝。
 * @param {string} baseDir 映射根目录的绝对路径。
 * @param {string} relativePath 已经 decodeURIComponent 的相对路径（不含前缀）。
 * @returns {string} 绝对文件路径。
 */
function resolveInside(baseDir, relativePath) {
  if (typeof relativePath !== 'string' || relativePath.length === 0) {
    throw new HttpFailure(404, 'Not Found');
  }
  if (relativePath.includes('\0')) {
    throw new HttpFailure(403, 'Forbidden');
  }
  const posix = relativePath.replace(/\\/g, '/');
  const segments = posix.split('/');
  for (const segment of segments) {
    if (segment === '.' || segment === '..') {
      throw new HttpFailure(403, 'Forbidden');
    }
  }
  const cleaned = segments.filter((segment) => segment.length > 0).join('/');
  if (cleaned.length === 0) {
    throw new HttpFailure(404, 'Not Found');
  }
  const base = resolve(baseDir);
  const target = resolve(base, cleaned);
  if (target !== base && !target.startsWith(base + sep)) {
    throw new HttpFailure(403, 'Forbidden');
  }
  return target;
}

/**
 * 创建预览 HTTP 服务器（不自动监听，便于测试注入临时端口）。
 * 路由：/ 与 /index.html → web/preview/index.html；/preview.js → web/preview/preview.js；
 * /src/... → web/src/...；/StreamingAssets/... → Assets/StreamingAssets/...。
 * @param {{ repoRoot?: string }} [options]
 * @returns {import('node:http').Server}
 */
export function createPreviewServer(options = {}) {
  const repoRoot = resolve(options.repoRoot ?? DEFAULT_REPO_ROOT);
  const previewDir = resolve(repoRoot, 'web', 'preview');
  const srcDir = resolve(repoRoot, 'web', 'src');
  const streamingDir = resolve(repoRoot, 'Assets', 'StreamingAssets');

  return createServer(async (req, res) => {
    try {
      const method = req.method ?? 'GET';
      if (method !== 'GET' && method !== 'HEAD') {
        sendText(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
        return;
      }

      const rawTarget = req.url ?? '/';
      const rawPath = rawTarget.split('?')[0].split('#')[0];
      if (!rawPath.startsWith('/')) {
        sendText(res, 400, 'Bad Request');
        return;
      }

      let decoded;
      try {
        decoded = decodeURIComponent(rawPath.slice(1));
      } catch {
        sendText(res, 400, 'Bad Request');
        return;
      }

      // 任何原始的上级目录段都直接拒绝，避免依赖 URL 归一化后再判断前缀。
      if (decoded.split('/').some((segment) => segment === '..' || segment === '.')) {
        sendText(res, 403, 'Forbidden');
        return;
      }

      if (decoded === '' || decoded === 'index.html') {
        await serveFile(req, res, resolve(previewDir, 'index.html'));
        return;
      }
      if (decoded === 'favicon.ico') {
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      if (decoded === 'preview.js') {
        await serveFile(req, res, resolve(previewDir, 'preview.js'));
        return;
      }
      if (decoded.startsWith('src/')) {
        await serveFile(req, res, resolveInside(srcDir, decoded.slice('src/'.length)));
        return;
      }
      if (decoded.startsWith('StreamingAssets/')) {
        await serveFile(req, res, resolveInside(streamingDir, decoded.slice('StreamingAssets/'.length)), true);
        return;
      }
      sendText(res, 404, 'Not Found');
    } catch (error) {
      if (error instanceof HttpFailure) {
        sendText(res, error.status, error.message);
        return;
      }
      sendText(res, 500, 'Internal Server Error');
    }
  });
}

async function serveFile(req, res, filePath, isStreamingAsset = false) {
  if (!filePath) {
    sendText(res, 404, 'Not Found');
    return;
  }
  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch (error) {
    if (error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) {
      sendText(res, 404, 'Not Found');
      return;
    }
    if (error && (error.code === 'EACCES' || error.code === 'EPERM')) {
      sendText(res, 403, 'Forbidden');
      return;
    }
    throw error;
  }
  if (!fileStat.isFile()) {
    sendText(res, 404, 'Not Found');
    return;
  }

  const headers = {
    'Content-Type': contentTypeFor(filePath),
    'Content-Length': fileStat.size,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(isStreamingAsset ? { 'Access-Control-Allow-Origin': '*' } : {}),
  };
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  await new Promise((resolveStream, rejectStream) => {
    const stream = createReadStream(filePath);
    stream.on('error', rejectStream);
    stream.on('end', resolveStream);
    res.on('close', resolveStream);
    stream.pipe(res);
  });
}

/**
 * 启动预览服务并返回实际监听地址。
 * @param {{ host?: string, port?: number, repoRoot?: string }} [options]
 * @returns {Promise<{ server: import('node:http').Server, host: string, port: number, url: string }>}
 */
export function startPreviewServer(options = {}) {
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 4173;
  const server = createPreviewServer({ repoRoot: options.repoRoot });
  return new Promise((resolveServer, rejectServer) => {
    const onError = (error) => {
      server.removeListener('listening', onListening);
      rejectServer(error);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      const address = server.address();
      const actualPort = typeof address === 'object' && address ? address.port : port;
      resolveServer({ server, host, port: actualPort, url: `http://${host}:${actualPort}/` });
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

function parseCliArgs(argv) {
  const result = { host: '127.0.0.1', port: 4173, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      result.help = true;
    } else if (arg === '--port') {
      result.port = Number.parseInt(argv[++index] ?? '', 10);
      if (!Number.isInteger(result.port) || result.port < 0 || result.port > 65535) {
        throw new Error('--port 需要 0–65535 的整数');
      }
    } else if (arg === '--host') {
      result.host = argv[++index] ?? '';
      if (!result.host) {
        throw new Error('--host 需要非空地址');
      }
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return result;
}

async function main() {
  let args;
  try {
    args = parseCliArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`[stage3-preview] ${error.message}`);
    process.exitCode = 1;
    return;
  }
  if (args.help) {
    console.log('用法：node web/preview/serve.mjs [--port 4173] [--host 127.0.0.1]');
    console.log('打开打印出的地址（站点根，如 http://127.0.0.1:4173/）；只读映射 Assets/StreamingAssets/。');
    return;
  }
  try {
    const { server, url } = await startPreviewServer(args);
    console.log(`[stage3-preview] ${url}`);
    const shutdown = () => {
      server.close(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error(`[stage3-preview] 启动失败：${error.message}`);
    process.exitCode = 1;
  }
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  await main();
}
