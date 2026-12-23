using System;
using System.Collections.Generic;
using Framework.Runtime.Foundation;
using Framework.Runtime.Roam;
using Framework.Runtime.Roam.InputController;
using Framework.Runtime.Roam.InputController.Common.InputSystem;
using Framework.Runtime.Roam.InputController.FirstPersonController;
using NUnit.Framework;
using UnityEngine;

namespace Framework.Tests.EditMode
{
    public sealed class RoamSessionTests
    {
        // 公开方法
        [Test]
        public void T_ROAM_SESSION_01_EnterLoadsInitialChunkAndTriggeredAssets()
        {
            using (var env = CreateGalleryEnvironment())
            {
                var session = env.CreateSession();
                var states = new List<RoamSessionState>();
                var contents = new List<RoamContentChangedEventArgs>();
                session.StateChanged += args => states.Add(args.Current);
                session.ContentChanged += args => contents.Add(args);

                var op = session.EnterAsync("roam-gallery");
                CoroutinePump.Run(op.Routine);

                Assert.IsTrue(op.Result.Ok, FirstError(op.Result));
                Assert.AreEqual(RoamSessionState.Ready, session.State);
                Assert.AreEqual("roam-gallery", session.ActiveSceneId);
                CollectionAssert.AreEqual(new[] { "gallery-hall-a" }, session.LoadedChunks);
                CollectionAssert.AreEqual(new[] { "gallery-exhibit-a" }, session.LoadedExhibits);
                CollectionAssert.AreEqual(new[] { "gallery-board-a" }, session.LoadedBoards);
                CollectionAssert.AreEqual(new[] { "Assets/Scenes/Roam/RoamDemo_ChunkA.unity" }, env.SceneLoader.Loaded);
                Assert.AreEqual(0, env.SceneLoader.Unloaded.Count);
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Boards/gallery_board_a.txt"));
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_b.png"));
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Boards/gallery_board_b.txt"));
                Assert.AreEqual(1, env.AssetProvider.LoadCounts["Roam/Exhibits/gallery_hall_a.png"]);
                Assert.AreEqual(1, env.AssetProvider.LoadCounts["Roam/Boards/gallery_board_a.txt"]);
                Assert.AreEqual(2, session.LoadedAssetKeys.Count);
                CollectionAssert.AreEqual(new[] { RoamSessionState.Loading, RoamSessionState.Ready }, states);
                Assert.IsTrue(HasContent(contents, RoamContentChangeKind.ChunkLoaded, "gallery-hall-a"));
                Assert.IsTrue(HasContent(contents, RoamContentChangeKind.AssetLoaded,
                    "Roam/Exhibits/gallery_hall_a.png"));
                Assert.IsTrue(HasContent(contents, RoamContentChangeKind.AssetLoaded,
                    "Roam/Boards/gallery_board_a.txt"));

                var sceneKeys = env.Scenes.GetSceneList();
                CollectionAssert.Contains(sceneKeys, "RoamDemo_ChunkA");
                CollectionAssert.Contains(sceneKeys, "RoamDemo_ChunkB");
            }
        }

        [Test]
        public void T_ROAM_SESSION_02_MoveLoadsNextChunkOnceAndUnloadsAfterHysteresis()
        {
            using (var env = CreateGalleryEnvironment())
            {
                var session = env.CreateSession();
                Assert.IsTrue(Pump(session.EnterAsync("roam-gallery")).Ok);

                var firstMove = Pump(session.MoveToAsync(new Vector3(0f, 1.7f, 10f)));
                Assert.IsTrue(firstMove.Ok, FirstError(firstMove));
                Assert.AreEqual(RoamSessionState.Ready, session.State);
                CollectionAssert.AreEqual(new[] { "gallery-hall-a", "gallery-hall-b" }, session.LoadedChunks);
                Assert.AreEqual(0, session.LoadedExhibits.Count);
                Assert.AreEqual(0, session.LoadedBoards.Count);
                Assert.AreEqual(0, session.LoadedAssetKeys.Count);
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Boards/gallery_board_a.txt"));
                Assert.AreEqual(1, env.AssetProvider.LoadCounts["Roam/Exhibits/gallery_hall_a.png"]);
                CollectionAssert.AreEqual(
                    new[]
                    {
                        "Assets/Scenes/Roam/RoamDemo_ChunkA.unity",
                        "Assets/Scenes/Roam/RoamDemo_ChunkB.unity"
                    },
                    env.SceneLoader.Loaded);

                // 同一位置再次更新不得重复加载同一分块或素材。
                var repeated = Pump(session.MoveToAsync(new Vector3(0f, 1.7f, 10f)));
                Assert.IsTrue(repeated.Ok, FirstError(repeated));
                CollectionAssert.AreEqual(new[] { "gallery-hall-a", "gallery-hall-b" }, session.LoadedChunks);
                Assert.AreEqual(1, CountOf(env.SceneLoader.Loaded, "Assets/Scenes/Roam/RoamDemo_ChunkA.unity"));
                Assert.AreEqual(1, CountOf(env.SceneLoader.Loaded, "Assets/Scenes/Roam/RoamDemo_ChunkB.unity"));
                Assert.AreEqual(1, env.AssetProvider.LoadCounts["Roam/Exhibits/gallery_hall_a.png"]);

                // 进入后厅触发区：后厅展品/展板加载；前厅仍在卸载迟滞区内保持已加载。
                var hallB = Pump(session.MoveToAsync(new Vector3(0f, 1.7f, 12f)));
                Assert.IsTrue(hallB.Ok, FirstError(hallB));
                CollectionAssert.AreEqual(new[] { "gallery-hall-a", "gallery-hall-b" }, session.LoadedChunks);
                CollectionAssert.AreEqual(new[] { "gallery-exhibit-b" }, session.LoadedExhibits);
                CollectionAssert.AreEqual(new[] { "gallery-board-b" }, session.LoadedBoards);
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_b.png"));
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Boards/gallery_board_b.txt"));
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));

                // 超过前厅卸载边距（maxZ 10 + deactivationMargin 2）才卸载前厅。
                var beyond = Pump(session.MoveToAsync(new Vector3(0f, 1.7f, 12.5f)));
                Assert.IsTrue(beyond.Ok, FirstError(beyond));
                CollectionAssert.AreEqual(new[] { "gallery-hall-b" }, session.LoadedChunks);
                CollectionAssert.Contains(env.SceneLoader.Unloaded,
                    "Assets/Scenes/Roam/RoamDemo_ChunkA.unity");
                Assert.AreEqual(1, CountOf(env.SceneLoader.Loaded, "Assets/Scenes/Roam/RoamDemo_ChunkA.unity"));
            }
        }

        [Test]
        public void T_ROAM_SESSION_03_AssetTriggerReleaseHysteresisAndReload()
        {
            using (var env = CreateGalleryEnvironment())
            {
                var session = env.CreateSession();
                Assert.IsTrue(Pump(session.EnterAsync("roam-gallery")).Ok);
                CollectionAssert.AreEqual(new[] { "gallery-exhibit-a" }, session.LoadedExhibits);
                CollectionAssert.AreEqual(new[] { "gallery-board-a" }, session.LoadedBoards);

                // z=5.4：展品仍在释放半径 5.2 内保持加载，展板已超过释放半径 4.2 被释放。
                var inHysteresis = Pump(session.MoveToAsync(new Vector3(0f, 1.7f, 5.4f)));
                Assert.IsTrue(inHysteresis.Ok, FirstError(inHysteresis));
                CollectionAssert.AreEqual(new[] { "gallery-hall-a" }, session.LoadedChunks);
                CollectionAssert.AreEqual(new[] { "gallery-exhibit-a" }, session.LoadedExhibits);
                Assert.AreEqual(0, session.LoadedBoards.Count);
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Boards/gallery_board_a.txt"));

                // z=7：展品超出释放半径被释放。
                var far = Pump(session.MoveToAsync(new Vector3(0f, 1.7f, 7f)));
                Assert.IsTrue(far.Ok, FirstError(far));
                Assert.AreEqual(0, session.LoadedExhibits.Count);
                Assert.AreEqual(0, session.LoadedAssetKeys.Count);
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));

                // 回到 z=5.4：已释放条目按进入触发半径 4.0 判定，4.16 不会重新加载。
                var backInHysteresis = Pump(session.MoveToAsync(new Vector3(0f, 1.7f, 5.4f)));
                Assert.IsTrue(backInHysteresis.Ok, FirstError(backInHysteresis));
                Assert.AreEqual(0, session.LoadedExhibits.Count);
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));

                // z=4.5：进入触发半径内，重新按需加载同一素材。
                var backInTrigger = Pump(session.MoveToAsync(new Vector3(0f, 1.7f, 4.5f)));
                Assert.IsTrue(backInTrigger.Ok, FirstError(backInTrigger));
                CollectionAssert.AreEqual(new[] { "gallery-exhibit-a" }, session.LoadedExhibits);
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                Assert.AreEqual(2, env.AssetProvider.LoadCounts["Roam/Exhibits/gallery_hall_a.png"]);
            }
        }

        [Test]
        public void T_ROAM_SESSION_04_SharedAssetKeyLoadsOnceAndReleasesAfterLastUser()
        {
            using (var env = new RoamTestEnvironment())
            {
                env.UseCatalog(BuildSharedAssetCatalog());
                env.RegisterTexture("Roam/Exhibits/shared.png");
                var session = env.CreateSession();

                var entered = Pump(session.EnterAsync("shared-scene"));
                Assert.IsTrue(entered.Ok, FirstError(entered));
                CollectionAssert.AreEqual(new[] { "shared-exhibit-left", "shared-exhibit-right" },
                    session.LoadedExhibits);
                Assert.AreEqual(1, session.LoadedAssetKeys.Count);
                Assert.AreEqual(1, env.AssetProvider.LoadCounts["Roam/Exhibits/shared.png"]);
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Exhibits/shared.png"));

                // 左侧仍需要共享素材，右侧离开释放半径 3.0：素材不得释放。
                var leftOnly = Pump(session.MoveToAsync(new Vector3(-4f, 1.7f, 0f)));
                Assert.IsTrue(leftOnly.Ok, FirstError(leftOnly));
                CollectionAssert.AreEqual(new[] { "shared-exhibit-left" }, session.LoadedExhibits);
                Assert.AreEqual(1, env.AssetProvider.LoadCounts["Roam/Exhibits/shared.png"]);
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Exhibits/shared.png"));

                // 左侧也离开：最后一个使用者释放后句柄归零，资产生效卸载。
                var none = Pump(session.MoveToAsync(new Vector3(-6f, 1.7f, 0f)));
                Assert.IsTrue(none.Ok, FirstError(none));
                Assert.AreEqual(0, session.LoadedExhibits.Count);
                Assert.AreEqual(0, session.LoadedAssetKeys.Count);
                Assert.AreEqual(1, env.AssetProvider.LoadCounts["Roam/Exhibits/shared.png"]);
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/shared.png"));
            }
        }

        [Test]
        public void T_ROAM_SESSION_05_SwitchUnloadsAllOldChunksAndAssetsBeforeNewScene()
        {
            using (var env = CreateGalleryEnvironment())
            {
                var session = env.CreateSession();
                Assert.IsTrue(Pump(session.EnterAsync("roam-gallery")).Ok);
                Assert.IsTrue(Pump(session.MoveToAsync(new Vector3(0f, 1.7f, 12f))).Ok);
                CollectionAssert.AreEqual(new[] { "gallery-hall-a", "gallery-hall-b" }, session.LoadedChunks);

                var switched = Pump(session.SwitchAsync("roam-annex"));
                Assert.IsTrue(switched.Ok, FirstError(switched));
                Assert.AreEqual("roam-annex", session.ActiveSceneId);
                Assert.AreEqual(RoamSessionState.Ready, session.State);
                CollectionAssert.AreEqual(new[] { "annex-hall" }, session.LoadedChunks);
                CollectionAssert.AreEqual(new[] { "annex-exhibit-a" }, session.LoadedExhibits);
                CollectionAssert.AreEqual(new[] { "annex-board-a" }, session.LoadedBoards);
                CollectionAssert.AreEquivalent(
                    new[] { "Roam/Exhibits/annex_relic.png", "Roam/Boards/annex_board.txt" },
                    new List<string>(session.LoadedAssetKeys).ToArray());

                Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_b.png"));
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Boards/gallery_board_a.txt"));
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Boards/gallery_board_b.txt"));
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Exhibits/annex_relic.png"));
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Boards/annex_board.txt"));

                var unloadA = env.SceneLoader.Operations.IndexOf(
                    "unload:Assets/Scenes/Roam/RoamDemo_ChunkA.unity");
                var unloadB = env.SceneLoader.Operations.IndexOf(
                    "unload:Assets/Scenes/Roam/RoamDemo_ChunkB.unity");
                var loadAnnex = env.SceneLoader.Operations.IndexOf(
                    "load:Assets/Scenes/Roam/RoamDemo_AnnexA.unity");
                Assert.GreaterOrEqual(unloadA, 0);
                Assert.GreaterOrEqual(unloadB, 0);
                Assert.Greater(loadAnnex, unloadA, "old chunks must unload before the new scene loads");
                Assert.Greater(loadAnnex, unloadB, "old chunks must unload before the new scene loads");

                var keys = env.Scenes.GetSceneList();
                CollectionAssert.DoesNotContain(keys, "RoamDemo_ChunkA");
                CollectionAssert.DoesNotContain(keys, "RoamDemo_ChunkB");
                CollectionAssert.Contains(keys, "RoamDemo_AnnexA");
            }
        }

        [Test]
        public void T_ROAM_SESSION_06_ConcurrentCallsRejectedAndExitIsIdempotent()
        {
            using (var env = CreateGalleryEnvironment())
            {
                var session = env.CreateSession();
                var enter = session.EnterAsync("roam-gallery");
                Assert.IsFalse(enter.IsDone);
                var concurrentEnter = session.EnterAsync("roam-annex");
                AssertBusy(concurrentEnter);
                var concurrentMove = session.MoveToAsync(Vector3.zero);
                AssertBusy(concurrentMove);
                var concurrentExit = session.ExitAsync();
                AssertBusy(concurrentExit);

                CoroutinePump.Run(enter.Routine);
                Assert.IsTrue(enter.Result.Ok, FirstError(enter.Result));
                Assert.AreEqual(RoamSessionState.Ready, session.State);

                var exit = session.ExitAsync();
                AssertBusy(session.ExitAsync());
                CoroutinePump.Run(exit.Routine);
                Assert.IsTrue(exit.Result.Ok, FirstError(exit.Result));
                Assert.AreEqual(RoamSessionState.Idle, session.State);
                Assert.IsNull(session.ActiveSceneId);
                Assert.AreEqual(0, session.LoadedChunks.Count);
                Assert.AreEqual(0, session.LoadedExhibits.Count);
                Assert.AreEqual(0, session.LoadedBoards.Count);
                Assert.AreEqual(0, session.LoadedAssetKeys.Count);
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Boards/gallery_board_a.txt"));
                CollectionAssert.DoesNotContain(env.Scenes.GetSceneList(), "RoamDemo_ChunkA");
                CollectionAssert.DoesNotContain(env.Scenes.GetSceneList(), "RoamDemo_ChunkB");

                var secondExit = session.ExitAsync();
                Assert.IsTrue(secondExit.IsDone);
                Assert.IsTrue(secondExit.Result.Ok);
                CoroutinePump.Run(secondExit.Routine);
                Assert.AreEqual(RoamSessionState.Idle, session.State);

                // 退出后可重新进入，不残留旧状态且素材能重新加载。
                var reenter = Pump(session.EnterAsync("roam-gallery"));
                Assert.IsTrue(reenter.Ok, FirstError(reenter));
                CollectionAssert.AreEqual(new[] { "gallery-hall-a" }, session.LoadedChunks);
                CollectionAssert.AreEqual(new[] { "gallery-exhibit-a" }, session.LoadedExhibits);
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                Assert.AreEqual(2, env.AssetProvider.LoadCounts["Roam/Exhibits/gallery_hall_a.png"]);
            }
        }

        [Test]
        public void T_ROAM_SESSION_07_DataValidationFailureLeavesNoPartialState()
        {
            using (var env = new RoamTestEnvironment())
            {
                var document = RoamTestEnvironment.ParseRealCatalog();
                document.scenes[1].id = document.scenes[0].id;
                env.UseCatalog(JsonUtility.ToJson(document));
                env.RegisterDemoAssetPayloads();
                var session = env.CreateSession();

                var entered = Pump(session.EnterAsync("roam-gallery"));
                Assert.IsFalse(entered.Ok);
                Assert.AreEqual(RoamErrors.DuplicateId, entered.Errors[0].Code);
                Assert.AreEqual(RoamSessionState.Error, session.State);
                Assert.IsNull(session.ActiveSceneId);
                Assert.AreEqual(0, session.LoadedChunks.Count);
                Assert.AreEqual(0, session.LoadedExhibits.Count);
                Assert.AreEqual(0, session.LoadedBoards.Count);
                Assert.AreEqual(0, session.LoadedAssetKeys.Count);
                Assert.AreEqual(0, env.SceneLoader.Loaded.Count);
                Assert.AreEqual(0, env.AssetProvider.RequestedKeys.Count);
                CollectionAssert.DoesNotContain(env.Scenes.GetSceneList(), "RoamDemo_ChunkA");
                CollectionAssert.DoesNotContain(env.Scenes.GetSceneList(), "RoamDemo_ChunkB");

                var exit = session.ExitAsync();
                Assert.IsTrue(exit.IsDone);
                Assert.IsTrue(exit.Result.Ok);
                CoroutinePump.Run(exit.Routine);
                Assert.AreEqual(RoamSessionState.Idle, session.State);
            }
        }

        [Test]
        public void T_ROAM_SESSION_08_AssetFailureRollsBackSceneChunkAssetsAndKeys()
        {
            using (var env = new RoamTestEnvironment())
            {
                env.UseRealCatalog();
                // 展品图片存在、展板文本缺失：展品先加载成功后必须随失败一起回滚。
                env.RegisterTexture("Roam/Exhibits/gallery_hall_a.png");
                var session = env.CreateSession();

                var entered = Pump(session.EnterAsync("roam-gallery"));
                Assert.IsFalse(entered.Ok);
                Assert.AreEqual(FoundationErrors.AssetNotFound, entered.Errors[0].Code);
                Assert.AreEqual(RoamSessionState.Error, session.State);
                Assert.IsNull(session.ActiveSceneId);
                Assert.AreEqual(0, session.LoadedChunks.Count);
                Assert.AreEqual(0, session.LoadedExhibits.Count);
                Assert.AreEqual(0, session.LoadedBoards.Count);
                Assert.AreEqual(0, session.LoadedAssetKeys.Count);
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                Assert.AreEqual(1, env.AssetProvider.LoadCounts["Roam/Exhibits/gallery_hall_a.png"]);
                Assert.AreEqual(1, env.AssetProvider.LoadCounts["Roam/Boards/gallery_board_a.txt"]);
                CollectionAssert.Contains(env.SceneLoader.Loaded, "Assets/Scenes/Roam/RoamDemo_ChunkA.unity");
                CollectionAssert.Contains(env.SceneLoader.Unloaded, "Assets/Scenes/Roam/RoamDemo_ChunkA.unity");
                CollectionAssert.DoesNotContain(env.Scenes.GetSceneList(), "RoamDemo_ChunkA");
                CollectionAssert.DoesNotContain(env.Scenes.GetSceneList(), "RoamDemo_ChunkB");
            }
        }

        [Test]
        public void T_ROAM_SESSION_09_SceneKeyConflictFailsAndRollsBackRegistration()
        {
            using (var env = CreateGalleryEnvironment())
            {
                Assert.IsTrue(env.Scenes.RegisterScene("RoamDemo_ChunkA", "Assets/Scenes/External.unity").Ok);
                var session = env.CreateSession();

                var entered = Pump(session.EnterAsync("roam-gallery"));
                Assert.IsFalse(entered.Ok);
                Assert.AreEqual(RoamErrors.SceneKeyConflict, entered.Errors[0].Code);
                Assert.AreEqual(RoamSessionState.Error, session.State);
                Assert.IsNull(session.ActiveSceneId);
                Assert.AreEqual(0, env.SceneLoader.Loaded.Count);
                Assert.AreEqual(0, env.AssetProvider.RequestedKeys.Count);
                CollectionAssert.Contains(env.Scenes.GetSceneList(), "RoamDemo_ChunkA");
                CollectionAssert.DoesNotContain(env.Scenes.GetSceneList(), "RoamDemo_ChunkB");
            }
        }

        [Test]
        public void T_ROAM_SESSION_10_SceneLoadFailureRollsBackNewChunkAndCanRetry()
        {
            using (var env = CreateGalleryEnvironment())
            {
                var session = env.CreateSession();
                Assert.IsTrue(Pump(session.EnterAsync("roam-gallery")).Ok);
                var chunkBPath = "Assets/Scenes/Roam/RoamDemo_ChunkB.unity";
                env.SceneLoader.FailLoadPaths.Add(chunkBPath);

                var failed = Pump(session.MoveToAsync(new Vector3(0f, 1.7f, 10f)));
                Assert.IsFalse(failed.Ok);
                Assert.AreEqual(FoundationErrors.SceneLoadFailed, failed.Errors[0].Code);
                Assert.AreEqual(RoamSessionState.Error, session.State);
                CollectionAssert.AreEqual(new[] { "gallery-hall-a" }, session.LoadedChunks);
                CollectionAssert.AreEqual(new[] { "gallery-exhibit-a" }, session.LoadedExhibits);
                CollectionAssert.AreEqual(new[] { "gallery-board-a" }, session.LoadedBoards);
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                CollectionAssert.DoesNotContain(env.SceneLoader.Loaded, chunkBPath);

                env.SceneLoader.FailLoadPaths.Remove(chunkBPath);
                var retried = Pump(session.MoveToAsync(new Vector3(0f, 1.7f, 10f)));
                Assert.IsTrue(retried.Ok, FirstError(retried));
                Assert.AreEqual(RoamSessionState.Ready, session.State);
                CollectionAssert.AreEqual(new[] { "gallery-hall-a", "gallery-hall-b" }, session.LoadedChunks);
                Assert.AreEqual(0, session.LoadedExhibits.Count);
                Assert.AreEqual(0, session.LoadedBoards.Count);
                Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                Assert.AreEqual(1, CountOf(env.SceneLoader.Loaded, chunkBPath));
            }
        }

        [Test]
        public void T_ROAM_SESSION_11_SwitchToUnknownSceneKeepsExistingSessionReady()
        {
            using (var env = CreateGalleryEnvironment())
            {
                var session = env.CreateSession();
                Assert.IsTrue(Pump(session.EnterAsync("roam-gallery")).Ok);

                var switched = Pump(session.SwitchAsync("missing-scene"));
                Assert.IsFalse(switched.Ok);
                Assert.AreEqual(RoamErrors.SceneNotFound, switched.Errors[0].Code);
                Assert.AreEqual(RoamSessionState.Ready, session.State);
                Assert.AreEqual("roam-gallery", session.ActiveSceneId);
                CollectionAssert.AreEqual(new[] { "gallery-hall-a" }, session.LoadedChunks);
                CollectionAssert.AreEqual(new[] { "gallery-exhibit-a" }, session.LoadedExhibits);
                Assert.IsTrue(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                Assert.AreEqual(0, env.SceneLoader.Unloaded.Count);
                CollectionAssert.Contains(env.Scenes.GetSceneList(), "RoamDemo_ChunkA");
            }
        }

        [Test]
        public void T_ROAM_SESSION_12_MoveWithoutEnteringOrWithInvalidArgumentsReturnsTypedErrors()
        {
            using (var env = new RoamTestEnvironment())
            {
                env.UseRealCatalog();
                env.RegisterDemoAssetPayloads();
                var session = env.CreateSession();
                var move = Pump(session.MoveToAsync(Vector3.zero));
                Assert.IsFalse(move.Ok);
                Assert.AreEqual(RoamErrors.NotEntered, move.Errors[0].Code);

                var badPosition = Pump(session.MoveToAsync(new Vector3(float.NaN, 0f, 0f)));
                Assert.IsFalse(badPosition.Ok);
                Assert.AreEqual(FoundationErrors.InvalidArgument, badPosition.Errors[0].Code);

                var badScene = Pump(session.EnterAsync(" "));
                Assert.IsFalse(badScene.Ok);
                Assert.AreEqual(FoundationErrors.InvalidArgument, badScene.Errors[0].Code);
                Assert.AreEqual(RoamSessionState.Idle, session.State);
            }
        }

        [Test]
        public void T_ROAM_SESSION_13_EnterAssemblesFirstPersonControllerAndExitRestoresCameraInputAndComponents()
        {
            var cameraHost = new GameObject("RoamFirstPersonTestCamera");
            var camera = cameraHost.AddComponent<Camera>();
            camera.fieldOfView = 55f;
            var originalPosition = new Vector3(7f, 8f, 9f);
            var originalRotation = Quaternion.Euler(10f, 20f, 30f);
            cameraHost.transform.position = originalPosition;
            cameraHost.transform.rotation = originalRotation;
            var originalLayer = cameraHost.layer;
            var fakeCamera = new RoamFakeCameraService { CameraValue = camera };
            var fakeInput = new RoamFakeInputService(CameraControlSuite.Focus);
            using (var env = CreateGalleryEnvironment())
            {
                try
                {
                    var camerasBefore = UnityEngine.Object.FindObjectsOfType<Camera>().Length;
                    var listenersBefore = UnityEngine.Object.FindObjectsOfType<AudioListener>().Length;
                    var session = env.CreateSession(fakeCamera, fakeInput, true);

                    var entered = Pump(session.EnterAsync("roam-gallery"));
                    Assert.IsTrue(entered.Ok, FirstError(entered));
                    var controller = session.CameraController;
                    Assert.IsNotNull(controller);
                    Assert.IsTrue(controller.IsActive);
                    Assert.IsTrue(controller.IsInitialized);
                    Assert.AreSame(camera, controller.MainCamera);
                    Assert.AreSame(camera.transform, controller.CameraTarget);
                    Assert.AreEqual(55f, controller.DefaultFieldOfView, 0.001f);
                    Assert.AreEqual(1.7f, controller.EyeHeight, 0.001f);
                    Assert.AreEqual(3f, controller.MoveSpeed, 0.001f);
                    Assert.AreEqual(4.5f, controller.SprintSpeed, 0.001f);
                    Assert.AreEqual(0.15f, controller.MouseSensitivity, 0.001f);
                    Assert.AreEqual(1f, controller.RotationSpeed, 0.001f);
                    Assert.AreEqual(RoamFirstPersonSettings.MaxPitch, controller.TopClampValue, 0.001f);
                    Assert.AreEqual(-RoamFirstPersonSettings.MaxPitch, controller.BottomClampValue, 0.001f);
                    Assert.AreEqual(CameraControlSuite.Fps, fakeInput.SuiteValue);
                    Assert.AreEqual(new Vector3(0f, 1.7f, 0f), cameraHost.transform.position);
                    Assert.Less(Quaternion.Angle(Quaternion.identity, cameraHost.transform.rotation), 0.01f);
                    Assert.IsNotNull(camera.GetComponent<CharacterController>());
                    Assert.IsNotNull(camera.GetComponent<StarterAssetsInputs>());
                    Assert.IsNotNull(camera.GetComponent<RoamInputFeeder>());
                    Assert.AreEqual(2, cameraHost.layer);
                    Assert.IsNotNull(controller.GetComponent<CharacterController>());
                    Assert.AreEqual(camerasBefore, UnityEngine.Object.FindObjectsOfType<Camera>().Length);
                    Assert.AreEqual(listenersBefore, UnityEngine.Object.FindObjectsOfType<AudioListener>().Length);

                    var exited = Pump(session.ExitAsync());
                    Assert.IsTrue(exited.Ok, FirstError(exited));
                    Assert.AreEqual(RoamSessionState.Idle, session.State);
                    Assert.IsNull(session.CameraController);
                    Assert.AreEqual(CameraControlSuite.Focus, fakeInput.SuiteValue);
                    Assert.AreEqual(originalPosition, cameraHost.transform.position);
                    Assert.Less(Quaternion.Angle(originalRotation, cameraHost.transform.rotation), 0.01f);
                    Assert.AreEqual(55f, camera.fieldOfView, 0.001f);
                    Assert.AreEqual(originalLayer, cameraHost.layer);
                    Assert.IsNull(camera.GetComponent<CharacterController>());
                    Assert.IsNull(camera.GetComponent<StarterAssetsInputs>());
                    Assert.IsNull(camera.GetComponent<RoamInputFeeder>());
                    Assert.IsNull(camera.GetComponent<FirstPersonController>());
                    Assert.AreEqual(0, session.LoadedChunks.Count);
                    Assert.AreEqual(0, session.LoadedAssetKeys.Count);
                    Assert.IsFalse(env.Assets.IsLoaded("Roam/Exhibits/gallery_hall_a.png"));
                }
                finally
                {
                    UnityEngine.Object.DestroyImmediate(cameraHost);
                }
            }
        }

        [Test]
        public void T_ROAM_SESSION_14_ReusesExistingCharacterControllerAndRestoresItsConfiguration()
        {
            var cameraHost = new GameObject("RoamExistingControllerCamera");
            var camera = cameraHost.AddComponent<Camera>();
            camera.fieldOfView = 53f;
            var existing = cameraHost.AddComponent<CharacterController>();
            existing.enabled = false;
            existing.height = 1.2f;
            existing.radius = 0.25f;
            existing.center = new Vector3(0.1f, 0f, 0f);
            existing.slopeLimit = 50f;
            existing.stepOffset = 0.2f;
            existing.skinWidth = 0.05f;
            existing.minMoveDistance = 0.001f;
            cameraHost.transform.position = new Vector3(3f, 4f, 5f);
            cameraHost.transform.rotation = Quaternion.Euler(1f, 2f, 3f);
            var fakeCamera = new RoamFakeCameraService { CameraValue = camera };
            var fakeInput = new RoamFakeInputService(CameraControlSuite.None);
            using (var env = CreateGalleryEnvironment())
            {
                try
                {
                    var session = env.CreateSession(fakeCamera, fakeInput, true);
                    var entered = Pump(session.EnterAsync("roam-gallery"));
                    Assert.IsTrue(entered.Ok, FirstError(entered));
                    Assert.AreSame(existing, cameraHost.GetComponent<CharacterController>());
                    Assert.AreSame(existing, session.CameraController.GetComponent<CharacterController>());
                    Assert.AreEqual(1, cameraHost.GetComponents<CharacterController>().Length);
                    Assert.IsTrue(existing.enabled);
                    Assert.AreEqual(1.7f, existing.height, 0.001f);
                    Assert.AreEqual(0.5f, existing.radius, 0.001f);
                    Assert.AreEqual(new Vector3(0f, -0.85f, 0f), existing.center);
                    Assert.AreEqual(2, cameraHost.layer);

                    var exited = Pump(session.ExitAsync());
                    Assert.IsTrue(exited.Ok, FirstError(exited));
                    Assert.AreSame(existing, cameraHost.GetComponent<CharacterController>());
                    Assert.IsFalse(existing.enabled, "previously disabled CharacterController should be restored disabled");
                    Assert.AreEqual(1.2f, existing.height, 0.001f);
                    Assert.AreEqual(0.25f, existing.radius, 0.001f);
                    Assert.AreEqual(new Vector3(0.1f, 0f, 0f), existing.center);
                    Assert.AreEqual(50f, existing.slopeLimit, 0.001f);
                    Assert.AreEqual(0.2f, existing.stepOffset, 0.001f);
                    Assert.AreEqual(0.05f, existing.skinWidth, 0.001f);
                    Assert.AreEqual(0.001f, existing.minMoveDistance, 0.001f);
                    Assert.IsTrue(existing.detectCollisions);
                    Assert.IsTrue(existing.enableOverlapRecovery);
                    Assert.AreEqual(53f, camera.fieldOfView, 0.001f);
                    Assert.IsNull(camera.GetComponent<FirstPersonController>());
                    Assert.IsNull(camera.GetComponent<StarterAssetsInputs>());
                    Assert.IsNull(camera.GetComponent<RoamInputFeeder>());
                }
                finally
                {
                    UnityEngine.Object.DestroyImmediate(cameraHost);
                }
            }
        }

        // 私有方法
        private static RoamTestEnvironment CreateGalleryEnvironment()
        {
            var env = new RoamTestEnvironment();
            env.UseRealCatalog();
            env.RegisterDemoAssetPayloads();
            return env;
        }

        private static RoamOperationResult Pump(CoroutineOperation<RoamOperationResult> op)
        {
            CoroutinePump.Run(op.Routine);
            Assert.IsNotNull(op.Result, "roam operation did not produce a result");
            return op.Result;
        }

        private static void AssertBusy(CoroutineOperation<RoamOperationResult> op)
        {
            Assert.IsTrue(op.IsDone, "busy rejection should complete synchronously");
            Assert.IsNotNull(op.Result);
            Assert.IsFalse(op.Result.Ok);
            Assert.AreEqual(RoamErrors.Busy, op.Result.Errors[0].Code);
        }

        private static bool HasContent(List<RoamContentChangedEventArgs> events, RoamContentChangeKind kind,
            string id)
        {
            for (var i = 0; i < events.Count; i++)
            {
                if (events[i].Kind == kind && events[i].Id == id)
                {
                    return true;
                }
            }

            return false;
        }

        private static int CountOf(List<string> list, string value)
        {
            var count = 0;
            for (var i = 0; i < list.Count; i++)
            {
                if (list[i] == value)
                {
                    count++;
                }
            }

            return count;
        }

        private static string FirstError(FoundationResult result)
        {
            return result != null && result.Errors != null && result.Errors.Count > 0
                ? result.Errors[0].ToString()
                : "no error details";
        }

        private static string BuildSharedAssetCatalog()
        {
            var document = new RoamScenesDocument
            {
                schemaVersion = 1,
                scenes = new[]
                {
                    new RoamSceneSpec
                    {
                        id = "shared-scene",
                        title = "共享素材测试",
                        summary = "两个展品共享同一素材键。",
                        spawn = new RoamSpawnSpec { x = 0f, y = 0f, z = 0f, yaw = 0f, pitch = 0f },
                        eyeHeight = 1.7f,
                        moveSpeed = 3f,
                        lookSensitivity = 0.15f,
                        rotationSpeed = 1f,
                        chunks = new[]
                        {
                            new RoamChunkSpec
                            {
                                id = "shared-hall",
                                sceneKey = "SharedScene",
                                scenePath = "Assets/Scenes/Roam/Shared.unity",
                                bounds = new RoamBoundsSpec { minX = -10f, minZ = -10f, maxX = 10f, maxZ = 10f },
                                activationMargin = 0.5f,
                                deactivationMargin = 2f,
                                exhibits = new[]
                                {
                                    new RoamPlacementSpec
                                    {
                                        id = "shared-exhibit-left",
                                        title = "共享展品 左",
                                        assetKey = "Roam/Exhibits/shared.png",
                                        category = "texture",
                                        position = new RoamPointSpec { x = -2f, y = 1.5f, z = 0f },
                                        triggerRadius = 2.5f,
                                        releaseRadius = 3f
                                    },
                                    new RoamPlacementSpec
                                    {
                                        id = "shared-exhibit-right",
                                        title = "共享展品 右",
                                        assetKey = "Roam/Exhibits/shared.png",
                                        category = "texture",
                                        position = new RoamPointSpec { x = 2f, y = 1.5f, z = 0f },
                                        triggerRadius = 2.5f,
                                        releaseRadius = 3f
                                    }
                                },
                                boards = new RoamPlacementSpec[0]
                            }
                        }
                    }
                }
            };
            return JsonUtility.ToJson(document);
        }
    }
}
