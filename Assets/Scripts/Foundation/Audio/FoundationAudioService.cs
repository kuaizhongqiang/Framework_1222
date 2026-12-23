// 音频服务实现：UnityAudioBackend（默认基于 AudioSource/Resources 的后端）
// 与 FoundationAudioService（音轨状态管理、总线音量合并、默认总线与环境配置）。
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    /// <summary>
    /// 默认音频后端：每次播放动态挂载一个 AudioSource，clipKey 通过 Resources.Load 解析。
    /// 注意：clip 缺失时仍返回 AudioSource（不会播放）；Stop 时会销毁该组件。
    /// </summary>
    public sealed class UnityAudioBackend : IAudioBackend
    {
        // 私有参数
        private readonly MonoBehaviour _host;

        /// <param name="host">用于挂载 AudioSource 的宿主 MonoBehaviour。</param>
        public UnityAudioBackend(MonoBehaviour host)
        {
            _host = host;
        }

        // 公开方法
        public object Play(AudioHandle handle, AudioPlayRequest request, float effectiveVolume)
        {
            var source = _host.gameObject.AddComponent<AudioSource>();
            source.loop = request.Loop;
            source.playOnAwake = false;
            source.volume = effectiveVolume;
            var clip = Resources.Load<AudioClip>(handle.ClipKey);
            if (clip != null)
            {
                source.clip = clip;
                source.Play();
            }

            return source;
        }

        public void SetVolume(object token, float effectiveVolume)
        {
            var source = token as AudioSource;
            if (source != null)
            {
                source.volume = effectiveVolume;
            }
        }

        public void Pause(object token)
        {
            var source = token as AudioSource;
            if (source != null)
            {
                source.Pause();
            }
        }

        public void Resume(object token)
        {
            var source = token as AudioSource;
            if (source != null)
            {
                source.UnPause();
            }
        }

        public void Stop(object token)
        {
            var source = token as AudioSource;
            if (source != null)
            {
                source.Stop();
                UnityEngine.Object.Destroy(source);
            }
        }
    }

    /// <summary>
    /// 音频服务：维护音轨表（Id -> Track）与总线音量表。
    /// 默认总线为 Master/Bgm/Sfx/Voice，音量均为 1；实际音量 = 总线音量 * 单条音量（Clamp01）。
    /// 暂停/恢复/停止按当前状态守卫，重复调用不产生额外事件。
    /// </summary>
    public sealed class FoundationAudioService : FoundationServiceBase<IAudioService>, IAudioService
    {
        // 序列化参数
        [SerializeField] private bool createDefaultBackend = true;

        // 公开参数
        /// <summary>初始化顺序 70，位于输入服务之后、场景服务之前。</summary>
        public override int InitializationOrder
        {
            get { return 70; }
        }

        // 私有参数
        private readonly Dictionary<string, float> _busVolumes = new Dictionary<string, float>();
        private readonly Dictionary<int, Track> _tracks = new Dictionary<int, Track>();
        private IAudioBackend _backend;
        private int _nextId = 1;

        // 事件
        public event Action<AudioTrackEvent> TrackStateChanged;

        // 公开方法
        /// <summary>注入后端与日志实现；必须在 Initialize 之前（Created 状态）调用。</summary>
        public void SetDependencies(IAudioBackend backend, IFoundationLogger logger)
        {
            if (LifecycleState != FoundationServiceState.Created)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            _backend = backend;
            SetLogger(logger);
        }

        /// <summary>初始化：未注入后端且启用默认项时创建 UnityAudioBackend，并注册默认总线音量。</summary>
        protected override void OnInitialize()
        {
            if (_backend == null && createDefaultBackend)
            {
                _backend = new UnityAudioBackend(this);
            }

            _busVolumes["Master"] = 1f;
            _busVolumes["Bgm"] = 1f;
            _busVolumes["Sfx"] = 1f;
            _busVolumes["Voice"] = 1f;
        }

        /// <summary>关闭：停止全部音轨、清空音轨与总线表、释放后端引用。</summary>
        protected override void OnShutdown()
        {
            var ids = new List<int>(_tracks.Keys);
            for (var i = 0; i < ids.Count; i++)
            {
                var track = _tracks[ids[i]];
                if (_backend != null)
                {
                    _backend.Stop(track.Token);
                }

                track.State = AudioPlaybackState.Stopped;
            }

            _tracks.Clear();
            _busVolumes.Clear();
            _backend = null;
            TrackStateChanged = null;
        }

        public AudioHandle Play(string clipKey, AudioPlayRequest request)
        {
            if (LifecycleState != FoundationServiceState.Ready || string.IsNullOrEmpty(clipKey))
            {
                Logger.Error("Audio", "invalid play request");
                return null;
            }

            if (request == null)
            {
                request = new AudioPlayRequest();
            }

            // 未登记的总线按音量 1 自动建立，避免业务因拼写新总线而静音。
            var bus = string.IsNullOrEmpty(request.BusName) ? "Master" : request.BusName;
            if (!_busVolumes.ContainsKey(bus))
            {
                _busVolumes[bus] = 1f;
            }

            var handle = new AudioHandle(_nextId++, clipKey, bus);
            handle.Volume01 = Mathf.Clamp01(request.Volume01);
            var track = new Track
            {
                Handle = handle,
                Request = request,
                State = AudioPlaybackState.Playing
            };
            track.Token = _backend.Play(handle, request, ComputeEffectiveVolume(track));
            _tracks[handle.Id] = track;
            Emit(track, AudioPlaybackState.Playing);
            return handle;
        }

        public void Pause(AudioHandle handle)
        {
            Track track;
            if (!TryGetTrack(handle, out track) || track.State != AudioPlaybackState.Playing)
            {
                return;
            }

            _backend.Pause(track.Token);
            track.State = AudioPlaybackState.Paused;
            Emit(track, AudioPlaybackState.Paused);
        }

        public void Resume(AudioHandle handle)
        {
            Track track;
            if (!TryGetTrack(handle, out track) || track.State != AudioPlaybackState.Paused)
            {
                return;
            }

            _backend.Resume(track.Token);
            track.State = AudioPlaybackState.Playing;
            Emit(track, AudioPlaybackState.Playing);
        }

        public void Stop(AudioHandle handle)
        {
            Track track;
            if (!TryGetTrack(handle, out track) || track.State == AudioPlaybackState.Stopped)
            {
                return;
            }

            _backend.Stop(track.Token);
            _tracks.Remove(handle.Id);
            track.State = AudioPlaybackState.Stopped;
            Emit(track, AudioPlaybackState.Stopped);
        }

        public AudioPlaybackState GetState(AudioHandle handle)
        {
            Track track;
            return TryGetTrack(handle, out track) ? track.State : AudioPlaybackState.Stopped;
        }

        public void SetBusVolume(string busName, float volume01)
        {
            if (string.IsNullOrEmpty(busName))
            {
                return;
            }

            _busVolumes[busName] = Mathf.Clamp01(volume01);
            // 遍历活动音轨，仅刷新同总线且未停止的项。
            var values = _tracks.Values;
            foreach (var track in values)
            {
                if (track.Handle.BusName == busName && track.State != AudioPlaybackState.Stopped)
                {
                    _backend.SetVolume(track.Token, ComputeEffectiveVolume(track));
                }
            }
        }

        public float GetBusVolume(string busName)
        {
            float volume;
            return _busVolumes.TryGetValue(busName, out volume) ? volume : 1f;
        }

        // 工具方法
        private bool TryGetTrack(AudioHandle handle, out Track track)
        {
            if (handle == null)
            {
                track = null;
                return false;
            }

            return _tracks.TryGetValue(handle.Id, out track);
        }

        /// <summary>计算音轨实际输出音量：总线音量 * 单条音量，并钳制到 0~1；未登记总线按 1 处理。</summary>
        private float ComputeEffectiveVolume(Track track)
        {
            float busVolume;
            if (!_busVolumes.TryGetValue(track.Handle.BusName, out busVolume))
            {
                busVolume = 1f;
            }

            return Mathf.Clamp01(busVolume * track.Handle.Volume01);
        }

        private void Emit(Track track, AudioPlaybackState state)
        {
            var handler = TrackStateChanged;
            if (handler != null)
            {
                handler(new AudioTrackEvent(track.Handle, state));
            }
        }

        private sealed class Track
        {
            public AudioHandle Handle;
            public AudioPlayRequest Request;
            public AudioPlaybackState State;
            public object Token;
        }
    }
}
