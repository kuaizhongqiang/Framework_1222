// 资产服务公共模型与契约：资产类别、请求、句柄、加载载荷、Provider 扩展点、事件与结果类型、IAssetService。
// 实现见 FoundationAssetService.cs。
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    /// <summary>资产类别：决定由哪个 <see cref="IAssetProvider"/> 处理。</summary>
    public enum AssetCategory
    {
        Texture,
        Audio,
        Video,
        Text,
        Model,
        Addressable,
        AssetBundle
    }

    /// <summary>资产加载请求：以 AssetKey 与类别定位资源。</summary>
    [Serializable]
    public sealed class AssetRequest
    {
        // 公开参数
        /// <summary>资产键（相对于 Provider 根目录或资源地址）。</summary>
        public string AssetKey;

        /// <summary>资产类别，用于选择 Provider。</summary>
        public AssetCategory Category;
    }

    /// <summary>
    /// 资产句柄：由资产服务创建并维护引用计数；每次命中缓存或返回给调用方时计数加一，
    /// <see cref="IAssetService.Release"/> 递减到 0 时卸载资源并置 IsValid 为 false。
    /// </summary>
    public sealed class AssetHandle
    {
        // 公开参数
        /// <summary>对应的资产键。</summary>
        public string AssetKey { get; }

        /// <summary>当前引用计数。</summary>
        public int ReferenceCount { get; internal set; }

        /// <summary>句柄是否仍有效；服务关闭或引用计数归零后为 false。</summary>
        public bool IsValid { get; internal set; }

        // 私有参数
        /// <summary>创建该句柄的服务实例，用于阻止跨服务释放。</summary>
        internal object Owner { get; }

        internal AssetHandle(string assetKey, object owner)
        {
            AssetKey = assetKey;
            Owner = owner;
            ReferenceCount = 1;
            IsValid = true;
        }
    }

    /// <summary>Provider 返回的原始加载载荷：字节、文本或已转换的 Unity 对象至少提供一种。</summary>
    public sealed class AssetLoadPayload
    {
        // 公开参数
        /// <summary>原始字节内容（如纹理、二进制文本）。</summary>
        public byte[] Bytes { get; }

        /// <summary>UTF-8 文本内容（如 JSON/文本资产）。</summary>
        public string Text { get; }

        /// <summary>已加载的 Unity 对象（如 Resources 加载结果）。</summary>
        public UnityEngine.Object AssetObject { get; }

        public AssetLoadPayload(byte[] bytes, string text, UnityEngine.Object assetObject = null)
        {
            Bytes = bytes;
            Text = text;
            AssetObject = assetObject;
        }
    }

    /// <summary>资产加载后端扩展点：按类别声明支持能力并提供加载流程。</summary>
    public interface IAssetProvider
    {
        /// <summary>是否支持该资产类别。</summary>
        bool Supports(AssetCategory category);

        /// <summary>异步加载资产载荷；失败时结果可为 null 或字段全空，由服务映射为错误。</summary>
        CoroutineOperation<AssetLoadPayload> Load(AssetRequest request);
    }

    /// <summary>资产生命周期事件类型。</summary>
    public enum AssetEventKind
    {
        /// <summary>已开始实际加载（缓存未命中）。</summary>
        LoadStarted,
        /// <summary>加载成功并写入缓存。</summary>
        Loaded,
        /// <summary>加载失败或被取消。</summary>
        Failed,
        /// <summary>引用计数归零，开始卸载。</summary>
        UnloadStarted,
        /// <summary>卸载完成。</summary>
        Unloaded
    }

    /// <summary>资产服务对外发布的变更事件参数。</summary>
    public sealed class AssetEventArgs : EventArgs
    {
        // 公开参数
        /// <summary>事件类型。</summary>
        public AssetEventKind Kind { get; }

        /// <summary>相关资产键。</summary>
        public string AssetKey { get; }

        /// <summary>失败时的错误码；其他事件为 null。</summary>
        public string ErrorCode { get; }

        public AssetEventArgs(AssetEventKind kind, string assetKey, string errorCode)
        {
            Kind = kind;
            AssetKey = assetKey;
            ErrorCode = errorCode;
        }
    }

    /// <summary>资产加载结果：成功时包含资产对象与句柄，失败时由基类携带错误列表。</summary>
    public sealed class AssetResult<TObject> : FoundationResult where TObject : UnityEngine.Object
    {
        // 公开参数
        /// <summary>加载到的资产对象。</summary>
        public TObject Asset { get; }

        /// <summary>资产句柄，后续通过它释放引用。</summary>
        public AssetHandle Handle { get; }

        /// <summary>构造成功结果。</summary>
        public AssetResult(TObject asset, AssetHandle handle)
            : base(true)
        {
            Asset = asset;
            Handle = handle;
        }

        /// <summary>构造失败结果。</summary>
        public AssetResult(params FoundationError[] errors)
            : base(false, errors)
        {
            Asset = null;
            Handle = null;
        }
    }

    /// <summary>资产服务契约：按请求加载资产、以句柄引用计数管理缓存生命周期，并广播加载/卸载事件。</summary>
    public interface IAssetService : IFoundationService
    {
        /// <summary>加载指定类型的资产；缓存命中时增加引用计数并复用同一句柄。</summary>
        CoroutineOperation<AssetResult<TObject>> LoadAsync<TObject>(AssetRequest request)
            where TObject : UnityEngine.Object;

        /// <summary>释放一次句柄引用；计数归零时卸载并移除缓存。</summary>
        void Release(AssetHandle handle);

        /// <summary>指定资产键当前是否在缓存中。</summary>
        bool IsLoaded(string assetKey);

        /// <summary>资产加载/失败/卸载等生命周期事件。</summary>
        event Action<AssetEventArgs> AssetChanged;
    }
}
