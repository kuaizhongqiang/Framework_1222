using System;

namespace Framework.Runtime.Foundation
{
    public readonly struct CameraBlend
    {
        // 公开参数
        public readonly float DurationSeconds;
        public readonly int Easing;

        public CameraBlend(float durationSeconds, int easing)
        {
            DurationSeconds = durationSeconds;
            Easing = easing;
        }
    }

    public readonly struct CameraBackground
    {
        // 公开参数
        public UnityEngine.Color Color { get; }
        public bool UseSkybox { get; }

        public CameraBackground(UnityEngine.Color color, bool useSkybox = false)
        {
            Color = color;
            UseSkybox = useSkybox;
        }
    }

    public sealed class CameraChangedEventArgs : EventArgs
    {
        // 公开参数
        public string PreviousKey { get; }
        public string ActiveKey { get; }

        public CameraChangedEventArgs(string previousKey, string activeKey)
        {
            PreviousKey = previousKey;
            ActiveKey = activeKey;
        }
    }

    public interface ICameraService : IFoundationService
    {
        UnityEngine.Camera MainCamera { get; }
        string ActiveCameraKey { get; }
        void RegisterCamera(string cameraKey, UnityEngine.Camera camera);
        void SetActiveCamera(string cameraKey, CameraBlend blend = default(CameraBlend));
        void SetBackground(CameraBackground background);
        CameraBackground GetBackground();
        event Action<CameraChangedEventArgs> ActiveCameraChanged;
    }
}
