// 场景服务公共模型与契约：场景状态、加载模式、操作结果、状态事件、加载器扩展点与 ISceneService。
// 实现见 FoundationSceneService.cs。
using System;
using System.Collections;
using System.Collections.Generic;

namespace Framework.Runtime.Foundation
{
    /// <summary>场景服务状态（最近一次场景操作所处阶段）。</summary>
    public enum SceneState
    {
        /// <summary>空闲。</summary>
        Idle,
        /// <summary>正在加载场景。</summary>
        Loading,
        /// <summary>已加载（或已设为活动）。</summary>
        Loaded,
        /// <summary>正在卸载场景。</summary>
        Unloading,
        /// <summary>最近一次操作失败。</summary>
        Failed
    }

    /// <summary>场景加载模式：单场景替换或叠加加载。</summary>
    public enum SceneLoadMode
    {
        /// <summary>单一模式：替换当前活动场景。</summary>
        Single,
        /// <summary>叠加模式：保留现有场景并追加加载。</summary>
        Additive
    }

    /// <summary>场景操作结果：以基类的 Ok/Errors 表达成功或失败。</summary>
    public sealed class SceneOperationResult : FoundationResult
    {
        public SceneOperationResult()
            : base(true)
        {
        }

        public SceneOperationResult(params FoundationError[] errors)
            : base(false, errors)
        {
        }
    }

    /// <summary>场景状态变化事件参数。</summary>
    public sealed class SceneStateChangedEventArgs : EventArgs
    {
        // 公开参数
        public SceneState Previous { get; }
        public SceneState Current { get; }
        public string SceneKey { get; }

        public SceneStateChangedEventArgs(SceneState previous, SceneState current, string sceneKey)
        {
            Previous = previous;
            Current = current;
            SceneKey = sceneKey;
        }
    }

    /// <summary>场景加载器扩展点：按路径执行场景加载/卸载，完成后回调（是否成功，错误信息）。</summary>
    public interface ISceneLoader
    {
        System.Collections.IEnumerator LoadAsync(string sceneNameOrPath, SceneLoadMode mode, Action<bool, string> complete);
        System.Collections.IEnumerator UnloadAsync(string sceneNameOrPath, Action<bool, string> complete);
    }

    /// <summary>场景服务契约：维护场景键到路径的注册表，提供加载/卸载/切换/激活场景与状态事件。</summary>
    public interface ISceneService : IFoundationService
    {
        /// <summary>最近一次场景操作后的状态。</summary>
        SceneState State { get; }

        /// <summary>已注册的全部场景键（按 Ordinal 排序）。</summary>
        IReadOnlyList<string> GetSceneList();

        /// <summary>注册场景键与路径；键或路径为空、键重复时返回失败结果。</summary>
        SceneOperationResult RegisterScene(string sceneKey, string sceneNameOrPath);

        /// <summary>注销场景键；键不存在时返回失败结果。</summary>
        SceneOperationResult UnregisterScene(string sceneKey);

        /// <summary>同步加载场景（委托 SceneManager.LoadScene）；未知键或异常时返回失败结果。</summary>
        SceneOperationResult Load(string sceneKey, SceneLoadMode mode);

        /// <summary>异步加载场景；同一时刻只允许一个加载/卸载操作，忙时返回 ERR_SCENE_BUSY。</summary>
        CoroutineOperation<SceneOperationResult> LoadAsync(string sceneKey, SceneLoadMode mode);

        /// <summary>异步卸载场景；同一时刻只允许一个加载/卸载操作，忙时返回 ERR_SCENE_BUSY。</summary>
        CoroutineOperation<SceneOperationResult> UnloadAsync(string sceneKey);

        /// <summary>以 Single 模式异步切换到指定场景。</summary>
        CoroutineOperation<SceneOperationResult> SwitchAsync(string sceneKey);

        /// <summary>把已加载场景设为活动场景；未知键、未加载或设置失败时返回失败结果。</summary>
        SceneOperationResult SetActiveScene(string sceneKey);

        /// <summary>场景状态变化时触发（每次状态设置都会触发，即使前后状态相同）。</summary>
        event Action<SceneStateChangedEventArgs> StateChanged;
    }
}
