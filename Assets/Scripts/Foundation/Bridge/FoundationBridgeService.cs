using System;
using System.Collections;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public sealed class MemoryBridgeTransport : IBridgeTransport
    {
        // 公开参数
        public IReadOnlyList<string> Outbound
        {
            get { return _outbound; }
        }

        // 私有参数
        private readonly List<string> _outbound = new List<string>();
        private readonly Queue<string> _inbound = new Queue<string>();

        // 公开方法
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

    public sealed class WebGlBridgeTransport : IBridgeTransport
    {
#if UNITY_WEBGL && !UNITY_EDITOR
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

    public sealed class FoundationBridgeService : MonoBehaviour, IBridgeService
    {
        // 序列化参数
        [SerializeField] private bool renameHostToBridgeObject = true;

        // 公开参数
        public string ServiceName
        {
            get { return "Bridge"; }
        }

        // 私有参数
        private readonly Dictionary<string, Func<BridgeMessage, BridgeResponse>> _handlers =
            new Dictionary<string, Func<BridgeMessage, BridgeResponse>>();
        private readonly Dictionary<string, PendingRequest> _pending =
            new Dictionary<string, PendingRequest>();
        private IBridgeTransport _transport;
        private IFoundationLogger _logger;
        private int _nextRequestId = 1;
        private bool _initialized;

        // 事件
        public event Action<BridgeMessage> MessageReceivedFromJs;

        // 生命周期
        private void OnDestroy()
        {
            Shutdown();
        }

        // 公开方法
        public void SetDependencies(IBridgeTransport transport, IFoundationLogger logger)
        {
            if (_initialized)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            _transport = transport;
            _logger = logger;
        }

        public void Initialize()
        {
            if (_initialized)
            {
                return;
            }

            if (_transport == null)
            {
                _transport = new WebGlBridgeTransport();
            }

            if (_logger == null)
            {
                _logger = new UnityFoundationLogger();
            }

            if (renameHostToBridgeObject)
            {
                gameObject.name = FrameworkBridgeProtocol.UnityObjectName;
            }

            _initialized = true;
        }

        public void Shutdown()
        {
            _handlers.Clear();
            _pending.Clear();
            if (MessageReceivedFromJs != null)
            {
                foreach (var handler in MessageReceivedFromJs.GetInvocationList())
                {
                    MessageReceivedFromJs -= (Action<BridgeMessage>)handler;
                }
            }

            _initialized = false;
        }

        public void RegisterHandler(string messageType, Func<BridgeMessage, BridgeResponse> handler)
        {
            if (string.IsNullOrEmpty(messageType) || handler == null)
            {
                throw new ArgumentException("messageType and handler must be valid");
            }

            if (_handlers.ContainsKey(messageType))
            {
                _logger.Error("Bridge", "duplicate handler: " + messageType);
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
            if (!_initialized || string.IsNullOrEmpty(messageType))
            {
                return CoroutineOperation<BridgeResponse>.Completed(new BridgeResponse(
                    string.Empty, new FoundationError(FoundationErrors.InvalidArgument, "invalid bridge message")));
            }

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

            // 工具方法
            IEnumerator SendRoutine()
            {
                _transport.Emit(json);
                var steps = 0;
                while (pending.Response == null && steps++ < 100000)
                {
                    yield return null;
                }

                _pending.Remove(requestId);
                result = pending.Response ?? new BridgeResponse(messageType, payloadJson, requestId);
            }
        }

        public void OnBridgeMessage(string jsonString)
        {
            if (string.IsNullOrEmpty(jsonString))
            {
                _logger.Error("Bridge", "empty inbound message");
                return;
            }

            BridgeMessage message;
            try
            {
                message = JsonUtility.FromJson<BridgeMessage>(jsonString);
            }
            catch (Exception ex)
            {
                _logger.Error("Bridge", "invalid inbound json: " + ex.Message);
                return;
            }

            if (message == null || string.IsNullOrEmpty(message.Type))
            {
                _logger.Error("Bridge", "inbound message has no type");
                return;
            }

            DispatchInbound(message);
        }

        public void PumpInbound()
        {
            string json;
            while (_transport.TryTakeInbound(out json))
            {
                OnBridgeMessage(json);
            }
        }

        // 工具方法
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
                    _logger.Warn("Bridge", "unknown message type: " + message.Type);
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
                _logger.Error("Bridge", "handler failed: " + response.Errors[0]);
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
