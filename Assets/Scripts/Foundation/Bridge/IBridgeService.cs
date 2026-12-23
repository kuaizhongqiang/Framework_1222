using System;

namespace Framework.Runtime.Foundation
{
    public static class FrameworkBridgeProtocol
    {
        // 常量
        public const string ExportName = "FrameworkBridgeEmit";
        public const string WindowKey = "FrameworkBridge";
        public const string WindowCallback = "onMessage";
        public const string UnityObjectName = "FrameworkBridge";
        public const string UnityMethodName = "OnBridgeMessage";
    }

    [Serializable]
    public sealed class BridgeMessage
    {
        // 公开参数
        public string Type;
        public string PayloadJson;
        public string RequestId;
    }

    public sealed class BridgeResponse : FoundationResult
    {
        // 公开参数
        public string Type { get; }
        public string PayloadJson { get; }
        public string RequestId { get; }

        public BridgeResponse(string type, string payloadJson, string requestId)
            : base(true)
        {
            Type = type;
            PayloadJson = payloadJson;
            RequestId = requestId;
        }

        public BridgeResponse(string requestId, params FoundationError[] errors)
            : base(false, errors)
        {
            RequestId = requestId;
        }
    }

    public interface IBridgeTransport
    {
        void Emit(string utf8Json);
        bool TryTakeInbound(out string utf8Json);
    }

    public interface IBridgeService : IFoundationService
    {
        void RegisterHandler(string messageType, Func<BridgeMessage, BridgeResponse> handler);
        void UnregisterHandler(string messageType);
        CoroutineOperation<BridgeResponse> SendToJsAsync(string messageType, string payloadJson);
        event Action<BridgeMessage> MessageReceivedFromJs;
    }
}
