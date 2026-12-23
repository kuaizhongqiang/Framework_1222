using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public enum FoundationStartupState
    {
        Created,
        Initializing,
        Running,
        Failed,
        ShuttingDown
    }

    public sealed class FoundationRoot : MonoBehaviour
    {
        // 序列化参数
        [SerializeField] private bool stopOnServiceFailure = true;
        [SerializeField] private string setupSceneKey = "0_Setup";
        [SerializeField] private string mainContentSceneKey = "1_MainContent";

        // 公开参数
        public static FoundationRoot Current { get; private set; }

        public IReadOnlyList<IFoundationService> Services
        {
            get { return _services; }
        }

        public FoundationStartupState State
        {
            get { return _state; }
        }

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

        // 生命周期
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

        private void Start()
        {
            if (_state == FoundationStartupState.Created && !_shutDown)
            {
                _startupCoroutine = StartCoroutine(StartupRoutine());
            }
        }

        private void OnApplicationQuit()
        {
            Shutdown();
        }

        private void OnDestroy()
        {
            Shutdown();
        }

        // 公开方法
        public T GetService<T>() where T : class, IFoundationService
        {
            return FoundationServices.Get<T>();
        }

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

            var data = GetService<IDataService>();
            var cli = GetService<ICliService>();
            if (data != null && data.LifecycleState == FoundationServiceState.Ready &&
                cli != null && cli.LifecycleState == FoundationServiceState.Ready)
            {
                var configOp = data.GetWebConfigAsync();
                yield return configOp.Routine;
                cli.ApplyConfig(configOp.Result);
            }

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
                    else if (!string.IsNullOrEmpty(setupSceneKey))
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

            _state = _startupError.HasValue && stopOnServiceFailure
                ? FoundationStartupState.Failed
                : FoundationStartupState.Running;
        }

        // 私有方法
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
    }
}
