// JS 桥接服务实现：MemoryBridgeTransport（内存传输，供测试）、WebGlBridgeTransport（WebGL 原生导出）、
// FoundationBridgeService（处理器注册、请求/响应等待、入站消息分发与轮询）。
using System;
using System.Collections;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    /// <summary>内存桥接传输：出站消息记录到列表，入站消息通过队列模拟，用于不依赖 WebGL 的测试。</summary>
    public sealed class MemoryBridgeTransport : IBridgeTransport
    {
        // 公开参数
        /// <summary>已由 <see cref="Emit"/> 发出的全部消息。</summary>
        public IReadOnlyList<string> Outbound
        {
            get { return _outbound; }
        }

        // 私有参数
        private readonly List<string> _outbound = new List<string>();
        private readonly Queue<string> _inbound = new Queue<string>();

        // 公开方法
        /// <summary>模拟 JS 向 Unity 发送一条消息，加入入站队列。</summary>
        public void EnqueueFromJs(string json)
        {
            _inbound.Enqueue(json);
        }

        public void Emit(string utf8Json)
        {
            _outbound.Add(utf8Json);
        }

        public bool TryTakeInbound(out string utf8Json)
        {
            if (_inbound.Count == 0)
            {
                utf8Json = null;
                return false;
            }

            utf8Json = _inbound.Dequeue();
            return true;
        }
    }

    /// <summary>
    /// WebGL 桥接传输：在 WebGL 构建中调用 jslib 导出的 FrameworkBridgeEmit；
    /// 非 WebGL 平台仅记录告警且无入站通道（入站由 JS 通过 SendMessage 调用 OnBridgeMessage 进入）。
    /// </summary>
    public sealed class WebGlBridgeTransport : IBridgeTransport
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        // 与 FrameworkBridge.jslib 的导出函数签名对应。
        [DllImport("__Internal")]
        private static extern void FrameworkBridgeEmit(string utf8Json);
#endif

        // 公开方法
        public void Emit(string utf8Json)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            FrameworkBridgeEmit(utf8Json);
#else
            Debug.LogWarning("[Bridge] WebGL transport is unavailable outside WebGL builds");
#endif
        }

        public bool TryTakeInbound(out string utf8Json)
        {
            utf8Json = null;
            return false;
        }
    }

    /// <summary>
    /// 桥接服务：维护消息类型处理器表和等待响应的请求表。
    /// JS 入站消息经 OnBridgeMessage（或 PumpInbound 拉取传输队列）进入：
    /// 若带 RequestId 且匹配等待中的请求，先回填该请求的响应，再交给对应类型处理器并广播事件。
    /// </summary>
    public sealed class FoundationBridgeService : FoundationServiceBase<IBridgeService>, IBridgeService
    {
        // 序列化参数
        [SerializeField] private bool renameHostToBridgeObject = true;

        // 公开参数
        /// <summary>初始化顺序 30，位于 CLI 服务之后、相机/输入服务之前。</summary>
        public override int InitializationOrder
        {
            get { return 30; }
        }

        // 私有参数
        private readonly Dictionary<string, Func<BridgeMessage, BridgeResponse>> _handlers =
            new Dictionary<string, Func<BridgeMessage, BridgeResponse>>();
        private readonly Dictionary<string, PendingRequest> _pending =
            new Dictionary<string, PendingRequest>();
        private IBridgeTransport _transport;
        private int _nextRequestId = 1;

        // 事件
        public event Action<BridgeMessage> MessageReceivedFromJs;

        // 公开方法
        /// <summary>注入传输实现与日志；必须在 Initialize 之前（Created 状态）调用。</summary>
        public void SetDependencies(IBridgeTransport transport, IFoundationLogger logger)
        {
            if (LifecycleState != FoundationServiceState.Created)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            _transport = transport;
            SetLogger(logger);
        }

        /// <summary>初始化：无传输时使用 WebGlBridgeTransport；按配置把宿主物体改名为协议约定名。</summary>
        protected override void OnInitialize()
        {
            if (_transport == null)
            {
                _transport = new WebGlBridgeTransport();
            }

            if (renameHostToBridgeObject)
            {
                gameObject.name = FrameworkBridgeProtocol.UnityObjectName;
            }
        }

        /// <summary>关闭：清空处理器与等待表，释放传输引用与事件订阅。</summary>
        protected override void OnShutdown()
        {
            _handlers.Clear();
            _pending.Clear();
            _transport = null;
            MessageReceivedFromJs = null;
        }

        public void RegisterHandler(string messageType, Func<BridgeMessage, BridgeResponse> handler)
        {
            if (string.IsNullOrEmpty(messageType) || handler == null)
            {
                throw new ArgumentException("messageType and handler must be valid");
            }

            if (_handlers.ContainsKey(messageType))
            {
                Logger.Error("Bridge", "duplicate handler: " + messageType);
                return;
            }

            _handlers.Add(messageType, handler);
        }

        public void UnregisterHandler(string messageType)
        {
            if (!string.IsNullOrEmpty(messageType))
            {
                _handlers.Remove(messageType);
            }
        }

        public CoroutineOperation<BridgeResponse> SendToJsAsync(string messageType, string payloadJson)
        {
            if (LifecycleState != FoundationServiceState.Ready || string.IsNullOrEmpty(messageType))
            {
                return CoroutineOperation<BridgeResponse>.Completed(new BridgeResponse(
                    string.Empty, new FoundationError(FoundationErrors.InvalidArgument, "invalid bridge message")));
            }

            // 生成 "br-N" 请求编号并登记等待项，供入站响应按 RequestId 关联。
            var requestId = "br-" + _nextRequestId++;
            var envelope = new BridgeMessage
            {
                Type = messageType,
                PayloadJson = payloadJson ?? string.Empty,
                RequestId = requestId
            };
            var json = JsonUtility.ToJson(envelope);
            var pending = new PendingRequest();
            _pending[requestId] = pending;
            BridgeResponse result = null;
            return new CoroutineOperation<BridgeResponse>(SendRoutine(), () => result,
                () => new BridgeResponse(string.Empty, FoundationResult.CancelledError()),
                () => _pending.Remove(requestId));

            // 工具方法：发送后轮询等待响应（步数上限防止永久挂起），结束时清理等待项。
            IEnumerator SendRoutine()
            {
                _transport.Emit(json);
                var steps = 0;
                while (pending.Response == null && steps++ < 100000)
                {
                    yield return null;
                }

                _pending.Remove(requestId);
                // 超时未收到响应时按原请求生成回显响应（成功结果，负载原样返回）。
                result = pending.Response ?? new BridgeResponse(messageType, payloadJson, requestId);
            }
        }

        /// <summary>
        /// Unity 侧接收 JS 消息的入口（由 JS 调用 FrameworkBridge.OnBridgeMessage 或 PumpInbound 间接调用）。
        /// 非 Ready、空消息、非法 JSON 或无 Type 的消息被记录日志并丢弃。
        /// </summary>
        public void OnBridgeMessage(string jsonString)
        {
            if (LifecycleState != FoundationServiceState.Ready)
            {
                return;
            }

            if (string.IsNullOrEmpty(jsonString))
            {
                Logger.Error("Bridge", "empty inbound message");
                return;
            }

            BridgeMessage message;
            try
            {
                message = JsonUtility.FromJson<BridgeMessage>(jsonString);
            }
            catch (Exception ex)
            {
                Logger.Error("Bridge", "invalid inbound json: " + ex.Message);
                return;
            }

            if (message == null || string.IsNullOrEmpty(message.Type))
            {
                Logger.Error("Bridge", "inbound message has no type");
                return;
            }

            DispatchInbound(message);
        }

        /// <summary>把传输层的入站队列中排队的所有消息依次交给 OnBridgeMessage 处理。</summary>
        public void PumpInbound()
        {
            if (LifecycleState != FoundationServiceState.Ready || _transport == null)
            {
                return;
            }

            string json;
            while (_transport.TryTakeInbound(out json))
            {
                OnBridgeMessage(json);
            }
        }

        // 工具方法
        /// <summary>
        /// 分发入站消息：先匹配等待中的请求并回填响应，再调用该类型的处理器。
        /// 处理器返回成功时把响应回发给 JS（复用入站消息的 Type 与 RequestId）；失败只记录错误。
        /// 最后无论是否有处理器都会触发 MessageReceivedFromJs（带 RequestId 的等待响应不要求有处理器）。
        /// </summary>
        private void DispatchInbound(BridgeMessage message)
        {
            PendingRequest pending = null;
            if (!string.IsNullOrEmpty(message.RequestId) &&
                _pending.TryGetValue(message.RequestId, out pending))
            {
                pending.Response = new BridgeResponse(message.Type, message.PayloadJson, message.RequestId);
            }

            Func<BridgeMessage, BridgeResponse> handler;
            if (!_handlers.TryGetValue(message.Type, out handler))
            {
                if (pending == null)
                {
                    Logger.Warn("Bridge", "unknown message type: " + message.Type);
                }

                return;
            }

            var response = handler(message) ?? new BridgeResponse(message.RequestId,
                new FoundationError(FoundationErrors.BridgeInvalidMessage, "handler returned null"));
            if (response.Ok)
            {
                _transport.Emit(JsonUtility.ToJson(new BridgeMessage
                {
                    Type = message.Type,
                    PayloadJson = response.PayloadJson,
                    RequestId = message.RequestId
                }));
            }
            else
            {
                Logger.Error("Bridge", "handler failed: " + response.Errors[0]);
            }

            var received = MessageReceivedFromJs;
            if (received != null)
            {
                received(message);
            }
        }

        private sealed class PendingRequest
        {
            public BridgeResponse Response;
        }
    }
}
