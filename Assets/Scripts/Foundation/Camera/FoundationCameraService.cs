// 相机服务实现：启动时扫描常驻根与所有已加载场景的相机和 AudioListener，
// 选定唯一主相机（缺省时可选自动创建）、禁用重复相机/监听器，并提供相机注册表、切换与背景设置；
// 运行期监听场景加载/卸载，对后加载场景的相机做接管或停用，保证主相机射线拾取始终可用。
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
        // 服务自建的兜底相机宿主；仅当 createMainCameraIfMissing 生效时非空，Shutdown 或被场景相机接管时释放。
        private GameObject _createdCameraHost;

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
                // WHY: 兜底相机挂在常驻组合根下而不是活动场景根，避免启动场景卸载时被一并销毁导致主相机失效。
                _createdCameraHost = new GameObject("FoundationMainCamera");
                _createdCameraHost.transform.SetParent(transform, false);
                preferred = _createdCameraHost.AddComponent<Camera>();
                _createdCameraHost.AddComponent<AudioListener>();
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

            // WHY: 内容场景在服务初始化之后才 Additive 加载，相机必须随场景加载/卸载重新发现或接管。
            UnityEngine.SceneManagement.SceneManager.sceneLoaded += OnSceneLoaded;
            UnityEngine.SceneManagement.SceneManager.sceneUnloaded += OnSceneUnloaded;
        }

        /// <summary>关闭：退订场景事件、清空事件、相机注册表、主相机引用与活动键，并释放服务自建的兜底相机。</summary>
        protected override void OnShutdown()
        {
            UnityEngine.SceneManagement.SceneManager.sceneLoaded -= OnSceneLoaded;
            UnityEngine.SceneManagement.SceneManager.sceneUnloaded -= OnSceneUnloaded;
            ActiveCameraChanged = null;
            _registry.Clear();
            _mainCamera = null;
            _activeCameraKey = string.Empty;
            ReleaseCreatedCameraHost();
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
            RaiseActiveCameraChanged(previous, cameraKey);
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

        // 私有方法
        /// <summary>
        /// 场景加载处理：主相机失效时全量重新发现；
        /// 主相机为自建兜底时由新场景第一个相机接管（销毁兜底宿主并广播切换）；
        /// 其余情况把新场景相机按重复相机停用并告警。
        /// </summary>
        private void OnSceneLoaded(UnityEngine.SceneManagement.Scene scene, UnityEngine.SceneManagement.LoadSceneMode mode)
        {
            if (_mainCamera == null)
            {
                RediscoverMainCamera();
                return;
            }

            var cameras = CollectSceneCameras(scene);
            if (cameras.Length == 0)
            {
                return;
            }

            if (_createdCameraHost != null)
            {
                AdoptCamera(cameras[0]);
            }

            for (var i = 0; i < cameras.Length; i++)
            {
                var camera = cameras[i];
                if (camera == _mainCamera || !camera.enabled)
                {
                    continue;
                }

                camera.enabled = false;
                Logger.Warn("Camera", "duplicate camera disabled: " + camera.name);
            }
        }

        /// <summary>场景卸载处理：主相机随之失效时重新发现（无相机且允许时重建兜底）。</summary>
        private void OnSceneUnloaded(UnityEngine.SceneManagement.Scene scene)
        {
            if (_mainCamera == null)
            {
                RediscoverMainCamera();
            }
        }

        /// <summary>
        /// 重新扫描常驻根与全部已加载场景，选出第一个相机作为主相机并广播切换事件；
        /// 无相机且 createMainCameraIfMissing 时在组合根下重建兜底相机。
        /// </summary>
        private void RediscoverMainCamera()
        {
            Camera preferred = null;
            var seenCameras = new HashSet<int>();
            ScanCameras(transform.root.gameObject, ref preferred, seenCameras);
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
                    ScanCameras(roots[rootIndex], ref preferred, seenCameras);
                }
            }

            if (preferred == null)
            {
                if (!createMainCameraIfMissing)
                {
                    return;
                }

                _createdCameraHost = new GameObject("FoundationMainCamera");
                _createdCameraHost.transform.SetParent(transform, false);
                preferred = _createdCameraHost.AddComponent<Camera>();
                _createdCameraHost.AddComponent<AudioListener>();
                Logger.Warn("Camera", "no camera found; created a minimal main camera");
            }

            preferred.enabled = true;
            var previous = _activeCameraKey;
            _mainCamera = preferred;
            _activeCameraKey = "Main";
            _registry[_activeCameraKey] = preferred;
            RaiseActiveCameraChanged(previous, _activeCameraKey);
        }

        /// <summary>用新场景相机替换自建兜底相机：启用并登记为新主相机，销毁兜底宿主并广播切换事件。</summary>
        private void AdoptCamera(Camera camera)
        {
            var previous = _activeCameraKey;
            _mainCamera = camera;
            _activeCameraKey = "Main";
            _registry[_activeCameraKey] = camera;
            camera.enabled = true;
            ReleaseCreatedCameraHost();
            RaiseActiveCameraChanged(previous, _activeCameraKey);
        }

        /// <summary>收集场景中全部相机（含未激活，按实例 ID 去重）。</summary>
        private Camera[] CollectSceneCameras(UnityEngine.SceneManagement.Scene scene)
        {
            var roots = scene.GetRootGameObjects();
            var seenCameras = new HashSet<int>();
            var result = new List<Camera>();
            for (var rootIndex = 0; rootIndex < roots.Length; rootIndex++)
            {
                var cameras = roots[rootIndex].GetComponentsInChildren<Camera>(true);
                for (var i = 0; i < cameras.Length; i++)
                {
                    if (seenCameras.Add(cameras[i].GetInstanceID()))
                    {
                        result.Add(cameras[i]);
                    }
                }
            }

            return result.ToArray();
        }

        /// <summary>以 root 为单位扫描相机（按实例 ID 去重），第一个遇到的相机作为候选主相机。</summary>
        private void ScanCameras(GameObject root, ref Camera preferred, HashSet<int> seenCameras)
        {
            var cameras = root.GetComponentsInChildren<Camera>(true);
            for (var i = 0; i < cameras.Length; i++)
            {
                if (!seenCameras.Add(cameras[i].GetInstanceID()))
                {
                    continue;
                }

                if (preferred == null)
                {
                    preferred = cameras[i];
                }
            }
        }

        /// <summary>销毁服务自建的兜底相机宿主（运行期 Destroy，编辑期 DestroyImmediate）。</summary>
        private void ReleaseCreatedCameraHost()
        {
            if (_createdCameraHost == null)
            {
                return;
            }

            if (Application.isPlaying)
            {
                Destroy(_createdCameraHost);
            }
            else
            {
                DestroyImmediate(_createdCameraHost);
            }

            _createdCameraHost = null;
        }

        /// <summary>广播主相机切换事件。</summary>
        private void RaiseActiveCameraChanged(string previousKey, string activeKey)
        {
            var handler = ActiveCameraChanged;
            if (handler != null)
            {
                handler(new CameraChangedEventArgs(previousKey, activeKey));
            }
        }
    }
}
