// 阶段 4 CLI 服务端最小测试：loopback、鉴权、有界队列、游标增量、/health 与状态。
import assert from 'node:assert/strict';
import test from 'node:test';
import { createBoundedQueue, createCliServer } from '../src/server.mjs';
import { AUTH_HEADER, MAX_QUEUE, readLaunchOptions } from '../src/protocol.mjs';

test('启动参数必须注入端口与令牌，且仅允许 loopback', () => {
  assert.throws(() => readLaunchOptions({}), /FRAMEWORK_CLI_PORT/);
  assert.throws(() => readLaunchOptions({ FRAMEWORK_CLI_PORT: '8422' }), /FRAMEWORK_CLI_TOKEN/);
  assert.throws(() => readLaunchOptions({
    FRAMEWORK_CLI_HOST: '0.0.0.0', FRAMEWORK_CLI_PORT: '8422', FRAMEWORK_CLI_TOKEN: 'secret-token',
  }), /loopback/);
  assert.deepEqual(readLaunchOptions({
    FRAMEWORK_CLI_PORT: '8422', FRAMEWORK_CLI_TOKEN: 'secret-token',
  }), { host: '127.0.0.1', port: 8422, token: 'secret-token' });
});

test('有界队列淘汰最旧项并记录 dropped，游标只读增量', () => {
  const q = createBoundedQueue(2);
  q.push({ id: 'a' });
  q.push({ id: 'b' });
  q.push({ id: 'c' });
  assert.equal(q.dropped, 1);
  assert.deepEqual(q.since(0).items.map((x) => x.id), ['b', 'c']);
  assert.deepEqual(q.since(2).items.map((x) => x.id), ['c']);
  assert.equal(q.since(99).nextCursor, 3);
});

test('HTTP 鉴权、/health、游标与状态', async () => {
  const cli = createCliServer({ host: '127.0.0.1', port: 0, token: 'test-token-123' });
  await cli.start();
  const port = cli.server.address().port;
  const base = `http://127.0.0.1:${port}`;
  try {
    const unauth = await fetch(base + '/health');
    assert.equal(unauth.status, 401);
    const health = await fetch(base + '/health', { headers: { [AUTH_HEADER]: 'test-token-123' } });
    assert.equal(health.status, 200);
    assert.equal((await health.json()).loopback, true);
    const post = await fetch(base + '/commands', {
      method: 'POST',
      headers: { [AUTH_HEADER]: 'test-token-123', 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: 'stage4.selfcheck', requestId: 'r-1' }),
    });
    assert.equal(post.status, 201);
    const poll = await fetch(base + '/commands?cursor=0', { headers: { [AUTH_HEADER]: 'test-token-123' } });
    const data = await poll.json();
    assert.equal(data.items.length, 1);
    assert.equal(data.items[0].command, 'stage4.selfcheck');
    const state = await fetch(base + '/state', { headers: { [AUTH_HEADER]: 'test-token-123' } });
    assert.equal((await state.json()).commands.size, 1);
    assert.equal(MAX_QUEUE, 256);
  } finally {
    await cli.stop();
  }
});
