using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public sealed class UnityAudioBackend : IAudioBackend
    {
        // 私有参数
        private readonly MonoBehaviour _host;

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

    public sealed class FoundationAudioService : MonoBehaviour, IAudioService
    {
        // 序列化参数
        [SerializeField] private bool createDefaultBackend = true;

        // 公开参数
        public string ServiceName
        {
            get { return "Audio"; }
        }

        // 私有参数
        private readonly Dictionary<string, float> _busVolumes = new Dictionary<string, float>();
        private readonly Dictionary<int, Track> _tracks = new Dictionary<int, Track>();
        private IAudioBackend _backend;
        private IFoundationLogger _logger;
        private int _nextId = 1;
        private bool _initialized;

        // 事件
        public event Action<AudioTrackEvent> TrackStateChanged;

        // 生命周期
        private void OnDestroy()
        {
            Shutdown();
        }

        // 公开方法
        public void SetDependencies(IAudioBackend backend, IFoundationLogger logger)
        {
            if (_initialized)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            _backend = backend;
            _logger = logger;
        }

        public void Initialize()
        {
            if (_initialized)
            {
                return;
            }

            if (_backend == null && createDefaultBackend)
            {
                _backend = new UnityAudioBackend(this);
            }

            if (_logger == null)
            {
                _logger = new UnityFoundationLogger();
            }

            _busVolumes["Master"] = 1f;
            _busVolumes["Bgm"] = 1f;
            _busVolumes["Sfx"] = 1f;
            _busVolumes["Voice"] = 1f;
            _initialized = true;
        }

        public void Shutdown()
        {
            var ids = new List<int>(_tracks.Keys);
            for (var i = 0; i < ids.Count; i++)
            {
                var track = _tracks[ids[i]];
                _backend.Stop(track.Token);
                track.State = AudioPlaybackState.Stopped;
            }

            _tracks.Clear();
            _busVolumes.Clear();
            if (TrackStateChanged != null)
            {
                foreach (var handler in TrackStateChanged.GetInvocationList())
                {
                    TrackStateChanged -= (Action<AudioTrackEvent>)handler;
                }
            }

            _initialized = false;
        }

        public AudioHandle Play(string clipKey, AudioPlayRequest request)
        {
            if (!_initialized || string.IsNullOrEmpty(clipKey))
            {
                _logger.Error("Audio", "invalid play request");
                return null;
            }

            if (request == null)
            {
                request = new AudioPlayRequest();
            }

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
