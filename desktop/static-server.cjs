// 桌面壳本地零依赖静态服务：同源映射 web/dist 与 StreamingAssets/，支持 Range、MIME 与端口重试。
// 设计依据：docs/design/04-web-baseline.md §3.4.3。
const { createServer } = require('node:http');
const { createReadStream, statSync } = require('node:fs');
const { extname, isAbsolute, relative, resolve } = require('node:path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.data': 'application/octet-stream',
  '.unityweb': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.txt': 'text/plain; charset=utf-8',
};

function isNoCache(rel) {
  return rel === 'index.html' || rel.endsWith('/build-info.json') || rel.startsWith('StreamingAssets/Data/');
}

function resolveTarget(urlPath, roots) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split(/[?#]/)[0]);
  } catch {
    return { status: 400 };
  }
  if (decoded.includes('\0') || decoded.includes('\\') || /(^|\/)\.\.(\/|$)/.test(decoded)) {
    return { status: 403 };
  }
  if (decoded.startsWith('/StreamingAssets/')) {
    const rel = decoded.slice('/StreamingAssets/'.length);
    const target = resolve(roots.assetsRoot, rel);
    const within = relative(roots.assetsRoot, target);
    if (!within || within.startsWith('..') || isAbsolute(within)) return { status: 403 };
    return { status: 200, filePath: target, rel: 'StreamingAssets/' + rel };
  }
  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const target = resolve(roots.distRoot, rel);
  const within = relative(roots.distRoot, target);
  if (!within || within.startsWith('..') || isAbsolute(within)) return { status: 403 };
  return { status: 200, filePath: target, rel };
}

function createStaticServer({ distRoot, assetsRoot, host = '127.0.0.1', port = 0, maxPortTries = 10 }) {
  const roots = { distRoot: resolve(distRoot), assetsRoot: resolve(assetsRoot) };
  const server = createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Cache-Control': 'no-store' });
      res.end('method-not-allowed');
      return;
    }
    const result = resolveTarget(req.url || '/', roots);
    if (result.status !== 200) {
      res.writeHead(result.status, { 'Cache-Control': 'no-store' });
      res.end('error');
      return;
    }
    let stat;
    try {
      stat = statSync(result.filePath);
      if (!stat.isFile()) throw new Error('not-file');
    } catch {
      res.writeHead(404, { 'Cache-Control': 'no-store' });
      res.end('not-found');
      return;
    }
    const headers = {
      'Content-Type': MIME[extname(result.filePath).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': isNoCache(result.rel) ? 'no-store' : 'public, max-age=31536000, immutable',
      'Accept-Ranges': 'bytes',
    };
    const range = req.headers.range;
    if (range && /^bytes=\d*-\d*$/.test(range)) {
      const [startRaw, endRaw] = range.slice(6).split('-');
      const start = startRaw ? Number(startRaw) : 0;
      const end = endRaw ? Math.min(Number(endRaw), stat.size - 1) : stat.size - 1;
      if (!Number.isInteger(start) || !Number.isInteger(end) || start > end || start >= stat.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
      headers['Content-Length'] = String(end - start + 1);
      res.writeHead(206, headers);
      if (req.method === 'HEAD') { res.end(); return; }
      createReadStream(result.filePath, { start, end }).pipe(res);
      return;
    }
    headers['Content-Length'] = String(stat.size);
    res.writeHead(200, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(result.filePath).pipe(res);
  });

  return {
    server,
    async start() {
      for (let attempt = 0; attempt < maxPortTries; attempt += 1) {
        try {
          const listenPort = port === 0 ? 0 : port + attempt;
          await new Promise((resolveListen, rejectListen) => {
            server.once('error', rejectListen);
            server.listen(listenPort, host, () => {
              server.removeListener('error', rejectListen);
              resolveListen();
            });
          });
          return `http://${host}:${server.address().port}/`;
        } catch (error) {
          if (port !== 0 && error.code === 'EADDRINUSE' && attempt + 1 < maxPortTries) continue;
          throw error;
        }
      }
      throw new Error('static server could not bind a port');
    },
    async stop() {
      await new Promise((resolveClose) => server.close(() => resolveClose()));
    },
  };
}

module.exports = { createStaticServer, resolveTarget, MIME };
