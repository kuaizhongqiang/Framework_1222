// 阶段 4 Node HTTP CLI 服务端（仅 loopback、有界队列、游标/状态、鉴权、/health）。
// 线协议实现默认见 ./protocol.mjs（待 #101 拍板后替换）；本服务不启动/停止任何子进程。
import { createServer } from 'node:http';
import { AUTH_HEADER, MAX_QUEUE, ROUTES, checkAuth } from './protocol.mjs';

export function createBoundedQueue(max = MAX_QUEUE) {
  let nextSeq = 0;
  let items = [];
  let dropped = 0;
  return {
    get size() { return items.length; },
    get lastSeq() { return nextSeq; },
    get dropped() { return dropped; },
    push(item) {
      if (items.length >= max) {
        items.shift();
        dropped += 1;
      }
      nextSeq += 1;
      items.push({ seq: nextSeq, ...item });
      return nextSeq;
    },
    since(cursor) {
      const parsed = Number(cursor);
      const from = Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
      return {
        items: items.filter((entry) => entry.seq > from),
        nextCursor: nextSeq,
        dropped,
      };
    },
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 256 * 1024) {
        reject(new Error('payload-too-large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
  });
  res.end(text);
}

export function createCliServer(options) {
  const { host, port, token } = options;
  if (host !== '127.0.0.1' && host !== '::1' && host !== 'localhost') {
    throw new Error('CLI 服务端仅允许绑定 loopback');
  }
  if (!token) throw new Error('CLI 服务端缺少鉴权令牌');
  const queues = {
    commands: createBoundedQueue(),
    results: createBoundedQueue(),
    events: createBoundedQueue(),
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://${host}:${port}`);
    if (!checkAuth(req.headers, token)) {
      sendJson(res, 401, { error: 'unauthorized' });
      return;
    }
    const path = url.pathname;
    if (req.method === 'GET' && path === ROUTES.health) {
      sendJson(res, 200, { ok: true, service: 'framework-cli', loopback: true });
      return;
    }
    if (req.method === 'GET' && path === ROUTES.state) {
      sendJson(res, 200, {
        commands: { size: queues.commands.size, lastSeq: queues.commands.lastSeq, dropped: queues.commands.dropped },
        results: { size: queues.results.size, lastSeq: queues.results.lastSeq, dropped: queues.results.dropped },
        events: { size: queues.events.size, lastSeq: queues.events.lastSeq, dropped: queues.events.dropped },
      });
      return;
    }
    const queueNameByPath = {
      [ROUTES.commands]: 'commands',
      [ROUTES.results]: 'results',
      [ROUTES.events]: 'events',
    };
    const queueName = queueNameByPath[path];
    if (!queueName) {
      sendJson(res, 404, { error: 'not-found', path });
      return;
    }
    const queue = queues[queueName];
    if (req.method === 'GET') {
      sendJson(res, 200, queue.since(url.searchParams.get('cursor')));
      return;
    }
    if (req.method === 'POST') {
      try {
        const raw = await readBody(req);
        const payload = JSON.parse(raw);
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          sendJson(res, 400, { error: 'invalid-payload' });
          return;
        }
        const seq = queue.push(payload);
        sendJson(res, 201, { ok: true, seq });
      } catch (error) {
        sendJson(res, error.message === 'payload-too-large' ? 413 : 400, { error: error.message });
      }
      return;
    }
    sendJson(res, 405, { error: 'method-not-allowed' });
  });

  return {
    server,
    queues,
    start() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.removeListener('error', reject);
          resolve({ host, port });
        });
      });
    },
    stop() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

if (process.argv[1] && new URL(import.meta.url).pathname.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const { readLaunchOptions } = await import('./protocol.mjs');
  const options = readLaunchOptions();
  const cli = createCliServer(options);
  await cli.start();
  console.log(`[framework-cli] listening on http://${options.host}:${options.port} (${AUTH_HEADER} required)`);
  const shutdown = async () => {
    await cli.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
