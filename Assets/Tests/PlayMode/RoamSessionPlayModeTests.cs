using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using Framework.Runtime.Foundation;
using Framework.Runtime.Roam;
using Framework.Runtime.Roam.InputController;
using Framework.Runtime.Roam.InputController.Common.InputSystem;
using Framework.Runtime.Roam.InputController.FirstPersonController;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace Framework.Tests.PlayMode
{
    public sealed class RoamSessionPlayModeTests
    {
        // 常量
        private const string ChunkAScenePath = "Assets/Scenes/Roam/RoamDemo_ChunkA.unity";
        private const string ChunkBScenePath = "Assets/Scenes/Roam/RoamDemo_ChunkB.unity";
        private const string AnnexScenePath = "Assets/Scenes/Roam/RoamDemo_AnnexA.unity";

        // 私有参数
        private RoamSession _session;
        private GameObject _serviceHost;
        private GameObject _cameraHost;
        private Camera _camera;
        private Vector3 _originalCameraPosition;
        private Quaternion _originalCameraRotation;
        private int _originalCameraLayer;
        private float _originalFieldOfView;
        private FoundationDataService _dataService;
        private FoundationAssetService _assetService;
        private FoundationSceneService _sceneService;

        // 公开方法
        [UnityTest]
        public IEnumerator T_ROAM_SESSION_PM_01_RealDataRealAssetsRealSceneChunksLoadSwitchExitAndRestore()
        {
            _serviceHost = new GameObject("RoamPmServices");
            var logger = new DiagnosticLogger();
            _dataService = _serviceHost.AddComponent<FoundationDataService>();
            _assetService = _serviceHost.AddComponent<FoundationAssetService>();
            _sceneService = _serviceHost.AddComponent<FoundationSceneService>();
            _dataService.SetDependencies(null, null, logger);
            _assetService.SetDependencies(logger);
            _sceneService.SetDependencies(null, logger);
            _dataService.Initialize();
            _assetService.Initialize();
            _sceneService.Initialize();

            _cameraHost = new GameObject("RoamPmFirstPersonCamera");
            _camera = _cameraHost.AddComponent<Camera>();
            _originalCameraPosition = new Vector3(20f, 20f, 20f);
            _originalCameraRotation = Quaternion.Euler(5f, 15f, 0f);
            _originalCameraLayer = _cameraHost.layer;
            _originalFieldOfView = 57f;
            _cameraHost.transform.position = _originalCameraPosition;
            _cameraHost.transform.rotation = _originalCameraRotation;
            _camera.fieldOfView = _originalFieldOfView;
            var cameraService = new RoamPmCameraService { CameraValue = _camera };
            var inputService = new RoamPmInputService(CameraControlSuite.Focus);
            _session = new RoamSession(_dataService, _sceneService, _assetService, cameraService, inputService,
                logger, true);

            // 进入双厅画廊：真实 JSON、真实 PNG/TXT 与真实 Additive 场景分块。
            var enterOp = _session.EnterAsync("roam-gallery");
            yield return enterOp.Routine;
            Assert.IsTrue(enterOp.Result.Ok, FirstError(enterOp.Result));
            Assert.AreEqual(RoamSessionState.Ready, _session.State);
            Assert.AreEqual("roam-gallery", _session.ActiveSceneId);
            CollectionAssert.AreEqual(new[] { "gallery-hall-a" }, _session.LoadedChunks);
            CollectionAssert.AreEqual(new[] { "gallery-exhibit-a" }, _session.LoadedExhibits);
            CollectionAssert.AreEqual(new[] { "gallery-board-a" }, _session.LoadedBoards);
            Assert.AreEqual(2, _session.LoadedAssetKeys.Count);
            Assert.IsTrue(_assetService.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
            Assert.IsTrue(_assetService.IsLoaded("Roam/Boards/gallery_board_a.txt"));
            Assert.IsTrue(SceneManager.GetSceneByPath(ChunkAScenePath).IsValid() &&
                          SceneManager.GetSceneByPath(ChunkAScenePath).isLoaded,
                "real ChunkA scene should be additively loaded");
            Assert.IsFalse(SceneManager.GetSceneByPath(ChunkBScenePath).IsValid() &&
                           SceneManager.GetSceneByPath(ChunkBScenePath).isLoaded);

            Assert.IsNotNull(_session.CameraController);
            Assert.IsTrue(_session.CameraController.IsActive);
            Assert.AreSame(_camera, _session.CameraController.MainCamera);
            Assert.AreEqual(CameraControlSuite.Fps, inputService.SuiteValue);
            Assert.AreEqual(new Vector3(0f, 1.7f, 0f), _cameraHost.transform.position);
            Assert.Less(Quaternion.Angle(Quaternion.identity, _cameraHost.transform.rotation), 0.01f);
            Assert.AreEqual(57f, _camera.fieldOfView, 0.001f);
            Assert.AreEqual(2, _cameraHost.layer);
            Assert.IsNotNull(_cameraHost.GetComponent<CharacterController>());
            Assert.IsNotNull(_cameraHost.GetComponent<StarterAssetsInputs>());
            Assert.IsNotNull(_cameraHost.GetComponent<RoamInputFeeder>());
            Assert.IsNotNull(_cameraHost.GetComponent<FirstPersonController>());
            // 关闭自动帧驱动，后续由测试显式给 RoamSession 传入注视点，避免相机自行下坠干扰分块判定。
            _session.CameraController.IsActive = false;

            // 注视点前移到 z=10：后厅分块真实加载；前厅仍在迟滞区内；前厅素材因远离触发区被释放。
            var moveToBoundary = _session.MoveToAsync(new Vector3(0f, 1.7f, 10f));
            yield return moveToBoundary.Routine;
            Assert.IsTrue(moveToBoundary.Result.Ok, FirstError(moveToBoundary.Result));
            CollectionAssert.AreEqual(new[] { "gallery-hall-a", "gallery-hall-b" }, _session.LoadedChunks);
            Assert.IsTrue(SceneManager.GetSceneByPath(ChunkBScenePath).IsValid() &&
                          SceneManager.GetSceneByPath(ChunkBScenePath).isLoaded,
                "real ChunkB scene should be additively loaded");
            Assert.AreEqual(0, _session.LoadedExhibits.Count);
            Assert.AreEqual(0, _session.LoadedBoards.Count);
            Assert.IsFalse(_assetService.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
            Assert.IsFalse(_assetService.IsLoaded("Roam/Boards/gallery_board_a.txt"));

            // 注视点 z=12：后厅展品/展板真实素材进入触发区并加载。
            var moveIntoB = _session.MoveToAsync(new Vector3(0f, 1.7f, 12f));
            yield return moveIntoB.Routine;
            Assert.IsTrue(moveIntoB.Result.Ok, FirstError(moveIntoB.Result));
            CollectionAssert.AreEqual(new[] { "gallery-exhibit-b" }, _session.LoadedExhibits);
            CollectionAssert.AreEqual(new[] { "gallery-board-b" }, _session.LoadedBoards);
            Assert.IsTrue(_assetService.IsLoaded("Roam/Exhibits/gallery_hall_b.png"));
            Assert.IsTrue(_assetService.IsLoaded("Roam/Boards/gallery_board_b.txt"));

            // 注视点 z=12.5：超出前厅卸载边距，真实 ChunkA 场景被卸载，仅保留 ChunkB。
            var moveBeyond = _session.MoveToAsync(new Vector3(0f, 1.7f, 12.5f));
            yield return moveBeyond.Routine;
            Assert.IsTrue(moveBeyond.Result.Ok, FirstError(moveBeyond.Result));
            CollectionAssert.AreEqual(new[] { "gallery-hall-b" }, _session.LoadedChunks);
            Assert.IsFalse(SceneManager.GetSceneByPath(ChunkAScenePath).IsValid() &&
                           SceneManager.GetSceneByPath(ChunkAScenePath).isLoaded,
                "ChunkA should be unloaded after leaving its deactivation margin");
            Assert.IsTrue(SceneManager.GetSceneByPath(ChunkBScenePath).isLoaded);

            // 切换到侧厅：先卸载 B 场景与素材，再加载 AnnexA 场景与真实素材；相机重新落到侧厅出生点。
            var switchOp = _session.SwitchAsync("roam-annex");
            yield return switchOp.Routine;
            Assert.IsTrue(switchOp.Result.Ok, FirstError(switchOp.Result));
            Assert.AreEqual("roam-annex", _session.ActiveSceneId);
            Assert.AreEqual(RoamSessionState.Ready, _session.State);
            CollectionAssert.AreEqual(new[] { "annex-hall" }, _session.LoadedChunks);
            CollectionAssert.AreEqual(new[] { "annex-exhibit-a" }, _session.LoadedExhibits);
            CollectionAssert.AreEqual(new[] { "annex-board-a" }, _session.LoadedBoards);
            Assert.IsTrue(SceneManager.GetSceneByPath(AnnexScenePath).IsValid() &&
                          SceneManager.GetSceneByPath(AnnexScenePath).isLoaded);
            Assert.IsFalse(SceneManager.GetSceneByPath(ChunkBScenePath).IsValid() &&
                           SceneManager.GetSceneByPath(ChunkBScenePath).isLoaded);
            Assert.IsFalse(_assetService.IsLoaded("Roam/Exhibits/gallery_hall_b.png"));
            Assert.IsFalse(_assetService.IsLoaded("Roam/Boards/gallery_board_b.txt"));
            Assert.IsTrue(_assetService.IsLoaded("Roam/Exhibits/annex_relic.png"));
            Assert.IsTrue(_assetService.IsLoaded("Roam/Boards/annex_board.txt"));
            Assert.IsNotNull(_session.CameraController);
            Assert.AreEqual(new Vector3(0f, 1.7f, 0f), _cameraHost.transform.position);
            Assert.AreEqual(CameraControlSuite.Fps, inputService.SuiteValue);
            _session.CameraController.IsActive = false;

            // 退出：真实场景全部卸载、素材全部释放、相机姿态/层/FOV 与输入控制方案恢复、新增组件移除。
            var exitOp = _session.ExitAsync();
            yield return exitOp.Routine;
            Assert.IsTrue(exitOp.Result.Ok, FirstError(exitOp.Result));
            Assert.AreEqual(RoamSessionState.Idle, _session.State);
            Assert.IsNull(_session.CameraController);
            Assert.AreEqual(0, _session.LoadedChunks.Count);
            Assert.AreEqual(0, _session.LoadedExhibits.Count);
            Assert.AreEqual(0, _session.LoadedBoards.Count);
            Assert.AreEqual(0, _session.LoadedAssetKeys.Count);
            Assert.IsFalse(_assetService.IsLoaded("Roam/Exhibits/annex_relic.png"));
            Assert.IsFalse(_assetService.IsLoaded("Roam/Boards/annex_board.txt"));
            Assert.IsFalse(SceneManager.GetSceneByPath(AnnexScenePath).IsValid() &&
                           SceneManager.GetSceneByPath(AnnexScenePath).isLoaded);
            CollectionAssert.DoesNotContain(_sceneService.GetSceneList(), "RoamDemo_AnnexA");
            CollectionAssert.DoesNotContain(_sceneService.GetSceneList(), "RoamDemo_ChunkA");
            CollectionAssert.DoesNotContain(_sceneService.GetSceneList(), "RoamDemo_ChunkB");
            Assert.AreEqual(_originalCameraPosition, _cameraHost.transform.position);
            Assert.Less(Quaternion.Angle(_originalCameraRotation, _cameraHost.transform.rotation), 0.01f);
            Assert.AreEqual(_originalCameraLayer, _cameraHost.layer);
            Assert.AreEqual(_originalFieldOfView, _camera.fieldOfView, 0.001f);
            Assert.AreEqual(CameraControlSuite.Focus, inputService.SuiteValue);

            // PlayMode 下 Destroy 延迟到帧末，等待两帧后确认组件已移除、CharacterController 可重新装配。
            yield return null;
            yield return null;
            Assert.IsNull(_cameraHost.GetComponent<FirstPersonController>());
            Assert.IsNull(_cameraHost.GetComponent<StarterAssetsInputs>());
            Assert.IsNull(_cameraHost.GetComponent<RoamInputFeeder>());
            Assert.IsNull(_cameraHost.GetComponent<CharacterController>());
            WriteEvidence("T_ROAM_SESSION_PM_01 realChunks=[ChunkA,ChunkB,AnnexA] realAssets=[3 PNG,3 TXT] " +
                          "switchOrder=unloadOldThenLoadNew exitRestore=true");
            _session = null;
        }

        [UnityTearDown]
        public IEnumerator Cleanup()
        {
            if (_session != null)
            {
                var guard = 0;
                while (_session.IsBusy && guard++ < 300)
                {
                    yield return null;
                }

                if (_session.State != RoamSessionState.Idle)
                {
                    var exitOp = _session.ExitAsync();
                    yield return exitOp.Routine;
                }

                _session = null;
            }

            if (_dataService != null)
            {
                _dataService.Shutdown();
            }

            if (_assetService != null)
            {
                _assetService.Shutdown();
            }

            if (_sceneService != null)
            {
                _sceneService.Shutdown();
            }

            if (_serviceHost != null)
            {
                UnityEngine.Object.Destroy(_serviceHost);
            }

            if (_cameraHost != null)
            {
                UnityEngine.Object.Destroy(_cameraHost);
            }

            _dataService = null;
            _assetService = null;
            _sceneService = null;
            _serviceHost = null;
            _cameraHost = null;
            _camera = null;
            yield return null;
        }

        // 私有方法
        private static string FirstError(FoundationResult result)
        {
            return result != null && result.Errors != null && result.Errors.Count > 0
                ? result.Errors[0].ToString()
                : "no error details";
        }

        private static void WriteEvidence(string line)
        {
            try
            {
                var projectRoot = Path.GetFullPath(Path.Combine(Application.dataPath, ".."));
                var planDirectory = Path.Combine(projectRoot, ".plan");
                Directory.CreateDirectory(planDirectory);
                File.AppendAllText(Path.Combine(planDirectory, "roam-playmode-evidence.txt"),
                    line + "\n", new UTF8Encoding(false));
            }
            catch (Exception)
            {
                // 证据日志只用于本地验证，写入失败不影响断言结果。
            }
        }

        // 私有类型
        private sealed class RoamPmCameraService : ICameraService
        {
            public Camera CameraValue;

            public Camera MainCamera
            {
                get { return CameraValue; }
            }

            public string ActiveCameraKey
            {
                get { return "Main"; }
            }

            public string ServiceName
            {
                get { return "Camera"; }
            }

            public int InitializationOrder
            {
                get { return 40; }
            }

            public FoundationServiceState LifecycleState
            {
                get { return FoundationServiceState.Ready; }
            }

            public event Action<CameraChangedEventArgs> ActiveCameraChanged
            {
                add { }
                remove { }
            }

            public void Initialize()
            {
            }

            public void Shutdown()
            {
            }

            public void RegisterCamera(string cameraKey, Camera camera)
            {
            }

            public void SetActiveCamera(string cameraKey, CameraBlend blend = default(CameraBlend))
            {
            }

            public void SetBackground(CameraBackground background)
            {
            }

            public CameraBackground GetBackground()
            {
                return default(CameraBackground);
            }
        }

        private sealed class RoamPmInputService : IInputService
        {
            public CameraControlSuite SuiteValue;

            public RoamPmInputService(CameraControlSuite initialSuite)
            {
                SuiteValue = initialSuite;
            }

            public PointerSnapshot Pointer
            {
                get { return new PointerSnapshot(Vector2.zero, false, false, false); }
            }

            public KeyboardSnapshot Keyboard
            {
                get { return new KeyboardSnapshot(null, null); }
            }

            public CameraControlSuite ActiveCameraControlSuite
            {
                get { return SuiteValue; }
            }

            public string ServiceName
            {
                get { return "Input"; }
            }

            public int InitializationOrder
            {
                get { return 50; }
            }

            public FoundationServiceState LifecycleState
            {
                get { return FoundationServiceState.Ready; }
            }

            public event Action<InteractionEvent> Interaction
            {
                add { }
                remove { }
            }

            public void Initialize()
            {
            }

            public void Shutdown()
            {
            }

            public void RegisterInteractable(IInteractable target)
            {
            }

            public void UnregisterInteractable(IInteractable target)
            {
            }

            public void SetCameraControlSuite(CameraControlSuite suite)
            {
                SuiteValue = suite;
            }

            public bool TryPickInteractable(Vector2 screenPosition, out IInteractable target)
            {
                target = null;
                return false;
            }
        }
    }
}
