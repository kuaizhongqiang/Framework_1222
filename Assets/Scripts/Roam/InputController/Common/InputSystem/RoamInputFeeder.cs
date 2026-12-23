// 漫游输入适配 feeder：每帧把阶段 1 IInputService 的键盘/指针快照换算为
// StarterAssetsInputs 的 move/look/jump/sprint/zoomDelta，是 FirstPersonController 的唯一输入来源。
// 参考来源（只读）：F:\Project\MCV_Module_0928\Assets\Scripts\InputController\Common\InputSystem\StarterAssetsInputs.cs
// 与 StarterAssets.inputactions 的输入处理；本文件替代 GlobalInputMgr/PlayerInput 的桥接职责。
// 设计依据：docs/design/03-non-electrical-business.md §3.5 与 GitHub issue #42。
using UnityEngine;
using UnityEngine.InputSystem;
using Framework.Runtime.Foundation;

namespace Framework.Runtime.Roam.InputController.Common.InputSystem
{
    /// <summary>
    /// 阶段 1 输入服务到 StarterAssetsInputs 的适配器。键位：WASD/方向键移动、按住鼠标左键拖拽视角、
    /// Space 跳跃、Shift 冲刺、鼠标滚轮或 =/-、PageUp/PageDown 缩放。
    /// 滚轮通道在阶段 1 IInputService 中缺失，仅在此适配文件读取 Mouse.current.scroll 并立即写入缓存，
    /// 控制器本身不直接读取任何 Input System 设备。挂载后按 DefaultExecutionOrder 先于控制器 Update 执行。
    /// </summary>
    [DefaultExecutionOrder(-100)]
    [RequireComponent(typeof(StarterAssetsInputs))]
    public sealed class RoamInputFeeder : MonoBehaviour
    {
        // 常量
        /// <summary>Input System 鼠标滚轮每格原始增量，用于把原始值换算为格数。</summary>
        public const float WheelUnitsPerNotch = 120f;

        // 公开参数
        /// <summary>是否在 Unity Update 中自动采集输入；测试可设为 false 后手动调用 Feed。</summary>
        public bool AutomaticUpdate { get; set; } = true;

        /// <summary>是否读取鼠标滚轮（Input System 设备通道）；关闭后仍可用键盘缩放，测试可关闭以隔离设备。</summary>
        public bool ReadDeviceWheel { get; set; } = true;

        // 私有参数
        private IInputService _inputService;
        private StarterAssetsInputs _inputs;
        private bool _running;
        private Vector2 _lastPointerPosition;
        private bool _pointerWasHeld;

        // 生命周期
        private void Update()
        {
            if (AutomaticUpdate)
            {
                Feed();
            }
        }

        private void OnDestroy()
        {
            Shutdown();
        }

        // 公开方法
        /// <summary>绑定阶段 1 输入服务与输入缓存；重复初始化会先停止上一次绑定。</summary>
        /// <param name="inputService">阶段 1 输入服务。</param>
        /// <param name="inputs">同一物体上的 StarterAssetsInputs；为 null 时自动取组件。</param>
        /// <exception cref="System.ArgumentNullException">输入服务为 null 或物体缺少 StarterAssetsInputs。</exception>
        public void Initialize(IInputService inputService, StarterAssetsInputs inputs = null)
        {
            if (inputService == null)
            {
                throw new System.ArgumentNullException(nameof(inputService));
            }

            if (_running)
            {
                Shutdown();
            }

            _inputs = inputs != null ? inputs : GetComponent<StarterAssetsInputs>();
            if (_inputs == null)
            {
                throw new System.ArgumentNullException(nameof(inputs), "StarterAssetsInputs is required");
            }

            _inputService = inputService;
            var pointer = inputService.Pointer;
            _lastPointerPosition = pointer != null ? pointer.Position : Vector2.zero;
            _pointerWasHeld = false;
            _running = true;
        }

        /// <summary>停止适配并清空输入缓存；不会修改阶段 1 输入服务本身的控制方案。</summary>
        public void Shutdown()
        {
            _running = false;
            _inputService = null;
            if (_inputs != null)
            {
                _inputs.ClearAllInputs();
            }

            _inputs = null;
            _pointerWasHeld = false;
            _lastPointerPosition = Vector2.zero;
        }

        /// <summary>
        /// 采集一帧输入并写入 StarterAssetsInputs：键盘移动为数字量，拖拽视角为像素增量并反相 Y，
        /// 指针首帧按下不产生跳变；跳跃/冲刺为保持状态；缩放为滚轮格数或键盘单次按下。
        /// </summary>
        public void Feed()
        {
            if (!_running || _inputService == null || _inputs == null)
            {
                return;
            }

            var keyboard = _inputService.Keyboard;
            var pointer = _inputService.Pointer;

            var forward = 0f;
            var strafe = 0f;
            var jump = false;
            var sprint = false;
            if (keyboard != null)
            {
                if (keyboard.IsHeld(KeyCode.W) || keyboard.IsHeld(KeyCode.UpArrow))
                {
                    forward += 1f;
                }

                if (keyboard.IsHeld(KeyCode.S) || keyboard.IsHeld(KeyCode.DownArrow))
                {
                    forward -= 1f;
                }

                if (keyboard.IsHeld(KeyCode.D) || keyboard.IsHeld(KeyCode.RightArrow))
                {
                    strafe += 1f;
                }

                if (keyboard.IsHeld(KeyCode.A) || keyboard.IsHeld(KeyCode.LeftArrow))
                {
                    strafe -= 1f;
                }

                jump = keyboard.IsHeld(KeyCode.Space);
                sprint = keyboard.IsHeld(KeyCode.LeftShift) || keyboard.IsHeld(KeyCode.RightShift);
            }

            var look = Vector2.zero;
            if (pointer != null)
            {
                // 只在连续保持拖拽时给出增量，避免刚按下时从上次位置跳变。
                if (pointer.Held && _pointerWasHeld)
                {
                    var delta = pointer.Position - _lastPointerPosition;
                    // 与参考 StarterAssets 的 Look 动作 InvertVector2(invertY=true) 对齐：向上拖拽得到负 Y，
                    // FirstPersonController 按参考公式累加后表现为抬头。
                    look = new Vector2(delta.x, -delta.y);
                }

                _lastPointerPosition = pointer.Position;
                _pointerWasHeld = pointer.Held;
            }
            else
            {
                _pointerWasHeld = false;
            }

            var rawWheel = 0f;
            if (ReadDeviceWheel)
            {
                var mouse = Mouse.current;
                if (mouse != null)
                {
                    rawWheel = mouse.scroll.ReadValue().y;
                }
            }

            _inputs.MoveInput(new Vector2(Mathf.Clamp(strafe, -1f, 1f), Mathf.Clamp(forward, -1f, 1f)));
            _inputs.LookInput(look);
            _inputs.JumpInput(jump);
            _inputs.SprintInput(sprint);
            _inputs.ZoomInput(ResolveZoomDelta(keyboard, rawWheel));
        }

        // 静态方法
        /// <summary>把 Input System 滚轮原始增量换算为格数；正数表示向前滚动（放大视角）。</summary>
        /// <param name="rawScroll">Mouse.scroll.ReadValue().y 原始值。</param>
        /// <returns>滚轮格数（可为小数）。</returns>
        public static float WheelScrollToZoomDelta(float rawScroll)
        {
            if (float.IsNaN(rawScroll) || float.IsInfinity(rawScroll))
            {
                return 0f;
            }

            return rawScroll / WheelUnitsPerNotch;
        }

        /// <summary>合并滚轮格数与键盘缩放按键，得到本帧缩放增量；键盘 =/+、PageUp 放大，-、PageDown 缩小。</summary>
        /// <param name="keyboard">阶段 1 键盘快照，可为 null。</param>
        /// <param name="rawWheelScroll">滚轮原始增量。</param>
        /// <returns>以格数为单位的缩放增量。</returns>
        public static float ResolveZoomDelta(KeyboardSnapshot keyboard, float rawWheelScroll)
        {
            var zoom = WheelScrollToZoomDelta(rawWheelScroll);
            if (keyboard == null)
            {
                return zoom;
            }

            if (keyboard.WasPressed(KeyCode.Equals) || keyboard.WasPressed(KeyCode.KeypadPlus) ||
                keyboard.WasPressed(KeyCode.PageUp))
            {
                zoom += 1f;
            }

            if (keyboard.WasPressed(KeyCode.Minus) || keyboard.WasPressed(KeyCode.KeypadMinus) ||
                keyboard.WasPressed(KeyCode.PageDown))
            {
                zoom -= 1f;
            }

            return zoom;
        }
    }
}
