using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Framework.Runtime.Foundation
{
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

    public sealed class FoundationSceneService : FoundationServiceBase<ISceneService>, ISceneService
    {
        // 序列化参数
        [SerializeField] private bool registerBuiltInScenes = true;

        // 公开参数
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
        public void SetDependencies(ISceneLoader loader, IFoundationLogger logger)
        {
            if (LifecycleState != FoundationServiceState.Created)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            _loader = loader;
            SetLogger(logger);
        }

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
            return new CoroutineOperation<SceneOperationResult>(RunLoadRoutine(), () => result,
                () => new SceneOperationResult(FoundationResult.CancelledError()),
                () => { _busy = false; });

            // 工具方法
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

            // 工具方法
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
