// CLI 服务实现：默认禁用（fail-safe），仅在 WebConfig 启用且注入传输后连接；
// 可在 Update 中周期轮询传输入站事件并分发给事件处理器。
using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    /// <summary>
    /// CLI 服务。初始化后保持 Disabled，直到 <see cref="ApplyConfig"/> 收到可用的启用配置；
    /// 启用后若没有注入传输实现则进入 Error 并记录日志。
    /// allowPollingInUpdate 为 true 时，每个 Update 在 Ready/已启用/已连接条件下启动一次 PollRoutine。
    /// </summary>
    public sealed class FoundationCliService : FoundationServiceBase<ICliService>, ICliService
    {
        // 序列化参数
        [SerializeField] private bool allowPollingInUpdate = true;

        // 公开参数
        /// <summary>初始化顺序 20，位于数据服务之后、桥接服务之前。</summary>
        public override int InitializationOrder
        {
            get { return 20; }
        }

        public bool IsEnabled
        {
            get { return _enabled; }
        }

        public CliConnectionState State
        {
            get { return _state; }
        }

        // 私有参数
        private readonly Dictionary<string, CliCommandHandler> _commands =
            new Dictionary<string, CliCommandHandler>();
        private readonly Dictionary<string, Action<CliEvent>> _events =
            new Dictionary<string, Action<CliEvent>>();
        private ICliTransport _transport;
        private bool _enabled;
        private CliConnectionState _state = CliConnectionState.Disabled;

        // 事件
        public event Action<CliStateChangedEventArgs> StateChanged;

        // 生命周期
        /// <summary>每帧轮询一次传输层入站事件（仅在服务就绪、已启用且已连接时）。</summary>
        private void Update()
        {
            if (allowPollingInUpdate && LifecycleState == FoundationServiceState.Ready &&
                _enabled && _transport != null && _state == CliConnectionState.Connected)
            {
                StartServiceCoroutine(PollRoutine());
            }
        }

        // 公开方法
        /// <summary>注入传输实现与日志；必须在 Initialize 之前（Created 状态）调用。</summary>
        public void SetDependencies(ICliTransport transport, IFoundationLogger logger)
        {
            if (LifecycleState != FoundationServiceState.Created)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            _transport = transport;
            SetLogger(logger);
        }

        /// <summary>初始化：保持禁用，确保未收到有效配置前 CLI 不会连接。</summary>
        protected override void OnInitialize()
        {
            // Fail-safe: no config injected means CLI stays disabled.
            _enabled = false;
            SetState(CliConnectionState.Disabled);
        }

        /// <summary>关闭：断开传输、清空命令与事件表、禁用并通过事件通知状态回到 Disabled。</summary>
        protected override void OnShutdown()
        {
            if (_transport != null)
            {
                _transport.Disconnect();
            }

            _commands.Clear();
            _events.Clear();
            _enabled = false;
            SetState(CliConnectionState.Disabled);
            StateChanged = null;
        }

        public void ApplyConfig(DataResult<WebConfig> config)
        {
            if (config == null || !config.Ok || config.Value == null || !config.Value.cliEnabled)
            {
                _enabled = false;
                SetState(CliConnectionState.Disabled);
                Logger.Warn("CLI", "cli disabled by config or fail-safe fallback");
                return;
            }

            _enabled = true;
            if (_transport == null)
            {
                // 协议与传输尚未确定：不打开连接，状态置 Error 并说明原因。
                SetState(CliConnectionState.Error);
                Logger.Error("CLI", "cli protocol and transport are not decided; no connection will be opened");
                return;
            }

            SetState(CliConnectionState.Connecting);
            StartServiceCoroutine(ConnectRoutine());
        }

        /// <summary>连接协程：调用传输层连接并按结果切换 Connected/Error；失败时记录错误信息。</summary>
        public IEnumerator ConnectRoutine()
        {
            var ok = false;
            var error = string.Empty;
            yield return _transport.ConnectAsync((success, err) =>
            {
                ok = success;
                error = err;
            });

            SetState(ok ? CliConnectionState.Connected : CliConnectionState.Error);
            if (!ok)
            {
                Logger.Error("CLI", "connect failed: " + error);
            }
        }

        public void RegisterCommandHandler(string command, CliCommandHandler handler)
        {
            if (string.IsNullOrEmpty(command) || handler == null)
            {
                throw new ArgumentException("command and handler must be valid");
            }

            if (_commands.ContainsKey(command))
            {
                Logger.Error("CLI", "duplicate command handler: " + command);
                return;
            }

            _commands.Add(command, handler);
        }

        public void RegisterEventHandler(string eventName, Action<CliEvent> handler)
        {
            if (string.IsNullOrEmpty(eventName) || handler == null)
            {
                throw new ArgumentException("eventName and handler must be valid");
            }

            Action<CliEvent> existing;
            if (_events.TryGetValue(eventName, out existing))
            {
                _events[eventName] = existing + handler;
            }
            else
            {
                _events[eventName] = handler;
            }
        }

        public CoroutineOperation<CliEventSendResult> SendEventAsync(string eventName, string payloadJson)
        {
            if (!_enabled || _transport == null)
            {
                return CoroutineOperation<CliEventSendResult>.Completed(new CliEventSendResult(
                    new FoundationError(FoundationErrors.CliNotEnabled, "cli is disabled")));
            }

            CliEventSendResult result = null;
            return new CoroutineOperation<CliEventSendResult>(SendRoutine(), () => result,
                () => new CliEventSendResult(FoundationResult.CancelledError()));

            // 工具方法：等待传输层发送完成；若传输未回调结果则按成功兜底。
            IEnumerator SendRoutine()
            {
                yield return _transport.SendEventAsync(eventName, payloadJson, r => result = r);
                if (result == null)
                {
                    result = new CliEventSendResult();
                }
            }
        }

        // 私有方法
        private IEnumerator PollRoutine()
        {
            yield return _transport.PollOnce(DispatchEvent);
        }

        // 工具方法
        /// <summary>按事件名查找已注册的处理委托并调用；未注册的事件静默忽略。</summary>
        private void DispatchEvent(CliEvent evt)
        {
            if (evt == null || string.IsNullOrEmpty(evt.EventName))
            {
                return;
            }

            Action<CliEvent> handler;
            if (_events.TryGetValue(evt.EventName, out handler))
            {
                handler(evt);
            }
        }

        /// <summary>更新连接状态；仅状态实际变化时触发 StateChanged。</summary>
        private void SetState(CliConnectionState next)
        {
            var previous = _state;
            if (previous == next)
            {
                return;
            }

            _state = next;
            var handler = StateChanged;
            if (handler != null)
            {
                handler(new CliStateChangedEventArgs(previous, next));
            }
        }
    }
}
