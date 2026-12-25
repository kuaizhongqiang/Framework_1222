// 阶段 4 Web 壳入口：读配置 → 显示状态 → 装配桥/CLI 状态 → 加载 WebGL → 原位装配阶段 3 模块。
// 设计依据：docs/design/04-web-baseline.md §3.3、§3.5、§4.4。
import { loadFrameworkConfig } from './config/index.js';
import { createCliStatusController, type CliState } from './cli/status.js';
import { loadUnityWebGL, UnityLoadError, type UnityHandle } from './unity/loader.js';
import {
  dispatchUnityMessage,
  installWindowBridge,
  parseBridgeEnvelope,
  sendToUnity,
} from './unity/bridge.js';
import { createStatusOverlay } from './ui/status-overlay.js';
import { mountUi } from './ui/index.js';

async function bootstrap(): Promise<void> {
  const statusRoot = document.getElementById('status-overlay');
  const uiRoot = document.getElementById('ui-root');
  if (!statusRoot || !uiRoot) {
    throw new Error('缺少 #status-overlay 或 #ui-root 容器');
  }
  const overlay = createStatusOverlay(statusRoot);
  const configResult = await loadFrameworkConfig();
  overlay.update({
    configOk: configResult.ok,
    configDetail: configResult.message,
  });

  let unityHandle: UnityHandle | null = null;
  const cli = createCliStatusController({
    cliEnabled: configResult.config?.cliEnabled === true,
    onState: (state: CliState, detail?: string) => overlay.update({ cli: state, cliDetail: detail ?? null }),
  });

  const disposeWindowBridge = installWindowBridge((jsonString) => {
    const envelope = parseBridgeEnvelope(jsonString);
    if (!envelope) {
      sendToUnity(
        unityHandle?.instance ?? { SendMessage() {} },
        'Unknown',
        JSON.stringify({ error: 'invalid-bridge-envelope' }),
      );
      return;
    }
    const { response } = dispatchUnityMessage(envelope, {});
    if (unityHandle && !response.PayloadJson.includes('"unknown-bridge-message"')) {
      sendToUnity(unityHandle.instance, response.Type, response.PayloadJson, response.RequestId);
    }
  });

  // 阶段 3 界面模块原位装配；不复制或重写其业务逻辑，数据只走同源 StreamingAssets/。
  const uiController = mountUi(uiRoot, { baseUrl: document.baseURI }) as { destroy(): void };

  cli.host?.onCommand((raw: unknown) => {
    if (!unityHandle) {
      cli.host?.postResult('', { ok: false, error: 'unity-not-ready' });
      return;
    }
    const command = raw as { id?: string; type?: string; payloadJson?: string };
    const id = typeof command?.id === 'string' ? command.id : '';
    const type = typeof command?.type === 'string' ? command.type : '';
    if (!type) {
      cli.host?.postResult(id, { ok: false, error: 'invalid-command' });
      return;
    }
    const envelope = sendToUnity(unityHandle.instance, type, command.payloadJson ?? '', id);
    cli.host?.postResult(envelope.RequestId, { ok: true, forwarded: true });
  });

  const onBeforeUnload = () => {
    void unityHandle?.dispose();
    disposeWindowBridge();
    uiController.destroy();
    overlay.destroy();
  };
  window.addEventListener('beforeunload', onBeforeUnload, { once: true });

  try {
    unityHandle = await loadUnityWebGL({
      key: 'framework',
      onProgress: (progress) => overlay.update({ webgl: 'loading', progress }),
    });
    overlay.update({ webgl: 'ready', progress: 1, webglDetail: null });
  } catch (error) {
    const kind = error instanceof UnityLoadError ? error.kind : 'error';
    overlay.update({
      webgl: kind,
      progress: 0,
      webglDetail: error instanceof Error ? error.message : String(error),
    });
  }
}

void bootstrap();
