// 漫游输入控制器基类：统一管理俯仰钳制参数与 FOV 缩放（defaultFov/zoomMin/zoomMax/zoomSpeed、
// ZoomHandle、0.15 秒过渡、移动时恢复默认、缩放与恢复共享单协程句柄）。
// 参考来源（只读）：F:\Project\MCV_Module_0928\Assets\Scripts\InputController\InputControllerBase.cs；
// 适配点：移除 Cinemachine/GlobalInputMgr/DelayInit 注册，主相机仅由 ICameraService.MainCamera 显式注入，
// 缩放直接作用于 Camera.fieldOfView，缩放输入由子类从 StarterAssetsInputs 读取（feeder 写入）。
// 设计依据：docs/design/03-non-electrical-business.md §3.5 与 GitHub issue #42。
using System;
using System.Collections;
using UnityEngine;
using Framework.Runtime.Foundation;

namespace Framework.Runtime.Roam.InputController
{
    /// <summary>第一人称输入控制器抽象基类：显式相机绑定、俯仰范围与 FOV 缩放过渡。</summary>
    public abstract class InputControllerBase : MonoBehaviour
    {
        // 序列化参数（保持参考字段命名与默认值；运行时由 RoamSession 或测试覆盖）
        [SerializeField] protected bool isActive = true;
        [Header("摄像机")]
        [SerializeField] protected float TopClamp = 89.0f;
        [SerializeField] protected float BottomClamp = -89.0f;
        [SerializeField] protected float mouseSensitive = 1.0f;
        [SerializeField] protected float defaultFov = 42f;
        [SerializeField] protected float zoomMin = 20f;
        [SerializeField] protected float zoomMax = 120f;
        [SerializeField] protected float zoomSpeed = 5.0f;
        [SerializeField] protected Vector3 startPos = Vector3.zero;
        [SerializeField] protected Quaternion startRot = Quaternion.identity;

        // 受保护参数
        /// <summary>由 ICameraService.MainCamera 解析并缓存的主相机。</summary>
        protected Camera mainCamera;

        /// <summary>缩放与恢复共用的协程句柄，避免两个协程并发写同一相机 FOV。</summary>
        protected Coroutine zoomHandleCoroutine;

        /// <summary>显式注入的日志门面；不直接散布 Unity 调试接口。</summary>
        protected IFoundationLogger logger = new UnityFoundationLogger();

        /// <summary>首次成功取得主相机后置 true，此后 defaultFov 不再被覆盖。</summary>
        protected bool _hasDefaultFov;

        // 私有参数
        private ICameraService _cameraService;
        private bool _initialized;
        private bool _zoomRestoring;

        // 公开参数
        /// <summary>控制器是否启用自动 Update/LateUpdate；手动 Step 驱动测试时可临时关闭。</summary>
        public bool IsActive
        {
            get { return isActive; }
            set { isActive = value; }
        }

        /// <summary>是否已通过 Initialize 显式绑定相机服务。</summary>
        public bool IsInitialized
        {
            get { return _initialized; }
        }

        /// <summary>缓存的最终主相机引用；Initialize 成功后非空，组件销毁或未初始化时为 null。</summary>
        public Camera MainCamera
        {
            get { return mainCamera; }
        }

        /// <summary>首次成功获取主相机时缓存的默认 FOV（度）。</summary>
        public float DefaultFieldOfView
        {
            get { return defaultFov; }
        }

        /// <summary>当前主相机 FOV（度）；无相机时为 0。</summary>
        public float CurrentFieldOfView
        {
            get { return mainCamera != null ? mainCamera.fieldOfView : 0f; }
        }

        /// <summary>FOV 缩放允许的最小值（度）。</summary>
        public float ZoomMin
        {
            get { return zoomMin; }
        }

        /// <summary>FOV 缩放允许的最大值（度）。</summary>
        public float ZoomMax
        {
            get { return zoomMax; }
        }

        /// <summary>每格缩放增量对应的 FOV 变化量（度/格）。</summary>
        public float ZoomSpeed
        {
            get { return zoomSpeed; }
        }

        /// <summary>视图灵敏度与俯仰范围（度）。</summary>
        public float MouseSensitivity
        {
            get { return mouseSensitive; }
        }

        /// <summary>数值上限（俯仰钳制）。</summary>
        public float TopClampValue
        {
            get { return TopClamp; }
        }

        /// <summary>数值下限（俯仰钳制）。</summary>
        public float BottomClampValue
        {
            get { return BottomClamp; }
        }

        // 抽象契约
        /// <summary>把控制器传送到目标位姿；目标为空时忽略。</summary>
        public abstract void Transport(Transform target);

        // 受保护状态
        /// <summary>子类在移动时设为 true、停止时设为 false，用于触发 FOV 自动恢复。</summary>
        protected bool IsMoving { get; set; }

        // 公开方法
        /// <summary>
        /// 显式绑定阶段 1 相机服务并启用控制器：缓存主相机、首次成功时记录默认 FOV，
        /// 同时记录当前位姿作为 startPos/startRot。须在组件 AddComponent 之后、使用前调用。
        /// </summary>
        /// <param name="cameraService">阶段 1 相机服务，MainCamera 必须存在。</param>
        /// <param name="logger">可选日志门面；缺省使用 Unity Console。</param>
        /// <exception cref="ArgumentNullException">cameraService 为 null。</exception>
        /// <exception cref="InvalidOperationException">已初始化或相机服务没有主相机。</exception>
        public virtual void Initialize(ICameraService cameraService, IFoundationLogger logger = null)
        {
            if (cameraService == null)
            {
                throw new ArgumentNullException(nameof(cameraService));
            }

            if (_initialized)
            {
                throw new InvalidOperationException("input controller is already initialized");
            }

            _cameraService = cameraService;
            if (logger != null)
            {
                this.logger = logger;
            }

            startPos = transform.position;
            startRot = transform.rotation;
            if (!TryGetMainCamera(out mainCamera))
            {
                _cameraService = null;
                throw new InvalidOperationException("camera service has no main camera");
            }

            isActive = true;
            _initialized = true;
        }

        /// <summary>设置观察灵敏度与俯仰数值范围（度）；用于 RoamSession 按场景配置。</summary>
        /// <param name="sensitivity">鼠标视角灵敏度（度/像素），不得为负。</param>
        /// <param name="topClamp">俯仰数值上限。</param>
        /// <param name="bottomClamp">俯仰数值下限。</param>
        /// <exception cref="ArgumentOutOfRangeException">灵敏度为负或上下限顺序错误。</exception>
        public void ConfigureView(float sensitivity, float topClamp, float bottomClamp)
        {
            if (float.IsNaN(sensitivity) || float.IsInfinity(sensitivity) || sensitivity < 0f)
            {
                throw new ArgumentOutOfRangeException(nameof(sensitivity));
            }

            if (float.IsNaN(topClamp) || float.IsInfinity(topClamp) ||
                float.IsNaN(bottomClamp) || float.IsInfinity(bottomClamp) || bottomClamp >= topClamp)
            {
                throw new ArgumentOutOfRangeException(nameof(topClamp), "pitch clamp range is invalid");
            }

            mouseSensitive = sensitivity;
            TopClamp = topClamp;
            BottomClamp = bottomClamp;
        }

        /// <summary>
        /// 计算缩放目标 FOV：以当前 FOV 减去“缩放增量 × 每格速度”并夹在 [zoomMin, zoomMax]。
        /// 纯函数供 ZoomHandle 与 EditMode 单测共用。
        /// </summary>
        public static float ComputeZoomTargetFov(float currentFov, float zoomDelta, float minimumFov,
            float maximumFov, float speed)
        {
            return Mathf.Clamp(currentFov - zoomDelta * speed, minimumFov, maximumFov);
        }

        /// <summary>
        /// 停止缩放协程并把主相机 FOV 恢复到首次缓存的原值；幂等，供 RoamSession 退出与 OnDestroy 共用。
        /// </summary>
        public virtual void Shutdown()
        {
            if (zoomHandleCoroutine != null)
            {
                StopCoroutine(zoomHandleCoroutine);
                zoomHandleCoroutine = null;
            }

            _zoomRestoring = false;
            if (mainCamera != null && _hasDefaultFov)
            {
                mainCamera.fieldOfView = defaultFov;
            }
        }

        // 生命周期
        /// <summary>参考结构的 Awake 保留为扩展点；不再启动 DelayInit 轮询全局管理器。</summary>
        protected virtual void Awake()
        {
        }

        /// <summary>参考结构的基础门控；实际移动由子类 Update 在 IsActive 时调用。</summary>
        protected virtual void Update()
        {
            if (!isActive)
            {
                return;
            }
        }

        /// <summary>组件销毁时执行 Shutdown 清理；不依赖任何全局管理器注销。</summary>
        protected virtual void OnDestroy()
        {
            Shutdown();
        }

        // 受保护方法
        /// <summary>从显式注入的相机服务解析主相机；首次成功时缓存 defaultFov。</summary>
        protected bool TryGetMainCamera(out Camera camera)
        {
            camera = null;
            if (_cameraService == null)
            {
                return false;
            }

            camera = _cameraService.MainCamera;
            if (camera == null)
            {
                return false;
            }

            mainCamera = camera;
            if (!_hasDefaultFov)
            {
                defaultFov = camera.fieldOfView;
                _hasDefaultFov = true;
            }

            return true;
        }

        /// <summary>缩放输入的来源；基类无输入，子类从 StarterAssetsInputs.zoomDelta 提供。</summary>
        protected virtual float ReadZoomInput()
        {
            return 0f;
        }

        /// <summary>
        /// 处理缩放：移动时忽略缩放并恢复默认 FOV；否则读取缩放增量、钳制目标并启动 0.15 秒过渡。
        /// 缩放与恢复共用 zoomHandleCoroutine，切换时先停止旧协程，避免并发写同一相机。
        /// </summary>
        protected virtual void ZoomHandle()
        {
            if (IsMoving)
            {
                TryRestoreDefaultFov();
                return;
            }

            if (mainCamera == null || !_hasDefaultFov)
            {
                return;
            }

            var zoomDelta = ReadZoomInput();
            if (Mathf.Abs(zoomDelta) < 0.01f)
            {
                return;
            }

            var targetFov = ComputeZoomTargetFov(mainCamera.fieldOfView, zoomDelta, zoomMin, zoomMax, zoomSpeed);
            StopZoomCoroutine();
            _zoomRestoring = false;
            zoomHandleCoroutine = StartCoroutine(ZoomHandleDelay(targetFov));
        }

        /// <summary>停止当前缩放或恢复协程并清空共享句柄。</summary>
        protected void StopZoomCoroutine()
        {
            if (zoomHandleCoroutine != null)
            {
                StopCoroutine(zoomHandleCoroutine);
                zoomHandleCoroutine = null;
            }

            _zoomRestoring = false;
        }

        // 私有方法
        private void TryRestoreDefaultFov()
        {
            if (!_hasDefaultFov || mainCamera == null)
            {
                return;
            }

            if (Mathf.Abs(mainCamera.fieldOfView - defaultFov) < 0.01f)
            {
                return;
            }

            // 已在恢复途中则不重启协程，避免每帧从当前 FOV 重算起点导致恢复时间被拉长。
            if (_zoomRestoring && zoomHandleCoroutine != null)
            {
                return;
            }

            StopZoomCoroutine();
            _zoomRestoring = true;
            zoomHandleCoroutine = StartCoroutine(ZoomRestoreCoroutine());
        }

        private IEnumerator ZoomHandleDelay(float targetFov)
        {
            if (mainCamera == null)
            {
                zoomHandleCoroutine = null;
                yield break;
            }

            var startFov = mainCamera.fieldOfView;
            const float duration = 0.15f;
            var elapsed = 0f;
            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                var t = Mathf.Clamp01(elapsed / duration);
                if (mainCamera != null)
                {
                    mainCamera.fieldOfView = Mathf.Lerp(startFov, targetFov, t);
                }

                yield return null;
            }

            if (mainCamera != null)
            {
                mainCamera.fieldOfView = targetFov;
            }

            zoomHandleCoroutine = null;
            _zoomRestoring = false;
        }

        private IEnumerator ZoomRestoreCoroutine()
        {
            if (mainCamera == null)
            {
                zoomHandleCoroutine = null;
                _zoomRestoring = false;
                yield break;
            }

            var startFov = mainCamera.fieldOfView;
            const float duration = 0.15f;
            var elapsed = 0f;
            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                var t = Mathf.Clamp01(elapsed / duration);
                if (mainCamera != null)
                {
                    mainCamera.fieldOfView = Mathf.Lerp(startFov, defaultFov, t);
                }

                yield return null;
            }

            if (mainCamera != null)
            {
                mainCamera.fieldOfView = defaultFov;
            }

            zoomHandleCoroutine = null;
            _zoomRestoring = false;
        }
    }
}
