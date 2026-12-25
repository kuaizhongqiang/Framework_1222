// CLI 线协议实现默认适配层（非已拍板契约，待 #101 拍板后整体替换本文件）。
// 设计依据：docs/design/04-web-baseline.md §4.1、§6.2 U-2；01-foundation.md §3.4.7。
// 纪律：端口与鉴权凭据必须由宿主通过环境变量注入，没有默认值；仅绑定 loopback。
export const AUTH_HEADER = 'x-framework-cli-token';
export const DEFAULT_HOST = '127.0.0.1';
export const MAX_QUEUE = 256;
export const ROUTES = {
  health: '/health',
  commands: '/commands',
  results: '/results',
  events: '/events',
  state: '/state',
};

/** 从环境变量读取启动参数；缺端口或令牌时抛错，杜绝写死参考项目默认值。 */
export function readLaunchOptions(env = process.env) {
  const host = env.FRAMEWORK_CLI_HOST || DEFAULT_HOST;
  if (host !== '127.0.0.1' && host !== '::1' && host !== 'localhost') {
    throw new Error('CLI 仅允许绑定 loopback（127.0.0.1 / ::1 / localhost）');
  }
  const rawPort = env.FRAMEWORK_CLI_PORT;
  const port = Number(rawPort);
  if (!rawPort || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('必须由 FRAMEWORK_CLI_PORT 注入合法端口（无默认端口）');
  }
  const token = env.FRAMEWORK_CLI_TOKEN;
  if (!token || token.length < 8) {
    throw new Error('必须由 FRAMEWORK_CLI_TOKEN 注入鉴权令牌（无默认口令）');
  }
  return { host, port, token };
}

/** 常量时间比较鉴权头，避免时序侧信道。 */
export function checkAuth(headers, expectedToken) {
  const provided = headers[AUTH_HEADER];
  if (typeof provided !== 'string' || provided.length !== expectedToken.length) return false;
  let mismatch = 0;
  for (let i = 0; i < provided.length; i += 1) {
    mismatch |= provided.charCodeAt(i) ^ expectedToken.charCodeAt(i);
  }
  return mismatch === 0;
}
