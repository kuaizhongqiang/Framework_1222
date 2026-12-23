using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public enum CameraControlSuite
    {
        None,
        Fps,
        Focus,
        Third
    }

    public enum InteractionKind
    {
        PointerDown,
        PointerUp,
        Click
    }

    public interface IInteractable
    {
        string InteractableId { get; }
        void OnInteraction(in InteractionEvent evt);
    }

    public readonly struct InteractionEvent
    {
        // 公开参数
        public InteractionKind Kind { get; }
        public IInteractable Target { get; }
        public Vector2 ScreenPosition { get; }

        public InteractionEvent(InteractionKind kind, IInteractable target, Vector2 screenPosition)
        {
            Kind = kind;
            Target = target;
            ScreenPosition = screenPosition;
        }
    }

    public sealed class PointerSnapshot
    {
        // 公开参数
        public Vector2 Position { get; }
        public bool DownThisFrame { get; }
        public bool UpThisFrame { get; }
        public bool Held { get; }

        public PointerSnapshot(Vector2 position, bool downThisFrame, bool upThisFrame, bool held)
        {
            Position = position;
            DownThisFrame = downThisFrame;
            UpThisFrame = upThisFrame;
            Held = held;
        }
    }

    public sealed class KeyboardSnapshot
    {
        // 公开参数
        public HashSet<KeyCode> DownThisFrame { get; }
        public HashSet<KeyCode> Held { get; }

        public KeyboardSnapshot(HashSet<KeyCode> downThisFrame, HashSet<KeyCode> held)
        {
            DownThisFrame = downThisFrame ?? new HashSet<KeyCode>();
            Held = held ?? new HashSet<KeyCode>();
        }

        // 公开方法
        public bool WasPressed(KeyCode key)
        {
            return DownThisFrame.Contains(key);
        }

        public bool IsHeld(KeyCode key)
        {
            return Held.Contains(key);
        }
    }

    public interface IInputPollSource
    {
        PointerSnapshot Pointer { get; }
        KeyboardSnapshot Keyboard { get; }
    }

    public interface IInteractablePicker
    {
        bool TryPick(Vector2 screenPosition, out IInteractable target);
    }

    public interface IInputService : IFoundationService
    {
        PointerSnapshot Pointer { get; }
        KeyboardSnapshot Keyboard { get; }
        CameraControlSuite ActiveCameraControlSuite { get; }
        void RegisterInteractable(IInteractable target);
        void UnregisterInteractable(IInteractable target);
        void SetCameraControlSuite(CameraControlSuite suite);
        bool TryPickInteractable(Vector2 screenPosition, out IInteractable target);
        event Action<InteractionEvent> Interaction;
    }
}
