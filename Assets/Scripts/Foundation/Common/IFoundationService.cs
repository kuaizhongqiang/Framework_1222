using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public enum FoundationServiceState
    {
        Created,
        Initializing,
        Ready,
        Failed,
        ShuttingDown,
        Disposed
    }

    public interface IFoundationService
    {
        string ServiceName { get; }
        int InitializationOrder { get; }
        FoundationServiceState LifecycleState { get; }
        void Initialize();
        void Shutdown();
    }

    public abstract class FoundationServiceBase<TContract> : MonoBehaviour, IFoundationService
        where TContract : class, IFoundationService
    {
        // 公开参数
        public static Type ContractType
        {
            get { return typeof(TContract); }
        }

        public virtual string ServiceName
        {
            get { return DeriveServiceName(); }
        }

        public virtual int InitializationOrder
        {
            get { return 0; }
        }

        public FoundationServiceState LifecycleState
        {
            get { return _lifecycleState; }
        }

        protected IFoundationLogger Logger
        {
            get { return _logger; }
        }

        // 私有参数
        private readonly List<TrackedCoroutine> _coroutines = new List<TrackedCoroutine>();
        private readonly List<Action> _cleanups = new List<Action>();
        private IFoundationLogger _logger = new UnityFoundationLogger();
        private FoundationServiceState _lifecycleState = FoundationServiceState.Created;

        // 生命周期
        protected virtual void Awake()
        {
            if (FoundationRoot.Current == null || FoundationRoot.Current.gameObject == gameObject)
            {
                FoundationServices.Register(this);
            }

            OnServiceAwake();
        }

        protected virtual void OnEnable()
        {
            OnServiceEnabled();
        }

        protected virtual void OnDisable()
        {
            OnServiceDisabled();
        }

        protected virtual void OnDestroy()
        {
            FoundationServices.Unregister(this);
            try
            {
                Shutdown();
            }
            catch (Exception ex)
            {
                if (_logger != null)
                {
                    _logger.Error(ServiceName, "shutdown failed: " + ex.Message);
                }
            }
        }

        // 公开方法
        public void Initialize()
        {
            if (_lifecycleState == FoundationServiceState.Ready ||
                _lifecycleState == FoundationServiceState.Initializing)
            {
                return;
            }

            if (_lifecycleState == FoundationServiceState.Failed)
            {
                throw new InvalidOperationException("cannot initialize a failed service: " + ServiceName);
            }

            if (_lifecycleState == FoundationServiceState.ShuttingDown ||
                _lifecycleState == FoundationServiceState.Disposed)
            {
                throw new InvalidOperationException("cannot initialize a disposed service: " + ServiceName);
            }

            _lifecycleState = FoundationServiceState.Initializing;
            try
            {
                OnBind();
                OnInitialize();
                _lifecycleState = FoundationServiceState.Ready;
            }
            catch (Exception ex)
            {
                _lifecycleState = FoundationServiceState.Failed;
                if (_logger != null)
                {
                    _logger.Error(ServiceName, "initialize failed: " + ex.Message);
                }

                throw;
            }
        }

        public void Shutdown()
        {
            if (_lifecycleState == FoundationServiceState.Disposed ||
                _lifecycleState == FoundationServiceState.ShuttingDown)
            {
                return;
            }

            _lifecycleState = FoundationServiceState.ShuttingDown;
            try
            {
                StopTrackedCoroutines();
                OnShutdown();
            }
            finally
            {
                RunCleanups();
                _lifecycleState = FoundationServiceState.Disposed;
            }
        }

        // 受保护方法
        protected void SetLogger(IFoundationLogger logger)
        {
            if (logger != null)
            {
                _logger = logger;
            }
        }

        protected void EnsureReady()
        {
            if (_lifecycleState != FoundationServiceState.Ready)
            {
                throw new InvalidOperationException("service is not ready: " + ServiceName);
            }
        }

        protected Coroutine StartServiceCoroutine(IEnumerator routine)
        {
            if (routine == null || !isActiveAndEnabled)
            {
                return null;
            }

            var entry = new TrackedCoroutine();
            entry.Handle = StartCoroutine(TrackRoutine(entry, routine));
            _coroutines.Add(entry);
            return entry.Handle;
        }

        protected void TrackCleanup(Action cleanup)
        {
            if (cleanup != null)
            {
                _cleanups.Add(cleanup);
            }
        }

        protected virtual void OnServiceAwake()
        {
        }

        protected virtual void OnServiceEnabled()
        {
        }

        protected virtual void OnServiceDisabled()
        {
        }

        protected virtual void OnBind()
        {
        }

        protected virtual void OnInitialize()
        {
        }

        protected virtual void OnShutdown()
        {
        }

        // 私有方法
        private IEnumerator TrackRoutine(TrackedCoroutine entry, IEnumerator routine)
        {
            yield return routine;
            _coroutines.Remove(entry);
        }

        private void StopTrackedCoroutines()
        {
            for (var i = _coroutines.Count - 1; i >= 0; i--)
            {
                var coroutine = _coroutines[i].Handle;
                if (coroutine != null)
                {
                    try
                    {
                        StopCoroutine(coroutine);
                    }
                    catch (Exception ex)
                    {
                        if (_logger != null)
                        {
                            _logger.Warn(ServiceName, "stop coroutine failed: " + ex.Message);
                        }
                    }
                }
            }

            _coroutines.Clear();
        }

        private void RunCleanups()
        {
            for (var i = _cleanups.Count - 1; i >= 0; i--)
            {
                try
                {
                    _cleanups[i]();
                }
                catch (Exception ex)
                {
                    if (_logger != null)
                    {
                        _logger.Warn(ServiceName, "cleanup failed: " + ex.Message);
                    }
                }
            }

            _cleanups.Clear();
        }

        // 工具方法
        private static string DeriveServiceName()
        {
            var name = ContractType.Name;
            if (name.Length > 1 && name[0] == 'I' && char.IsUpper(name[1]))
            {
                name = name.Substring(1);
            }

            return name.EndsWith("Service", StringComparison.Ordinal)
                ? name.Substring(0, name.Length - "Service".Length)
                : name;
        }

        private sealed class TrackedCoroutine
        {
            public Coroutine Handle;
        }
    }

    public static class FoundationServices
    {
        // 公开参数
        public static IReadOnlyList<IFoundationService> All
        {
            get { return _all; }
        }

        // 事件
        public static event Action<IFoundationService> Registered;
        public static event Action<IFoundationService> Unregistered;

        // 私有参数
        private static readonly Dictionary<Type, IFoundationService> _byContract =
            new Dictionary<Type, IFoundationService>();
        private static readonly List<IFoundationService> _all = new List<IFoundationService>();

        // 公开方法
        public static T Get<T>() where T : class, IFoundationService
        {
            IFoundationService service;
            if (!_byContract.TryGetValue(typeof(T), out service))
            {
                return null;
            }

            var unityObject = service as UnityEngine.Object;
            if (!ReferenceEquals(unityObject, null) && !unityObject)
            {
                return null;
            }

            return service as T;
        }

        public static bool TryGet<T>(out T service) where T : class, IFoundationService
        {
            service = Get<T>();
            return service != null;
        }

        public static T Require<T>() where T : class, IFoundationService
        {
            var service = Get<T>();
            if (service == null)
            {
                throw new InvalidOperationException("foundation service not registered: " + typeof(T).Name);
            }

            return service;
        }

        public static bool IsReady<T>() where T : class, IFoundationService
        {
            T service;
            return TryGet(out service) && service.LifecycleState == FoundationServiceState.Ready;
        }

        internal static void Register(IFoundationService service)
        {
            if (service == null)
            {
                return;
            }

            var contractType = service.GetType();
            var foundContract = false;
            var interfaces = contractType.GetInterfaces();
            for (var i = 0; i < interfaces.Length; i++)
            {
                var candidate = interfaces[i];
                if (candidate == typeof(IFoundationService) ||
                    !typeof(IFoundationService).IsAssignableFrom(candidate))
                {
                    continue;
                }

                WarnIfReplaced(candidate, service);
                _byContract[candidate] = service;
                foundContract = true;
            }

            if (!foundContract)
            {
                _byContract[typeof(IFoundationService)] = service;
            }

            WarnIfReplaced(contractType, service);
            _byContract[contractType] = service;
            if (!_all.Contains(service))
            {
                _all.Add(service);
            }

            var handler = Registered;
            if (handler != null)
            {
                handler(service);
            }
        }

        internal static void Unregister(IFoundationService service)
        {
            if (service == null)
            {
                return;
            }

            var keys = new List<Type>();
            foreach (var pair in _byContract)
            {
                if (ReferenceEquals(pair.Value, service))
                {
                    keys.Add(pair.Key);
                }
            }

            for (var i = 0; i < keys.Count; i++)
            {
                _byContract.Remove(keys[i]);
            }

            if (!_all.Remove(service))
            {
                return;
            }

            var handler = Unregistered;
            if (handler != null)
            {
                handler(service);
            }
        }

        // 工具方法
        private static void WarnIfReplaced(Type contract, IFoundationService service)
        {
            IFoundationService existing;
            if (_byContract.TryGetValue(contract, out existing) && !ReferenceEquals(existing, service))
            {
                new UnityFoundationLogger().Warn("Foundation",
                    "service contract replaced: " + contract.Name + " -> " + service.ServiceName);
            }
        }
    }

    public readonly struct FoundationError
    {
        // 公开参数
        public string Code { get; }
        public string Message { get; }

        public FoundationError(string code, string message)
        {
            Code = code;
            Message = message;
        }

        // 公开方法
        public override string ToString()
        {
            return Code + ": " + Message;
        }
    }

    public static class FoundationErrors
    {
        // 常量
        public const string OperationCancelled = "ERR_OPERATION_CANCELLED";
        public const string InvalidArgument = "ERR_INVALID_ARGUMENT";
        public const string ServiceInitializeFailed = "ERR_SERVICE_INIT_FAILED";
        public const string DataSchemaUnsupported = "ERR_DATA_SCHEMA_UNSUPPORTED";
        public const string DataPathInvalid = "ERR_DATA_PATH_INVALID";
        public const string DataInvalidJson = "ERR_DATA_INVALID_JSON";
        public const string DataNotFound = "ERR_DATA_NOT_FOUND";
        public const string DataIo = "ERR_DATA_IO";
        public const string PoolExhausted = "ERR_POOL_EXHAUSTED";
        public const string PoolOwnership = "ERR_POOL_OWNERSHIP";
        public const string PoolDoubleDespawn = "ERR_POOL_DOUBLE_DESPAWN";
        public const string SceneBusy = "ERR_SCENE_BUSY";
        public const string SceneUnknownKey = "ERR_SCENE_UNKNOWN_KEY";
        public const string SceneDuplicateKey = "ERR_SCENE_DUPLICATE_KEY";
        public const string SceneLoadFailed = "ERR_SCENE_LOAD_FAILED";
        public const string AssetNotFound = "ERR_ASSET_NOT_FOUND";
        public const string AssetLoadFailed = "ERR_ASSET_LOAD_FAILED";
        public const string AssetInvalidHandle = "ERR_ASSET_INVALID_HANDLE";
        public const string CliNotEnabled = "ERR_CLI_NOT_ENABLED";
        public const string CliProtocolPending = "ERR_CLI_PROTOCOL_PENDING";
        public const string BridgeDuplicateHandler = "ERR_BRIDGE_DUPLICATE_HANDLER";
        public const string BridgeUnknownType = "ERR_BRIDGE_UNKNOWN_TYPE";
        public const string BridgeInvalidMessage = "ERR_BRIDGE_INVALID_MESSAGE";
    }

    public interface IFoundationLogger
    {
        void Info(string tag, string message);
        void Warn(string tag, string message);
        void Error(string tag, string message);
    }

    public sealed class DiagnosticLogger : IFoundationLogger
    {
        // 公开参数
        public IReadOnlyList<string> Entries
        {
            get { return _entries; }
        }

        // 私有参数
        private readonly List<string> _entries = new List<string>();

        // 公开方法
        public void Info(string tag, string message)
        {
            _entries.Add("INFO " + tag + " " + message);
        }

        public void Warn(string tag, string message)
        {
            _entries.Add("WARN " + tag + " " + message);
        }

        public void Error(string tag, string message)
        {
            _entries.Add("ERROR " + tag + " " + message);
        }

        public void Clear()
        {
            _entries.Clear();
        }
    }

    public sealed class UnityFoundationLogger : IFoundationLogger
    {
        // 公开方法
        public void Info(string tag, string message)
        {
            Debug.Log("[" + tag + "] " + message);
        }

        public void Warn(string tag, string message)
        {
            Debug.LogWarning("[" + tag + "] " + message);
        }

        public void Error(string tag, string message)
        {
            Debug.LogError("[" + tag + "] " + message);
        }
    }

    public abstract class FoundationResult
    {
        // 公开参数
        public bool Ok { get; }
        public IReadOnlyList<FoundationError> Errors { get; }

        protected FoundationResult(bool ok, params FoundationError[] errors)
        {
            Ok = ok;
            Errors = errors ?? new FoundationError[0];
        }

        // 静态方法
        public static FoundationError CancelledError()
        {
            return new FoundationError(FoundationErrors.OperationCancelled, "operation cancelled");
        }
    }
}
