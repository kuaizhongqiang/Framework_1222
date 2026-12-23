// JS 桥接服务公共模型与契约：协议常量（与 WebGL jslib 对应）、消息信封、传输抽象与 IBridgeService。
// 实现见 FoundationBridgeService.cs。
using System;

namespace Framework.Runtime.Foundation
{
    /// <summary>
    /// Unity 与网页 JS 之间的桥接协议常量；与 Assets/Plugins/WebGL/FrameworkBridge.jslib 中的导出函数/对象名保持一致。
    /// </summary>
    public static class FrameworkBridgeProtocol
    {
        // 常量
        /// <summary>WebGL 侧导出的全局函数名，用于 Unity 向 JS 发送消息。</summary>
        public const string ExportName = "FrameworkBridgeEmit";
        /// <summary>网页 window 上的桥接对象名。</summary>
        public const string WindowKey = "FrameworkBridge";
        /// <summary>桥接对象上接收 Unity 消息的回调方法名。</summary>
        public const string WindowCallback = "onMessage";
        /// <summary>承载桥接服务的 Unity 物体名，供 JS 查找并调用。</summary>
        public const string UnityObjectName = "FrameworkBridge";
        /// <summary>Unity 侧接收 JS 消息的方法名（SendMessage 目标）。</summary>
        public const string UnityMethodName = "OnBridgeMessage";
    }

    /// <summary>桥接消息信封：消息类型、负载 JSON 与请求编号（用于请求/响应关联）。</summary>
    [Serializable]
    public sealed class BridgeMessage
    {
        // 公开参数
        /// <summary>消息类型（处理器注册键）。</summary>
        public string Type;

        /// <summary>负载 JSON 字符串。</summary>
        public string PayloadJson;

        /// <summary>请求编号，响应消息会回带同一编号。</summary>
        public string RequestId;
    }

    /// <summary>桥接调用结果：成功时携带响应的类型/负载/请求编号，失败时由基类携带错误列表。</summary>
    public sealed class BridgeResponse : FoundationResult
    {
        // 公开参数
        /// <summary>响应消息类型。</summary>
        public string Type { get; }

        /// <summary>响应负载 JSON。</summary>
        public string PayloadJson { get; }

        /// <summary>对应的请求编号。</summary>
        public string RequestId { get; }

        /// <summary>构造成功响应。</summary>
        public BridgeResponse(string type, string payloadJson, string requestId)
            : base(true)
        {
            Type = type;
            PayloadJson = payloadJson;
            RequestId = requestId;
        }

        /// <summary>构造失败响应。</summary>
        public BridgeResponse(string requestId, params FoundationError[] errors)
            : base(false, errors)
        {
            RequestId = requestId;
        }
    }

    /// <summary>桥接传输抽象：发送 UTF-8 JSON、取回入站消息（WebGL 用原生调用，测试用内存队列）。</summary>
    public interface IBridgeTransport
    {
        /// <summary>把 UTF-8 JSON 文本发送到 JS 侧。</summary>
        void Emit(string utf8Json);

        /// <summary>尝试取出一条 JS 发来的入站 JSON；队列为空返回 false。</summary>
        bool TryTakeInbound(out string utf8Json);
    }

    /// <summary>桥接服务契约：按消息类型注册处理器、向 JS 发起请求并接收 JS 入站消息。</summary>
    public interface IBridgeService : IFoundationService
    {
        /// <summary>注册消息类型处理器；同一类型重复注册会记录错误并忽略。</summary>
        void RegisterHandler(string messageType, Func<BridgeMessage, BridgeResponse> handler);

        /// <summary>注销消息类型处理器。</summary>
        void UnregisterHandler(string messageType);

        /// <summary>向 JS 发送请求并等待带同一请求编号的响应；超时/取消以结果错误承载。</summary>
        CoroutineOperation<BridgeResponse> SendToJsAsync(string messageType, string payloadJson);

        /// <summary>成功分发一条来自 JS 的入站消息后触发。</summary>
        event Action<BridgeMessage> MessageReceivedFromJs;
    }
}
