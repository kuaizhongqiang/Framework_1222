using System;

namespace Framework.Runtime.Foundation
{
    public enum AudioPlaybackState
    {
        Stopped,
        Playing,
        Paused
    }

    [Serializable]
    public sealed class AudioPlayRequest
    {
        // 公开参数
        public string BusName = "Master";
        public bool Loop;
        public float Volume01 = 1f;
        public UnityEngine.Vector3? SpatialPosition;
    }

    public sealed class AudioHandle
    {
        // 公开参数
        public int Id { get; }
        public string ClipKey { get; }
        public string BusName { get; }
        public float Volume01 { get; internal set; }

        internal AudioHandle(int id, string clipKey, string busName)
        {
            Id = id;
            ClipKey = clipKey;
            BusName = busName;
            Volume01 = 1f;
        }
    }

    public sealed class AudioTrackEvent : EventArgs
    {
        // 公开参数
        public AudioHandle Handle { get; }
        public AudioPlaybackState State { get; }

        public AudioTrackEvent(AudioHandle handle, AudioPlaybackState state)
        {
            Handle = handle;
            State = state;
        }
    }

    public interface IAudioBackend
    {
        object Play(AudioHandle handle, AudioPlayRequest request, float effectiveVolume);
        void SetVolume(object token, float effectiveVolume);
        void Pause(object token);
        void Resume(object token);
        void Stop(object token);
    }

    public interface IAudioService : IFoundationService
    {
        AudioHandle Play(string clipKey, AudioPlayRequest request);
        void Pause(AudioHandle handle);
        void Resume(AudioHandle handle);
        void Stop(AudioHandle handle);
        AudioPlaybackState GetState(AudioHandle handle);
        void SetBusVolume(string busName, float volume01);
        float GetBusVolume(string busName);
        event Action<AudioTrackEvent> TrackStateChanged;
    }
}
