using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using UnityEngine;
#if UNITY_WEBGL && !UNITY_EDITOR
using UnityEngine.Networking;
#endif

namespace Framework.Runtime.Foundation
{
    public sealed class StreamingAssetsAssetProvider : IAssetProvider
    {
        // 私有参数
        private readonly string _root;
        private readonly IFoundationLogger _logger;

        public StreamingAssetsAssetProvider(string root, IFoundationLogger logger = null)
        {
            _root = root;
            _logger = logger;
        }

        // 公开方法
        public bool Supports(AssetCategory category)
        {
            return category != AssetCategory.Addressable && category != AssetCategory.AssetBundle;
        }

        public CoroutineOperation<AssetLoadPayload> Load(AssetRequest request)
        {
            var filePath = Path.Combine(_root, request.AssetKey.Replace('/', Path.DirectorySeparatorChar));
            AssetLoadPayload payload = null;
            return new CoroutineOperation<AssetLoadPayload>(LoadRoutine(), () => payload);

            // 工具方法
            IEnumerator LoadRoutine()
            {
#if UNITY_WEBGL && !UNITY_EDITOR
                var uri = Path.Combine(_root, request.AssetKey).Replace('\\', '/');
                using (var web = UnityWebRequest.Get(uri))
                {
                    yield return web.SendWebRequest();
                    if (web.result != UnityWebRequest.Result.Success)
                    {
                        if (_logger != null)
                        {
                            _logger.Error("Asset", "web request failed: " + web.error);
                        }

                        yield break;
                    }

                    payload = new AssetLoadPayload(web.downloadHandler.data, web.downloadHandler.text);
                }
#else
                if (!File.Exists(filePath))
                {
                    if (_logger != null)
                    {
                        _logger.Error("Asset", "asset file not found: " + filePath);
                    }

                    yield break;
                }

                var bytes = File.ReadAllBytes(filePath);
                payload = new AssetLoadPayload(bytes, Encoding.UTF8.GetString(bytes));
#endif
            }
        }
    }

    public sealed class FoundationAssetService : MonoBehaviour, IAssetService
    {
        // 序列化参数
        [SerializeField] private bool registerDefaultProvider = true;

        // 公开参数
        public string ServiceName
        {
            get { return "Asset"; }
        }

        // 私有参数
        private readonly List<IAssetProvider> _providers = new List<IAssetProvider>();
        private readonly Dictionary<string, CacheEntry> _cache = new Dictionary<string, CacheEntry>();
        private IFoundationLogger _logger;
        private bool _initialized;

        // 事件
        public event Action<AssetEventArgs> AssetChanged;

        // 生命周期
        private void OnDestroy()
        {
            Shutdown();
        }

        // 公开方法
        public void SetDependencies(IFoundationLogger logger)
        {
            if (_initialized)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            if (logger != null)
            {
                _logger = logger;
            }
        }

        public void Initialize()
        {
            if (_initialized)
            {
                return;
            }

            if (_logger == null)
            {
                _logger = new UnityFoundationLogger();
            }

            if (_providers.Count == 0 && registerDefaultProvider)
            {
                _providers.Add(new StreamingAssetsAssetProvider(Application.streamingAssetsPath, _logger));
            }

            _initialized = true;
        }

        public void Shutdown()
        {
            var keys = new List<string>(_cache.Keys);
            for (var i = 0; i < keys.Count; i++)
            {
                var entry = _cache[keys[i]];
                entry.Handle.IsValid = false;
                UnloadObject(entry.Asset);
                Emit(new AssetEventArgs(AssetEventKind.Unloaded, keys[i], null));
            }

            _cache.Clear();
            _providers.Clear();
            if (AssetChanged != null)
            {
                foreach (var handler in AssetChanged.GetInvocationList())
                {
                    AssetChanged -= (Action<AssetEventArgs>)handler;
                }
            }

            _initialized = false;
        }

        public void AddProvider(IAssetProvider provider)
        {
            if (provider == null)
            {
                throw new ArgumentNullException(nameof(provider));
            }

            _providers.Add(provider);
        }

        public bool IsLoaded(string assetKey)
        {
            return _cache.ContainsKey(assetKey);
        }

        public CoroutineOperation<AssetResult<TObject>> LoadAsync<TObject>(AssetRequest request)
            where TObject : UnityEngine.Object
        {
            if (!_initialized || request == null || string.IsNullOrEmpty(request.AssetKey))
            {
                return CoroutineOperation<AssetResult<TObject>>.Completed(
                    new AssetResult<TObject>(new FoundationError(
                        FoundationErrors.InvalidArgument, "invalid asset request")));
            }

            CacheEntry cached;
            if (_cache.TryGetValue(request.AssetKey, out cached))
            {
                var typed = cached.Asset as TObject;
                if (typed != null)
                {
                    cached.Handle.ReferenceCount++;
                    return CoroutineOperation<AssetResult<TObject>>.Completed(
                        new AssetResult<TObject>(typed, cached.Handle));
                }

                return CoroutineOperation<AssetResult<TObject>>.Completed(
                    new AssetResult<TObject>(new FoundationError(
                        FoundationErrors.AssetLoadFailed, "cached asset type mismatch")));
            }

            IAssetProvider provider = null;
            for (var i = 0; i < _providers.Count; i++)
            {
                if (_providers[i].Supports(request.Category))
                {
                    provider = _providers[i];
                    break;
                }
            }

            if (provider == null)
            {
                return CoroutineOperation<AssetResult<TObject>>.Completed(
                    new AssetResult<TObject>(new FoundationError(
                        FoundationErrors.AssetNotFound, "no provider for category " + request.Category)));
            }

            Emit(new AssetEventArgs(AssetEventKind.LoadStarted, request.AssetKey, null));
            AssetResult<TObject> result = null;
            var payloadOp = provider.Load(request);
            return new CoroutineOperation<AssetResult<TObject>>(LoadRoutine(), () => result,
                () =>
                {
                    Emit(new AssetEventArgs(AssetEventKind.Failed, request.AssetKey,
                        FoundationErrors.OperationCancelled));
                    return new AssetResult<TObject>(FoundationResult.CancelledError());
                });

            // 工具方法
            IEnumerator LoadRoutine()
            {
                yield return payloadOp.Routine;
                if (payloadOp.IsCancellationRequested)
                {
                    Emit(new AssetEventArgs(AssetEventKind.Failed, request.AssetKey,
                        FoundationErrors.OperationCancelled));
                    result = new AssetResult<TObject>(FoundationResult.CancelledError());
                    yield break;
                }

                var payload = payloadOp.Result;
                if (payload == null || (payload.AssetObject == null && payload.Bytes == null && payload.Text == null))
                {
                    var error = new FoundationError(FoundationErrors.AssetNotFound,
                        "asset not found: " + request.AssetKey);
                    Emit(new AssetEventArgs(AssetEventKind.Failed, request.AssetKey, error.Code));
                    result = new AssetResult<TObject>(error);
                    yield break;
                }

                var asset = ConvertPayload<TObject>(payload);
                if (asset == null)
                {
                    var error = new FoundationError(FoundationErrors.AssetLoadFailed,
                        "cannot convert asset: " + request.AssetKey);
                    Emit(new AssetEventArgs(AssetEventKind.Failed, request.AssetKey, error.Code));
                    result = new AssetResult<TObject>(error);
                    yield break;
                }

                var handle = new AssetHandle(request.AssetKey, this);
                _cache[request.AssetKey] = new CacheEntry { Asset = asset, Handle = handle };
                Emit(new AssetEventArgs(AssetEventKind.Loaded, request.AssetKey, null));
                result = new AssetResult<TObject>(asset, handle);
            }
        }

        public void Release(AssetHandle handle)
        {
            if (handle == null || !handle.IsValid || !ReferenceEquals(handle.Owner, this))
            {
                _logger.Error("Asset", "invalid asset handle on release");
                return;
            }

            CacheEntry entry;
            if (!_cache.TryGetValue(handle.AssetKey, out entry) || !ReferenceEquals(entry.Handle, handle))
            {
                handle.IsValid = false;
                _logger.Error("Asset", "duplicate or unknown asset handle: " + handle.AssetKey);
                return;
            }

            handle.ReferenceCount--;
            if (handle.ReferenceCount > 0)
            {
                return;
            }

            Emit(new AssetEventArgs(AssetEventKind.UnloadStarted, handle.AssetKey, null));
            _cache.Remove(handle.AssetKey);
            handle.IsValid = false;
            UnloadObject(entry.Asset);
            Emit(new AssetEventArgs(AssetEventKind.Unloaded, handle.AssetKey, null));
        }

        // 工具方法
        private static TObject ConvertPayload<TObject>(AssetLoadPayload payload) where TObject : UnityEngine.Object
        {
            var direct = payload.AssetObject as TObject;
            if (direct != null)
            {
                return direct;
            }

            var textAsset = typeof(TObject) == typeof(TextAsset);
            if (textAsset)
            {
                var text = payload.Text ?? (payload.Bytes != null
                    ? Encoding.UTF8.GetString(payload.Bytes)
                    : string.Empty);
                return new TextAsset(text) as TObject;
            }

            var textureAsset = typeof(TObject) == typeof(Texture2D);
            if (textureAsset && payload.Bytes != null)
            {
                var texture = new Texture2D(2, 2);
                if (texture.LoadImage(payload.Bytes))
                {
                    return texture as TObject;
                }

                UnityEngine.Object.Destroy(texture);
            }

            return null;
        }

        private static void UnloadObject(UnityEngine.Object asset)
        {
            if (asset == null)
            {
                return;
            }

            if (Application.isPlaying)
            {
                Destroy(asset);
            }
            else
            {
                DestroyImmediate(asset);
            }
        }

        private void Emit(AssetEventArgs args)
        {
            var handler = AssetChanged;
            if (handler != null)
            {
                handler(args);
            }
        }

        private sealed class CacheEntry
        {
            public UnityEngine.Object Asset;
            public AssetHandle Handle;
        }
    }
}
