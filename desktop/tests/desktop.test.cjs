// 阶段 4 桌面壳最小测试：默认不启动 CLI、开启时拉起与清理、静态服务边界与 MIME。
const assert = require('node:assert/strict');
const test = require('node:test');
const { EventEmitter } = require('node:events');
const { readDesktopConfig } = require('../main.cjs');
const { createCliProxy } = require('../cli-proxy.cjs');
const { createStaticServer, resolveTarget, MIME } = require('../static-server.cjs');
const { join, resolve } = require('node:path');

const repoRoot = resolve(__dirname, '..', '..');

test('默认配置读取为 cliEnabled=false，非法配置 fail-closed', async () => {
  const result = await readDesktopConfig({
    configFile: join(repoRoot, 'Assets', 'StreamingAssets', 'Data', 'framework-config.json'),
    parserFile: join(repoRoot, 'web', 'src', 'config', 'parser.mjs'),
  });
  assert.equal(result.ok, true);
  assert.equal(result.config.cliEnabled, false);
  const missing = await readDesktopConfig({
    configFile: join(repoRoot, 'not-exists.json'),
    parserFile: join(repoRoot, 'web', 'src', 'config', 'parser.mjs'),
  });
  assert.equal(missing.ok, false);
});

test('默认关闭时不拉起任何子进程，开启时拉起并在 stop 时只终止自有子进程', async () => {
  const states = [];
  let spawned = 0;
  const fakeChild = () => {
    const emitter = new EventEmitter();
    emitter.exitCode = null;
    emitter.killed = false;
    emitter.stdout = new EventEmitter();
    emitter.stderr = new EventEmitter();
    emitter.kill = () => { emitter.killed = true; emitter.exitCode = 0; };
    return emitter;
  };
  let child = null;
  const spawnFn = () => { spawned += 1; child = fakeChild(); return child; };
  const clientFactory = async () => ({
    health: async () => ({ ok: true }),
    poll: async () => ({ items: [{ requestId: 'r-1', command: 'stage4.selfcheck', payloadJson: '{}' }], nextCursor: 1 }),
    push: async () => ({ ok: true }),
  });

  const disabled = createCliProxy({
    cliEnabled: false, cliEntry: 'none', spawnFn, clientFactory, onState: (s) => states.push(s),
  });
  await disabled.start();
  assert.equal(spawned, 0);
  assert.deepEqual(states, ['Disabled']);

  const enabled = createCliProxy({
    cliEnabled: true, cliEntry: 'cli/src/server.mjs', spawnFn, clientFactory,
    onState: (s) => states.push(s), sendToRenderer: () => {}, pollIntervalMs: 100000,
    env: { FRAMEWORK_CLI_PORT: '8422', FRAMEWORK_CLI_TOKEN: 'test-token-123' },
  });
  const started = await enabled.start();
  assert.equal(started.started, true);
  assert.equal(spawned, 1);
  assert.equal(enabled.pendingCount, 1);
  await enabled.stop();
  assert.equal(child.killed, true);
  assert.ok(states.includes('Connected') && states.includes('Stopped'));
});

test('本地静态服务拒绝越界与写方法，MIME 含 wasm，可变内容 no-store', async () => {
  const roots = { distRoot: join(repoRoot, 'web', 'dist'), assetsRoot: join(repoRoot, 'Assets', 'StreamingAssets') };
  assert.equal(resolveTarget('/StreamingAssets/%2e%2e/%2e%2e/package.json', roots).status, 403);
  assert.equal(resolveTarget('/StreamingAssets/Data/framework-config.json', roots).rel, 'StreamingAssets/Data/framework-config.json');
  assert.equal(MIME['.wasm'], 'application/wasm');
  const server = createStaticServer(roots);
  const url = await server.start();
  try {
    const cfg = await fetch(url + 'StreamingAssets/Data/framework-config.json');
    assert.equal(cfg.status, 200);
    assert.equal(cfg.headers.get('cache-control'), 'no-store');
    const post = await fetch(url + 'StreamingAssets/Data/framework-config.json', { method: 'POST' });
    assert.equal(post.status, 405);
  } finally {
    await server.stop();
  }
});
