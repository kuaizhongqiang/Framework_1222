using System;
using System.Collections;
using System.Collections.Generic;

namespace Framework.Runtime.Foundation
{
    public enum SceneState
    {
        Idle,
        Loading,
        Loaded,
        Unloading,
        Failed
    }

    public enum SceneLoadMode
    {
        Single,
        Additive
    }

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

    public interface ISceneLoader
    {
        System.Collections.IEnumerator LoadAsync(string sceneNameOrPath, SceneLoadMode mode, Action<bool, string> complete);
        System.Collections.IEnumerator UnloadAsync(string sceneNameOrPath, Action<bool, string> complete);
    }

    public interface ISceneService : IFoundationService
    {
        SceneState State { get; }
        IReadOnlyList<string> GetSceneList();
        SceneOperationResult RegisterScene(string sceneKey, string sceneNameOrPath);
        SceneOperationResult UnregisterScene(string sceneKey);
        SceneOperationResult Load(string sceneKey, SceneLoadMode mode);
        CoroutineOperation<SceneOperationResult> LoadAsync(string sceneKey, SceneLoadMode mode);
        CoroutineOperation<SceneOperationResult> UnloadAsync(string sceneKey);
        CoroutineOperation<SceneOperationResult> SwitchAsync(string sceneKey);
        SceneOperationResult SetActiveScene(string sceneKey);
        event Action<SceneStateChangedEventArgs> StateChanged;
    }
}
