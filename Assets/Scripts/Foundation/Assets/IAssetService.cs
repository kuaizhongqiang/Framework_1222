using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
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

    [Serializable]
    public sealed class AssetRequest
    {
        // 公开参数
        public string AssetKey;
        public AssetCategory Category;
    }

    public sealed class AssetHandle
    {
        // 公开参数
        public string AssetKey { get; }
        public int ReferenceCount { get; internal set; }
        public bool IsValid { get; internal set; }

        // 私有参数
        internal object Owner { get; }

        internal AssetHandle(string assetKey, object owner)
        {
            AssetKey = assetKey;
            Owner = owner;
            ReferenceCount = 1;
            IsValid = true;
        }
    }

    public sealed class AssetLoadPayload
    {
        // 公开参数
        public byte[] Bytes { get; }
        public string Text { get; }
        public UnityEngine.Object AssetObject { get; }

        public AssetLoadPayload(byte[] bytes, string text, UnityEngine.Object assetObject = null)
        {
            Bytes = bytes;
            Text = text;
            AssetObject = assetObject;
        }
    }

    public interface IAssetProvider
    {
        bool Supports(AssetCategory category);
        CoroutineOperation<AssetLoadPayload> Load(AssetRequest request);
    }

    public enum AssetEventKind
    {
        LoadStarted,
        Loaded,
        Failed,
        UnloadStarted,
        Unloaded
    }

    public sealed class AssetEventArgs : EventArgs
    {
        // 公开参数
        public AssetEventKind Kind { get; }
        public string AssetKey { get; }
        public string ErrorCode { get; }

        public AssetEventArgs(AssetEventKind kind, string assetKey, string errorCode)
        {
            Kind = kind;
            AssetKey = assetKey;
            ErrorCode = errorCode;
        }
    }

    public sealed class AssetResult<TObject> : FoundationResult where TObject : UnityEngine.Object
    {
        // 公开参数
        public TObject Asset { get; }
        public AssetHandle Handle { get; }

        public AssetResult(TObject asset, AssetHandle handle)
            : base(true)
        {
            Asset = asset;
            Handle = handle;
        }

        public AssetResult(params FoundationError[] errors)
            : base(false, errors)
        {
            Asset = null;
            Handle = null;
        }
    }

    public interface IAssetService : IFoundationService
    {
        CoroutineOperation<AssetResult<TObject>> LoadAsync<TObject>(AssetRequest request)
            where TObject : UnityEngine.Object;
        void Release(AssetHandle handle);
        bool IsLoaded(string assetKey);
        event Action<AssetEventArgs> AssetChanged;
    }
}
