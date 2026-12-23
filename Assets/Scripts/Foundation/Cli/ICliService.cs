using System;
using System.Collections;

namespace Framework.Runtime.Foundation
{
    public enum CliConnectionState
    {
        Disabled,
        Connecting,
        Connected,
        AuthFailed,
        Error
    }

    [Serializable]
    public sealed class CliCommandRequest
    {
        // 公开参数
        public string Command;
        public string PayloadJson;
        public string RequestId;
    }

    [Serializable]
    public sealed class CliCommandResult
    {
        // 公开参数
        public string RequestId;
        public bool Ok;
        public string PayloadJson;
        public string ErrorCode;
    }

    [Serializable]
    public sealed class CliEvent
    {
        // 公开参数
        public string EventName;
        public string PayloadJson;
    }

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

    public delegate IEnumerator CliCommandHandler(CliCommandRequest request, Action<CliCommandResult> complete);

    public interface ICliTransport
    {
        IEnumerator ConnectAsync(Action<bool, string> complete);
        IEnumerator PollOnce(Action<CliEvent> onEvent);
        IEnumerator SendEventAsync(string eventName, string payloadJson, Action<CliEventSendResult> complete);
        void Disconnect();
    }

    public interface ICliService : IFoundationService
    {
        bool IsEnabled { get; }
        CliConnectionState State { get; }
        void ApplyConfig(DataResult<WebConfig> config);
        void RegisterCommandHandler(string command, CliCommandHandler handler);
        void RegisterEventHandler(string eventName, Action<CliEvent> handler);
        CoroutineOperation<CliEventSendResult> SendEventAsync(string eventName, string payloadJson);
        event Action<CliStateChangedEventArgs> StateChanged;
    }
}
