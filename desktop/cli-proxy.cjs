// Electron 宿主 CLI 代理：仅 cliEnabled=true 时拉起自有 CLI 子进程、轮询命令、代理结果与事件、退出清理。
// 线协议实现默认见 cli/src/protocol.mjs（待 #101 拍板后替换）；本模块只管理子进程与 IPC，不定义协议。
const { spawn } = require('node:child_process');
const { readLaunchOptions } = require('../cli/src/protocol.mjs');

const MAX_PENDING = 256;

/**
 * @param {object} options
 * @param {boolean} options.cliEnabled 来自同一 framework-config.json 的解析结果
 * @param {string} options.cliEntry cli/src/server.mjs 路径
 * @param {object} [options.env] 注入端口/令牌等启动参数（无默认值）
 * @param {function} [options.spawnFn] 可注入的进程启动器（测试用）
 * @param {function} [options.clientFactory] 可注入的 CLI 客户端工厂（测试用）
 * @param {function} [options.onState] 状态回调（Connecting/Connected/AuthFailed/Error/Stopped）
 * @param {function} [options.sendToRenderer] 向渲染进程发送命令的回调
 */
function createCliProxy(options) {
  let child = null;
  let timer = null;
  let stopped = false;
  let cursor = 0;
  const pending = new Map();
  const spawnFn = options.spawnFn || spawn;
  const clientFactory = options.clientFactory || (async () => {
    const { createCliClient } = await import('../cli/src/client.mjs');
    const launch = readLaunchOptions(options.env || process.env);
    return createCliClient({ baseUrl: `http://${launch.host}:${launch.port}/`, token: launch.token });
  });
  const onState = options.onState || (() => {});
  const sendToRenderer = options.sendToRenderer || (() => {});
  let client = null;

  const cleanup = async (state) => {
    stopped = true;
    if (timer) { clearInterval(timer); timer = null; }
    if (child) {
      const own = child;
      child = null;
      if (own.exitCode === null && !own.killed) own.kill();
    }
    pending.clear();
    onState(state);
  };

  const pollOnce = async () => {
    if (stopped || !client) return;
    try {
      const data = await client.poll('commands', cursor);
      cursor = data.nextCursor ?? cursor;
      for (const item of data.items || []) {
        const id = String(item.requestId ?? item.id ?? '');
        if (pending.size >= MAX_PENDING) break;
        if (id) pending.set(id, item);
        sendToRenderer({ id, type: item.command ?? item.type, payloadJson: item.payloadJson ?? '' });
      }
      if (client) onState('Connected');
    } catch (error) {
      const message = String(error?.message ?? error);
      onState(/401|403|unauthorized/i.test(message) ? 'AuthFailed' : 'Error');
    }
  };

  return {
    get child() { return child; },
    get pendingCount() { return pending.size; },
    async start() {
      if (!options.cliEnabled) {
        onState('Disabled');
        return { started: false };
      }
      onState('Connecting');
      try {
        const launch = readLaunchOptions(options.env || process.env);
        child = spawnFn(process.execPath, [options.cliEntry], {
          env: { ...process.env, ...options.env },
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        });
        child.stdout?.on('data', (chunk) => console.log('[framework-cli]', String(chunk).trim()));
        child.stderr?.on('data', (chunk) => console.error('[framework-cli]', String(chunk).trim()));
        child.once('exit', () => {
          if (!stopped) void cleanup('Error');
        });
        client = await clientFactory();
        // 等待 CLI /health 就绪后启动轮询，不阻塞窗口打开。
        for (let i = 0; i < 20; i += 1) {
          try {
            await client.health();
            break;
          } catch (error) {
            if (/401|403|unauthorized/i.test(String(error?.message ?? error))) {
              onState('AuthFailed');
              return { started: false };
            }
            await new Promise((r) => setTimeout(r, 250));
          }
        }
        await pollOnce();
        timer = setInterval(() => { void pollOnce(); }, options.pollIntervalMs || 500);
        return { started: true, port: launch.port };
      } catch (error) {
        console.error('[framework-cli] 启动失败：', error);
        onState(/401|403|unauthorized/i.test(String(error?.message ?? error)) ? 'AuthFailed' : 'Error');
        return { started: false };
      }
    },
    async postResult(id, result) {
      if (!client || stopped) return false;
      pending.delete(String(id));
      try {
        await client.push('results', { requestId: String(id), ok: result?.ok !== false, payloadJson: JSON.stringify(result ?? {}) });
        return true;
      } catch (error) {
        onState(/401|403|unauthorized/i.test(String(error?.message ?? error)) ? 'AuthFailed' : 'Error');
        return false;
      }
    },
    async postEvent(type, payload) {
      if (!client || stopped) return false;
      try {
        await client.push('events', { eventName: String(type), payloadJson: JSON.stringify(payload ?? {}) });
        return true;
      } catch {
        return false;
      }
    },
    stop() { return cleanup('Stopped'); },
  };
}

module.exports = { createCliProxy, MAX_PENDING };
