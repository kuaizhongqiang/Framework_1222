using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public sealed class FoundationCliService : MonoBehaviour, ICliService
    {
        // 序列化参数
        [SerializeField] private bool allowPollingInUpdate = true;

        // 公开参数
        public string ServiceName
        {
            get { return "CLI"; }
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
        private IFoundationLogger _logger;
        private bool _enabled;
        private CliConnectionState _state = CliConnectionState.Disabled;
        private bool _initialized;

        // 事件
        public event Action<CliStateChangedEventArgs> StateChanged;

        // 生命周期
        private void Update()
        {
            if (allowPollingInUpdate && _enabled && _transport != null &&
                _state == CliConnectionState.Connected)
            {
                StartCoroutine(PollRoutine());
            }
        }

        private void OnDestroy()
        {
            Shutdown();
        }

        // 公开方法
        public void SetDependencies(ICliTransport transport, IFoundationLogger logger)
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

            if (_logger == null)
            {
                _logger = new UnityFoundationLogger();
            }

            // Fail-safe: no config injected means CLI stays disabled.
            _enabled = false;
            SetState(CliConnectionState.Disabled);
            _initialized = true;
        }

        public void Shutdown()
        {
            if (_transport != null)
            {
                _transport.Disconnect();
            }

            _commands.Clear();
            _events.Clear();
            _enabled = false;
            SetState(CliConnectionState.Disabled);
            if (StateChanged != null)
            {
                foreach (var handler in StateChanged.GetInvocationList())
                {
                    StateChanged -= (Action<CliStateChangedEventArgs>)handler;
                }
            }

            _initialized = false;
        }

        public void ApplyConfig(DataResult<WebConfig> config)
        {
            if (config == null || !config.Ok || config.Value == null || !config.Value.cliEnabled)
            {
                _enabled = false;
                SetState(CliConnectionState.Disabled);
                _logger.Warn("CLI", "cli disabled by config or fail-safe fallback");
                return;
            }

            _enabled = true;
            if (_transport == null)
            {
                SetState(CliConnectionState.Error);
                _logger.Error("CLI", "cli protocol and transport are not decided; no connection will be opened");
                return;
            }

            SetState(CliConnectionState.Connecting);
            StartCoroutine(ConnectRoutine());
        }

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
                _logger.Error("CLI", "connect failed: " + error);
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
                _logger.Error("CLI", "duplicate command handler: " + command);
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

            // 工具方法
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
