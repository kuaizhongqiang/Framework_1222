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
        ShuttingDown
    }

    public sealed class FoundationRoot : MonoBehaviour
    {
        // 序列化参数
        [SerializeField] private bool keepAliveAcrossScenes = false;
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

        // 常量
        private static readonly string[] ServiceOrder =
        {
            "Data", "CLI", "Bridge", "Camera", "Input", "Asset", "Audio", "Scene"
        };

        // 生命周期
        private void Awake()
        {
            if (Current != null && Current != this)
            {
                Destroy(gameObject);
                return;
            }

            Current = this;
            if (keepAliveAcrossScenes)
            {
                DontDestroyOnLoad(transform.root.gameObject);
            }

            CollectServices();
            BindDependencies();
        }

        private void Start()
        {
            _startupCoroutine = StartCoroutine(StartupRoutine());
        }

        private void OnDestroy()
        {
            if (_startupCoroutine != null)
            {
                StopCoroutine(_startupCoroutine);
                _startupCoroutine = null;
            }

            _state = FoundationStartupState.ShuttingDown;
            ShutdownInReverseOrder();
            if (Current == this)
            {
                Current = null;
            }
        }

        // 公开方法
        public T GetService<T>() where T : class, IFoundationService
        {
            for (var i = 0; i < _services.Count; i++)
            {
                var typed = _services[i] as T;
                if (typed != null)
                {
                    return typed;
                }
            }

            return null;
        }

        public IEnumerator StartupRoutine()
        {
            if (_services.Count == 0)
            {
                CollectServices();
                BindDependencies();
            }

            _state = FoundationStartupState.Initializing;
            var data = GetService<FoundationDataService>();
            var cli = GetService<FoundationCliService>();

            for (var i = 0; i < ServiceOrder.Length; i++)
            {
                var service = FindService(ServiceOrder[i]);
                if (service == null)
                {
                    continue;
                }

                service.Initialize();
                if (ReferenceEquals(service, data) && cli != null)
                {
                    var configOp = data.GetWebConfigAsync();
                    yield return configOp.Routine;
                    cli.ApplyConfig(configOp.Result);
                }
            }

            var scene = GetService<FoundationSceneService>();
            if (scene != null && !string.IsNullOrEmpty(mainContentSceneKey))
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
            }

            _state = FoundationStartupState.Running;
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
            {
                var leftIndex = IndexOfService(left.ServiceName);
                var rightIndex = IndexOfService(right.ServiceName);
                return leftIndex.CompareTo(rightIndex);
            });
        }

        private void BindDependencies()
        {
            var data = GetService<FoundationDataService>();
            if (data != null)
            {
                data.SetDependencies(
                    new FileTextDataSource(Application.streamingAssetsPath + "/Data", _logger),
                    new PlayerPrefsUserDataStore(), _logger);
            }

            var camera = GetService<FoundationCameraService>();
            var input = GetService<FoundationInputService>();
            if (camera != null)
            {
                camera.SetDependencies(_logger);
            }

            if (input != null)
            {
                input.SetDependencies(null,
                    camera != null ? new CameraRaycastPicker(camera) : null, _logger);
            }

            var asset = GetService<FoundationAssetService>();
            if (asset != null)
            {
                asset.SetDependencies(_logger);
            }

            var audio = GetService<FoundationAudioService>();
            if (audio != null)
            {
                audio.SetDependencies(null, _logger);
            }

            var scene = GetService<FoundationSceneService>();
            if (scene != null)
            {
                scene.SetDependencies(null, _logger);
            }

            var cli = GetService<FoundationCliService>();
            if (cli != null)
            {
                cli.SetDependencies(null, _logger);
            }

            var bridge = GetService<FoundationBridgeService>();
            if (bridge != null)
            {
                bridge.SetDependencies(null, _logger);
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

        // 工具方法
        private IFoundationService FindService(string name)
        {
            for (var i = 0; i < _services.Count; i++)
            {
                if (_services[i].ServiceName == name)
                {
                    return _services[i];
                }
            }

            return null;
        }

        private static int IndexOfService(string name)
        {
            for (var i = 0; i < ServiceOrder.Length; i++)
            {
                if (ServiceOrder[i] == name)
                {
                    return i;
                }
            }

            return ServiceOrder.Length;
        }
    }
}
