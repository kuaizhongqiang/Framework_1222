using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public sealed class FoundationCameraService : MonoBehaviour, ICameraService
    {
        // 序列化参数
        [SerializeField] private bool enforceUniqueAudioListener = true;
        [SerializeField] private bool createMainCameraIfMissing = true;

        // 公开参数
        public string ServiceName
        {
            get { return "Camera"; }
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
        private IFoundationLogger _logger = new UnityFoundationLogger();
        private Camera _mainCamera;
        private CameraBackground _background;
        private string _activeCameraKey = string.Empty;
        private bool _initialized;

        // 事件
        public event Action<CameraChangedEventArgs> ActiveCameraChanged;

        // 生命周期
        private void OnDestroy()
        {
            Shutdown();
        }

        // 公开方法
        public void SetDependencies(IFoundationLogger logger)
        {
            if (_initialized)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            if (logger != null)
            {
                _logger = logger;
            }
        }

        public void Initialize()
        {
            if (_initialized)
            {
                return;
            }

            Camera preferred = null;
            var listenerCount = 0;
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
                    var cameras = roots[rootIndex].GetComponentsInChildren<Camera>(true);
                    for (var i = 0; i < cameras.Length; i++)
                    {
                        var camera = cameras[i];
                        if (preferred == null)
                        {
                            preferred = camera;
                        }
                        else
                        {
                            camera.enabled = false;
                            _logger.Warn("Camera", "duplicate camera disabled: " + camera.name);
                        }
                    }

                    if (!enforceUniqueAudioListener)
                    {
                        continue;
                    }

                    var listeners = roots[rootIndex].GetComponentsInChildren<AudioListener>(true);
                    for (var i = 0; i < listeners.Length; i++)
                    {
                        listenerCount++;
                        if (listenerCount > 1)
                        {
                            listeners[i].enabled = false;
                            _logger.Warn("Camera", "duplicate audio listener disabled: " + listeners[i].name);
                        }
                    }
                }
            }

            if (preferred == null && createMainCameraIfMissing)
            {
                var host = new GameObject("FoundationMainCamera");
                preferred = host.AddComponent<Camera>();
                host.AddComponent<AudioListener>();
                _logger.Warn("Camera", "no camera found; created a minimal main camera");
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

            _initialized = true;
        }

        public void Shutdown()
        {
            if (ActiveCameraChanged != null)
            {
                foreach (var handler in ActiveCameraChanged.GetInvocationList())
                {
                    ActiveCameraChanged -= (Action<CameraChangedEventArgs>)handler;
                }
            }

            _registry.Clear();
            _mainCamera = null;
            _activeCameraKey = string.Empty;
            _initialized = false;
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
                _logger.Error("Camera", "unknown camera key: " + cameraKey);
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
