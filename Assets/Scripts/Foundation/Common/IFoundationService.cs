// 底座公共契约：全部服务共享的生命周期、服务定位、错误与结果模型、日志门面。
// 文件内容：FoundationServiceState、IFoundationService、FoundationServiceBase<TContract>、
// FoundationServices（服务定位器）、FoundationError/FoundationErrors、IFoundationLogger 及实现、
// FoundationResult。设计依据见 docs/design/01-foundation.md §3.3。
using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    /// <summary>
    /// 底座服务的生命周期状态。
    /// 正常流转：Created -> Initializing -> Ready -> ShuttingDown -> Disposed；
    /// Initialize 抛出异常时进入 Failed，Failed 状态不可再次初始化。
    /// </summary>
    public enum FoundationServiceState
    {
        /// <summary>已创建，尚未执行初始化。</summary>
        Created,
        /// <summary>正在执行 OnBind/OnInitialize。</summary>
        Initializing,
        /// <summary>初始化成功，可对外提供服务。</summary>
        Ready,
        /// <summary>初始化失败，服务不可用且不可重试。</summary>
        Failed,
        /// <summary>正在停止受跟踪协程、执行清理并释放资源。</summary>
        ShuttingDown,
        /// <summary>已关闭；不可再次初始化。</summary>
        Disposed
    }

    /// <summary>
    /// 所有底座服务的统一契约。
    /// 服务通过 <see cref="FoundationServices"/> 按此接口或其领域契约接口查询，
    /// 生命周期由 <see cref="FoundationRoot"/> 统一驱动。
    /// </summary>
    public interface IFoundationService
    {
        /// <summary>服务名，缺省由领域契约接口名推导（如 IDataService -> Data），用于日志与错误信息。</summary>
        string ServiceName { get; }

        /// <summary>初始化顺序，数值小的先初始化、后关闭；未重写时为 0。</summary>
        int InitializationOrder { get; }

        /// <summary>当前生命周期状态。</summary>
        FoundationServiceState LifecycleState { get; }

        /// <summary>初始化服务；重复调用幂等，处于 Ready/Initializing 时直接返回。</summary>
        void Initialize();

        /// <summary>关闭服务并释放资源；重复调用幂等，停止受跟踪协程并按逆序执行清理动作。</summary>
        void Shutdown();
    }

    /// <summary>
    /// 底座服务基类：封装生命周期状态机、幂等 Initialize/Shutdown、协程跟踪与清理登记。
    /// 具体服务应继承非泛型子类（如 FoundationDataService），并重写
    /// <see cref="OnBind"/>、<see cref="OnInitialize"/>、<see cref="OnShutdown"/> 等钩子。
    /// </summary>
    /// <typeparam name="TContract">该服务对外暴露的领域契约接口，决定注册与查询键。</typeparam>
    public abstract class FoundationServiceBase<TContract> : MonoBehaviour, IFoundationService
        where TContract : class, IFoundationService
    {
        // 公开参数
        /// <summary>当前服务对外暴露的契约类型（泛型参数 TContract）。</summary>
        public static Type ContractType
        {
            get { return typeof(TContract); }
        }

        /// <summary>服务名，默认由契约名推导；子类可重写。</summary>
        public virtual string ServiceName
        {
            get { return DeriveServiceName(); }
        }

        /// <summary>初始化顺序，默认 0；各领域服务重写为固定值以确定启动顺序。</summary>
        public virtual int InitializationOrder
        {
            get { return 0; }
        }

        /// <summary>当前生命周期状态。</summary>
        public FoundationServiceState LifecycleState
        {
            get { return _lifecycleState; }
        }

        /// <summary>服务日志门面；默认输出到 Unity Console，可通过 <see cref="SetLogger"/> 替换。</summary>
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
        /// <summary>
        /// Unity Awake：把自己注册到服务定位器，再回调 <see cref="OnServiceAwake"/>。
        /// 仅当本物体就是组合根物体时才自动注册；否则由 <see cref="FoundationRoot"/> 统一收集注册。
        /// </summary>
        protected virtual void Awake()
        {
            if (FoundationRoot.Current == null || FoundationRoot.Current.gameObject == gameObject)
            {
                FoundationServices.Register(this);
            }

            OnServiceAwake();
        }

        /// <summary>Unity OnEnable：转发到 <see cref="OnServiceEnabled"/>。</summary>
        protected virtual void OnEnable()
        {
            OnServiceEnabled();
        }

        /// <summary>Unity OnDisable：转发到 <see cref="OnServiceDisabled"/>。</summary>
        protected virtual void OnDisable()
        {
            OnServiceDisabled();
        }

        /// <summary>
        /// Unity OnDestroy：先从服务定位器注销，再执行 Shutdown。
        /// Shutdown 异常在此被捕获并写日志，避免销毁阶段抛出。
        /// </summary>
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
        /// <summary>
        /// 初始化服务。Ready/Initializing 时直接返回；Failed 或已关闭（ShuttingDown/Disposed）时抛出异常。
        /// 失败会记录日志、置为 Failed 并重新抛出原异常，交由组合根决定是否中止启动。
        /// </summary>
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

        /// <summary>
        /// 关闭服务。处于 Disposed/ShuttingDown 时直接返回；
        /// 先停止受跟踪协程，再执行 <see cref="OnShutdown"/>，最后按后进先出执行清理动作并置为 Disposed。
        /// </summary>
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
        /// <summary>注入日志实现；传入 null 时保持原日志不变。</summary>
        protected void SetLogger(IFoundationLogger logger)
        {
            if (logger != null)
            {
                _logger = logger;
            }
        }

        /// <summary>断言服务已就绪，否则抛出 InvalidOperationException；供子类在业务方法入口校验。</summary>
        protected void EnsureReady()
        {
            if (_lifecycleState != FoundationServiceState.Ready)
            {
                throw new InvalidOperationException("service is not ready: " + ServiceName);
            }
        }

        /// <summary>
        /// 启动并跟踪一个服务协程，Shutdown 时会统一停止。物体未激活或已禁用时返回 null。
        /// </summary>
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

        /// <summary>登记一个清理动作；Shutdown 时按后进先出顺序执行，单个动作的异常只记录日志。</summary>
        protected void TrackCleanup(Action cleanup)
        {
            if (cleanup != null)
            {
                _cleanups.Add(cleanup);
            }
        }

        /// <summary>Unity Awake 时回调的扩展钩子。</summary>
        protected virtual void OnServiceAwake()
        {
        }

        /// <summary>Unity OnEnable 时回调的扩展钩子。</summary>
        protected virtual void OnServiceEnabled()
        {
        }

        /// <summary>Unity OnDisable 时回调的扩展钩子。</summary>
        protected virtual void OnServiceDisabled()
        {
        }

        /// <summary>Initialize 阶段第一步：解析或绑定服务间依赖（通过定位器或 SetDependencies）。</summary>
        protected virtual void OnBind()
        {
        }

        /// <summary>Initialize 阶段第二步：创建资源与默认实现。</summary>
        protected virtual void OnInitialize()
        {
        }

        /// <summary>Shutdown 阶段回调：释放业务资源、清空集合与事件订阅。</summary>
        protected virtual void OnShutdown()
        {
        }

        // 私有方法
        /// <summary>包装服务协程：等待原协程结束后把该项从跟踪列表移除。</summary>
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
        /// <summary>从契约接口名推导服务名：去掉前导 I（如 IDataService）和结尾 Service。</summary>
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

    /// <summary>
    /// 服务定位器静态门面：按契约类型（或实现类型）注册和查询底座服务。
    /// 同名契约被替换时记录告警；已销毁的 Unity 对象在查询时视为不存在。
    /// </summary>
    public static class FoundationServices
    {
        // 公开参数
        /// <summary>当前已注册的所有服务实例（按注册先后，只读视图）。</summary>
        public static IReadOnlyList<IFoundationService> All
        {
            get { return _all; }
        }

        // 事件
        /// <summary>服务注册完成时触发。</summary>
        public static event Action<IFoundationService> Registered;

        /// <summary>服务从定位器注销时触发。</summary>
        public static event Action<IFoundationService> Unregistered;

        // 私有参数
        private static readonly Dictionary<Type, IFoundationService> _byContract =
            new Dictionary<Type, IFoundationService>();
        private static readonly List<IFoundationService> _all = new List<IFoundationService>();

        // 公开方法
        /// <summary>按契约获取服务；未注册或对应 Unity 对象已销毁时返回 null。</summary>
        public static T Get<T>() where T : class, IFoundationService
        {
            IFoundationService service;
            if (!_byContract.TryGetValue(typeof(T), out service))
            {
                return null;
            }

            // Unity 对象重载了 == null，销毁后需按 Unity 语义判空。
            var unityObject = service as UnityEngine.Object;
            if (!ReferenceEquals(unityObject, null) && !unityObject)
            {
                return null;
            }

            return service as T;
        }

        /// <summary>按契约尝试获取服务。Found 时返回 true，并把实例写入 service。</summary>
        public static bool TryGet<T>(out T service) where T : class, IFoundationService
        {
            service = Get<T>();
            return service != null;
        }

        /// <summary>按契约获取服务，未注册时抛出 InvalidOperationException。</summary>
        public static T Require<T>() where T : class, IFoundationService
        {
            var service = Get<T>();
            if (service == null)
            {
                throw new InvalidOperationException("foundation service not registered: " + typeof(T).Name);
            }

            return service;
        }

        /// <summary>服务是否存在且处于 Ready 状态。</summary>
        public static bool IsReady<T>() where T : class, IFoundationService
        {
            T service;
            return TryGet(out service) && service.LifecycleState == FoundationServiceState.Ready;
        }

        /// <summary>
        /// 注册服务：把实现类型、其实现的全部 IFoundationService 派生接口以及 IFoundationService 自身
        /// 都映射到该实例；已存在的契约映射会被覆盖并记录告警。
        /// </summary>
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

        /// <summary>注销服务：移除其占用的全部契约映射和实例列表项，并触发 Unregistered。</summary>
        internal static void Unregister(IFoundationService service)
        {
            if (service == null)
            {
                return;
            }

            // 先收集键再删除，避免遍历中修改字典。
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

    /// <summary>不可变错误值：领域结果通过错误码与说明承载可预期失败。</summary>
    public readonly struct FoundationError
    {
        // 公开参数
        /// <summary>错误码，取自 <see cref="FoundationErrors"/> 常量；默认结构体为 null 表示无错误。</summary>
        public string Code { get; }

        /// <summary>供日志排查的错误说明。</summary>
        public string Message { get; }

        public FoundationError(string code, string message)
        {
            Code = code;
            Message = message;
        }

        // 公开方法
        /// <summary>输出 "Code: Message" 便于日志与断言。</summary>
        public override string ToString()
        {
            return Code + ": " + Message;
        }
    }

    /// <summary>全局统一错误码常量，命名格式为 ERR_&lt;域&gt;_&lt;原因&gt;。</summary>
    public static class FoundationErrors
    {
        // 常量
        /// <summary>操作被取消。</summary>
        public const string OperationCancelled = "ERR_OPERATION_CANCELLED";
        /// <summary>调用参数或调用时机不合法。</summary>
        public const string InvalidArgument = "ERR_INVALID_ARGUMENT";
        /// <summary>服务初始化失败。</summary>
        public const string ServiceInitializeFailed = "ERR_SERVICE_INIT_FAILED";
        /// <summary>数据文件 schemaVersion 缺失或不受支持。</summary>
        public const string DataSchemaUnsupported = "ERR_DATA_SCHEMA_UNSUPPORTED";
        /// <summary>数据相对路径不合法或越出数据根目录。</summary>
        public const string DataPathInvalid = "ERR_DATA_PATH_INVALID";
        /// <summary>数据 JSON 内容不合法或无法绑定。</summary>
        public const string DataInvalidJson = "ERR_DATA_INVALID_JSON";
        /// <summary>数据文件不存在。</summary>
        public const string DataNotFound = "ERR_DATA_NOT_FOUND";
        /// <summary>数据读取发生 IO 异常。</summary>
        public const string DataIo = "ERR_DATA_IO";
        /// <summary>对象池达到容量上限。</summary>
        public const string PoolExhausted = "ERR_POOL_EXHAUSTED";
        /// <summary>归还对象不属于当前池。</summary>
        public const string PoolOwnership = "ERR_POOL_OWNERSHIP";
        /// <summary>同一对象被重复归还。</summary>
        public const string PoolDoubleDespawn = "ERR_POOL_DOUBLE_DESPAWN";
        /// <summary>已有场景加载/卸载操作进行中。</summary>
        public const string SceneBusy = "ERR_SCENE_BUSY";
        /// <summary>场景 key 未注册。</summary>
        public const string SceneUnknownKey = "ERR_SCENE_UNKNOWN_KEY";
        /// <summary>场景 key 重复注册。</summary>
        public const string SceneDuplicateKey = "ERR_SCENE_DUPLICATE_KEY";
        /// <summary>场景加载或激活失败。</summary>
        public const string SceneLoadFailed = "ERR_SCENE_LOAD_FAILED";
        /// <summary>资产不存在或没有可用的 Provider。</summary>
        public const string AssetNotFound = "ERR_ASSET_NOT_FOUND";
        /// <summary>资产加载或类型转换失败。</summary>
        public const string AssetLoadFailed = "ERR_ASSET_LOAD_FAILED";
        /// <summary>资产句柄无效或不属于该服务。</summary>
        public const string AssetInvalidHandle = "ERR_ASSET_INVALID_HANDLE";
        /// <summary>CLI 未启用。</summary>
        public const string CliNotEnabled = "ERR_CLI_NOT_ENABLED";
        /// <summary>CLI 协议尚未确定。</summary>
        public const string CliProtocolPending = "ERR_CLI_PROTOCOL_PENDING";
        /// <summary>同一消息类型重复注册桥接处理器。</summary>
        public const string BridgeDuplicateHandler = "ERR_BRIDGE_DUPLICATE_HANDLER";
        /// <summary>未知桥接消息类型。</summary>
        public const string BridgeUnknownType = "ERR_BRIDGE_UNKNOWN_TYPE";
        /// <summary>桥接消息格式不合法。</summary>
        public const string BridgeInvalidMessage = "ERR_BRIDGE_INVALID_MESSAGE";
    }

    /// <summary>统一日志门面：服务与业务通过它记录诊断，不直接散布 Debug.Log。</summary>
    public interface IFoundationLogger
    {
        /// <summary>普通信息日志。</summary>
        void Info(string tag, string message);

        /// <summary>告警日志。</summary>
        void Warn(string tag, string message);

        /// <summary>错误日志。</summary>
        void Error(string tag, string message);
    }

    /// <summary>内存日志实现：记录格式化后的条目，供测试与诊断断言使用。</summary>
    public sealed class DiagnosticLogger : IFoundationLogger
    {
        // 公开参数
        /// <summary>按写入顺序保存的日志文本（格式为 "LEVEL tag message"）。</summary>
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

        /// <summary>清空已记录的条目。</summary>
        public void Clear()
        {
            _entries.Clear();
        }
    }

    /// <summary>默认日志实现：转发到 Unity Console（Debug.Log/LogWarning/LogError）。</summary>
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

    /// <summary>
    /// 领域操作结果的公共基类：以 Ok 表示成功，失败时在 Errors 中携带一个或多个错误。
    /// </summary>
    public abstract class FoundationResult
    {
        // 公开参数
        /// <summary>操作是否成功。</summary>
        public bool Ok { get; }

        /// <summary>失败时的错误列表；成功时为空数组。</summary>
        public IReadOnlyList<FoundationError> Errors { get; }

        protected FoundationResult(bool ok, params FoundationError[] errors)
        {
            Ok = ok;
            Errors = errors ?? new FoundationError[0];
        }

        // 静态方法
        /// <summary>构造标准的“操作被取消”错误（ERR_OPERATION_CANCELLED）。</summary>
        public static FoundationError CancelledError()
        {
            return new FoundationError(FoundationErrors.OperationCancelled, "operation cancelled");
        }
    }
}
