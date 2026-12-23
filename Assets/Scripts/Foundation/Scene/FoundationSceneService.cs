// 场景服务实现：UnitySceneLoader（SceneManager 协程封装）与 FoundationSceneService
// （场景键注册表、单飞加载/卸载互斥、状态机与事件、启动时注册内置场景键）。
using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Framework.Runtime.Foundation
{
    /// <summary>基于 UnityEngine.SceneManagement 的场景加载器：等待异步操作完成并回调结果。</summary>
    public sealed class UnitySceneLoader : ISceneLoader
    {
        // 公开方法
        public IEnumerator LoadAsync(string sceneNameOrPath, SceneLoadMode mode, Action<bool, string> complete)
        {
            var op = SceneManager.LoadSceneAsync(sceneNameOrPath,
                mode == SceneLoadMode.Additive ? LoadSceneMode.Additive : LoadSceneMode.Single);
            if (op == null)
            {
                complete(false, "LoadSceneAsync returned null for " + sceneNameOrPath);
                yield break;
            }

            while (!op.isDone)
            {
                yield return null;
            }

            complete(!op.allowSceneActivation || op.progress >= 0.9f, null);
        }

        /// <summary>卸载场景：先按路径查找，找不到再按名称查找；场景不存在时视为卸载成功。</summary>
        public IEnumerator UnloadAsync(string sceneNameOrPath, Action<bool, string> complete)
        {
            var scene = SceneManager.GetSceneByPath(sceneNameOrPath);
            if (!scene.IsValid())
            {
                scene = SceneManager.GetSceneByName(sceneNameOrPath);
            }

            if (!scene.IsValid())
            {
                complete(true, null);
                yield break;
            }

            var op = SceneManager.UnloadSceneAsync(scene);
            if (op == null)
            {
                complete(false, "UnloadSceneAsync returned null for " + sceneNameOrPath);
                yield break;
            }

            while (!op.isDone)
            {
                yield return null;
            }

            complete(true, null);
        }
    }

    /// <summary>
    /// 场景服务：维护场景键 -> 路径映射，默认注册内置场景 "0_Setup" 与 "1_MainContent"。
    /// 异步加载/卸载通过 <see cref="_busy"/> 互斥，同一时刻只允许一个操作；
    /// 任何失败都会把状态置为 Failed 并返回 ERR_SCENE_LOAD_FAILED/对应错误码。
    /// </summary>
    public sealed class FoundationSceneService : FoundationServiceBase<ISceneService>, ISceneService
    {
        // 序列化参数
        [SerializeField] private bool registerBuiltInScenes = true;

        // 公开参数
        /// <summary>初始化顺序 80，是最后一个初始化的底座服务。</summary>
        public override int InitializationOrder
        {
            get { return 80; }
        }

        public SceneState State
        {
            get { return _state; }
        }

        // 私有参数
        private readonly Dictionary<string, string> _registry = new Dictionary<string, string>();
        private ISceneLoader _loader;
        private SceneState _state = SceneState.Idle;
        private bool _busy;

        // 事件
        public event Action<SceneStateChangedEventArgs> StateChanged;

        // 公开方法
        /// <summary>注入场景加载器与日志；必须在 Initialize 之前（Created 状态）调用。</summary>
        public void SetDependencies(ISceneLoader loader, IFoundationLogger logger)
        {
            if (LifecycleState != FoundationServiceState.Created)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            _loader = loader;
            SetLogger(logger);
        }

        /// <summary>初始化：无加载器时使用 UnitySceneLoader；按配置注册内置场景键，状态置为 Idle。</summary>
        protected override void OnInitialize()
        {
            if (_loader == null)
            {
                _loader = new UnitySceneLoader();
            }

            if (registerBuiltInScenes)
            {
                RegisterScene("0_Setup", "Assets/Scenes/0_Setup.unity");
                RegisterScene("1_MainContent", "Assets/Scenes/1_MainContent.unity");
            }

            _state = SceneState.Idle;
        }

        /// <summary>关闭：清除忙碌标志与场景注册表，状态回到 Idle 并释放加载器。</summary>
        protected override void OnShutdown()
        {
            _busy = false;
            _registry.Clear();
            _state = SceneState.Idle;
            _loader = null;
            StateChanged = null;
        }

        public IReadOnlyList<string> GetSceneList()
        {
            var keys = new List<string>(_registry.Keys);
            keys.Sort(StringComparer.Ordinal);
            return keys;
        }

        public SceneOperationResult RegisterScene(string sceneKey, string sceneNameOrPath)
        {
            if (string.IsNullOrEmpty(sceneKey) || string.IsNullOrEmpty(sceneNameOrPath))
            {
                return new SceneOperationResult(new FoundationError(
                    FoundationErrors.InvalidArgument, "scene key and path must be valid"));
            }

            if (_registry.ContainsKey(sceneKey))
            {
                return new SceneOperationResult(new FoundationError(
                    FoundationErrors.SceneDuplicateKey, "scene key already registered: " + sceneKey));
            }

            _registry.Add(sceneKey, sceneNameOrPath);
            return new SceneOperationResult();
        }

        public SceneOperationResult UnregisterScene(string sceneKey)
        {
            if (string.IsNullOrEmpty(sceneKey) || !_registry.ContainsKey(sceneKey))
            {
                return new SceneOperationResult(new FoundationError(
                    FoundationErrors.SceneUnknownKey, "scene key not registered: " + sceneKey));
            }

            _registry.Remove(sceneKey);
            return new SceneOperationResult();
        }

        /// <summary>同步加载：校验键后调用 SceneManager.LoadScene；异常时置 Failed 并返回 SceneLoadFailed。</summary>
        public SceneOperationResult Load(string sceneKey, SceneLoadMode mode)
        {
            string path;
            var error = ValidateKey(sceneKey, out path);
            if (error.Code != null)
            {
                return new SceneOperationResult(error);
            }

            try
            {
                SceneManager.LoadScene(path, mode == SceneLoadMode.Additive
                    ? LoadSceneMode.Additive
                    : LoadSceneMode.Single);
                SetState(SceneState.Loaded, sceneKey);
                return new SceneOperationResult();
            }
            catch (Exception ex)
            {
                Logger.Error("Scene", "sync load failed: " + ex.Message);
                SetState(SceneState.Failed, sceneKey);
                return new SceneOperationResult(new FoundationError(FoundationErrors.SceneLoadFailed, ex.Message));
            }
        }

        public CoroutineOperation<SceneOperationResult> LoadAsync(string sceneKey, SceneLoadMode mode)
        {
            string path;
            var error = ValidateKey(sceneKey, out path);
            if (error.Code != null)
            {
                return CoroutineOperation<SceneOperationResult>.Completed(new SceneOperationResult(error));
            }

            if (_busy)
            {
                return CoroutineOperation<SceneOperationResult>.Completed(new SceneOperationResult(
                    new FoundationError(FoundationErrors.SceneBusy, "another scene operation is active")));
            }

            _busy = true;
            SetState(SceneState.Loading, sceneKey);
            SceneOperationResult result = null;
            // 取消回调负责释放互斥标志；协程自身结束后也会释放（重复置 false 无副作用）。
            return new CoroutineOperation<SceneOperationResult>(RunLoadRoutine(), () => result,
                () => new SceneOperationResult(FoundationResult.CancelledError()),
                () => { _busy = false; });

            // 工具方法：等待加载器回调，成功置 Loaded，失败置 Failed 并返回 SceneLoadFailed。
            IEnumerator RunLoadRoutine()
            {
                var loadOk = true;
                var loadError = string.Empty;
                yield return _loader.LoadAsync(path, mode, (ok, err) =>
                {
                    loadOk = ok;
                    loadError = err;
                });

                _busy = false;
                if (!loadOk)
                {
                    SetState(SceneState.Failed, sceneKey);
                    result = new SceneOperationResult(new FoundationError(
                        FoundationErrors.SceneLoadFailed, loadError));
                    yield break;
                }

                SetState(SceneState.Loaded, sceneKey);
                result = result ?? new SceneOperationResult();
            }
        }

        public CoroutineOperation<SceneOperationResult> UnloadAsync(string sceneKey)
        {
            string path;
            var error = ValidateKey(sceneKey, out path);
            if (error.Code != null)
            {
                return CoroutineOperation<SceneOperationResult>.Completed(new SceneOperationResult(error));
            }

            if (_busy)
            {
                return CoroutineOperation<SceneOperationResult>.Completed(new SceneOperationResult(
                    new FoundationError(FoundationErrors.SceneBusy, "another scene operation is active")));
            }

            _busy = true;
            SetState(SceneState.Unloading, sceneKey);
            SceneOperationResult result = null;
            return new CoroutineOperation<SceneOperationResult>(RunUnloadRoutine(), () => result,
                () => new SceneOperationResult(FoundationResult.CancelledError()),
                () => { _busy = false; });

            // 工具方法：等待卸载器回调；错误信息非空视为失败，成功则状态回到 Idle。
            IEnumerator RunUnloadRoutine()
            {
                var unloadError = string.Empty;
                yield return _loader.UnloadAsync(path, (ok, err) => unloadError = err);
                _busy = false;
                if (!string.IsNullOrEmpty(unloadError))
                {
                    SetState(SceneState.Failed, sceneKey);
                    result = new SceneOperationResult(new FoundationError(
                        FoundationErrors.SceneLoadFailed, unloadError));
                    yield break;
                }

                SetState(SceneState.Idle, sceneKey);
                result = result ?? new SceneOperationResult();
            }
        }

        public CoroutineOperation<SceneOperationResult> SwitchAsync(string sceneKey)
        {
            return LoadAsync(sceneKey, SceneLoadMode.Single);
        }

        public SceneOperationResult SetActiveScene(string sceneKey)
        {
            string path;
            var error = ValidateKey(sceneKey, out path);
            if (error.Code != null)
            {
                return new SceneOperationResult(error);
            }

            var scene = SceneManager.GetSceneByPath(path);
            if (!scene.IsValid() || !scene.isLoaded)
            {
                return new SceneOperationResult(new FoundationError(
                    FoundationErrors.SceneLoadFailed, "scene is not loaded: " + sceneKey));
            }

            var activeScene = SceneManager.GetActiveScene();
            if (activeScene.IsValid() && activeScene.handle == scene.handle)
            {
                return new SceneOperationResult();
            }

            if (!SceneManager.SetActiveScene(scene))
            {
                return new SceneOperationResult(new FoundationError(
                    FoundationErrors.SceneLoadFailed, "cannot set active scene: " + sceneKey));
            }

            return new SceneOperationResult();
        }

        // 工具方法
        /// <summary>校验场景键已注册并取出对应路径；成功时返回 Code 为 null 的默认错误值。</summary>
        private FoundationError ValidateKey(string sceneKey, out string path)
        {
            path = string.Empty;
            if (string.IsNullOrEmpty(sceneKey) || !_registry.TryGetValue(sceneKey, out path))
            {
                return new FoundationError(FoundationErrors.SceneUnknownKey,
                    "unknown scene key: " + sceneKey);
            }

            return default(FoundationError);
        }

        private void SetState(SceneState next, string sceneKey)
        {
            var previous = _state;
            _state = next;
            var handler = StateChanged;
            if (handler != null)
            {
                handler(new SceneStateChangedEventArgs(previous, next, sceneKey));
            }
        }
    }
}
