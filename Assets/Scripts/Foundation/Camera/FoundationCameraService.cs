using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public sealed class FoundationCameraService : FoundationServiceBase<ICameraService>, ICameraService
    {
        // 序列化参数
        [SerializeField] private bool enforceUniqueAudioListener = true;
        [SerializeField] private bool createMainCameraIfMissing = true;

        // 公开参数
        public override int InitializationOrder
        {
            get { return 40; }
        }

        public Camera MainCamera
        {
            get { return _mainCamera; }
        }

        public string ActiveCameraKey
        {
            get { return _activeCameraKey; }
        }

        // 私有参数
        private readonly Dictionary<string, Camera> _registry = new Dictionary<string, Camera>();
        private Camera _mainCamera;
        private CameraBackground _background;
        private string _activeCameraKey = string.Empty;

        // 事件
        public event Action<CameraChangedEventArgs> ActiveCameraChanged;

        // 公开方法
        public void SetDependencies(IFoundationLogger logger)
        {
            if (LifecycleState != FoundationServiceState.Created)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            SetLogger(logger);
        }

        protected override void OnInitialize()
        {
            Camera preferred = null;
            var listenerCount = 0;
            var seenCameras = new HashSet<int>();
            var seenListeners = new HashSet<int>();

            // 先扫描常驻根（MainCamera 为服务物体子物体），再扫描其余已加载场景，避免遗漏 DontDestroyOnLoad 场景。
            ScanRoot(transform.root.gameObject);
            for (var sceneIndex = 0; sceneIndex < UnityEngine.SceneManagement.SceneManager.sceneCount; sceneIndex++)
            {
                var scene = UnityEngine.SceneManagement.SceneManager.GetSceneAt(sceneIndex);
                if (!scene.isLoaded)
                {
                    continue;
                }

                var roots = scene.GetRootGameObjects();
                for (var rootIndex = 0; rootIndex < roots.Length; rootIndex++)
                {
                    ScanRoot(roots[rootIndex]);
                }
            }

            if (preferred == null && createMainCameraIfMissing)
            {
                var host = new GameObject("FoundationMainCamera");
                preferred = host.AddComponent<Camera>();
                host.AddComponent<AudioListener>();
                Logger.Warn("Camera", "no camera found; created a minimal main camera");
            }

            _mainCamera = preferred;
            _activeCameraKey = "Main";
            if (preferred != null)
            {
                preferred.enabled = true;
                _registry[_activeCameraKey] = preferred;
                _background = new CameraBackground(preferred.backgroundColor,
                    preferred.clearFlags == CameraClearFlags.Skybox);
            }

            void ScanRoot(GameObject root)
            {
                var cameras = root.GetComponentsInChildren<Camera>(true);
                for (var i = 0; i < cameras.Length; i++)
                {
                    var camera = cameras[i];
                    if (!seenCameras.Add(camera.GetInstanceID()))
                    {
                        continue;
                    }

                    if (preferred == null)
                    {
                        preferred = camera;
                    }
                    else
                    {
                        camera.enabled = false;
                        Logger.Warn("Camera", "duplicate camera disabled: " + camera.name);
                    }
                }

                if (!enforceUniqueAudioListener)
                {
                    return;
                }

                var listeners = root.GetComponentsInChildren<AudioListener>(true);
                for (var i = 0; i < listeners.Length; i++)
                {
                    if (!seenListeners.Add(listeners[i].GetInstanceID()))
                    {
                        continue;
                    }

                    listenerCount++;
                    if (listenerCount > 1)
                    {
                        listeners[i].enabled = false;
                        Logger.Warn("Camera", "duplicate audio listener disabled: " + listeners[i].name);
                    }
                }
            }
        }

        protected override void OnShutdown()
        {
            ActiveCameraChanged = null;
            _registry.Clear();
            _mainCamera = null;
            _activeCameraKey = string.Empty;
        }

        public void RegisterCamera(string cameraKey, Camera camera)
        {
            if (string.IsNullOrEmpty(cameraKey) || camera == null)
            {
                throw new ArgumentException("cameraKey and camera must be valid");
            }

            _registry[cameraKey] = camera;
        }

        public void SetActiveCamera(string cameraKey, CameraBlend blend = default(CameraBlend))
        {
            Camera target;
            if (!_registry.TryGetValue(cameraKey, out target))
            {
                Logger.Error("Camera", "unknown camera key: " + cameraKey);
                return;
            }

            var previous = _activeCameraKey;
            if (previous == cameraKey && _mainCamera == target)
            {
                return;
            }

            if (_mainCamera != null)
            {
                _mainCamera.enabled = false;
            }

            target.enabled = true;
            _mainCamera = target;
            _activeCameraKey = cameraKey;

            var handler = ActiveCameraChanged;
            if (handler != null)
            {
                handler(new CameraChangedEventArgs(previous, cameraKey));
            }
        }

        public void SetBackground(CameraBackground background)
        {
            _background = background;
            if (_mainCamera != null)
            {
                _mainCamera.clearFlags = background.UseSkybox
                    ? CameraClearFlags.Skybox
                    : CameraClearFlags.SolidColor;
                _mainCamera.backgroundColor = background.Color;
            }
        }

        public CameraBackground GetBackground()
        {
            return _background;
        }
    }
}
