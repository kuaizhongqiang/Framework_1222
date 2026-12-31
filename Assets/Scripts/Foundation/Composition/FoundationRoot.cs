// 组合根：场景中唯一常驻的启动与关闭编排者，负责收集、排序、初始化与逆序关闭全部底座服务。
// 启动流程：初始化服务 -> 读取 WebConfig 应用到 CLI -> 以 Additive 加载主内容场景并激活 -> 卸载启动场景
//   -> 可选（aaTestSceneName 非空且已装 Addressables 包）：按地址叠加加载 AA 测试场景。
using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;
using UnityEngine.ResourceManagement.ResourceProviders;
using UnityEngine.SceneManagement;

namespace Framework.Runtime.Foundation
{
    /// <summary>组合根启动状态。</summary>
    public enum FoundationStartupState
    {
        /// <summary>尚未启动。</summary>
        Created,
        /// <summary>正在逐个初始化服务并切换场景。</summary>
        Initializing,
        /// <summary>启动完成，服务可用。</summary>
        Running,
        /// <summary>启动失败并中止（stopOnServiceFailure 为 true 时）。</summary>
        Failed,
        /// <summary>正在逆序关闭服务。</summary>
        ShuttingDown
    }

    /// <summary>
    /// 底座服务组合根：挂载于 0_Setup 的 FoundationServices 预制体实例，DontDestroyOnLoad 常驻。
    /// 按 <see cref="IFoundationService.InitializationOrder"/> 排序服务，启动时逐个隔离异常初始化，
    /// 读取 WebConfig 后让 CLI 应用配置，再切换到主内容场景；退出或销毁时逆序 Shutdown 并注销服务。
    /// aaTestSceneName 非空时，在内容场景激活后按 SceneAAConfig 解析出的地址叠加加载 AA 测试场景。
    /// </summary>
    public sealed class FoundationRoot : MonoBehaviour
    {
        // 序列化参数
        [SerializeField] private bool stopOnServiceFailure = true;
        [SerializeField] private string setupSceneKey = "0_Setup";
        [SerializeField] private string mainContentSceneKey = "1_MainContent";
        // WHY: AA 测试通道把 aaTestSceneName 当场景名（查找键），经 Resources 下的 SceneAAConfig 解析成 address 后
        //      叠加加载；config 缺失或无该条目时回退把场景名直接当地址用。留空即禁用，不影响正常启动。
        [SerializeField] private string aaTestSceneName = string.Empty;

        // 公开参数
        /// <summary>当前唯一的组合根实例；重复挂载的实例会在 Awake 中自毁。</summary>
        public static FoundationRoot Current { get; private set; }

        /// <summary>本组合根收集到的服务列表（已按 InitializationOrder 升序）。</summary>
        public IReadOnlyList<IFoundationService> Services
        {
            get { return _services; }
        }

        /// <summary>当前启动状态。</summary>
        public FoundationStartupState State
        {
            get { return _state; }
        }

        /// <summary>启动过程中记录的首个错误；无错误时为 null。</summary>
        public FoundationError? StartupError
        {
            get { return _startupError; }
        }

        // 私有参数
        private readonly List<IFoundationService> _services = new List<IFoundationService>();
        private readonly IFoundationLogger _logger = new UnityFoundationLogger();
        private FoundationStartupState _state = FoundationStartupState.Created;
        private FoundationError? _startupError;
        private Coroutine _startupCoroutine;
        private bool _shutDown;
        // AA 测试场景的加载句柄；Shutdown 时释放以卸载场景并归还包，丢弃句柄会让场景永远卸不掉。
        private AsyncOperationHandle<SceneInstance> _aaTestSceneHandle;

        // 生命周期
        /// <summary>
        /// Awake：保证单例（重复实例销毁自身），脱离父物体并常驻，然后收集同物体上的服务组件并注册。
        /// </summary>
        private void Awake()
        {
            if (Current != null && Current != this)
            {
                Destroy(gameObject);
                return;
            }

            Current = this;
            if (transform.parent != null)
            {
                transform.SetParent(null, false);
            }

            DontDestroyOnLoad(gameObject);
            CollectServices();
        }

        /// <summary>Start：在首帧启动自动初始化协程。</summary>
        private void Start()
        {
            if (_state == FoundationStartupState.Created && !_shutDown)
            {
                _startupCoroutine = StartCoroutine(StartupRoutine());
            }
        }

        /// <summary>应用退出时关闭全部服务。</summary>
        private void OnApplicationQuit()
        {
            Shutdown();
        }

        /// <summary>物体销毁时关闭全部服务。</summary>
        private void OnDestroy()
        {
            Shutdown();
        }

        // 公开方法
        /// <summary>按契约获取本组合根已注册的服务；未找到返回 null。</summary>
        public T GetService<T>() where T : class, IFoundationService
        {
            return FoundationServices.Get<T>();
        }

        /// <summary>
        /// 启动协程：逐个初始化服务（捕获异常写入 StartupError，按 stopOnServiceFailure 决定是否中止）；
        /// 随后读取框架配置并交给 CLI 服务应用，再 Additive 加载 mainContentSceneKey 对应场景、
        /// 设为活动场景并卸载 setupSceneKey 对应场景。非 Created 状态或已关闭时直接返回。
        /// </summary>
        public IEnumerator StartupRoutine()
        {
            if (_services.Count == 0)
            {
                CollectServices();
            }

            if (_state != FoundationStartupState.Created || _shutDown)
            {
                yield break;
            }

            _state = FoundationStartupState.Initializing;
            _startupError = null;

            for (var i = 0; i < _services.Count; i++)
            {
                var service = _services[i];
                try
                {
                    service.Initialize();
                }
                catch (Exception ex)
                {
                    _startupError = new FoundationError(
                        FoundationErrors.ServiceInitializeFailed, service.ServiceName + ": " + ex.Message);
                    _logger.Error("Foundation", "service initialize failed: " + _startupError.Value.Message);
                    if (stopOnServiceFailure)
                    {
                        _state = FoundationStartupState.Failed;
                        yield break;
                    }
                }
            }

            if (_state == FoundationStartupState.Failed)
            {
                yield break;
            }

            // 数据服务读取 framework-config.json；CLI 服务据此决定是否启用。
            var data = GetService<IDataService>();
            var cli = GetService<ICliService>();
            if (data != null && data.LifecycleState == FoundationServiceState.Ready &&
                cli != null && cli.LifecycleState == FoundationServiceState.Ready)
            {
                var configOp = data.GetWebConfigAsync();
                yield return configOp.Routine;
                cli.ApplyConfig(configOp.Result);
            }

            // 切换内容场景：先叠加加载内容场景，激活成功后再卸载启动场景。
            var contentSceneLoaded = false;
            var scene = GetService<ISceneService>();
            if (scene != null && scene.LifecycleState == FoundationServiceState.Ready &&
                !string.IsNullOrEmpty(mainContentSceneKey))
            {
                var contentOp = scene.LoadAsync(mainContentSceneKey, SceneLoadMode.Additive);
                yield return contentOp.Routine;
                if (!contentOp.Result.Ok)
                {
                    _startupError = contentOp.Result.Errors.Count > 0
                        ? contentOp.Result.Errors[0]
                        : new FoundationError(FoundationErrors.SceneLoadFailed, "cannot load content scene");
                    _logger.Warn("Foundation", "content scene not loaded: " + _startupError.Value.Message);
                }
                else
                {
                    var activeOp = scene.SetActiveScene(mainContentSceneKey);
                    if (!activeOp.Ok)
                    {
                        _logger.Warn("Foundation", "content scene not activated: " +
                            (activeOp.Errors.Count > 0 ? activeOp.Errors[0].ToString() : "unknown error"));
                    }
                    else
                    {
                        contentSceneLoaded = true;
                        if (!string.IsNullOrEmpty(setupSceneKey))
                        {
                            var unloadOp = scene.UnloadAsync(setupSceneKey);
                            yield return unloadOp.Routine;
                            if (!unloadOp.Result.Ok)
                            {
                                _logger.Warn("Foundation", "setup scene not unloaded: " +
                                    (unloadOp.Result.Errors.Count > 0
                                        ? unloadOp.Result.Errors[0].ToString()
                                        : "unknown error"));
                            }
                        }
                    }
                }
            }

            // AA 测试通道：内容场景激活成功后，按 SceneAAConfig 解析出的地址叠加加载测试场景
            // （编辑器默认 Use Asset Database 模式注册后即可加载，无需先构建内容包）。
            if (contentSceneLoaded && !string.IsNullOrEmpty(aaTestSceneName))
            {
                var aaAddress = ResolveAaAddress(aaTestSceneName);
                var aaOp = Addressables.LoadSceneAsync(aaAddress, LoadSceneMode.Additive);
                yield return aaOp;
                if (aaOp.Status == AsyncOperationStatus.Succeeded)
                {
                    _aaTestSceneHandle = aaOp;
                    _logger.Info("Foundation", "aa test scene loaded: " + aaTestSceneName + " -> " + aaAddress);
                }
                else
                {
                    Addressables.Release(aaOp);
                    _logger.Error("Foundation", "aa test scene load failed: " + aaTestSceneName + " -> " + aaAddress);
                }
            }

            _state = _startupError.HasValue && stopOnServiceFailure
                ? FoundationStartupState.Failed
                : FoundationStartupState.Running;
        }

        // 私有方法
        /// <summary>收集本物体上的全部 IFoundationService 组件，按 InitializationOrder 升序排序并注册到定位器。</summary>
        private void CollectServices()
        {
            _services.Clear();
            var components = GetComponents<IFoundationService>();
            for (var i = 0; i < components.Length; i++)
            {
                _services.Add(components[i]);
            }

            _services.Sort((left, right) =>
                left.InitializationOrder.CompareTo(right.InitializationOrder));

            for (var i = 0; i < _services.Count; i++)
            {
                FoundationServices.Register(_services[i]);
            }
        }

        /// <summary>幂等关闭：停止启动协程，逆序 Shutdown 各服务，最后从定位器注销并清空 Current。</summary>
        private void Shutdown()
        {
            if (_shutDown)
            {
                return;
            }

            _shutDown = true;
            if (_startupCoroutine != null)
            {
                StopCoroutine(_startupCoroutine);
                _startupCoroutine = null;
            }

            ReleaseAaTestScene();

            _state = FoundationStartupState.ShuttingDown;
            ShutdownInReverseOrder();
            for (var i = 0; i < _services.Count; i++)
            {
                FoundationServices.Unregister(_services[i]);
            }

            if (Current == this)
            {
                Current = null;
            }
        }

        /// <summary>按收集顺序的逆序关闭服务；单个服务关闭异常只记录日志，不阻断其余服务。</summary>
        private void ShutdownInReverseOrder()
        {
            for (var i = _services.Count - 1; i >= 0; i--)
            {
                try
                {
                    _services[i].Shutdown();
                }
                catch (Exception ex)
                {
                    _logger.Error("Foundation", "shutdown failed for " + _services[i].ServiceName + ": " + ex.Message);
                }
            }
        }

        /// <summary>把场景名解析成 AA 地址：读 Resources 下的 SceneAAConfig 按名解析；config 缺失或无该条目时回退原值并告警。</summary>
        private string ResolveAaAddress(string sceneName)
        {
            var config = Resources.Load<SceneAAConfig>("Config/SceneAAConfig");
            if (config == null)
            {
                _logger.Warn("Foundation", "aa config missing: Assets/Resources/Config/SceneAAConfig.asset; use raw name: " + sceneName);
                return sceneName;
            }

            var address = config.ResolveAddress(sceneName);
            if (address == null)
            {
                _logger.Warn("Foundation", "aa config has no entry for " + sceneName + "; use raw name as address");
                return sceneName;
            }

            return address;
        }

        /// <summary>释放 AA 测试场景句柄并卸载场景（Shutdown 时调用；未加载过时句柄默认值无效，直接跳过）。</summary>
        private void ReleaseAaTestScene()
        {
            if (_aaTestSceneHandle.IsValid())
            {
                Addressables.Release(_aaTestSceneHandle);
            }

            _aaTestSceneHandle = default;
        }
    }
}
