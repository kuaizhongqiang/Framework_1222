// 输入服务实现：InputSystemPollSource（新 Input System 轮询源）、CameraRaycastPicker（相机射线拾取器）
// 与 FoundationInputService（每帧轮询、交互对象注册/拾取、悬停跟踪、按下/抬起/点击判定与事件分发）。
using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Framework.Runtime.Foundation
{
    /// <summary>
    /// 基于新 Input System 的输入轮询源：鼠标左键作为指针按键（按下/抬起/保持），
    /// 键盘遍历 allKeys 并将 Input System 的 Key 映射为 Unity KeyCode。
    /// </summary>
    public sealed class InputSystemPollSource : IInputPollSource
    {
        // 公开参数
        public PointerSnapshot Pointer
        {
            get
            {
                var mouse = Mouse.current;
                if (mouse == null)
                {
                    return new PointerSnapshot(Vector2.zero, false, false, false);
                }

                var leftButton = mouse.leftButton;
                return new PointerSnapshot(
                    mouse.position.ReadValue(),
                    leftButton.wasPressedThisFrame,
                    leftButton.wasReleasedThisFrame,
                    leftButton.isPressed);
            }
        }

        public KeyboardSnapshot Keyboard
        {
            get
            {
                var down = new HashSet<KeyCode>();
                var held = new HashSet<KeyCode>();
                var keyboard = UnityEngine.InputSystem.Keyboard.current;
                if (keyboard == null)
                {
                    return new KeyboardSnapshot(down, held);
                }

                var keys = keyboard.allKeys;
                for (var i = 0; i < keys.Count; i++)
                {
                    var control = keys[i];
                    if (control == null)
                    {
                        continue;
                    }

                    KeyCode keyCode;
                    if (!TryMapKeyCode(control.keyCode, out keyCode))
                    {
                        continue;
                    }

                    if (control.wasPressedThisFrame)
                    {
                        down.Add(keyCode);
                    }

                    if (control.isPressed)
                    {
                        held.Add(keyCode);
                    }
                }

                return new KeyboardSnapshot(down, held);
            }
        }

        // 私有方法
        /// <summary>
        /// 把 Input System 的 Key 枚举映射为 KeyCode：手工映射名称差异键（Enter/ContextMenu/Meta/Digit/Numpad），
        /// 其余交给 Enum.TryParse（Key 与 KeyCode 同名键直接对应）；Key.None 返回 false。
        /// </summary>
        private static bool TryMapKeyCode(Key key, out KeyCode keyCode)
        {
            switch (key)
            {
                case Key.None:
                    keyCode = KeyCode.None;
                    return false;
                case Key.Enter:
                    keyCode = KeyCode.Return;
                    return true;
                case Key.ContextMenu:
                    keyCode = KeyCode.Menu;
                    return true;
                case Key.LeftMeta:
                    keyCode = KeyCode.LeftCommand;
                    return true;
                case Key.RightMeta:
                    keyCode = KeyCode.RightCommand;
                    return true;
                case Key.Digit0:
                    keyCode = KeyCode.Alpha0;
                    return true;
                case Key.Digit1:
                    keyCode = KeyCode.Alpha1;
                    return true;
                case Key.Digit2:
                    keyCode = KeyCode.Alpha2;
                    return true;
                case Key.Digit3:
                    keyCode = KeyCode.Alpha3;
                    return true;
                case Key.Digit4:
                    keyCode = KeyCode.Alpha4;
                    return true;
                case Key.Digit5:
                    keyCode = KeyCode.Alpha5;
                    return true;
                case Key.Digit6:
                    keyCode = KeyCode.Alpha6;
                    return true;
                case Key.Digit7:
                    keyCode = KeyCode.Alpha7;
                    return true;
                case Key.Digit8:
                    keyCode = KeyCode.Alpha8;
                    return true;
                case Key.Digit9:
                    keyCode = KeyCode.Alpha9;
                    return true;
                case Key.NumpadEnter:
                    keyCode = KeyCode.KeypadEnter;
                    return true;
                case Key.NumpadDivide:
                    keyCode = KeyCode.KeypadDivide;
                    return true;
                case Key.NumpadMultiply:
                    keyCode = KeyCode.KeypadMultiply;
                    return true;
                case Key.NumpadPlus:
                    keyCode = KeyCode.KeypadPlus;
                    return true;
                case Key.NumpadMinus:
                    keyCode = KeyCode.KeypadMinus;
                    return true;
                case Key.NumpadPeriod:
                    keyCode = KeyCode.KeypadPeriod;
                    return true;
                case Key.NumpadEquals:
                    keyCode = KeyCode.KeypadEquals;
                    return true;
                case Key.Numpad0:
                    keyCode = KeyCode.Keypad0;
                    return true;
                case Key.Numpad1:
                    keyCode = KeyCode.Keypad1;
                    return true;
                case Key.Numpad2:
                    keyCode = KeyCode.Keypad2;
                    return true;
                case Key.Numpad3:
                    keyCode = KeyCode.Keypad3;
                    return true;
                case Key.Numpad4:
                    keyCode = KeyCode.Keypad4;
                    return true;
                case Key.Numpad5:
                    keyCode = KeyCode.Keypad5;
                    return true;
                case Key.Numpad6:
                    keyCode = KeyCode.Keypad6;
                    return true;
                case Key.Numpad7:
                    keyCode = KeyCode.Keypad7;
                    return true;
                case Key.Numpad8:
                    keyCode = KeyCode.Keypad8;
                    return true;
                case Key.Numpad9:
                    keyCode = KeyCode.Keypad9;
                    return true;
                default:
                    return Enum.TryParse(key.ToString(), out keyCode);
            }
        }
    }

    /// <summary>
    /// 相机射线拾取器：登记交互对象时记录其根 Transform 实例 ID -> 交互对象；
    /// 拾取时从相机主相机发射射线，命中 Collider 后自命中 Transform 向上回溯祖先，
    /// 返回最近的已注册交互对象（Collider 挂在子物体或嵌套交互物均可命中）。
    /// </summary>
    public sealed class CameraRaycastPicker : IInteractablePicker
    {
        // 私有参数
        private readonly ICameraService _cameraService;
        // WHY: 按交互物根 Transform 而非 Collider 实例 ID 建表，模型碰撞体挂在子物体时射线命中仍可回溯到交互物；
        // 嵌套交互物（如连线点挂在元素下）向上回溯时最深注册者先命中。
        private readonly Dictionary<int, IInteractable> _rootMap = new Dictionary<int, IInteractable>();

        public CameraRaycastPicker(ICameraService cameraService)
        {
            _cameraService = cameraService;
        }

        // 公开方法
        public void Register(IInteractable target)
        {
            var component = target as Component;
            if (component == null)
            {
                return;
            }

            _rootMap[component.transform.GetInstanceID()] = target;
        }

        public void Unregister(IInteractable target)
        {
            var component = target as Component;
            if (component == null)
            {
                return;
            }

            _rootMap.Remove(component.transform.GetInstanceID());
        }

        public bool TryPick(Vector2 screenPosition, out IInteractable target)
        {
            target = null;
            var camera = _cameraService != null ? _cameraService.MainCamera : null;
            if (camera == null || _rootMap.Count == 0)
            {
                return false;
            }

            Ray ray = camera.ScreenPointToRay(screenPosition);
            RaycastHit hit;
            if (!Physics.Raycast(ray, out hit))
            {
                return false;
            }

            var node = hit.collider.transform;
            while (node != null)
            {
                if (_rootMap.TryGetValue(node.GetInstanceID(), out target))
                {
                    return true;
                }

                node = node.parent;
            }

            return false;
        }
    }

    /// <summary>
    /// 输入服务：每帧通过轮询源采集指针/键盘快照，按指针坐标拾取交互对象并产生进入/离开/按下/抬起/点击事件。
    /// 点击判定：按下与抬起都命中同一个交互对象（按 InteractableId 比较）。
    /// </summary>
    public sealed class FoundationInputService : FoundationServiceBase<IInputService>, IInputService
    {
        // 序列化参数
        [SerializeField] private bool pollInUpdate = true;

        // 公开参数
        /// <summary>初始化顺序 50，位于相机服务之后、资产服务之前。</summary>
        public override int InitializationOrder
        {
            get { return 50; }
        }

        public PointerSnapshot Pointer
        {
            get { return _pointer; }
        }

        public KeyboardSnapshot Keyboard
        {
            get { return _keyboard; }
        }

        public CameraControlSuite ActiveCameraControlSuite
        {
            get { return _suite; }
        }

        // 私有参数
        private readonly Dictionary<string, IInteractable> _interactables =
            new Dictionary<string, IInteractable>();
        private IInputPollSource _pollSource;
        private IInteractablePicker _picker;
        private CameraControlSuite _suite = CameraControlSuite.None;
        private PointerSnapshot _pointer = new PointerSnapshot(Vector2.zero, false, false, false);
        private KeyboardSnapshot _keyboard = new KeyboardSnapshot(null, null);
        // 本次按下命中的对象标识，用于抬起时判定是否构成点击。
        private string _downTargetId;
        // 当前悬停目标（最近一帧拾取命中且仍登记的对象），用于产生进入/离开事件。
        private IInteractable _hoveredTarget;

        // 事件
        public event Action<InteractionEvent> Interaction;

        // 生命周期
        private void Update()
        {
            if (pollInUpdate)
            {
                Poll();
            }
        }

        // 公开方法
        /// <summary>注入轮询源、拾取器与日志；必须在 Initialize 之前（Created 状态）调用。</summary>
        public void SetDependencies(IInputPollSource pollSource, IInteractablePicker picker, IFoundationLogger logger)
        {
            if (LifecycleState != FoundationServiceState.Created)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            _pollSource = pollSource;
            _picker = picker;
            SetLogger(logger);
        }

        /// <summary>绑定阶段：未注入拾取器时，从服务定位器取相机服务创建默认射线拾取器（相机服务可能尚未就绪）。</summary>
        protected override void OnBind()
        {
            if (_picker == null)
            {
                var camera = FoundationServices.Get<ICameraService>();
                if (camera != null)
                {
                    _picker = new CameraRaycastPicker(camera);
                    // WHY: 交互物可能在拾取器创建前就已登记（如启动场景物体早于服务 Initialize 的 Awake），
                    // 补登记一次，避免这些对象永远进不了拾取表。
                    var colliderPicker = _picker as CameraRaycastPicker;
                    if (colliderPicker != null)
                    {
                        foreach (var interactable in _interactables.Values)
                        {
                            colliderPicker.Register(interactable);
                        }
                    }
                }
            }
        }

        /// <summary>初始化：无轮询源时使用 InputSystemPollSource。</summary>
        protected override void OnInitialize()
        {
            if (_pollSource == null)
            {
                _pollSource = new InputSystemPollSource();
            }
        }

        protected override void OnShutdown()
        {
            _interactables.Clear();
            _suite = CameraControlSuite.None;
            _downTargetId = null;
            _hoveredTarget = null;
            Interaction = null;
        }

        public void RegisterInteractable(IInteractable target)
        {
            if (target == null || string.IsNullOrEmpty(target.InteractableId))
            {
                throw new ArgumentException("interactable and its id must be valid");
            }

            _interactables[target.InteractableId] = target;
            var colliderPicker = _picker as CameraRaycastPicker;
            if (colliderPicker != null)
            {
                colliderPicker.Register(target);
            }
        }

        public void UnregisterInteractable(IInteractable target)
        {
            if (target == null)
            {
                return;
            }

            _interactables.Remove(target.InteractableId);
            // WHY: 悬停目标注销/销毁时静默清空，不派发离开事件（对象已不参与交互，不应再收到事件）。
            if (ReferenceEquals(_hoveredTarget, target))
            {
                _hoveredTarget = null;
            }

            var colliderPicker = _picker as CameraRaycastPicker;
            if (colliderPicker != null)
            {
                colliderPicker.Unregister(target);
            }
        }

        public void SetCameraControlSuite(CameraControlSuite suite)
        {
            if (_suite == suite)
            {
                return;
            }

            _suite = suite;
        }

        public bool TryPickInteractable(Vector2 screenPosition, out IInteractable target)
        {
            target = null;
            if (_picker == null)
            {
                return false;
            }

            IInteractable picked;
            if (!_picker.TryPick(screenPosition, out picked) || picked == null)
            {
                return false;
            }

            // 拾取结果必须仍在当前注册表中，且是同一实例，避免已注销对象被命中。
            IInteractable registered;
            if (!_interactables.TryGetValue(picked.InteractableId, out registered) || registered != picked)
            {
                return false;
            }

            target = picked;
            return true;
        }

        /// <summary>
        /// 采集一帧输入并分发交互事件：
        /// 悬停目标变化时先派发 PointerExit（旧目标）与 PointerEnter（新目标）；
        /// 按下时记录命中目标并发出 PointerDown；抬起时发出 PointerUp，若本次按下与抬起命中同一目标则再发出 Click。
        /// 服务未 Ready 时直接返回。
        /// </summary>
        public void Poll()
        {
            if (LifecycleState != FoundationServiceState.Ready)
            {
                return;
            }

            _pointer = _pollSource.Pointer;
            _keyboard = _pollSource.Keyboard;

            IInteractable target;
            var hit = TryPickInteractable(_pointer.Position, out target);

            // WHY: 悬停变化先于按下/抬起派发，保证同一帧内事件顺序为 进入 -> 按下 -> 抬起 -> 点击。
            var hover = hit ? target : null;
            if (!ReferenceEquals(_hoveredTarget, hover))
            {
                var previous = _hoveredTarget;
                _hoveredTarget = hover;
                if (previous != null)
                {
                    Dispatch(new InteractionEvent(InteractionKind.PointerExit, previous, _pointer.Position));
                }

                if (_hoveredTarget != null)
                {
                    Dispatch(new InteractionEvent(InteractionKind.PointerEnter, _hoveredTarget, _pointer.Position));
                }
            }

            if (_pointer.DownThisFrame)
            {
                _downTargetId = hit ? target.InteractableId : null;
                Dispatch(new InteractionEvent(InteractionKind.PointerDown, hit ? target : null, _pointer.Position));
            }

            if (_pointer.UpThisFrame)
            {
                var isClick = hit && _downTargetId == target.InteractableId;
                Dispatch(new InteractionEvent(InteractionKind.PointerUp, hit ? target : null, _pointer.Position));
                if (isClick)
                {
                    Dispatch(new InteractionEvent(InteractionKind.Click, target, _pointer.Position));
                }

                _downTargetId = null;
            }
        }

        // 工具方法
        /// <summary>分发交互事件：命中对象时记录日志并回调其 OnInteraction，然后触发 Interaction 事件。</summary>
        private void Dispatch(InteractionEvent evt)
        {
            if (evt.Target != null)
            {
                Logger.Info("Input", "interaction " + evt.Kind + " on " + evt.Target.InteractableId);
            }

            if (evt.Target != null)
            {
                evt.Target.OnInteraction(in evt);
            }

            var handler = Interaction;
            if (handler != null)
            {
                handler(evt);
            }
        }
    }
}
