// 相机服务实现：启动时扫描常驻根与所有已加载场景的相机和 AudioListener，
// 选定唯一主相机（缺省时可选自动创建）、禁用重复相机/监听器，并提供相机注册表、切换与背景设置。
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    /// <summary>
    /// 相机服务。初始化时优先扫描组合根（含 MainCamera）所在根物体，再扫描其余已加载场景，
    /// 选中的第一个相机作为主相机并注册为键 "Main"；其余重复相机被禁用并记录告警。
    /// enforceUniqueAudioListener 为 true 时仅保留第一个 AudioListener。
    /// </summary>
    public sealed class FoundationCameraService : FoundationServiceBase<ICameraService>, ICameraService
    {
        // 序列化参数
        [SerializeField] private bool enforceUniqueAudioListener = true;
        [SerializeField] private bool createMainCameraIfMissing = true;

        // 公开参数
        /// <summary>初始化顺序 40，位于桥接服务之后、输入服务之前。</summary>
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
        /// <summary>注入日志实现；必须在 Initialize 之前（Created 状态）调用。</summary>
        public void SetDependencies(IFoundationLogger logger)
        {
            if (LifecycleState != FoundationServiceState.Created)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            SetLogger(logger);
        }

        /// <summary>
        /// 扫描场景：以 root 为单位扫描相机与监听器（按实例 ID 去重），
        /// 第一个相机成为主相机，其余禁用；若没有任何相机且允许自动创建，则生成带 AudioListener 的默认相机。
        /// </summary>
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

            // 局部扫描函数：相机与监听器分别按实例 ID 去重，root 之间共享 seen 集合。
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

        /// <summary>关闭：清空事件、相机注册表、主相机引用与活动键。</summary>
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
