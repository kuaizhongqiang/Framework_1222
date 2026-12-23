// CLI 服务公共模型与契约：连接状态、命令/结果/事件模型、传输扩展点与 ICliService。
// 实现见 FoundationCliService.cs。
using System;
using System.Collections;

namespace Framework.Runtime.Foundation
{
    /// <summary>CLI 连接状态。</summary>
    public enum CliConnectionState
    {
        /// <summary>未启用（默认状态）。</summary>
        Disabled,
        /// <summary>正在连接。</summary>
        Connecting,
        /// <summary>已连接，可收发事件。</summary>
        Connected,
        /// <summary>鉴权失败（预留给传输实现）。</summary>
        AuthFailed,
        /// <summary>连接出错或缺少传输实现。</summary>
        Error
    }

    /// <summary>CLI 命令请求：命令名、负载 JSON 与请求编号。</summary>
    [Serializable]
    public sealed class CliCommandRequest
    {
        // 公开参数
        public string Command;
        public string PayloadJson;
        public string RequestId;
    }

    /// <summary>CLI 命令执行结果。</summary>
    [Serializable]
    public sealed class CliCommandResult
    {
        // 公开参数
        public string RequestId;
        public bool Ok;
        public string PayloadJson;
        public string ErrorCode;
    }

    /// <summary>CLI 事件：事件名与负载 JSON。</summary>
    [Serializable]
    public sealed class CliEvent
    {
        // 公开参数
        public string EventName;
        public string PayloadJson;
    }

    /// <summary>CLI 事件发送结果：以基类的 Ok/Errors 表达是否成功。</summary>
    public sealed class CliEventSendResult : FoundationResult
    {
        public CliEventSendResult()
            : base(true)
        {
        }

        public CliEventSendResult(params FoundationError[] errors)
            : base(false, errors)
        {
        }
    }

    /// <summary>CLI 连接状态变化事件参数。</summary>
    public sealed class CliStateChangedEventArgs : EventArgs
    {
        // 公开参数
        public CliConnectionState Previous { get; }
        public CliConnectionState Current { get; }

        public CliStateChangedEventArgs(CliConnectionState previous, CliConnectionState current)
        {
            Previous = previous;
            Current = current;
        }
    }

    /// <summary>CLI 命令处理器：协程执行命令，并通过 complete 回调回传结果。</summary>
    public delegate IEnumerator CliCommandHandler(CliCommandRequest request, Action<CliCommandResult> complete);

    /// <summary>CLI 传输扩展点：连接、轮询入站事件、发送事件与断开。</summary>
    public interface ICliTransport
    {
        /// <summary>建立连接，回调参数为（是否成功，错误信息）。</summary>
        IEnumerator ConnectAsync(Action<bool, string> complete);

        /// <summary>轮询一次入站事件，事件到来时调用 onEvent。</summary>
        IEnumerator PollOnce(Action<CliEvent> onEvent);

        /// <summary>发送一条事件，并通过 complete 回调回传发送结果。</summary>
        IEnumerator SendEventAsync(string eventName, string payloadJson, Action<CliEventSendResult> complete);

        /// <summary>断开连接并释放传输资源。</summary>
        void Disconnect();
    }

    /// <summary>CLI 服务契约：默认禁用，配置启用且存在传输后连接，支持命令处理器与事件收发。</summary>
    public interface ICliService : IFoundationService
    {
        /// <summary>CLI 是否已启用。</summary>
        bool IsEnabled { get; }

        /// <summary>当前连接状态。</summary>
        CliConnectionState State { get; }

        /// <summary>应用 WebConfig：cliEnabled 为 false 或配置无效时保持禁用（fail-safe），否则发起连接。</summary>
        void ApplyConfig(DataResult<WebConfig> config);

        /// <summary>注册命令处理器；同一命令重复注册记录错误并忽略。</summary>
        void RegisterCommandHandler(string command, CliCommandHandler handler);

        /// <summary>注册事件处理器；同一事件多次注册会叠加调用。</summary>
        void RegisterEventHandler(string eventName, Action<CliEvent> handler);

        /// <summary>向 CLI 发送事件；未启用或无传输时返回 ERR_CLI_NOT_ENABLED。</summary>
        CoroutineOperation<CliEventSendResult> SendEventAsync(string eventName, string payloadJson);

        /// <summary>连接状态变化时触发。</summary>
        event Action<CliStateChangedEventArgs> StateChanged;
    }
}
