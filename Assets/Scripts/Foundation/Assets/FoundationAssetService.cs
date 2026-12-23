// 资产服务实现：StreamingAssetsAssetProvider（默认 Provider：文件/WebGL 请求读取原始载荷）
// 与 FoundationAssetService（Provider 选择、按资产键缓存、引用计数、载荷转换与加载/卸载事件）。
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
    /// <summary>
    /// StreamingAssets 资产 Provider：按资产键在根目录下读取文件，支持除 Addressable/AssetBundle 之外的类别。
    /// WebGL 构建走 UnityWebRequest，其他平台（含编辑器）直接 File 读取；读取失败返回 null 载荷，由服务映射为 AssetNotFound。
    /// </summary>
    public sealed class StreamingAssetsAssetProvider : IAssetProvider
    {
        // 私有参数
        private readonly string _root;
        private readonly IFoundationLogger _logger;

        /// <param name="root">资产根目录（通常为 Application.streamingAssetsPath）。</param>
        /// <param name="logger">可选日志记录器。</param>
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

            // 工具方法：真正读取在协程中进行，失败时 payload 保持 null。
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

    /// <summary>
    /// 资产服务：维护 Provider 列表与资产缓存。
    /// 同一资产键首次加载成功后缓存并创建句柄（引用计数 1），之后命中缓存复用句柄并递增计数；
    /// 释放到计数 0 时卸载 Unity 对象并发出卸载事件。
    /// </summary>
    public sealed class FoundationAssetService : FoundationServiceBase<IAssetService>, IAssetService
    {
        // 序列化参数
        [SerializeField] private bool registerDefaultProvider = true;

        // 公开参数
        /// <summary>初始化顺序 60，位于数据/相机/输入之后、场景服务之前。</summary>
        public override int InitializationOrder
        {
            get { return 60; }
        }

        // 私有参数
        private readonly List<IAssetProvider> _providers = new List<IAssetProvider>();
        private readonly Dictionary<string, CacheEntry> _cache = new Dictionary<string, CacheEntry>();

        // 事件
        public event Action<AssetEventArgs> AssetChanged;

        // 公开方法
        /// <summary>注入日志实现；必须在 Initialize 之前（Created 状态）调用。</summary>
        public void SetDependencies(IFoundationLogger logger)
        {
            if (LifecycleState != FoundationServiceState.Created)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            SetLogger(logger);
        }

        /// <summary>初始化：未注册 Provider 且启用默认项时，登记 StreamingAssets Provider。</summary>
        protected override void OnInitialize()
        {
            if (_providers.Count == 0 && registerDefaultProvider)
            {
                _providers.Add(new StreamingAssetsAssetProvider(Application.streamingAssetsPath, Logger));
            }
        }

        /// <summary>关闭：使全部句柄失效、销毁缓存资产、逐个广播 Unloaded 并清空缓存与 Provider。</summary>
        protected override void OnShutdown()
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
            AssetChanged = null;
        }

        /// <summary>追加一个自定义资产 Provider；按注册顺序选择第一个支持请求类别的 Provider。</summary>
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
            if (LifecycleState != FoundationServiceState.Ready || request == null || string.IsNullOrEmpty(request.AssetKey))
            {
                return CoroutineOperation<AssetResult<TObject>>.Completed(
                    new AssetResult<TObject>(new FoundationError(
                        FoundationErrors.InvalidArgument, "invalid asset request")));
            }

            // 缓存命中：类型匹配则复用句柄并增加引用计数；类型不匹配按加载失败返回。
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

            // 工具方法：等待 Provider 载荷并按取消、空载荷、类型转换失败、成功的顺序处理。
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
                Logger.Error("Asset", "invalid asset handle on release");
                return;
            }

            CacheEntry entry;
            if (!_cache.TryGetValue(handle.AssetKey, out entry) || !ReferenceEquals(entry.Handle, handle))
            {
                handle.IsValid = false;
                Logger.Error("Asset", "duplicate or unknown asset handle: " + handle.AssetKey);
                return;
            }

            // 仍有引用时只递减计数；归零才真正卸载并发出开始/完成事件。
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
        /// <summary>
        /// 将 Provider 载荷转换为目标 Unity 对象：已有对象直接使用；TextAsset 由文本/字节构造；
        /// Texture2D 由字节解码（解码失败销毁临时纹理并返回 null）。
        /// </summary>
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
                // 先建最小尺寸纹理再 LoadImage，让引擎按图片实际尺寸替换内容。
                var texture = new Texture2D(2, 2);
                if (texture.LoadImage(payload.Bytes))
                {
                    return texture as TObject;
                }

                UnityEngine.Object.Destroy(texture);
            }

            return null;
        }

        /// <summary>按运行/编辑模式选择 Destroy 或 DestroyImmediate 销毁资产对象。</summary>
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
