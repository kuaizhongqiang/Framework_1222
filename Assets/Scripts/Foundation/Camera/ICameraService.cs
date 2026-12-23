// 相机服务公共模型与契约：相机切换过渡参数、背景设置、切换事件与 ICameraService。
// 实现见 FoundationCameraService.cs。
using System;

namespace Framework.Runtime.Foundation
{
    /// <summary>相机切换过渡参数：过渡时长（秒）与缓动类型（预留给后续 Blend 实现）。</summary>
    public readonly struct CameraBlend
    {
        // 公开参数
        /// <summary>过渡时长，单位秒。</summary>
        public readonly float DurationSeconds;

        /// <summary>缓动编号（由后续相机混合实现解释）。</summary>
        public readonly int Easing;

        public CameraBlend(float durationSeconds, int easing)
        {
            DurationSeconds = durationSeconds;
            Easing = easing;
        }
    }

    /// <summary>相机背景设置：纯色或天空盒。</summary>
    public readonly struct CameraBackground
    {
        // 公开参数
        /// <summary>相机背景颜色（纯色模式生效）。</summary>
        public UnityEngine.Color Color { get; }

        /// <summary>是否使用天空盒清屏（true 时忽略 Color，使用 Skybox）。</summary>
        public bool UseSkybox { get; }

        public CameraBackground(UnityEngine.Color color, bool useSkybox = false)
        {
            Color = color;
            UseSkybox = useSkybox;
        }
    }

    /// <summary>活动相机切换事件参数。</summary>
    public sealed class CameraChangedEventArgs : EventArgs
    {
        // 公开参数
        /// <summary>切换前的相机键。</summary>
        public string PreviousKey { get; }

        /// <summary>切换后的相机键。</summary>
        public string ActiveKey { get; }

        public CameraChangedEventArgs(string previousKey, string activeKey)
        {
            PreviousKey = previousKey;
            ActiveKey = activeKey;
        }
    }

    /// <summary>相机服务契约：维护相机注册表、当前活动相机与背景，并在切换时广播事件。</summary>
    public interface ICameraService : IFoundationService
    {
        /// <summary>当前活动的主相机；未找到且禁止自动创建时为 null。</summary>
        UnityEngine.Camera MainCamera { get; }

        /// <summary>当前活动相机的键；初始化后默认为 "Main"。</summary>
        string ActiveCameraKey { get; }

        /// <summary>把相机登记到指定键，供 SetActiveCamera 切换。</summary>
        void RegisterCamera(string cameraKey, UnityEngine.Camera camera);

        /// <summary>切换活动相机（仅当前键对应的相机会启用，其余被禁用的旧活动相机关闭）；键不存在时记录错误并返回。</summary>
        void SetActiveCamera(string cameraKey, CameraBlend blend = default(CameraBlend));

        /// <summary>设置相机背景并立即应用到当前活动相机。</summary>
        void SetBackground(CameraBackground background);

        /// <summary>读取当前保存的相机背景设置。</summary>
        CameraBackground GetBackground();

        /// <summary>活动相机发生切换时触发。</summary>
        event Action<CameraChangedEventArgs> ActiveCameraChanged;
    }
}
