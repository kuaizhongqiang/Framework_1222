// 漫游第一人称控制器：角色移动/冲刺/跳跃/重力、球体着地检测、拖拽视角与俯仰钳制、传送与初始落位。
// 参考来源（只读）：F:\Project\MCV_Module_0928\Assets\Scripts\InputController\FirstPersonController\FirstPersonController.cs；
// 适配点：移除 PlayerInput/Cinemachine/GlobalInputMgr，输入只读 StarterAssetsInputs（由 RoamInputFeeder 从
// 阶段 1 IInputService 写入）；主相机同时作为玩家根，俯仰与偏航在主相机上按参考公式合成旋转；
// 没有 CinemachineCameraTarget，用相机自身作为俯仰目标（yaw 作用于根、pitch 作用于最终朝向）。
// 设计依据：docs/design/03-non-electrical-business.md §3.5 与 GitHub issue #42。
using UnityEngine;
using Framework.Runtime.Foundation;
using Framework.Runtime.Roam.InputController.Common.InputSystem;

namespace Framework.Runtime.Roam.InputController.FirstPersonController
{
    /// <summary>
    /// 第一人称控制器。挂载在主相机上（主相机即玩家根，位于视点高度），
    /// 由 CharacterController 推动物理移动，读取 StarterAssetsInputs 的 move/look/jump/sprint/zoomDelta。
    /// 不创建新相机、不使用旧输入系统；移动与旋转公式沿用参考实现，FOV 缩放由基类作用于主相机。
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    [RequireComponent(typeof(StarterAssetsInputs))]
    public sealed class FirstPersonController : InputControllerBase
    {
        // 玩家与视角参数
        [Header("玩家")]
        /// <summary>行走速度（米/秒）。</summary>
        public float MoveSpeed = 4.0f;

        /// <summary>冲刺速度（米/秒）。</summary>
        public float SprintSpeed = 6.0f;

        /// <summary>视角旋转倍率，与 InputControllerBase.mouseSensitive 相乘。</summary>
        public float RotationSpeed = 1.0f;

        /// <summary>加速/减速速率。</summary>
        public float SpeedChangeRate = 10.0f;

        [Space(10)]
        /// <summary>可跳跃高度（米）。</summary>
        public float JumpHeight = 1.2f;

        /// <summary>自定义重力加速度（米/秒平方），参考约定为负值。</summary>
        public float Gravity = -15.0f;

        [Space(10)]
        /// <summary>再次跳跃前的冷却时间（秒）。</summary>
        public float JumpTimeout = 0.1f;

        /// <summary>进入下落状态前的宽限时间（秒）。</summary>
        public float FallTimeout = 0.15f;

        // 地面检测参数
        [Header("玩家地面检测")]
        /// <summary>球体检测的着地结果（不使用 CharacterController.isGrounded）。</summary>
        public bool Grounded = true;

        /// <summary>着地球体相对脚底的偏移；参考语义为球心 = 脚底 - GroundedOffset。</summary>
        public float GroundedOffset = -0.14f;

        /// <summary>着地球体半径（米），应与 CharacterController.radius 匹配。</summary>
        public float GroundedRadius = 0.5f;

        /// <summary>可作为地面的物理层；默认排除第 2 层（Roam 临时占用的玩家层）。</summary>
        public LayerMask GroundLayers = ~(1 << 2);

        /// <summary>相机相对脚底的高度（米）；主相机同时作为玩家根时用于换算脚底与视点。</summary>
        public float EyeHeight = 1.7f;

        [Header("瞬移")]
        /// <summary>传送时是否重置垂直速度。</summary>
        public bool ResetVerticalVelocityOnTeleport = true;

        /// <summary>传送后是否立即重新执行地面检测。</summary>
        public bool ImmediateGroundedCheck = true;

        // 常量
        private const float LookThreshold = 0.01f;

        // 私有参数
        private CharacterController _controller;
        private StarterAssetsInputs _input;
        private float _cameraTargetPitch;
        private float _playerYaw;
        private float _speed;
        private float _rotationVelocity;
        private float _verticalVelocity;
        private const float TerminalVelocity = 53.0f;
        private float _jumpTimeoutDelta;
        private float _fallTimeoutDelta;

        // 公开参数
        /// <summary>当前俯仰角（度，Unity 欧拉 X 约定：正值朝下、负值朝上），限制在上下钳制之间。</summary>
        public float CameraTargetPitch
        {
            get { return _cameraTargetPitch; }
        }

        /// <summary>当前根物体偏航角（度，归一化到 [-180, 180]）。</summary>
        public float PlayerYaw
        {
            get { return _playerYaw; }
        }

        /// <summary>当前垂直速度（米/秒）。</summary>
        public float VerticalVelocity
        {
            get { return _verticalVelocity; }
        }

        /// <summary>当前水平移动速度（米/秒，平滑后的内部值）。</summary>
        public float CurrentSpeed
        {
            get { return _speed; }
        }

        /// <summary>
        /// 参考 CinemachineCameraTarget 的适配替代：没有虚拟相机与独立目标子物体，
        /// 主相机自身同时承载玩家根的偏航与观察俯仰，最终旋转为 Euler(pitch, yaw, 0)。
        /// </summary>
        public Transform CameraTarget
        {
            get { return transform; }
        }

        // 生命周期
        /// <summary>
        /// 显式初始化：缓存 CharacterController 与 StarterAssetsInputs，绑定主相机并重置移动/计时状态。
        /// 参考实现的 DelayInit/Start 轮询由该入口替代。
        /// </summary>
        /// <param name="cameraService">阶段 1 相机服务。</param>
        /// <param name="logger">可选日志门面。</param>
        public override void Initialize(ICameraService cameraService, IFoundationLogger logger = null)
        {
            _controller = GetComponent<CharacterController>();
            _input = GetComponent<StarterAssetsInputs>();
            if (_controller == null)
            {
                throw new System.InvalidOperationException("FirstPersonController requires CharacterController");
            }

            if (_input == null)
            {
                throw new System.InvalidOperationException("FirstPersonController requires StarterAssetsInputs");
            }

            base.Initialize(cameraService, logger);
            _speed = 0f;
            _rotationVelocity = 0f;
            _verticalVelocity = 0f;
            _jumpTimeoutDelta = JumpTimeout;
            _fallTimeoutDelta = FallTimeout;
            _cameraTargetPitch = 0f;
            _playerYaw = NormalizeYaw(transform.eulerAngles.y);
            IsMoving = false;
            GroundedCheck();
        }

        /// <summary>参考 Start 的组件缓存兜底；显式 Initialize 已缓存时不重复重置。</summary>
        private void Start()
        {
            if (_controller == null)
            {
                _controller = GetComponent<CharacterController>();
            }

            if (_input == null)
            {
                _input = GetComponent<StarterAssetsInputs>();
            }

            if (!IsInitialized)
            {
                _jumpTimeoutDelta = JumpTimeout;
                _fallTimeoutDelta = FallTimeout;
            }
        }

        /// <summary>参考结构每帧入口：仅 IsActive 且组件就绪时执行一帧移动/视角逻辑。</summary>
        protected override void Update()
        {
            base.Update();
            if (!isActive || _controller == null || _input == null)
            {
                return;
            }

            UpdateFrame(Time.deltaTime);
        }

        /// <summary>参考实现 LateUpdate：仅启用且组件就绪时应用视角旋转（鼠标增量不乘 deltaTime）。</summary>
        private void LateUpdate()
        {
            if (!isActive || _controller == null || _input == null)
            {
                return;
            }

            CameraRotation();
        }

        /// <summary>组件销毁时由基类停止缩放协程并恢复缓存的默认 FOV，确保退出不残留缩放状态。</summary>
        protected override void OnDestroy()
        {
            base.OnDestroy();
        }

        /// <summary>
        /// 以给定时间步确定性执行一帧 Update+LateUpdate 逻辑（含真实 CharacterController.Move 与球体地面检测）。
        /// 供 PlayMode 测试关闭自动 Update（IsActive=false）后驱动；正常运行时由 Unity 生命周期调用。
        /// </summary>
        /// <param name="deltaTime">时间步（秒），须为正有限值。</param>
        public void Step(float deltaTime)
        {
            if (_controller == null || _input == null || deltaTime <= 0f ||
                float.IsNaN(deltaTime) || float.IsInfinity(deltaTime))
            {
                return;
            }

            UpdateFrame(deltaTime);
            CameraRotation();
        }

        // 公开方法
        /// <summary>
        /// 瞬移到目标相机位姿：可选先做障碍物球体检测；关闭 CharacterController 后设置位置与旋转，
        /// 同步俯仰/偏航，按配置重置垂直速度并立即检测着地，最后恢复控制器启用状态。
        /// </summary>
        /// <param name="targetPosition">目标相机世界位置（视点高度）。</param>
        /// <param name="targetRotation">目标世界旋转；取欧拉 X 为俯仰、Y 为偏航，俯仰会被钳制。</param>
        /// <param name="obstacleLayers">可选障碍物层掩码；为空时不做障碍物检测。</param>
        /// <param name="checkRadius">障碍物检测球半径（米）。</param>
        /// <returns>成功传送返回 true；障碍物阻挡或组件缺失返回 false。</returns>
        public bool Teleport(Vector3 targetPosition, Quaternion targetRotation, LayerMask? obstacleLayers = null,
            float checkRadius = 0.5f)
        {
            if (_controller == null)
            {
                logger.Warn("Roam", "teleport ignored: CharacterController is missing");
                return false;
            }

            if (obstacleLayers.HasValue && Physics.CheckSphere(targetPosition, checkRadius,
                    obstacleLayers.Value, QueryTriggerInteraction.Ignore))
            {
                logger.Warn("Roam", "teleport cancelled: obstacle at target position");
                return false;
            }

            var wasEnabled = _controller.enabled;
            _controller.enabled = false;
            transform.SetPositionAndRotation(targetPosition, targetRotation);
            _cameraTargetPitch = ClampAngle(Mathf.DeltaAngle(0f, targetRotation.eulerAngles.x),
                BottomClamp, TopClamp);
            _playerYaw = NormalizeYaw(targetRotation.eulerAngles.y);
            transform.rotation = Quaternion.Euler(_cameraTargetPitch, _playerYaw, 0f);
            _rotationVelocity = 0f;
            Physics.SyncTransforms();

            if (ResetVerticalVelocityOnTeleport)
            {
                _verticalVelocity = 0f;
            }

            if (ImmediateGroundedCheck)
            {
                GroundedCheck();
            }

            _controller.enabled = wasEnabled;
            return true;
        }

        /// <summary>把控制器传送到目标 Transform 的位姿（位置为相机视点，旋转 X/Y 为俯仰/偏航）。</summary>
        /// <param name="target">目标位姿；为 null 时忽略。</param>
        public override void Transport(Transform target)
        {
            if (target != null)
            {
                Teleport(target.position, target.rotation);
            }
        }

        // 私有方法
        private void UpdateFrame(float deltaTime)
        {
            IsMoving = _input.move != Vector2.zero;
            ZoomHandle();
            JumpAndGravity(deltaTime);
            GroundedCheck();
            Move(deltaTime);
        }

        protected override float ReadZoomInput()
        {
            return _input != null ? _input.zoomDelta : 0f;
        }

        private void GroundedCheck()
        {
            // 主相机是玩家根且位于视点高度，因此先减去 EyeHeight 还原脚底，再套用参考的 GroundedOffset 语义。
            var feetY = transform.position.y - EyeHeight;
            var spherePosition = new Vector3(transform.position.x, feetY - GroundedOffset, transform.position.z);
            Grounded = Physics.CheckSphere(spherePosition, GroundedRadius, GroundLayers, QueryTriggerInteraction.Ignore);
        }

        private void CameraRotation()
        {
            if (_input == null)
            {
                return;
            }

            if (_input.look.sqrMagnitude >= LookThreshold)
            {
                // 指针拖拽已在 feeder 中反相 Y 并作为鼠标增量传入；鼠标视角不乘 Time.deltaTime。
                var deltaTimeMultiplier = IsCurrentDeviceMouse ? 1.0f : Time.deltaTime;
                // 增量在已钳制区间内直接累加并夹取，不能对大增量先做 360 取模（会把向上拖拽翻成向下）。
                _cameraTargetPitch = Mathf.Clamp(
                    _cameraTargetPitch + _input.look.y * mouseSensitive * RotationSpeed * deltaTimeMultiplier,
                    BottomClamp, TopClamp);
                _rotationVelocity = _input.look.x * mouseSensitive * RotationSpeed * deltaTimeMultiplier;
                _playerYaw = NormalizeYaw(_playerYaw + _rotationVelocity);

                // 没有 CinemachineCameraTarget：主相机自身即俯仰目标，把偏航（玩家根）与俯仰合成到世界旋转。
                transform.rotation = Quaternion.Euler(_cameraTargetPitch, _playerYaw, 0f);
            }
        }

        private void Move(float deltaTime)
        {
            var targetSpeed = _input.sprint ? SprintSpeed : MoveSpeed;
            if (_input.move == Vector2.zero)
            {
                targetSpeed = 0.0f;
            }

            var currentHorizontalSpeed = new Vector3(_controller.velocity.x, 0.0f, _controller.velocity.z).magnitude;
            const float speedOffset = 0.1f;
            var inputMagnitude = _input.analogMovement ? _input.move.magnitude : 1f;
            if (currentHorizontalSpeed < targetSpeed - speedOffset ||
                currentHorizontalSpeed > targetSpeed + speedOffset)
            {
                _speed = Mathf.Lerp(currentHorizontalSpeed, targetSpeed * inputMagnitude,
                    deltaTime * SpeedChangeRate);
                _speed = Mathf.Round(_speed * 1000f) / 1000f;
            }
            else
            {
                _speed = targetSpeed;
            }

            var inputDirection = Vector3.zero;
            if (_input.move != Vector2.zero)
            {
                // 根上同时含俯仰，移动只能使用偏航方向的水平基向量，避免抬头/低头时移动带垂直分量。
                var heading = Quaternion.Euler(0f, _playerYaw, 0f);
                inputDirection = heading * Vector3.right * _input.move.x + heading * Vector3.forward * _input.move.y;
            }

            _controller.Move(inputDirection.normalized * (_speed * deltaTime) +
                             new Vector3(0.0f, _verticalVelocity, 0.0f) * deltaTime);
        }

        private void JumpAndGravity(float deltaTime)
        {
            if (Grounded)
            {
                _fallTimeoutDelta = FallTimeout;
                if (_verticalVelocity < 0.0f)
                {
                    _verticalVelocity = -2f;
                }

                if (_input.jump && _jumpTimeoutDelta <= 0.0f && Gravity < 0f)
                {
                    _verticalVelocity = Mathf.Sqrt(JumpHeight * -2f * Gravity);
                }

                if (_jumpTimeoutDelta >= 0.0f)
                {
                    _jumpTimeoutDelta -= deltaTime;
                }
            }
            else
            {
                _jumpTimeoutDelta = JumpTimeout;
                if (_fallTimeoutDelta >= 0.0f)
                {
                    _fallTimeoutDelta -= deltaTime;
                }

                // 与参考一致：离地时消费跳跃状态，避免长按在空中落地瞬间立即再次起跳。
                _input.jump = false;
            }

            // 参考约定 Gravity 为负；终端速度封顶到 -TerminalVelocity，避免长时下落后重力无限累加。
            if (_verticalVelocity > -TerminalVelocity)
            {
                _verticalVelocity = Mathf.Max(_verticalVelocity + Gravity * deltaTime, -TerminalVelocity);
            }
        }

        private static float ClampAngle(float angle, float minimum, float maximum)
        {
            angle = Mathf.Repeat(angle + 180f, 360f) - 180f;
            return Mathf.Clamp(angle, minimum, maximum);
        }

        private static float NormalizeYaw(float yaw)
        {
            return Mathf.Repeat(yaw + 180f, 360f) - 180f;
        }

        private bool IsCurrentDeviceMouse
        {
            get
            {
                // 参考实现按 PlayerInput 控制方案区分鼠标/手柄；本项目无 PlayerInput，look 只来自指针拖拽。
                return true;
            }
        }

        private void OnDrawGizmosSelected()
        {
            var transparentGreen = new Color(0.0f, 1.0f, 0.0f, 0.35f);
            var transparentRed = new Color(1.0f, 0.0f, 0.0f, 0.35f);
            Gizmos.color = Grounded ? transparentGreen : transparentRed;
            var spherePosition = new Vector3(transform.position.x,
                transform.position.y - EyeHeight - GroundedOffset, transform.position.z);
            Gizmos.DrawSphere(spherePosition, GroundedRadius);
        }
    }
}
