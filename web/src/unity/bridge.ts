// 阶段 4 JS↔Unity 桥封装：名称常量与 Assets/Scripts/Foundation/Bridge/IBridgeService.cs 的
// FrameworkBridgeProtocol、Assets/Plugins/WebGL/FrameworkBridge.jslib 同批对齐（拟定名，联调定稿）。
// 不携带业务消息词表；业务消息由使用方阶段注册。
import type { UnityInstanceLike } from './loader.js';

export const BRIDGE_PROTOCOL = {
  exportName: 'FrameworkBridgeEmit',
  windowKey: 'FrameworkBridge',
  windowCallback: 'onMessage',
  unityObjectName: 'FrameworkBridge',
  unityMethodName: 'OnBridgeMessage',
} as const;

export interface BridgeEnvelope {
  Type: string;
  PayloadJson: string;
  RequestId: string;
}

export type BridgeHandler = (message: BridgeEnvelope) => string | void;

declare global {
  interface Window {
    FrameworkBridge?: {
      onMessage: (jsonString: string) => void;
    };
  }
}

export function parseBridgeEnvelope(jsonString: string): BridgeEnvelope | null {
  try {
    const parsed: unknown = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.Type !== 'string' || record.Type.length === 0) return null;
    return {
      Type: record.Type,
      PayloadJson: typeof record.PayloadJson === 'string' ? record.PayloadJson : '',
      RequestId: typeof record.RequestId === 'string' ? record.RequestId : '',
    };
  } catch {
    return null;
  }
}

/** 安装 Unity→JS 下行回调 window.FrameworkBridge.onMessage（与 .jslib 导出函数对应）。 */
export function installWindowBridge(
  onMessage: (jsonString: string) => void,
): () => void {
  const previous = window[BRIDGE_PROTOCOL.windowKey];
  window[BRIDGE_PROTOCOL.windowKey] = {
    [BRIDGE_PROTOCOL.windowCallback]: onMessage,
  };
  return () => {
    if (previous) {
      window[BRIDGE_PROTOCOL.windowKey] = previous;
    } else {
      delete window[BRIDGE_PROTOCOL.windowKey];
    }
  };
}

/** JS→Unity 上行：SendMessage('FrameworkBridge','OnBridgeMessage', json)。 */
export function sendToUnity(
  instance: UnityInstanceLike,
  type: string,
  payloadJson = '',
  requestId = '',
): BridgeEnvelope {
  const envelope: BridgeEnvelope = { Type: type, PayloadJson: payloadJson, RequestId: requestId };
  instance.SendMessage(
    BRIDGE_PROTOCOL.unityObjectName,
    BRIDGE_PROTOCOL.unityMethodName,
    JSON.stringify(envelope),
  );
  return envelope;
}

/** 未注册消息类型返回明确错误响应，不静默丢弃带 RequestId 的请求。 */
export function dispatchUnityMessage(
  message: BridgeEnvelope,
  handlers: Record<string, BridgeHandler>,
): { handled: boolean; response: BridgeEnvelope } {
  const handler = handlers[message.Type];
  if (handler) {
    const payload = handler(message);
    return {
      handled: true,
      response: {
        Type: message.Type,
        PayloadJson: typeof payload === 'string' ? payload : message.PayloadJson,
        RequestId: message.RequestId,
      },
    };
  }
  return {
    handled: false,
    response: {
      Type: message.Type,
      PayloadJson: JSON.stringify({ error: 'unknown-bridge-message', type: message.Type }),
      RequestId: message.RequestId,
    },
  };
}
