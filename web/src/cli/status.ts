// 阶段 4 CLI 状态模型（唯一冻结集合，docs/design/04-web-baseline.md §3.3.2）。
// 5 个同名状态与阶段 1 ICliService.CliConnectionState 一一对应；HostUnavailable/Stopped 为宿主层扩展。
export const CLI_STATES = [
  'Disabled',
  'HostUnavailable',
  'Connecting',
  'Connected',
  'AuthFailed',
  'Error',
  'Stopped',
] as const;

export type CliState = (typeof CLI_STATES)[number];

export const CLI_STATE_LABELS: Record<CliState, string> = {
  Disabled: 'CLI 已关闭',
  HostUnavailable: '当前宿主无法启动本地 CLI',
  Connecting: 'CLI 连接中',
  Connected: 'CLI 已连接',
  AuthFailed: 'CLI 鉴权失败',
  Error: 'CLI 异常',
  Stopped: 'CLI 已停止',
};

/** 阶段 1 Unity 侧 CliConnectionState 的 5 个同名值，其余宿主层状态不映射。 */
export const UNITY_CLI_STATES = ['Disabled', 'Connecting', 'Connected', 'AuthFailed', 'Error'] as const;
export type UnityCliState = (typeof UNITY_CLI_STATES)[number];

export function isCliState(value: unknown): value is CliState {
  return typeof value === 'string' && (CLI_STATES as readonly string[]).includes(value);
}

export function mapUnityCliState(value: unknown): CliState | null {
  return isCliState(value) && (UNITY_CLI_STATES as readonly string[]).includes(value)
    ? (value as CliState)
    : null;
}

/** Electron preload 注入的最小宿主能力面；纯浏览器下不存在该对象。 */
export interface HostCliBridge {
  onCommand(cb: (command: unknown) => void): () => void;
  postResult(id: string, result: unknown): void;
  postEvent(type: string, payload: unknown): void;
  onState?(cb: (state: CliState) => void): () => void;
}

declare global {
  interface Window {
    frameworkHostCli?: HostCliBridge;
  }
}

export interface CliStatusOptions {
  cliEnabled: boolean;
  onState: (state: CliState, detail?: string) => void;
  host?: HostCliBridge | null;
}

export function detectHostCli(): HostCliBridge | null {
  const candidate = typeof window !== 'undefined' ? window.frameworkHostCli : undefined;
  if (!candidate || typeof candidate.onCommand !== 'function' || typeof candidate.postResult !== 'function') {
    return null;
  }
  return candidate;
}

/** 配置关闭或读取失败一律 Disabled；纯浏览器且开关为 true 固定 HostUnavailable，不拉进程。 */
export function createCliStatusController(options: CliStatusOptions): {
  state: CliState;
  host: HostCliBridge | null;
  setState(next: CliState, detail?: string): void;
  applyUnityState(value: unknown): void;
} {
  let current: CliState = 'Disabled';
  const host = options.host === undefined ? detectHostCli() : options.host;
  const setState = (next: CliState, detail?: string) => {
    if (!isCliState(next) || next === current) return;
    current = next;
    options.onState(current, detail);
  };
  if (!options.cliEnabled) {
    current = 'Disabled';
    options.onState(current);
  } else if (!host) {
    current = 'HostUnavailable';
    options.onState(current);
  } else {
    current = 'Connecting';
    options.onState(current);
    host.onState?.((state) => setState(state));
  }
  return {
    get state() {
      return current;
    },
    host,
    setState,
    applyUnityState(value: unknown) {
      const mapped = mapUnityCliState(value);
      if (mapped) setState(mapped);
    },
  };
}
