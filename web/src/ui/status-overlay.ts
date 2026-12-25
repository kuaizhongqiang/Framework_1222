// 阶段 4 壳层状态显示：WebGL 载入/错误分类、配置状态与 CLI 状态。
// 样式仅引用 web/src/styles/ 令牌；不实现业务页面（与阶段 3 web/src/ui/ 并存，互不覆盖）。
import { CLI_STATE_LABELS, type CliState } from '../cli/status.js';

export type WebglStatus = 'idle' | 'loading' | 'ready' | 'absent' | 'timeout' | 'error';

export interface StatusSnapshot {
  webgl: WebglStatus;
  progress: number;
  webglDetail: string | null;
  configOk: boolean;
  configDetail: string | null;
  cli: CliState;
  cliDetail: string | null;
}

const WEBGL_LABELS: Record<WebglStatus, string> = {
  idle: '等待加载 WebGL',
  loading: '正在加载 WebGL',
  ready: 'WebGL 已就绪',
  absent: 'WebGL 产物未就位',
  timeout: 'WebGL 加载超时',
  error: 'WebGL 加载失败',
};

export function createStatusOverlay(root: HTMLElement): {
  update(patch: Partial<StatusSnapshot>): void;
  getSnapshot(): StatusSnapshot;
  destroy(): void;
} {
  const state: StatusSnapshot = {
    webgl: 'idle',
    progress: 0,
    webglDetail: null,
    configOk: true,
    configDetail: null,
    cli: 'Disabled',
    cliDetail: null,
  };
  const panel = document.createElement('div');
  panel.className = 'status-overlay';
  panel.dataset.webgl = state.webgl;
  panel.dataset.cli = state.cli;

  const webglLine = document.createElement('div');
  webglLine.className = 'status-overlay__line status-overlay__webgl';
  const configLine = document.createElement('div');
  configLine.className = 'status-overlay__line status-overlay__config';
  configLine.hidden = true;
  const cliLine = document.createElement('div');
  cliLine.className = 'status-overlay__line status-overlay__cli';
  const bar = document.createElement('div');
  bar.className = 'status-overlay__progress';
  const fill = document.createElement('span');
  bar.appendChild(fill);
  panel.append(webglLine, bar, configLine, cliLine);
  root.appendChild(panel);

  const render = () => {
    const percent = Math.round(Math.min(1, Math.max(0, state.progress)) * 100);
    const parts = [WEBGL_LABELS[state.webgl]];
    if (state.webgl === 'loading') parts.push(`${percent}%`);
    if (state.webglDetail) parts.push(state.webglDetail);
    webglLine.textContent = parts.join(' · ');
    bar.hidden = state.webgl !== 'loading';
    fill.style.width = `${percent}%`;
    configLine.hidden = state.configOk;
    configLine.textContent = state.configDetail ?? '配置读取失败，CLI 按关闭处理';
    const cliParts = [CLI_STATE_LABELS[state.cli]];
    if (state.cliDetail) cliParts.push(state.cliDetail);
    cliLine.textContent = cliParts.join(' · ');
    panel.dataset.webgl = state.webgl;
    panel.dataset.cli = state.cli;
    panel.hidden = state.webgl === 'ready' && state.configOk && state.cli === 'Disabled';
  };
  render();

  return {
    update(patch) {
      Object.assign(state, patch);
      render();
    },
    getSnapshot() {
      return { ...state };
    },
    destroy() {
      panel.remove();
    },
  };
}
