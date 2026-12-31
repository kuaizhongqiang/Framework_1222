// 输入服务公共模型与契约：相机控制方案、交互类型与事件、指针/键盘快照、轮询源与拾取器扩展点、IInputService。
// 实现见 FoundationInputService.cs。
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    /// <summary>当前启用的相机控制方案（由上层玩法切换，输入服务只保存当前选择）。</summary>
    public enum CameraControlSuite
    {
        /// <summary>无相机控制。</summary>
        None,
        /// <summary>第一人称控制。</summary>
        Fps,
        /// <summary>焦点/旋转控制。</summary>
        Focus,
        /// <summary>第三人称控制。</summary>
        Third
    }

    /// <summary>交互事件类型。</summary>
    public enum InteractionKind
    {
        /// <summary>指针按下。</summary>
        PointerDown,
        /// <summary>指针抬起。</summary>
        PointerUp,
        /// <summary>在同一次按下与抬起都命中同一交互对象时生成的点击。</summary>
        Click,
        /// <summary>指针进入当前悬停目标（悬停目标变化时派发）。</summary>
        PointerEnter,
        /// <summary>指针离开上一悬停目标（悬停目标变化或清空时派发）。</summary>
        PointerExit
    }

    /// <summary>可交互对象契约：具有唯一标识并接收交互事件。</summary>
    public interface IInteractable
    {
        /// <summary>交互对象标识（注册键）。</summary>
        string InteractableId { get; }

        /// <summary>接收一次交互事件（按下、抬起或点击）。</summary>
        void OnInteraction(in InteractionEvent evt);
    }

    /// <summary>交互事件参数：类型、目标对象与屏幕位置。</summary>
    public readonly struct InteractionEvent
    {
        // 公开参数
        /// <summary>事件类型。</summary>
        public InteractionKind Kind { get; }

        /// <summary>命中的交互对象；未命中时为 null。</summary>
        public IInteractable Target { get; }

        /// <summary>触发时的指针屏幕坐标。</summary>
        public Vector2 ScreenPosition { get; }

        public InteractionEvent(InteractionKind kind, IInteractable target, Vector2 screenPosition)
        {
            Kind = kind;
            Target = target;
            ScreenPosition = screenPosition;
        }
    }

    /// <summary>单帧指针快照。</summary>
    public sealed class PointerSnapshot
    {
        // 公开参数
        /// <summary>指针屏幕位置。</summary>
        public Vector2 Position { get; }

        /// <summary>本帧是否刚按下。</summary>
        public bool DownThisFrame { get; }

        /// <summary>本帧是否刚抬起。</summary>
        public bool UpThisFrame { get; }

        /// <summary>当前是否保持按下。</summary>
        public bool Held { get; }

        public PointerSnapshot(Vector2 position, bool downThisFrame, bool upThisFrame, bool held)
        {
            Position = position;
            DownThisFrame = downThisFrame;
            UpThisFrame = upThisFrame;
            Held = held;
        }
    }

    /// <summary>单帧键盘快照：记录本帧新按下与当前保持按下的键集合。</summary>
    public sealed class KeyboardSnapshot
    {
        // 公开参数
        /// <summary>本帧新按下的键集合。</summary>
        public HashSet<KeyCode> DownThisFrame { get; }

        /// <summary>当前保持按下的键集合。</summary>
        public HashSet<KeyCode> Held { get; }

        public KeyboardSnapshot(HashSet<KeyCode> downThisFrame, HashSet<KeyCode> held)
        {
            DownThisFrame = downThisFrame ?? new HashSet<KeyCode>();
            Held = held ?? new HashSet<KeyCode>();
        }

        // 公开方法
        /// <summary>指定键是否在本帧刚被按下。</summary>
        public bool WasPressed(KeyCode key)
        {
            return DownThisFrame.Contains(key);
        }

        /// <summary>指定键当前是否保持按下。</summary>
        public bool IsHeld(KeyCode key)
        {
            return Held.Contains(key);
        }
    }

    /// <summary>输入轮询源扩展点：采集当前帧指针与键盘状态（默认实现对接新 Input System）。</summary>
    public interface IInputPollSource
    {
        /// <summary>采集当前指针快照。</summary>
        PointerSnapshot Pointer { get; }

        /// <summary>采集当前键盘快照。</summary>
        KeyboardSnapshot Keyboard { get; }
    }

    /// <summary>交互对象拾取器扩展点：把屏幕坐标转换为命中的交互对象（默认用相机射线检测 Collider）。</summary>
    public interface IInteractablePicker
    {
        /// <summary>尝试在屏幕位置拾取交互对象；未命中返回 false。</summary>
        bool TryPick(Vector2 screenPosition, out IInteractable target);
    }

    /// <summary>输入服务契约：提供每帧指针/键盘快照、相机控制方案、交互对象注册与拾取以及交互事件。</summary>
    public interface IInputService : IFoundationService
    {
        /// <summary>最近一帧的指针快照。</summary>
        PointerSnapshot Pointer { get; }

        /// <summary>最近一帧的键盘快照。</summary>
        KeyboardSnapshot Keyboard { get; }

        /// <summary>当前相机控制方案。</summary>
        CameraControlSuite ActiveCameraControlSuite { get; }

        /// <summary>登记交互对象，使其可通过拾取与交互事件被命中。</summary>
        void RegisterInteractable(IInteractable target);

        /// <summary>注销交互对象。</summary>
        void UnregisterInteractable(IInteractable target);

        /// <summary>切换当前相机控制方案。</summary>
        void SetCameraControlSuite(CameraControlSuite suite);

        /// <summary>在屏幕位置拾取已登记的交互对象。</summary>
        bool TryPickInteractable(Vector2 screenPosition, out IInteractable target);

        /// <summary>产生交互事件（进入/离开/按下/抬起/点击）时触发。</summary>
        event Action<InteractionEvent> Interaction;
    }
}
