// 音频服务公共模型与契约：播放状态、播放请求、音频句柄、事件、后端扩展点与 IAudioService。
// 实现见 FoundationAudioService.cs。
using System;

namespace Framework.Runtime.Foundation
{
    /// <summary>单条音轨的播放状态。</summary>
    public enum AudioPlaybackState
    {
        /// <summary>已停止（或尚未播放）。</summary>
        Stopped,
        /// <summary>正在播放。</summary>
        Playing,
        /// <summary>已暂停。</summary>
        Paused
    }

    /// <summary>播放请求参数：所属总线、循环、单条音量与可选空间位置。</summary>
    [Serializable]
    public sealed class AudioPlayRequest
    {
        // 公开参数
        /// <summary>所属混音总线名，缺省为 "Master"；服务内置 Master/Bgm/Sfx/Voice 四条总线。</summary>
        public string BusName = "Master";

        /// <summary>是否循环播放。</summary>
        public bool Loop;

        /// <summary>单条音量（0~1），实际输出音量还会乘以总线音量。</summary>
        public float Volume01 = 1f;

        /// <summary>可选的 3D 空间位置（预留给空间音频后端）。</summary>
        public UnityEngine.Vector3? SpatialPosition;
    }

    /// <summary>音频句柄：标识一次播放，携带 clip 键、所属总线和单条音量。</summary>
    public sealed class AudioHandle
    {
        // 公开参数
        /// <summary>服务内单调递增的播放编号。</summary>
        public int Id { get; }

        /// <summary>播放使用的音频资源键（缺省后端通过 Resources.Load 解析）。</summary>
        public string ClipKey { get; }

        /// <summary>所属混音总线名。</summary>
        public string BusName { get; }

        /// <summary>单条音量（0~1）。</summary>
        public float Volume01 { get; internal set; }

        internal AudioHandle(int id, string clipKey, string busName)
        {
            Id = id;
            ClipKey = clipKey;
            BusName = busName;
            Volume01 = 1f;
        }
    }

    /// <summary>音轨状态变化事件参数。</summary>
    public sealed class AudioTrackEvent : EventArgs
    {
        // 公开参数
        /// <summary>发生变化的音轨句柄。</summary>
        public AudioHandle Handle { get; }

        /// <summary>变化后的状态。</summary>
        public AudioPlaybackState State { get; }

        public AudioTrackEvent(AudioHandle handle, AudioPlaybackState state)
        {
            Handle = handle;
            State = state;
        }
    }

    /// <summary>
    /// 音频后端扩展点：服务把播放/音量/暂停/恢复/停止转发给具体实现（默认是 Unity AudioSource）。
    /// 各方法通过后端返回的不透明 token 关联同一音轨。
    /// </summary>
    public interface IAudioBackend
    {
        /// <summary>开始播放并返回后端句柄 token；effectiveVolume 为总线音量与单条音量的乘积。</summary>
        object Play(AudioHandle handle, AudioPlayRequest request, float effectiveVolume);

        /// <summary>更新该 token 对应的实际输出音量。</summary>
        void SetVolume(object token, float effectiveVolume);

        /// <summary>暂停该 token 对应的播放。</summary>
        void Pause(object token);

        /// <summary>恢复该 token 对应的播放。</summary>
        void Resume(object token);

        /// <summary>停止并释放该 token 对应的播放资源。</summary>
        void Stop(object token);
    }

    /// <summary>音频服务契约：按资源键播放、控制单条音轨、管理总线音量并广播状态变化。</summary>
    public interface IAudioService : IFoundationService
    {
        /// <summary>开始播放指定资源键，返回音轨句柄；服务未就绪或键为空时返回 null。</summary>
        AudioHandle Play(string clipKey, AudioPlayRequest request);

        /// <summary>暂停指定音轨（仅 Playing 生效）。</summary>
        void Pause(AudioHandle handle);

        /// <summary>恢复指定音轨（仅 Paused 生效）。</summary>
        void Resume(AudioHandle handle);

        /// <summary>停止指定音轨并移除其记录（已停止时无操作）。</summary>
        void Stop(AudioHandle handle);

        /// <summary>查询音轨当前状态；未知句柄视为 Stopped。</summary>
        AudioPlaybackState GetState(AudioHandle handle);

        /// <summary>设置总线音量（0~1），并即时更新该总线上所有未停止音轨的输出音量。</summary>
        void SetBusVolume(string busName, float volume01);

        /// <summary>读取总线音量；未设置的总线默认为 1。</summary>
        float GetBusVolume(string busName);

        /// <summary>音轨进入播放/暂停/停止状态时触发。</summary>
        event Action<AudioTrackEvent> TrackStateChanged;
    }
}
