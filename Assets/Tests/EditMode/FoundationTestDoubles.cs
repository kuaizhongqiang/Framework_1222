using System;
using System.Collections;
using System.Collections.Generic;
using Framework.Runtime.Foundation;
using UnityEngine;

namespace Framework.Tests.EditMode
{
    internal sealed class FakeTextSource : ITextDataSource
    {
        // 公开参数
        public readonly Dictionary<string, string> Files = new Dictionary<string, string>();
        public int ReadCount;

        // 公开方法
        public CoroutineOperation<TextLoadResult> ReadAllText(string relativePath)
        {
            ReadCount++;
            TextLoadResult result;
            string value;
            if (!DataPathValidator.IsValidRelativePath(relativePath))
            {
                result = new TextLoadResult(new FoundationError(
                    FoundationErrors.DataPathInvalid, relativePath));
            }
            else if (!Files.TryGetValue(relativePath, out value))
            {
                result = new TextLoadResult(new FoundationError(
                    FoundationErrors.DataNotFound, relativePath));
            }
            else
            {
                result = new TextLoadResult(value);
            }

            return CoroutineOperation<TextLoadResult>.Completed(result);
        }
    }

    internal sealed class FakeUserDataStore : IUserDataStore
    {
        // 私有参数
        private readonly Dictionary<string, string> _data = new Dictionary<string, string>();

        // 公开方法
        public bool TryGet(string key, out string value)
        {
            return _data.TryGetValue(key, out value);
        }

        public void Set(string key, string value)
        {
            _data[key] = value;
        }

        public bool Remove(string key)
        {
            return _data.Remove(key);
        }
    }

    internal sealed class FakeInputPollSource : IInputPollSource
    {
        // 公开参数
        public PointerSnapshot PointerValue = new PointerSnapshot(Vector2.zero, false, false, false);
        public KeyboardSnapshot KeyboardValue = new KeyboardSnapshot(null, null);

        public PointerSnapshot Pointer
        {
            get { return PointerValue; }
        }

        public KeyboardSnapshot Keyboard
        {
            get { return KeyboardValue; }
        }
    }

    internal sealed class FakePicker : IInteractablePicker
    {
        // 公开参数
        public IInteractable NextTarget;

        // 公开方法
        public bool TryPick(Vector2 screenPosition, out IInteractable target)
        {
            target = NextTarget;
            return target != null;
        }
    }

    internal sealed class FakeInteractable : IInteractable
    {
        // 公开参数
        public string InteractableId { get; }
        public int OnInteractionCount;
        public InteractionEvent LastEvent;

        public FakeInteractable(string id)
        {
            InteractableId = id;
        }

        // 公开方法
        public void OnInteraction(in InteractionEvent evt)
        {
            OnInteractionCount++;
            LastEvent = evt;
        }
    }

    internal sealed class FakeAssetProvider : IAssetProvider
    {
        // 公开参数
        public readonly Dictionary<string, AssetLoadPayload> Payloads =
            new Dictionary<string, AssetLoadPayload>();
        public int LoadCalls;

        // 公开方法
        public bool Supports(AssetCategory category)
        {
            return true;
        }

        public CoroutineOperation<AssetLoadPayload> Load(AssetRequest request)
        {
            LoadCalls++;
            AssetLoadPayload payload;
            if (!Payloads.TryGetValue(request.AssetKey, out payload))
            {
                payload = null;
            }

            return CoroutineOperation<AssetLoadPayload>.Completed(payload);
        }
    }

    internal sealed class FakeAudioBackend : IAudioBackend
    {
        // 公开参数
        public readonly List<string> Calls = new List<string>();
        public readonly Dictionary<object, float> Volumes = new Dictionary<object, float>();

        // 公开方法
        public object Play(AudioHandle handle, AudioPlayRequest request, float effectiveVolume)
        {
            var token = new object();
            Volumes[token] = effectiveVolume;
            Calls.Add("play:" + handle.ClipKey);
            return token;
        }

        public void SetVolume(object token, float effectiveVolume)
        {
            Volumes[token] = effectiveVolume;
            Calls.Add("volume:" + effectiveVolume);
        }

        public void Pause(object token)
        {
            Calls.Add("pause");
        }

        public void Resume(object token)
        {
            Calls.Add("resume");
        }

        public void Stop(object token)
        {
            Calls.Add("stop");
        }
    }

    internal sealed class FakeSceneLoader : ISceneLoader
    {
        // 公开参数
        public readonly List<string> Loaded = new List<string>();
        public readonly List<string> Unloaded = new List<string>();
        public bool ForceFailure;

        // 公开方法
        public IEnumerator LoadAsync(string sceneNameOrPath, SceneLoadMode mode, Action<bool, string> complete)
        {
            if (ForceFailure)
            {
                complete(false, "fake load failure");
            }
            else
            {
                Loaded.Add(sceneNameOrPath);
                complete(true, null);
            }

            yield break;
        }

        public IEnumerator UnloadAsync(string sceneNameOrPath, Action<bool, string> complete)
        {
            Unloaded.Add(sceneNameOrPath);
            complete(true, null);
            yield break;
        }
    }

    internal sealed class FakeCliTransport : ICliTransport
    {
        // 公开参数
        public bool ConnectOk = true;
        public readonly List<string> SentEvents = new List<string>();
        public readonly List<string> PollCalls = new List<string>();

        // 公开方法
        public IEnumerator ConnectAsync(Action<bool, string> complete)
        {
            complete(ConnectOk, ConnectOk ? null : "auth failed");
            yield break;
        }

        public IEnumerator PollOnce(Action<CliEvent> onEvent)
        {
            PollCalls.Add("poll");
            yield break;
        }

        public IEnumerator SendEventAsync(string eventName, string payloadJson, Action<CliEventSendResult> complete)
        {
            SentEvents.Add(eventName + "|" + payloadJson);
            complete(new CliEventSendResult());
            yield break;
        }

        public void Disconnect()
        {
        }
    }

    internal sealed class FakeService : MonoBehaviour, IFoundationService
    {
        // 公开参数
        public string ServiceNameValue = "Custom";
        public int InitializationOrderValue;
        public FoundationServiceState StateValue = FoundationServiceState.Created;
        public int InitializeCount;
        public int ShutdownCount;
        public Action<string> Callback;

        public string ServiceName
        {
            get { return ServiceNameValue; }
        }

        public int InitializationOrder
        {
            get { return InitializationOrderValue; }
        }

        public FoundationServiceState LifecycleState
        {
            get { return StateValue; }
        }

        // 公开方法
        public void Initialize()
        {
            InitializeCount++;
            StateValue = FoundationServiceState.Ready;
            if (Callback != null) Callback("init:" + ServiceNameValue);
        }

        public void Shutdown()
        {
            ShutdownCount++;
            StateValue = FoundationServiceState.Disposed;
            if (Callback != null) Callback("shutdown:" + ServiceNameValue);
        }
    }

    internal sealed class FakeBaseService : FoundationServiceBase<IFoundationService>
    {
        // 公开参数
        public int InitializeCount;
        public int ShutdownCount;
        public int BindCount;
        public bool FailOnInitialize;

        // 公开方法
        public override int InitializationOrder
        {
            get { return 99; }
        }

        protected override void OnBind()
        {
            BindCount++;
        }

        protected override void OnInitialize()
        {
            InitializeCount++;
            if (FailOnInitialize)
            {
                throw new InvalidOperationException("fake initialize failure");
            }
        }

        protected override void OnShutdown()
        {
            ShutdownCount++;
        }
    }
}
