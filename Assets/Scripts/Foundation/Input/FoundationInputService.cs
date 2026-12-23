using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Framework.Runtime.Foundation
{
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

    public sealed class CameraRaycastPicker : IInteractablePicker
    {
        // 私有参数
        private readonly ICameraService _cameraService;
        private readonly Dictionary<int, IInteractable> _colliderMap = new Dictionary<int, IInteractable>();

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

            var collider = component.GetComponent<Collider>();
            if (collider != null)
            {
                _colliderMap[collider.GetInstanceID()] = target;
            }
        }

        public void Unregister(IInteractable target)
        {
            var component = target as Component;
            if (component == null)
            {
                return;
            }

            var collider = component.GetComponent<Collider>();
            if (collider != null)
            {
                _colliderMap.Remove(collider.GetInstanceID());
            }
        }

        public bool TryPick(Vector2 screenPosition, out IInteractable target)
        {
            target = null;
            var camera = _cameraService != null ? _cameraService.MainCamera : null;
            if (camera == null || _colliderMap.Count == 0)
            {
                return false;
            }

            Ray ray = camera.ScreenPointToRay(screenPosition);
            RaycastHit hit;
            if (!Physics.Raycast(ray, out hit))
            {
                return false;
            }

            return _colliderMap.TryGetValue(hit.collider.GetInstanceID(), out target);
        }
    }

    public sealed class FoundationInputService : FoundationServiceBase<IInputService>, IInputService
    {
        // 序列化参数
        [SerializeField] private bool pollInUpdate = true;

        // 公开参数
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
        private string _downTargetId;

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

        protected override void OnBind()
        {
            if (_picker == null)
            {
                var camera = FoundationServices.Get<ICameraService>();
                if (camera != null)
                {
                    _picker = new CameraRaycastPicker(camera);
                }
            }
        }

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

            IInteractable registered;
            if (!_interactables.TryGetValue(picked.InteractableId, out registered) || registered != picked)
            {
                return false;
            }

            target = picked;
            return true;
        }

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
