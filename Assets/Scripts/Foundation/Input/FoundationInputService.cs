using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public sealed class UnityInputPollSource : IInputPollSource
    {
        // 公开参数
        public PointerSnapshot Pointer
        {
            get
            {
                return new PointerSnapshot(
                    Input.mousePosition,
                    Input.GetMouseButtonDown(0),
                    Input.GetMouseButtonUp(0),
                    Input.GetMouseButton(0));
            }
        }

        public KeyboardSnapshot Keyboard
        {
            get
            {
                var down = new HashSet<KeyCode>();
                var held = new HashSet<KeyCode>();
                var values = Enum.GetValues(typeof(KeyCode));
                for (var i = 0; i < values.Length; i++)
                {
                    var key = (KeyCode)values.GetValue(i);
                    if (Input.GetKeyDown(key))
                    {
                        down.Add(key);
                    }

                    if (Input.GetKey(key))
                    {
                        held.Add(key);
                    }
                }

                return new KeyboardSnapshot(down, held);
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

    public sealed class FoundationInputService : MonoBehaviour, IInputService
    {
        // 序列化参数
        [SerializeField] private bool pollInUpdate = true;

        // 公开参数
        public string ServiceName
        {
            get { return "Input"; }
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
        private IFoundationLogger _logger;
        private CameraControlSuite _suite = CameraControlSuite.None;
        private PointerSnapshot _pointer = new PointerSnapshot(Vector2.zero, false, false, false);
        private KeyboardSnapshot _keyboard = new KeyboardSnapshot(null, null);
        private string _downTargetId;
        private bool _initialized;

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

        private void OnDestroy()
        {
            Shutdown();
        }

        // 公开方法
        public void SetDependencies(IInputPollSource pollSource, IInteractablePicker picker, IFoundationLogger logger)
        {
            if (_initialized)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            _pollSource = pollSource;
            _picker = picker;
            _logger = logger;
        }

        public void Initialize()
        {
            if (_initialized)
            {
                return;
            }

            if (_pollSource == null)
            {
                _pollSource = new UnityInputPollSource();
            }

            _initialized = true;
        }

        public void Shutdown()
        {
            _interactables.Clear();
            _suite = CameraControlSuite.None;
            if (Interaction != null)
            {
                foreach (var handler in Interaction.GetInvocationList())
                {
                    Interaction -= (Action<InteractionEvent>)handler;
                }
            }

            _initialized = false;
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
            if (!_initialized)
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
            if (evt.Target != null && _logger != null)
            {
                _logger.Info("Input", "interaction " + evt.Kind + " on " + evt.Target.InteractableId);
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
