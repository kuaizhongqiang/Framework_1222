// 阶段 4 Web 壳 Vite 配置：相对路径部署 + StreamingAssets 同源只读映射。
// 设计依据：docs/design/04-web-baseline.md §3.2、§3.3.1；阶段 3 预览规则 web/preview/serve.mjs。
import { readFile } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';

export const STREAMING_URL_PREFIX = '/StreamingAssets/';

export const STREAMING_MIME: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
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
  '.exr': 'image/x-exr',
  '.bin': 'application/octet-stream',
};

export interface StreamingResolution {
  status: number;
  filePath?: string;
  contentType?: string;
  reason?: string;
}

/** 把请求 URL 归一化并限制在 Assets/StreamingAssets 根内；越界 403、非 GET/HEAD 405、缺失 404。 */
export function resolveStreamingRequest(
  rawUrl: string | undefined,
  method: string | undefined,
  streamingRoot: string,
): StreamingResolution {
  if (method !== 'GET' && method !== 'HEAD') {
    return { status: 405, reason: 'method-not-allowed' };
  }
  if (typeof rawUrl !== 'string' || rawUrl.length === 0) {
    return { status: 400, reason: 'missing-url' };
  }
  let pathname: string;
  let decodedRawPath: string;
  try {
    decodedRawPath = decodeURIComponent(rawUrl.split(/[?#]/)[0]);
    pathname = decodeURIComponent(new URL(rawUrl, 'http://127.0.0.1').pathname);
  } catch {
    return { status: 400, reason: 'invalid-url' };
  }
  // 在 WHATWG URL 归一化之前判定显式越界尝试，避免编码的 ../ 被静默折叠后返回 404。
  if (decodedRawPath.includes('\0') || decodedRawPath.includes('\\') || /(^|\/)\.\.(\/|$)/.test(decodedRawPath)) {
    return { status: 403, reason: 'forbidden-path' };
  }
  if (!pathname.startsWith(STREAMING_URL_PREFIX)) {
    return { status: 404, reason: 'out-of-prefix' };
  }
  const requested = pathname.slice(STREAMING_URL_PREFIX.length);
  const root = resolve(streamingRoot);
  const target = resolve(root, requested);
  const rel = relative(root, target);
  if (rel.startsWith('..') || isAbsolute(rel) || rel === '') {
    return { status: 403, reason: 'path-traversal' };
  }
  return {
    status: 200,
    filePath: target,
    contentType: STREAMING_MIME[extname(target).toLowerCase()] ?? 'application/octet-stream',
  };
}

/** 开发期把站点 /StreamingAssets/ 只读映射到仓库 Assets/StreamingAssets/，不产生第二份数据副本。 */
export function streamingAssetsPlugin(streamingRoot: string): Plugin {
  return {
    name: 'framework-streaming-assets',
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const result = resolveStreamingRequest(req.url, req.method, streamingRoot);
        if (result.status !== 200 || !result.filePath) {
          res.statusCode = result.status;
          res.setHeader('Cache-Control', 'no-store');
          res.end(result.reason ?? 'not-found');
          return;
        }
        try {
          const data = await readFile(result.filePath);
          res.statusCode = 200;
          res.setHeader('Content-Type', result.contentType ?? 'application/octet-stream');
          res.setHeader('Content-Length', String(data.byteLength));
          res.setHeader('Cache-Control', 'no-store');
          res.end(req.method === 'HEAD' ? undefined : data);
        } catch {
          res.statusCode = 404;
          res.setHeader('Cache-Control', 'no-store');
          res.end('not-found');
        }
      });
    },
  };
}

const repoRoot = resolve(import.meta.dirname, '..');

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [streamingAssetsPlugin(resolve(repoRoot, 'Assets', 'StreamingAssets'))],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
    watch: {
      ignored: ['**/dist/**', '**/node_modules/**', '**/unity/**', '**/Library/**', '**/Temp/**'],
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
