// 漫游模块公共契约：错误码、会话状态、状态/内容变更事件参数与操作结果。
// 设计依据：docs/design/03-non-electrical-business.md §3.5 与 GitHub issue #42。
using System;
using Framework.Runtime.Foundation;

namespace Framework.Runtime.Roam
{
    /// <summary>漫游模块错误码；通用错误沿用 FoundationErrors，漫游特有失败在此定义。</summary>
    public static class RoamErrors
    {
        // 常量
        /// <summary>已有漫游会话操作正在进行。</summary>
        public const string Busy = "ERR_ROAM_BUSY";

        /// <summary>尚未进入任何漫游场景，无法执行注视点更新。</summary>
        public const string NotEntered = "ERR_ROAM_NOT_ENTERED";

        /// <summary>请求的漫游场景标识不在已加载清单中。</summary>
        public const string SceneNotFound = "ERR_ROAM_SCENE_NOT_FOUND";

        /// <summary>漫游数据的 schemaVersion 不受支持。</summary>
        public const string DataVersionUnsupported = "ERR_ROAM_DATA_VERSION_UNSUPPORTED";

        /// <summary>漫游数据缺少必要字段、取值非法或出生点未被任何分块覆盖。</summary>
        public const string DataInvalid = "ERR_ROAM_DATA_INVALID";

        /// <summary>场景、分块、展品或展板标识重复。</summary>
        public const string DuplicateId = "ERR_ROAM_DUPLICATE_ID";

        /// <summary>向场景服务注册分块场景键失败（如键重复）。</summary>
        public const string SceneKeyConflict = "ERR_ROAM_SCENE_KEY_CONFLICT";

        /// <summary>底座服务尚未就绪，无法执行漫游操作。</summary>
        public const string ServiceNotReady = "ERR_ROAM_SERVICE_NOT_READY";

        /// <summary>相机服务未提供主相机，无法启用漫游相机控制。</summary>
        public const string CameraUnavailable = "ERR_ROAM_CAMERA_UNAVAILABLE";
    }

    /// <summary>漫游会话状态，供界面显示加载、就绪与错误反馈。</summary>
    public enum RoamSessionState
    {
        /// <summary>未进入漫游场景。</summary>
        Idle,

        /// <summary>正在读取数据、切换场景、加载分块与素材或更新注视点。</summary>
        Loading,

        /// <summary>已进入场景，分块与素材处于可漫游状态。</summary>
        Ready,

        /// <summary>正在卸载分块、释放素材与恢复相机。</summary>
        Exiting,

        /// <summary>最近一次操作失败；无残留会话时可重新进入。</summary>
        Error
    }

    /// <summary>漫游会话状态变化事件参数。</summary>
    public sealed class RoamStateChangedEventArgs : EventArgs
    {
        // 公开参数
        /// <summary>变化前状态。</summary>
        public RoamSessionState Previous { get; }

        /// <summary>变化后状态。</summary>
        public RoamSessionState Current { get; }

        /// <summary>本次状态变化关联的场景标识；卸载或失败时可为 null。</summary>
        public string SceneId { get; }

        /// <summary>失败状态对应的错误；其他状态通常为 null。</summary>
        public FoundationError? Error { get; }

        public RoamStateChangedEventArgs(RoamSessionState previous, RoamSessionState current,
            string sceneId, FoundationError? error)
        {
            Previous = previous;
            Current = current;
            SceneId = sceneId;
            Error = error;
        }
    }

    /// <summary>漫游内容变化类型：分块或素材的实际加载与卸载。</summary>
    public enum RoamContentChangeKind
    {
        /// <summary>分块场景已加载。</summary>
        ChunkLoaded,

        /// <summary>分块场景已卸载。</summary>
        ChunkUnloaded,

        /// <summary>素材已按需加载（同一素材键只加载一次）。</summary>
        AssetLoaded,

        /// <summary>素材引用已释放，不再被当前会话持有。</summary>
        AssetUnloaded
    }

    /// <summary>漫游内容变化事件参数。</summary>
    public sealed class RoamContentChangedEventArgs : EventArgs
    {
        // 公开参数
        /// <summary>变化类型。</summary>
        public RoamContentChangeKind Kind { get; }

        /// <summary>分块标识（分块事件）或素材键（素材事件）。</summary>
        public string Id { get; }

        /// <summary>变化发生时所处场景的标识。</summary>
        public string SceneId { get; }

        public RoamContentChangedEventArgs(RoamContentChangeKind kind, string id, string sceneId)
        {
            Kind = kind;
            Id = id;
            SceneId = sceneId;
        }
    }

    /// <summary>漫游操作结果：成功为 Ok；失败在 Errors 中携带一个或多个类型化错误。</summary>
    public sealed class RoamOperationResult : FoundationResult
    {
        // 公开方法
        /// <summary>构造成功结果。</summary>
        public RoamOperationResult()
            : base(true)
        {
        }

        /// <summary>构造失败结果。</summary>
        public RoamOperationResult(params FoundationError[] errors)
            : base(false, errors)
        {
        }
    }
}
