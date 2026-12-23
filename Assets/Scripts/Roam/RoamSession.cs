// 漫游会话：显式注入阶段 1 数据/场景/资产/相机/输入服务，实现场景清单读取与校验、分块场景
// 按注视点带迟滞地加载/卸载、展品与展板素材按需加载/共享/释放、场景切换与退出清理。
// 第一人称相机装配到主相机（CharacterController、StarterAssetsInputs、RoamInputFeeder、FirstPersonController），
// 退出时恢复原始组件与姿态；不接步骤条件、不驱动任务推进、不含电业务，不建立第二份相机管理器、输入层或资源索引。
// 设计依据：docs/design/03-non-electrical-business.md §3.5 与 GitHub issue #42。
using System;
using System.Collections;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using UnityEngine;
using Framework.Runtime.Foundation;
using Framework.Runtime.Roam.InputController;
using Framework.Runtime.Roam.InputController.Common.InputSystem;
using Framework.Runtime.Roam.InputController.FirstPersonController;

namespace Framework.Runtime.Roam
{
    /// <summary>
    /// 单个漫游会话：由调用方创建并驱动 CoroutineOperation（yield return op.Routine），
    /// 全部场景加载/卸载通过 ISceneService 串行执行，全部素材通过 IAssetService 句柄引用释放，
    /// 第一人称移动、跳跃、视角与 FOV 缩放由挂到主相机的 FirstPersonController 及输入 feeder 承担；
    /// 会话同一时刻只允许一个操作，并发调用返回 ERR_ROAM_BUSY。
    /// </summary>
    public sealed class RoamSession
    {
        // 常量
        // 主相机临时使用内置 Ignore Raycast 层，着地球体排除该层以避免检测到自身 CharacterController。
        private const int RoamPlayerLayer = 2;

        // 私有参数（依赖）
        private readonly IDataService _dataService;
        private readonly ISceneService _sceneService;
        private readonly IAssetService _assetService;
        private readonly ICameraService _cameraService;
        private readonly IInputService _inputService;
        private readonly IFoundationLogger _logger;
        private readonly bool _attachCameraController;

        // 私有参数（状态）
        private readonly Dictionary<string, AssetLease> _assetLeases =
            new Dictionary<string, AssetLease>(StringComparer.Ordinal);
        private readonly HashSet<string> _activePlacementIds = new HashSet<string>(StringComparer.Ordinal);
        private readonly List<string> _loadedChunks = new List<string>();
        private readonly List<string> _loadedExhibits = new List<string>();
        private readonly List<string> _loadedBoards = new List<string>();
        private readonly ReadOnlyCollection<string> _loadedChunksView;
        private readonly ReadOnlyCollection<string> _loadedExhibitsView;
        private readonly ReadOnlyCollection<string> _loadedBoardsView;
        private readonly List<string> _registeredSceneKeys = new List<string>();
        private readonly List<FoundationError> _cleanupErrors = new List<FoundationError>();
        private RoamSceneSpec _currentScene;
        private FirstPersonController _cameraController;
        private StarterAssetsInputs _starterInputs;
        private RoamInputFeeder _inputFeeder;
        private Camera _attachedCamera;
        private CharacterController _characterController;
        private CharacterControllerSnapshot _originalCharacterController;
        private bool _hadCharacterController;
        private bool _cameraAssemblyActive;
        private bool _suiteCaptured;
        private CameraControlSuite _previousCameraControlSuite;
        private Vector3 _originalCameraPosition;
        private Quaternion _originalCameraRotation;
        private int _originalCameraLayer;
        private float _originalFieldOfView;
        private RoamOperationResult _operationResult;
        private RoamOperationResult _presenceResult;
        private bool _busy;
        private bool _entered;

        // 公开参数
        /// <summary>当前会话状态；状态变化通过 <see cref="StateChanged"/> 通知。</summary>
        public RoamSessionState State { get; private set; } = RoamSessionState.Idle;

        /// <summary>当前已进入的场景标识；未进入或清理完成为 null。</summary>
        public string ActiveSceneId { get; private set; }

        /// <summary>最近一次失败的首个错误；最近一次操作成功或退出后为 null。</summary>
        public FoundationError? LastError { get; private set; }

        /// <summary>当前已加载分块标识（按数据定义顺序）。</summary>
        public IReadOnlyList<string> LoadedChunks
        {
            get { return _loadedChunksView; }
        }

        /// <summary>当前处于加载状态的展品标识（所在分块已加载且位于触发/释放半径内，素材已持有）。</summary>
        public IReadOnlyList<string> LoadedExhibits
        {
            get { return _loadedExhibitsView; }
        }

        /// <summary>当前处于加载状态的展板标识（所在分块已加载且位于触发/释放半径内，素材已持有）。</summary>
        public IReadOnlyList<string> LoadedBoards
        {
            get { return _loadedBoardsView; }
        }

        /// <summary>当前已加载的唯一素材键集合（同一素材被多个条目共享时只出现一次）。</summary>
        public IReadOnlyCollection<string> LoadedAssetKeys
        {
            get { return _assetLeases.Keys; }
        }

        /// <summary>是否有会话操作正在进行；期间除退出前的清理外的新操作会被拒绝。</summary>
        public bool IsBusy
        {
            get { return _busy; }
        }

        /// <summary>当前装配到主相机的第一人称控制器；未启用相机控制、尚未进入或已退出时为 null。</summary>
        public FirstPersonController CameraController
        {
            get { return _cameraController; }
        }

        // 事件
        /// <summary>会话状态变化时触发（Loading/Ready/Exiting/Error/Idle）。</summary>
        public event Action<RoamStateChangedEventArgs> StateChanged;

        /// <summary>分块或素材实际加载/卸载后触发，供界面读取当前内容。</summary>
        public event Action<RoamContentChangedEventArgs> ContentChanged;

        // 构造
        /// <summary>创建漫游会话；依赖均为阶段 1 服务契约，由组合根或调用方显式注入。</summary>
        /// <param name="dataService">数据服务，读取 roam-scenes.json 并校验 schemaVersion。</param>
        /// <param name="sceneService">场景服务，注册与叠加加载/卸载分块场景。</param>
        /// <param name="assetService">资产服务，按句柄加载与释放展品/展板素材。</param>
        /// <param name="cameraService">相机服务，提供唯一主相机；attachCameraController 为 false 时可为 null。</param>
        /// <param name="inputService">输入服务，提供快照与相机控制方案；attachCameraController 为 false 时可为 null。</param>
        /// <param name="logger">可选日志门面；缺省使用 Unity Console。</param>
        /// <param name="attachCameraController">是否在进入时把第一人称控制器与输入 feeder 装配到主相机，缺省 true。</param>
        /// <exception cref="ArgumentNullException">必需的底座服务为 null。</exception>
        public RoamSession(IDataService dataService, ISceneService sceneService, IAssetService assetService,
            ICameraService cameraService, IInputService inputService, IFoundationLogger logger = null,
            bool attachCameraController = true)
        {
            if (dataService == null)
            {
                throw new ArgumentNullException(nameof(dataService));
            }

            if (sceneService == null)
            {
                throw new ArgumentNullException(nameof(sceneService));
            }

            if (assetService == null)
            {
                throw new ArgumentNullException(nameof(assetService));
            }

            if (attachCameraController && cameraService == null)
            {
                throw new ArgumentNullException(nameof(cameraService));
            }

            if (attachCameraController && inputService == null)
            {
                throw new ArgumentNullException(nameof(inputService));
            }

            _dataService = dataService;
            _sceneService = sceneService;
            _assetService = assetService;
            _cameraService = cameraService;
            _inputService = inputService;
            _logger = logger ?? new UnityFoundationLogger();
            _attachCameraController = attachCameraController;
            _loadedChunksView = new ReadOnlyCollection<string>(_loadedChunks);
            _loadedExhibitsView = new ReadOnlyCollection<string>(_loadedExhibits);
            _loadedBoardsView = new ReadOnlyCollection<string>(_loadedBoards);
        }

        // 公开方法
        /// <summary>
        /// 进入漫游场景：读取并整份校验数据，卸载旧会话（如有）、注册分块场景键、
        /// 按出生点加载分块与展品/展板素材，最后启用相机绑定。已进入时等价于切换场景。
        /// </summary>
        /// <param name="sceneId">roam-scenes.json 中的场景 id。</param>
        /// <returns>可等待的协程操作；完成后读取 Result.Ok 与 Errors。</returns>
        public CoroutineOperation<RoamOperationResult> EnterAsync(string sceneId)
        {
            return BeginEnter(sceneId);
        }

        /// <summary>
        /// 切换到目标漫游场景：先完整校验目标数据，再卸载旧场景的全部分块与素材、
        /// 注销旧场景键并恢复相机，然后加载新场景。目标校验失败时保留旧会话不变。
        /// </summary>
        /// <param name="sceneId">目标场景 id。</param>
        /// <returns>可等待的协程操作。</returns>
        public CoroutineOperation<RoamOperationResult> SwitchAsync(string sceneId)
        {
            return BeginEnter(sceneId);
        }

        /// <summary>
        /// 更新注视点位置：按分块包围盒与激活/卸载边距决定加载/卸载，按展品/展板触发与释放半径
        /// 决定素材加载/释放；同一素材键只加载一次并被共享。非进入状态下调用返回 ERR_ROAM_NOT_ENTERED。
        /// </summary>
        /// <param name="viewerPosition">相机/注视点世界坐标（米）；分块与素材判定只使用 XZ 平面。</param>
        /// <returns>可等待的协程操作。</returns>
        public CoroutineOperation<RoamOperationResult> MoveToAsync(Vector3 viewerPosition)
        {
            if (_busy)
            {
                return CompletedFailure(RoamErrors.Busy, "another roam operation is active");
            }

            if (float.IsNaN(viewerPosition.x) || float.IsInfinity(viewerPosition.x) ||
                float.IsNaN(viewerPosition.y) || float.IsInfinity(viewerPosition.y) ||
                float.IsNaN(viewerPosition.z) || float.IsInfinity(viewerPosition.z))
            {
                return CompletedFailure(FoundationErrors.InvalidArgument, "viewer position must be finite");
            }

            if (!_entered || _currentScene == null)
            {
                return CompletedFailure(RoamErrors.NotEntered, "roam session is not entered");
            }

            if (!ServicesReady())
            {
                return CompletedFailure(RoamErrors.ServiceNotReady, "foundation services are not ready");
            }

            _busy = true;
            _operationResult = null;
            return new CoroutineOperation<RoamOperationResult>(MoveRoutine(viewerPosition),
                () => _operationResult);
        }

        /// <summary>
        /// 退出漫游：释放全部素材句柄、卸载已加载分块、注销本会话注册的场景键、恢复并销毁相机绑定，
        /// 会话回到 Idle。幂等：已在 Idle 或失败后已无残留时直接成功返回。
        /// </summary>
        /// <returns>可等待的协程操作；清理过程中底座返回的错误会聚合到 Errors。</returns>
        public CoroutineOperation<RoamOperationResult> ExitAsync()
        {
            if (_busy)
            {
                return CompletedFailure(RoamErrors.Busy, "another roam operation is active");
            }

            if (!HasSessionResources())
            {
                if (State != RoamSessionState.Idle)
                {
                    LastError = null;
                    SetState(RoamSessionState.Idle, null, null);
                }

                return CoroutineOperation<RoamOperationResult>.Completed(new RoamOperationResult());
            }

            _busy = true;
            _operationResult = null;
            return new CoroutineOperation<RoamOperationResult>(ExitRoutine(), () => _operationResult);
        }

        // 私有方法（操作入口）
        private CoroutineOperation<RoamOperationResult> BeginEnter(string sceneId)
        {
            if (_busy)
            {
                return CompletedFailure(RoamErrors.Busy, "another roam operation is active");
            }

            if (string.IsNullOrWhiteSpace(sceneId))
            {
                return CompletedFailure(FoundationErrors.InvalidArgument, "sceneId must not be empty");
            }

            if (!ServicesReady())
            {
                return CompletedFailure(RoamErrors.ServiceNotReady, "foundation services are not ready");
            }

            _busy = true;
            _operationResult = null;
            return new CoroutineOperation<RoamOperationResult>(EnterRoutine(sceneId), () => _operationResult);
        }

        private IEnumerator EnterRoutine(string sceneId)
        {
            try
            {
                SetState(RoamSessionState.Loading, sceneId, null);

                var dataOp = _dataService.LoadAsync<RoamScenesDocument>(RoamSceneDataValidator.DataRelativePath);
                yield return dataOp.Routine;
                var dataResult = dataOp.Result;
                if (dataResult == null || !dataResult.Ok)
                {
                    FinishEnterFailure(ToErrors(dataResult != null ? dataResult.Errors : null,
                        FoundationErrors.DataInvalidJson, "roam data load failed", "roam data"));
                    yield break;
                }

                var validation = RoamSceneDataValidator.Validate(dataResult.Value);
                if (!validation.Ok)
                {
                    FinishEnterFailure(CopyErrors(validation.Errors));
                    yield break;
                }

                var targetScene = RoamSceneDataValidator.FindScene(dataResult.Value, sceneId);
                if (targetScene == null)
                {
                    FinishEnterFailure(new[] { new FoundationError(RoamErrors.SceneNotFound,
                        "roam scene not found: " + sceneId) });
                    yield break;
                }

                if (_attachCameraController && (_cameraService == null || _cameraService.MainCamera == null))
                {
                    FinishEnterFailure(new[] { new FoundationError(RoamErrors.CameraUnavailable,
                        "camera service has no main camera") });
                    yield break;
                }

                // 先卸载旧会话再按新场景加载；旧会话无残留时该步骤为空操作。
                _cleanupErrors.Clear();
                yield return TeardownCurrentRoutine(true);
                if (_cleanupErrors.Count > 0)
                {
                    FinishEnterFailure(CopyErrors(_cleanupErrors));
                    yield break;
                }

                var registerErrors = RegisterSceneKeys(targetScene);
                if (registerErrors.Count > 0)
                {
                    FinishEnterFailure(registerErrors.ToArray());
                    yield break;
                }

                _currentScene = targetScene;
                ActiveSceneId = targetScene.id;
                yield return ApplyPresenceRoutine(GetSpawnPosition(targetScene));

                if (_presenceResult == null || !_presenceResult.Ok)
                {
                    var presenceErrors = _presenceResult != null && _presenceResult.Errors.Count > 0
                        ? CopyErrors(_presenceResult.Errors)
                        : new[] { new FoundationError(RoamErrors.DataInvalid, "failed to load initial roam content") };
                    _cleanupErrors.Clear();
                    yield return TeardownCurrentRoutine(true);
                    FinishEnterFailure(presenceErrors);
                    yield break;
                }

                if (_attachCameraController)
                {
                    var attachError = AttachCameraController(targetScene);
                    if (attachError.Code != null)
                    {
                        _cleanupErrors.Clear();
                        yield return TeardownCurrentRoutine(true);
                        FinishEnterFailure(new[] { attachError });
                        yield break;
                    }
                }

                _entered = true;
                LastError = null;
                _operationResult = new RoamOperationResult();
                SetState(RoamSessionState.Ready, ActiveSceneId, null);
            }
            finally
            {
                _busy = false;
            }
        }

        private IEnumerator MoveRoutine(Vector3 viewerPosition)
        {
            try
            {
                SetState(RoamSessionState.Loading, ActiveSceneId, null);
                _presenceResult = null;
                yield return ApplyPresenceRoutine(viewerPosition);
                if (_presenceResult == null || !_presenceResult.Ok)
                {
                    var errors = _presenceResult != null && _presenceResult.Errors.Count > 0
                        ? CopyErrors(_presenceResult.Errors)
                        : new[] { new FoundationError(FoundationErrors.SceneLoadFailed, "roam presence update failed") };
                    _operationResult = new RoamOperationResult(errors);
                    LastError = errors[0];
                    _logger.Warn("Roam", "viewer update failed: " + errors[0]);
                    SetState(RoamSessionState.Error, ActiveSceneId, LastError);
                    yield break;
                }

                LastError = null;
                _operationResult = new RoamOperationResult();
                SetState(RoamSessionState.Ready, ActiveSceneId, null);
            }
            finally
            {
                _busy = false;
            }
        }

        private IEnumerator ExitRoutine()
        {
            try
            {
                SetState(RoamSessionState.Exiting, ActiveSceneId, null);
                _cleanupErrors.Clear();
                yield return TeardownCurrentRoutine(true);
                if (_cleanupErrors.Count > 0)
                {
                    var errors = CopyErrors(_cleanupErrors);
                    _operationResult = new RoamOperationResult(errors);
                    LastError = errors[0];
                    _logger.Warn("Roam", "exit completed with errors: " + errors[0]);
                    SetState(RoamSessionState.Error, null, LastError);
                    yield break;
                }

                LastError = null;
                _operationResult = new RoamOperationResult();
                SetState(RoamSessionState.Idle, null, null);
            }
            finally
            {
                _busy = false;
            }
        }

        // 私有方法（分块与素材同步）
        private IEnumerator ApplyPresenceRoutine(Vector3 viewerPosition)
        {
            _presenceResult = null;
            if (_currentScene == null || _currentScene.chunks == null)
            {
                _presenceResult = new RoamOperationResult(new FoundationError(RoamErrors.NotEntered,
                    "roam scene is not active"));
                yield break;
            }

            var loadedSet = new HashSet<string>(_loadedChunks, StringComparer.Ordinal);
            var targetChunks = new List<RoamChunkSpec>();
            var newChunks = new List<RoamChunkSpec>();
            for (var i = 0; i < _currentScene.chunks.Length; i++)
            {
                var chunk = _currentScene.chunks[i];
                if (loadedSet.Contains(chunk.id))
                {
                    if (WithinChunk(chunk, viewerPosition, chunk.deactivationMargin))
                    {
                        targetChunks.Add(chunk);
                    }
                }
                else if (WithinChunk(chunk, viewerPosition, chunk.activationMargin))
                {
                    targetChunks.Add(chunk);
                    newChunks.Add(chunk);
                }
            }

            // 先加载新分块；失败则回滚本次已加载的新分块，旧驻留状态保持不变。
            var newlyLoadedChunkIds = new List<string>();
            for (var i = 0; i < newChunks.Count; i++)
            {
                var chunk = newChunks[i];
                var loadOp = _sceneService.LoadAsync(chunk.sceneKey, SceneLoadMode.Additive);
                yield return loadOp.Routine;
                if (loadOp.Result == null || !loadOp.Result.Ok)
                {
                    var errors = ToErrors(loadOp.Result != null ? loadOp.Result.Errors : null,
                        FoundationErrors.SceneLoadFailed, "scene load returned no result",
                        "chunk '" + chunk.id + "'");
                    yield return RollbackNewChunksRoutine(newlyLoadedChunkIds);
                    _presenceResult = new RoamOperationResult(errors);
                    yield break;
                }

                newlyLoadedChunkIds.Add(chunk.id);
            }

            // 以目标分块集合计算应处于激活的展品/展板；旧激活项用释放半径做迟滞。
            var targetActiveIds = new HashSet<string>(StringComparer.Ordinal);
            var targetExhibits = new List<string>();
            var targetBoards = new List<string>();
            var neededAssets = new Dictionary<string, AssetCategory>(StringComparer.Ordinal);
            var neededOrder = new List<string>();
            for (var i = 0; i < targetChunks.Count; i++)
            {
                var chunk = targetChunks[i];
                CollectActivePlacements(chunk.exhibits, true, viewerPosition, targetActiveIds, targetExhibits,
                    neededAssets, neededOrder);
                CollectActivePlacements(chunk.boards, false, viewerPosition, targetActiveIds, targetBoards,
                    neededAssets, neededOrder);
            }

            // 同一素材键只调用一次 LoadAsync；已被旧激活项持有时直接复用。
            var newlyLoadedAssetKeys = new List<string>();
            for (var i = 0; i < neededOrder.Count; i++)
            {
                var assetKey = neededOrder[i];
                if (_assetLeases.ContainsKey(assetKey))
                {
                    continue;
                }

                var category = neededAssets[assetKey];
                AssetHandle handle = null;
                IReadOnlyList<FoundationError> loadErrors = null;
                if (category == AssetCategory.Texture)
                {
                    var assetOp = _assetService.LoadAsync<Texture2D>(new AssetRequest
                    {
                        AssetKey = assetKey,
                        Category = category
                    });
                    yield return assetOp.Routine;
                    var result = assetOp.Result;
                    if (result != null && result.Ok && result.Asset != null && result.Handle != null)
                    {
                        handle = result.Handle;
                    }
                    else
                    {
                        loadErrors = result != null ? result.Errors : null;
                    }
                }
                else
                {
                    var assetOp = _assetService.LoadAsync<TextAsset>(new AssetRequest
                    {
                        AssetKey = assetKey,
                        Category = category
                    });
                    yield return assetOp.Routine;
                    var result = assetOp.Result;
                    if (result != null && result.Ok && result.Asset != null && result.Handle != null)
                    {
                        handle = result.Handle;
                    }
                    else
                    {
                        loadErrors = result != null ? result.Errors : null;
                    }
                }

                if (handle == null)
                {
                    var errors = ToErrors(loadErrors, FoundationErrors.AssetLoadFailed,
                        "asset load returned no handle", "asset '" + assetKey + "'");
                    // 回滚本次新加载素材，随后回滚本次新加载分块；旧会话仍完整。
                    ReleaseNewAssets(newlyLoadedAssetKeys);
                    yield return RollbackNewChunksRoutine(newlyLoadedChunkIds);
                    _presenceResult = new RoamOperationResult(errors);
                    yield break;
                }

                _assetLeases[assetKey] = new AssetLease(handle, category);
                newlyLoadedAssetKeys.Add(assetKey);
            }

            // 到这里所有新资源都已就绪，开始提交：卸载不再驻留的旧分块、释放不再需要的旧素材。
            var targetChunkIds = new List<string>();
            var targetChunkSet = new HashSet<string>(StringComparer.Ordinal);
            for (var i = 0; i < targetChunks.Count; i++)
            {
                targetChunkIds.Add(targetChunks[i].id);
                targetChunkSet.Add(targetChunks[i].id);
            }

            var commitErrors = new List<FoundationError>();
            var unloadedChunkIds = new List<string>();
            var finalChunkIds = new List<string>(targetChunkIds);
            var oldChunkIds = new List<string>(_loadedChunks);
            for (var i = 0; i < oldChunkIds.Count; i++)
            {
                var oldId = oldChunkIds[i];
                if (targetChunkSet.Contains(oldId))
                {
                    continue;
                }

                var oldSpec = FindChunk(_currentScene, oldId);
                if (oldSpec == null)
                {
                    continue;
                }

                var unloadOp = _sceneService.UnloadAsync(oldSpec.sceneKey);
                yield return unloadOp.Routine;
                if (unloadOp.Result == null || !unloadOp.Result.Ok)
                {
                    var first = unloadOp.Result != null && unloadOp.Result.Errors.Count > 0
                        ? unloadOp.Result.Errors[0]
                        : new FoundationError(FoundationErrors.SceneLoadFailed, "unload returned no result");
                    var error = new FoundationError(first.Code,
                        "unload chunk '" + oldId + "': " + first.Message);
                    commitErrors.Add(error);
                    _logger.Warn("Roam", error.ToString());
                    // 卸载失败的旧分块继续保留在清单中，便于退出时重试清理。
                    if (!finalChunkIds.Contains(oldId))
                    {
                        finalChunkIds.Add(oldId);
                    }
                }
                else
                {
                    unloadedChunkIds.Add(oldId);
                }
            }

            var releasedAssetKeys = new List<string>();
            var leasedKeys = new List<string>(_assetLeases.Keys);
            for (var i = 0; i < leasedKeys.Count; i++)
            {
                var key = leasedKeys[i];
                if (neededAssets.ContainsKey(key))
                {
                    continue;
                }

                var lease = _assetLeases[key];
                _assetLeases.Remove(key);
                _assetService.Release(lease.Handle);
                releasedAssetKeys.Add(key);
            }

            _loadedChunks.Clear();
            _loadedChunks.AddRange(finalChunkIds);
            _activePlacementIds.Clear();
            foreach (var id in targetActiveIds)
            {
                _activePlacementIds.Add(id);
            }

            _loadedExhibits.Clear();
            _loadedExhibits.AddRange(targetExhibits);
            _loadedBoards.Clear();
            _loadedBoards.AddRange(targetBoards);

            for (var i = 0; i < newlyLoadedChunkIds.Count; i++)
            {
                EmitContent(RoamContentChangeKind.ChunkLoaded, newlyLoadedChunkIds[i]);
            }

            for (var i = 0; i < newlyLoadedAssetKeys.Count; i++)
            {
                EmitContent(RoamContentChangeKind.AssetLoaded, newlyLoadedAssetKeys[i]);
            }

            for (var i = 0; i < unloadedChunkIds.Count; i++)
            {
                EmitContent(RoamContentChangeKind.ChunkUnloaded, unloadedChunkIds[i]);
            }

            for (var i = 0; i < releasedAssetKeys.Count; i++)
            {
                EmitContent(RoamContentChangeKind.AssetUnloaded, releasedAssetKeys[i]);
            }

            _presenceResult = commitErrors.Count > 0
                ? new RoamOperationResult(commitErrors.ToArray())
                : new RoamOperationResult();
        }

        private void CollectActivePlacements(RoamPlacementSpec[] placements, bool exhibit, Vector3 viewerPosition,
            HashSet<string> targetActiveIds, List<string> targetIds,
            Dictionary<string, AssetCategory> neededAssets, List<string> neededOrder)
        {
            if (placements == null)
            {
                return;
            }

            for (var i = 0; i < placements.Length; i++)
            {
                var placement = placements[i];
                if (placement == null)
                {
                    continue;
                }

                var wasActive = _activePlacementIds.Contains(placement.id);
                var radius = wasActive ? placement.releaseRadius : placement.triggerRadius;
                var dx = viewerPosition.x - placement.position.x;
                var dz = viewerPosition.z - placement.position.z;
                if (dx * dx + dz * dz > radius * radius)
                {
                    continue;
                }

                targetActiveIds.Add(placement.id);
                targetIds.Add(placement.id);
                if (!neededAssets.ContainsKey(placement.assetKey))
                {
                    neededAssets.Add(placement.assetKey, exhibit ? AssetCategory.Texture : AssetCategory.Text);
                    neededOrder.Add(placement.assetKey);
                }
            }
        }

        private void ReleaseNewAssets(List<string> newlyLoadedAssetKeys)
        {
            for (var i = newlyLoadedAssetKeys.Count - 1; i >= 0; i--)
            {
                var key = newlyLoadedAssetKeys[i];
                AssetLease lease;
                if (_assetLeases.TryGetValue(key, out lease))
                {
                    _assetLeases.Remove(key);
                    _assetService.Release(lease.Handle);
                }
            }

            newlyLoadedAssetKeys.Clear();
        }

        private IEnumerator RollbackNewChunksRoutine(List<string> newlyLoadedChunkIds)
        {
            for (var i = newlyLoadedChunkIds.Count - 1; i >= 0; i--)
            {
                var chunkId = newlyLoadedChunkIds[i];
                var spec = FindChunk(_currentScene, chunkId);
                if (spec == null)
                {
                    continue;
                }

                var unloadOp = _sceneService.UnloadAsync(spec.sceneKey);
                yield return unloadOp.Routine;
                if (unloadOp.Result == null || !unloadOp.Result.Ok)
                {
                    _logger.Warn("Roam", "rollback unload failed for chunk '" + chunkId + "'");
                }
            }
        }

        private List<FoundationError> RegisterSceneKeys(RoamSceneSpec scene)
        {
            var errors = new List<FoundationError>();
            for (var i = 0; i < scene.chunks.Length; i++)
            {
                var chunk = scene.chunks[i];
                var registered = _sceneService.RegisterScene(chunk.sceneKey, chunk.scenePath);
                if (registered != null && registered.Ok)
                {
                    _registeredSceneKeys.Add(chunk.sceneKey);
                    continue;
                }

                var detail = registered != null && registered.Errors.Count > 0
                    ? registered.Errors[0].ToString()
                    : "scene service rejected registration";
                errors.Add(new FoundationError(RoamErrors.SceneKeyConflict,
                    "cannot register chunk '" + chunk.id + "' key '" + chunk.sceneKey + "': " + detail));
                break;
            }

            if (errors.Count == 0)
            {
                return errors;
            }

            for (var i = 0; i < _registeredSceneKeys.Count; i++)
            {
                var undo = _sceneService.UnregisterScene(_registeredSceneKeys[i]);
                if (undo == null || !undo.Ok)
                {
                    _logger.Warn("Roam", "failed to rollback scene key registration: " + _registeredSceneKeys[i]);
                }
            }

            _registeredSceneKeys.Clear();
            return errors;
        }

        private FoundationError AttachCameraController(RoamSceneSpec scene)
        {
            var camera = _cameraService != null ? _cameraService.MainCamera : null;
            if (camera == null)
            {
                return new FoundationError(RoamErrors.CameraUnavailable, "camera service has no main camera");
            }

            if (camera.GetComponent<FirstPersonController>() != null ||
                camera.GetComponent<StarterAssetsInputs>() != null ||
                camera.GetComponent<RoamInputFeeder>() != null)
            {
                return new FoundationError(RoamErrors.CameraUnavailable,
                    "camera already has a roam first-person controller attached");
            }

            try
            {
                var settings = BuildFirstPersonSettings(scene);
                _attachedCamera = camera;
                _originalCameraPosition = camera.transform.position;
                _originalCameraRotation = camera.transform.rotation;
                _originalCameraLayer = camera.gameObject.layer;
                _originalFieldOfView = camera.fieldOfView;
                _cameraAssemblyActive = true;

                var existing = camera.GetComponent<CharacterController>();
                if (existing != null)
                {
                    _characterController = existing;
                    _hadCharacterController = true;
                    _originalCharacterController = CharacterControllerSnapshot.Capture(existing);
                }
                else
                {
                    _characterController = camera.gameObject.AddComponent<CharacterController>();
                    _hadCharacterController = false;
                }

                ConfigureCharacterController(_characterController, settings.EyeHeight);
                // 玩家根临时使用内置 Ignore Raycast 层，着地球体通过 GroundLayers 排除自身胶囊。
                camera.gameObject.layer = RoamPlayerLayer;

                _starterInputs = camera.gameObject.AddComponent<StarterAssetsInputs>();
                _inputFeeder = camera.gameObject.AddComponent<RoamInputFeeder>();
                _inputFeeder.AutomaticUpdate = true;
                _inputFeeder.Initialize(_inputService, _starterInputs);

                _cameraController = camera.gameObject.AddComponent<FirstPersonController>();
                var controller = _cameraController;
                controller.EyeHeight = settings.EyeHeight;
                controller.MoveSpeed = settings.MoveSpeed;
                controller.SprintSpeed = settings.MoveSpeed * 1.5f;
                controller.RotationSpeed = settings.RotationSpeed;
                controller.SpeedChangeRate = 10f;
                controller.JumpHeight = 1.2f;
                controller.Gravity = -15f;
                controller.JumpTimeout = 0.1f;
                controller.FallTimeout = 0.15f;
                controller.GroundedOffset = -0.14f;
                controller.GroundedRadius = 0.5f;
                controller.GroundLayers = ~(1 << RoamPlayerLayer);
                controller.ResetVerticalVelocityOnTeleport = true;
                controller.ImmediateGroundedCheck = true;
                controller.ConfigureView(settings.LookSensitivity, RoamFirstPersonSettings.MaxPitch,
                    -RoamFirstPersonSettings.MaxPitch);
                controller.Initialize(_cameraService, _logger);

                // 用 Transport 落到出生点：主相机是视点根，目标位置为脚底 + EyeHeight，旋转取俯仰/偏航欧拉角。
                var spawnTarget = new GameObject("RoamSpawnTarget");
                try
                {
                    spawnTarget.transform.SetPositionAndRotation(
                        settings.SpawnPosition + Vector3.up * settings.EyeHeight,
                        Quaternion.Euler(settings.Pitch, settings.Yaw, 0f));
                    controller.Transport(spawnTarget.transform);
                }
                finally
                {
                    DestroyUnityObject(spawnTarget);
                }

                _previousCameraControlSuite = _inputService.ActiveCameraControlSuite;
                _suiteCaptured = true;
                _inputService.SetCameraControlSuite(CameraControlSuite.Fps);
                return default(FoundationError);
            }
            catch (Exception ex)
            {
                _logger.Error("Roam", "first-person controller initialize failed: " + ex.Message);
                return new FoundationError(RoamErrors.CameraUnavailable, ex.Message);
            }
        }

        private void DetachCameraController()
        {
            var camera = _attachedCamera;
            _attachedCamera = null;
            if (camera != null && _cameraAssemblyActive)
            {
                try
                {
                    if (_inputFeeder != null)
                    {
                        _inputFeeder.AutomaticUpdate = false;
                        _inputFeeder.Shutdown();
                    }

                    if (_cameraController != null)
                    {
                        _cameraController.IsActive = false;
                        DestroyUnityObject(_cameraController);
                    }

                    if (_inputFeeder != null)
                    {
                        DestroyUnityObject(_inputFeeder);
                    }

                    if (_starterInputs != null)
                    {
                        DestroyUnityObject(_starterInputs);
                    }

                    camera.fieldOfView = _originalFieldOfView;
                    camera.transform.SetPositionAndRotation(_originalCameraPosition, _originalCameraRotation);
                    camera.gameObject.layer = _originalCameraLayer;
                    if (_characterController != null)
                    {
                        if (_hadCharacterController)
                        {
                            _originalCharacterController.Restore(_characterController);
                        }
                        else
                        {
                            _characterController.enabled = false;
                            DestroyUnityObject(_characterController);
                        }
                    }
                }
                catch (Exception ex)
                {
                    var error = new FoundationError(RoamErrors.CameraUnavailable,
                        "restore camera controller: " + ex.Message);
                    _cleanupErrors.Add(error);
                    _logger.Error("Roam", error.ToString());
                }
            }

            _cameraController = null;
            _inputFeeder = null;
            _starterInputs = null;
            _characterController = null;
            _hadCharacterController = false;
            _cameraAssemblyActive = false;
            if (_suiteCaptured)
            {
                _suiteCaptured = false;
                if (_inputService != null)
                {
                    try
                    {
                        _inputService.SetCameraControlSuite(_previousCameraControlSuite);
                    }
                    catch (Exception ex)
                    {
                        var error = new FoundationError(RoamErrors.ServiceNotReady,
                            "restore camera control suite: " + ex.Message);
                        _cleanupErrors.Add(error);
                        _logger.Error("Roam", error.ToString());
                    }
                }
            }
        }

        private static void ConfigureCharacterController(CharacterController controller, float eyeHeight)
        {
            controller.enabled = true;
            controller.height = eyeHeight;
            controller.radius = 0.5f;
            controller.center = new Vector3(0f, -eyeHeight * 0.5f, 0f);
            controller.slopeLimit = 45f;
            controller.stepOffset = Mathf.Min(0.3f, eyeHeight * 0.25f);
            controller.skinWidth = 0.08f;
            controller.minMoveDistance = 0f;
            controller.detectCollisions = true;
            controller.enableOverlapRecovery = true;
        }

        private static void DestroyUnityObject(UnityEngine.Object target)
        {
            if (target == null)
            {
                return;
            }

            if (Application.isPlaying)
            {
                UnityEngine.Object.Destroy(target);
            }
            else
            {
                UnityEngine.Object.DestroyImmediate(target);
            }
        }

        private IEnumerator TeardownCurrentRoutine(bool unregisterKeys)
        {
            _cleanupErrors.Clear();
            var sceneId = ActiveSceneId;

            var assetKeys = new List<string>(_assetLeases.Keys);
            for (var i = 0; i < assetKeys.Count; i++)
            {
                var key = assetKeys[i];
                var lease = _assetLeases[key];
                _assetLeases.Remove(key);
                try
                {
                    _assetService.Release(lease.Handle);
                    EmitContent(RoamContentChangeKind.AssetUnloaded, key, sceneId);
                }
                catch (Exception ex)
                {
                    var error = new FoundationError(FoundationErrors.AssetInvalidHandle,
                        "release asset '" + key + "': " + ex.Message);
                    _cleanupErrors.Add(error);
                    _logger.Error("Roam", error.ToString());
                }
            }

            var chunkIds = new List<string>(_loadedChunks);
            _loadedChunks.Clear();
            for (var i = 0; i < chunkIds.Count; i++)
            {
                var chunkId = chunkIds[i];
                var spec = _currentScene != null ? FindChunk(_currentScene, chunkId) : null;
                if (spec == null)
                {
                    continue;
                }

                var unloadOp = _sceneService.UnloadAsync(spec.sceneKey);
                yield return unloadOp.Routine;
                if (unloadOp.Result == null || !unloadOp.Result.Ok)
                {
                    var first = unloadOp.Result != null && unloadOp.Result.Errors.Count > 0
                        ? unloadOp.Result.Errors[0]
                        : new FoundationError(FoundationErrors.SceneLoadFailed, "unload returned no result");
                    var error = new FoundationError(first.Code,
                        "unload chunk '" + chunkId + "': " + first.Message);
                    _cleanupErrors.Add(error);
                    _logger.Warn("Roam", error.ToString());
                }
                else
                {
                    EmitContent(RoamContentChangeKind.ChunkUnloaded, chunkId, sceneId);
                }
            }

            if (unregisterKeys)
            {
                var keys = new List<string>(_registeredSceneKeys);
                _registeredSceneKeys.Clear();
                for (var i = 0; i < keys.Count; i++)
                {
                    try
                    {
                        var unregistered = _sceneService.UnregisterScene(keys[i]);
                        if (unregistered == null || !unregistered.Ok)
                        {
                            var detail = unregistered != null && unregistered.Errors.Count > 0
                                ? unregistered.Errors[0].ToString()
                                : "scene service rejected unregister";
                            _logger.Warn("Roam", "unregister scene key '" + keys[i] + "' failed: " + detail);
                        }
                    }
                    catch (Exception ex)
                    {
                        var error = new FoundationError(FoundationErrors.SceneUnknownKey,
                            "unregister scene key '" + keys[i] + "': " + ex.Message);
                        _cleanupErrors.Add(error);
                        _logger.Error("Roam", error.ToString());
                    }
                }
            }

            DetachCameraController();

            _activePlacementIds.Clear();
            _loadedExhibits.Clear();
            _loadedBoards.Clear();
            _currentScene = null;
            ActiveSceneId = null;
            _entered = false;
        }

        // 私有方法（结果、事件与工具）
        private void FinishEnterFailure(FoundationError[] errors)
        {
            var safeErrors = errors != null && errors.Length > 0
                ? errors
                : new[] { new FoundationError(RoamErrors.DataInvalid, "roam enter failed") };
            _operationResult = new RoamOperationResult(safeErrors);
            LastError = safeErrors[0];
            _logger.Warn("Roam", "enter failed: " + safeErrors[0]);
            if (_entered)
            {
                // 切换前校验失败会保留旧会话，此时恢复其 Ready 状态。
                SetState(RoamSessionState.Ready, ActiveSceneId, null);
            }
            else
            {
                SetState(RoamSessionState.Error, null, LastError);
            }
        }

        private bool ServicesReady()
        {
            if (_dataService.LifecycleState != FoundationServiceState.Ready ||
                _sceneService.LifecycleState != FoundationServiceState.Ready ||
                _assetService.LifecycleState != FoundationServiceState.Ready)
            {
                return false;
            }

            if (!_attachCameraController)
            {
                return true;
            }

            return _cameraService != null && _cameraService.LifecycleState == FoundationServiceState.Ready &&
                   _inputService != null && _inputService.LifecycleState == FoundationServiceState.Ready;
        }

        private bool HasSessionResources()
        {
            return _entered || _currentScene != null || _registeredSceneKeys.Count > 0 ||
                   _assetLeases.Count > 0 || _loadedChunks.Count > 0 || _cameraController != null ||
                   _cameraAssemblyActive ||
                   _loadedExhibits.Count > 0 || _loadedBoards.Count > 0;
        }

        private void SetState(RoamSessionState next, string sceneId, FoundationError? error)
        {
            var previous = State;
            State = next;
            var handler = StateChanged;
            if (handler != null)
            {
                handler(new RoamStateChangedEventArgs(previous, next, sceneId, error));
            }
        }

        private void EmitContent(RoamContentChangeKind kind, string id)
        {
            EmitContent(kind, id, ActiveSceneId);
        }

        private void EmitContent(RoamContentChangeKind kind, string id, string sceneId)
        {
            var handler = ContentChanged;
            if (handler != null)
            {
                handler(new RoamContentChangedEventArgs(kind, id, sceneId ?? string.Empty));
            }
        }

        private static CoroutineOperation<RoamOperationResult> CompletedFailure(string code, string message)
        {
            return CoroutineOperation<RoamOperationResult>.Completed(
                new RoamOperationResult(new FoundationError(code, message)));
        }

        private static Vector3 GetSpawnPosition(RoamSceneSpec scene)
        {
            return new Vector3(scene.spawn.x, scene.spawn.y, scene.spawn.z);
        }

        private static RoamFirstPersonSettings BuildFirstPersonSettings(RoamSceneSpec scene)
        {
            return new RoamFirstPersonSettings
            {
                SpawnPosition = GetSpawnPosition(scene),
                Yaw = scene.spawn.yaw,
                Pitch = scene.spawn.pitch,
                EyeHeight = scene.eyeHeight == 0f
                    ? RoamFirstPersonSettings.DefaultEyeHeight
                    : scene.eyeHeight,
                MoveSpeed = scene.moveSpeed == 0f
                    ? RoamFirstPersonSettings.DefaultMoveSpeed
                    : scene.moveSpeed,
                LookSensitivity = scene.lookSensitivity == 0f
                    ? RoamFirstPersonSettings.DefaultLookSensitivity
                    : scene.lookSensitivity,
                RotationSpeed = scene.rotationSpeed == 0f
                    ? RoamFirstPersonSettings.DefaultRotationSpeed
                    : scene.rotationSpeed
            };
        }

        private static bool WithinChunk(RoamChunkSpec chunk, Vector3 position, float margin)
        {
            return position.x >= chunk.bounds.minX - margin && position.x <= chunk.bounds.maxX + margin &&
                   position.z >= chunk.bounds.minZ - margin && position.z <= chunk.bounds.maxZ + margin;
        }

        private static RoamChunkSpec FindChunk(RoamSceneSpec scene, string chunkId)
        {
            if (scene == null || scene.chunks == null)
            {
                return null;
            }

            for (var i = 0; i < scene.chunks.Length; i++)
            {
                if (string.Equals(scene.chunks[i].id, chunkId, StringComparison.Ordinal))
                {
                    return scene.chunks[i];
                }
            }

            return null;
        }

        private static FoundationError[] CopyErrors(IReadOnlyList<FoundationError> errors)
        {
            if (errors == null || errors.Count == 0)
            {
                return new FoundationError[0];
            }

            var copy = new FoundationError[errors.Count];
            for (var i = 0; i < errors.Count; i++)
            {
                copy[i] = errors[i];
            }

            return copy;
        }

        private static FoundationError[] ToErrors(IReadOnlyList<FoundationError> errors, string fallbackCode,
            string fallbackMessage, string context)
        {
            if (errors == null || errors.Count == 0)
            {
                return new[] { new FoundationError(fallbackCode, context + ": " + fallbackMessage) };
            }

            var result = new FoundationError[errors.Count];
            for (var i = 0; i < errors.Count; i++)
            {
                result[i] = new FoundationError(errors[i].Code, context + ": " + errors[i].Message);
            }

            return result;
        }

        // 私有类型
        private struct CharacterControllerSnapshot
        {
            public float Height;
            public float Radius;
            public Vector3 Center;
            public float SlopeLimit;
            public float StepOffset;
            public float SkinWidth;
            public float MinMoveDistance;
            public bool DetectCollisions;
            public bool EnableOverlapRecovery;
            public bool Enabled;

            public static CharacterControllerSnapshot Capture(CharacterController controller)
            {
                return new CharacterControllerSnapshot
                {
                    Height = controller.height,
                    Radius = controller.radius,
                    Center = controller.center,
                    SlopeLimit = controller.slopeLimit,
                    StepOffset = controller.stepOffset,
                    SkinWidth = controller.skinWidth,
                    MinMoveDistance = controller.minMoveDistance,
                    DetectCollisions = controller.detectCollisions,
                    EnableOverlapRecovery = controller.enableOverlapRecovery,
                    Enabled = controller.enabled
                };
            }

            public void Restore(CharacterController controller)
            {
                controller.height = Height;
                controller.radius = Radius;
                controller.center = Center;
                controller.slopeLimit = SlopeLimit;
                controller.stepOffset = StepOffset;
                controller.skinWidth = SkinWidth;
                controller.minMoveDistance = MinMoveDistance;
                controller.detectCollisions = DetectCollisions;
                controller.enableOverlapRecovery = EnableOverlapRecovery;
                controller.enabled = Enabled;
            }
        }

        private sealed class AssetLease
        {
            public readonly AssetHandle Handle;
            public readonly AssetCategory Category;

            public AssetLease(AssetHandle handle, AssetCategory category)
            {
                Handle = handle;
                Category = category;
            }
        }
    }
}
