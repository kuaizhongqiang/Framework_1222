using System;
using System.Collections.Generic;
using Framework.Runtime.Foundation;
using NUnit.Framework;
using UnityEngine;

namespace Framework.Tests.EditMode
{
    public sealed class FoundationServicesTests
    {
        // 公开方法
        [Test]
        public void T_CAM_01_02_MainCameraUniquenessBackgroundAndEvents()
        {
            DisableAllSceneCameras();

            var camHost = new GameObject("CameraTestHost");
            var camA = camHost.AddComponent<Camera>();
            camHost.AddComponent<AudioListener>();
            var camBHost = new GameObject("CameraTestHostB");
            var camB = camBHost.AddComponent<Camera>();
            camBHost.AddComponent<AudioListener>();
            var serviceHost = new GameObject("CameraServiceHost");
            var service = serviceHost.AddComponent<FoundationCameraService>();
            service.SetDependencies(new DiagnosticLogger());
            try
            {
                service.Initialize();
                Assert.IsNotNull(service.MainCamera);
                Assert.AreEqual("Main", service.ActiveCameraKey);
                var enabledCameras = 0;
                for (var sceneIndex = 0;
                    sceneIndex < UnityEngine.SceneManagement.SceneManager.sceneCount;
                    sceneIndex++)
                {
                    var scene = UnityEngine.SceneManagement.SceneManager.GetSceneAt(sceneIndex);
                    if (!scene.isLoaded) continue;
                    foreach (var root in scene.GetRootGameObjects())
                    {
                        foreach (var camera in root.GetComponentsInChildren<Camera>(true))
                        {
                            if (camera.enabled) enabledCameras++;
                        }
                    }
                }

                Assert.AreEqual(1, enabledCameras);
                Assert.IsTrue(service.MainCamera.enabled);

                var bg = new CameraBackground(new Color(0.2f, 0.4f, 0.6f, 1f));
                service.SetBackground(bg);
                Assert.AreEqual(bg.Color, service.GetBackground().Color);

                service.RegisterCamera("Alt", camB);
                var changes = new List<CameraChangedEventArgs>();
                service.ActiveCameraChanged += changes.Add;
                service.SetActiveCamera("Alt");
                Assert.AreEqual(camB, service.MainCamera);
                Assert.AreEqual("Alt", service.ActiveCameraKey);
                Assert.AreEqual(1, changes.Count);
                Assert.AreEqual("Main", changes[0].PreviousKey);
                Assert.AreEqual("Alt", changes[0].ActiveKey);

                service.RegisterCamera("Main", camA);
                service.SetActiveCamera("Main");
                Assert.AreEqual(2, changes.Count);
            }
            finally
            {
                service.Shutdown();
                UnityEngine.Object.DestroyImmediate(serviceHost);
                UnityEngine.Object.DestroyImmediate(camHost);
                UnityEngine.Object.DestroyImmediate(camBHost);
            }
        }

        [Test]
        public void T_CAM_03_FallbackCameraChildOfRootAndReleasedOnShutdown()
        {
            // WHY: 扫描含未激活相机，仅禁用不够，必须彻底销毁场景相机才能走自建兜底路径。
            for (var sceneIndex = 0;
                sceneIndex < UnityEngine.SceneManagement.SceneManager.sceneCount;
                sceneIndex++)
            {
                var scene = UnityEngine.SceneManagement.SceneManager.GetSceneAt(sceneIndex);
                if (!scene.isLoaded) continue;
                foreach (var root in scene.GetRootGameObjects())
                {
                    foreach (var existing in root.GetComponentsInChildren<Camera>(true))
                    {
                        // WHY: URP 的 UniversalAdditionalCameraData 依赖 Camera，不能单独删组件，只能整物体销毁。
                        UnityEngine.Object.DestroyImmediate(existing.gameObject);
                    }
                }
            }

            var serviceHost = new GameObject("CameraServiceHost");
            var service = serviceHost.AddComponent<FoundationCameraService>();
            service.SetDependencies(new DiagnosticLogger());
            try
            {
                service.Initialize();
                Assert.IsNotNull(service.MainCamera);
                // WHY: 兜底相机必须是组合根子物体，否则随启动场景卸载被销毁，主相机射线拾取失效。
                Assert.IsTrue(service.MainCamera.transform.IsChildOf(serviceHost.transform));
                var fallback = service.MainCamera.gameObject;
                service.Shutdown();
                Assert.IsTrue(fallback == null);
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(serviceHost);
            }
        }

        // 工具方法
        /// <summary>停用当前全部已加载场景中的相机，隔离测试环境。</summary>
        private static void DisableAllSceneCameras()
        {
            for (var sceneIndex = 0;
                sceneIndex < UnityEngine.SceneManagement.SceneManager.sceneCount;
                sceneIndex++)
            {
                var scene = UnityEngine.SceneManagement.SceneManager.GetSceneAt(sceneIndex);
                if (!scene.isLoaded) continue;
                foreach (var root in scene.GetRootGameObjects())
                {
                    foreach (var existing in root.GetComponentsInChildren<Camera>(true))
                    {
                        existing.enabled = false;
                    }
                }
            }
        }

        [Test]
        public void T_IN_01_02_03_04_InputPollingSnapshotsAndSuites()
        {
            var poll = new FakeInputPollSource();
            var picker = new FakePicker();
            var target = new FakeInteractable("node-1");
            var target2 = new FakeInteractable("node-2");
            var host = new GameObject("InputServiceHost");
            var service = host.AddComponent<FoundationInputService>();
            service.SetDependencies(poll, picker, new DiagnosticLogger());
            try
            {
                service.Initialize();
                service.RegisterInteractable(target);
                service.RegisterInteractable(target2);
                picker.NextTarget = target;

                var events = new List<InteractionEvent>();
                service.Interaction += events.Add;
                poll.PointerValue = new PointerSnapshot(new Vector2(10, 20), true, false, true);
                poll.KeyboardValue = new KeyboardSnapshot(
                    new HashSet<KeyCode> { KeyCode.A },
                    new HashSet<KeyCode> { KeyCode.A, KeyCode.LeftShift });
                service.Poll();

                // 首次命中：同帧先进入悬停再按下。
                Assert.AreEqual(2, target.OnInteractionCount);
                Assert.AreEqual(2, events.Count);
                Assert.AreEqual(InteractionKind.PointerEnter, events[0].Kind);
                Assert.AreEqual(target, events[0].Target);
                Assert.AreEqual(InteractionKind.PointerDown, events[1].Kind);
                Assert.AreEqual(target, events[1].Target);
                Assert.AreEqual(new Vector2(10, 20), events[1].ScreenPosition);
                Assert.IsTrue(service.Pointer.DownThisFrame);
                Assert.IsTrue(service.Keyboard.WasPressed(KeyCode.A));
                Assert.IsTrue(service.Keyboard.IsHeld(KeyCode.LeftShift));

                poll.PointerValue = new PointerSnapshot(new Vector2(12, 24), false, true, false);
                service.Poll();
                Assert.AreEqual(4, target.OnInteractionCount);
                Assert.AreEqual(4, events.Count);
                Assert.AreEqual(InteractionKind.PointerUp, events[2].Kind);
                Assert.AreEqual(InteractionKind.Click, events[3].Kind);
                Assert.AreEqual(target, events[3].Target);

                picker.NextTarget = null;
                poll.PointerValue = new PointerSnapshot(Vector2.zero, false, false, false);
                events.Clear();
                service.Poll();
                // 悬停清空：向旧目标派发一次离开。
                Assert.AreEqual(1, events.Count);
                Assert.AreEqual(InteractionKind.PointerExit, events[0].Kind);
                Assert.AreEqual(target, events[0].Target);

                poll.PointerValue = new PointerSnapshot(new Vector2(1, 2), false, true, false);
                events.Clear();
                service.Poll();
                Assert.AreEqual(1, events.Count);
                Assert.IsNull(events[0].Target);

                // 重新进入悬停，为同帧切换做准备。
                picker.NextTarget = target;
                poll.PointerValue = new PointerSnapshot(new Vector2(3, 4), false, false, false);
                events.Clear();
                service.Poll();
                Assert.AreEqual(1, events.Count);
                Assert.AreEqual(InteractionKind.PointerEnter, events[0].Kind);
                Assert.AreEqual(target, events[0].Target);

                // 悬停切换：同帧先离开旧目标再进入新目标。
                picker.NextTarget = target2;
                events.Clear();
                service.Poll();
                Assert.AreEqual(2, events.Count);
                Assert.AreEqual(InteractionKind.PointerExit, events[0].Kind);
                Assert.AreEqual(target, events[0].Target);
                Assert.AreEqual(InteractionKind.PointerEnter, events[1].Kind);
                Assert.AreEqual(target2, events[1].Target);

                // 悬停目标注销时静默清空，不再派发离开事件。
                service.UnregisterInteractable(target2);
                poll.PointerValue = new PointerSnapshot(Vector2.zero, false, false, false);
                events.Clear();
                service.Poll();
                Assert.AreEqual(0, events.Count);

                service.SetCameraControlSuite(CameraControlSuite.Fps);
                Assert.AreEqual(CameraControlSuite.Fps, service.ActiveCameraControlSuite);
                service.SetCameraControlSuite(CameraControlSuite.Focus);
                Assert.AreEqual(CameraControlSuite.Focus, service.ActiveCameraControlSuite);

                service.UnregisterInteractable(target);
                picker.NextTarget = target;
                IInteractable picked;
                Assert.IsFalse(service.TryPickInteractable(Vector2.zero, out picked));
                Assert.IsNull(picked);
            }
            finally
            {
                service.Shutdown();
                UnityEngine.Object.DestroyImmediate(host);
            }
        }

        [Test]
        public void T_AS_01_02_AssetReferenceCountEventsAndCancel()
        {
            var provider = new FakeAssetProvider();
            provider.Payloads["demo.txt"] = new AssetLoadPayload(null, "payload");
            var host = new GameObject("AssetServiceHost");
            var service = host.AddComponent<FoundationAssetService>();
            service.AddProvider(provider);
            service.SetDependencies(new DiagnosticLogger());
            try
            {
                service.Initialize();
                var kinds = new List<AssetEventKind>();
                service.AssetChanged += a => kinds.Add(a.Kind);

                var request = new AssetRequest { AssetKey = "demo.txt", Category = AssetCategory.Text };
                var first = service.LoadAsync<TextAsset>(request);
                CoroutinePump.Run(first.Routine);
                Assert.IsTrue(first.Result.Ok);
                Assert.AreEqual("payload", first.Result.Asset.text);
                Assert.AreEqual(1, first.Result.Handle.ReferenceCount);

                var second = service.LoadAsync<TextAsset>(request);
                CoroutinePump.Run(second.Routine);
                Assert.AreEqual(1, provider.LoadCalls);
                Assert.AreEqual(2, first.Result.Handle.ReferenceCount);

                service.Release(first.Result.Handle);
                Assert.IsTrue(service.IsLoaded("demo.txt"));
                service.Release(second.Result.Handle);
                Assert.IsFalse(service.IsLoaded("demo.txt"));
                Assert.AreEqual(new[]
                {
                    AssetEventKind.LoadStarted, AssetEventKind.Loaded,
                    AssetEventKind.UnloadStarted, AssetEventKind.Unloaded
                }, kinds.ToArray());

                var missing = service.LoadAsync<TextAsset>(new AssetRequest
                {
                    AssetKey = "missing.txt",
                    Category = AssetCategory.Text
                });
                CoroutinePump.Run(missing.Routine);
                Assert.IsFalse(missing.Result.Ok);
                Assert.AreEqual(FoundationErrors.AssetNotFound, missing.Result.Errors[0].Code);

                var cancel = service.LoadAsync<TextAsset>(request);
                cancel.Cancel();
                CoroutinePump.Run(cancel.Routine);
                Assert.IsFalse(cancel.Result.Ok);
                Assert.AreEqual(FoundationErrors.OperationCancelled, cancel.Result.Errors[0].Code);
            }
            finally
            {
                service.Shutdown();
                UnityEngine.Object.DestroyImmediate(host);
            }
        }

        [Test]
        public void T_AU_01_02_AudioStateMachineAndBusMixing()
        {
            var backend = new FakeAudioBackend();
            var host = new GameObject("AudioServiceHost");
            var service = host.AddComponent<FoundationAudioService>();
            service.SetDependencies(backend, new DiagnosticLogger());
            try
            {
                service.Initialize();
                var events = new List<AudioPlaybackState>();
                service.TrackStateChanged += e => events.Add(e.State);

                var handle = service.Play("sfx-1", new AudioPlayRequest
                {
                    BusName = "Sfx",
                    Volume01 = 0.5f
                });
                Assert.IsNotNull(handle);
                Assert.AreEqual(AudioPlaybackState.Playing, service.GetState(handle));
                Assert.AreEqual(0.5f, backend.Volumes[GetSingleToken(backend)]);

                service.SetBusVolume("Sfx", 0.4f);
                Assert.AreEqual(0.2f, backend.Volumes[GetSingleToken(backend)]);
                Assert.AreEqual(0.4f, service.GetBusVolume("Sfx"), 0.0001f);

                service.Pause(handle);
                Assert.AreEqual(AudioPlaybackState.Paused, service.GetState(handle));
                service.Resume(handle);
                Assert.AreEqual(AudioPlaybackState.Playing, service.GetState(handle));
                service.Stop(handle);
                Assert.AreEqual(AudioPlaybackState.Stopped, service.GetState(handle));
                Assert.AreEqual(new[]
                {
                    AudioPlaybackState.Playing, AudioPlaybackState.Paused,
                    AudioPlaybackState.Playing, AudioPlaybackState.Stopped
                }, events.ToArray());
            }
            finally
            {
                service.Shutdown();
                UnityEngine.Object.DestroyImmediate(host);
            }
        }

        [Test]
        public void T_SC_01_SceneStateMachineRegistryAndBusyRejection()
        {
            var loader = new FakeSceneLoader();
            var host = new GameObject("SceneServiceHost");
            var service = host.AddComponent<FoundationSceneService>();
            service.SetDependencies(loader, new DiagnosticLogger());
            try
            {
                service.Initialize();
                var sceneList = new List<string>(service.GetSceneList());
                Assert.AreEqual(2, sceneList.Count);
                Assert.IsFalse(sceneList.Contains("SampleScene"));
                Assert.IsTrue(sceneList.Contains("0_Setup"));
                Assert.IsTrue(sceneList.Contains("1_MainContent"));
                Assert.AreEqual(FoundationErrors.SceneUnknownKey,
                    service.LoadAsync("SampleScene", SceneLoadMode.Additive).Result.Errors[0].Code);

                var states = new List<SceneState>();
                service.StateChanged += e => states.Add(e.Current);

                Assert.IsTrue(service.RegisterScene("custom", "Assets/Scenes/Custom.unity").Ok);
                Assert.AreEqual(FoundationErrors.SceneDuplicateKey,
                    service.RegisterScene("custom", "Assets/Scenes/Custom.unity").Errors[0].Code);
                Assert.AreEqual(FoundationErrors.SceneUnknownKey,
                    service.LoadAsync("unknown", SceneLoadMode.Additive).Result.Errors[0].Code);
                Assert.IsTrue(service.UnregisterScene("custom").Ok);
                Assert.AreEqual(FoundationErrors.SceneUnknownKey,
                    service.UnregisterScene("custom").Errors[0].Code);

                Assert.AreEqual(FoundationErrors.SceneUnknownKey,
                    service.SetActiveScene("unknown").Errors[0].Code);
                Assert.IsTrue(service.RegisterScene("missing", "Assets/Scenes/Missing.unity").Ok);
                Assert.AreEqual(FoundationErrors.SceneLoadFailed,
                    service.SetActiveScene("missing").Errors[0].Code);
                Assert.IsTrue(service.UnregisterScene("missing").Ok);

                var op = service.LoadAsync("1_MainContent", SceneLoadMode.Additive);
                CoroutinePump.Run(op.Routine);
                Assert.IsTrue(op.Result.Ok);
                Assert.AreEqual(SceneState.Loaded, service.State);
                Assert.AreEqual(1, loader.Loaded.Count);
                Assert.IsTrue(states.Contains(SceneState.Loading));
                Assert.IsTrue(states.Contains(SceneState.Loaded));

                var unload = service.UnloadAsync("1_MainContent");
                CoroutinePump.Run(unload.Routine);
                Assert.IsTrue(unload.Result.Ok);
                Assert.AreEqual(1, loader.Unloaded.Count);
                Assert.AreEqual(SceneState.Idle, service.State);

                service.Shutdown();
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(host);
            }
        }

        [Test]
        public void T_CLI_01_02_03_DefaultDisabledConfigAndFakeTransport()
        {
            var transport = new FakeCliTransport();
            var logger = new DiagnosticLogger();
            var host = new GameObject("CliServiceHost");
            var service = host.AddComponent<FoundationCliService>();
            service.SetDependencies(transport, logger);
            try
            {
                service.Initialize();
                Assert.IsFalse(service.IsEnabled);
                Assert.AreEqual(CliConnectionState.Disabled, service.State);
                var disabled = service.SendEventAsync("demo", "{}");
                CoroutinePump.Run(disabled.Routine);
                Assert.AreEqual(FoundationErrors.CliNotEnabled, disabled.Result.Errors[0].Code);

                service.ApplyConfig(new DataResult<WebConfig>(
                    new FoundationError(FoundationErrors.DataNotFound, "missing")));
                Assert.IsFalse(service.IsEnabled);
                Assert.AreEqual(CliConnectionState.Disabled, service.State);
                Assert.IsTrue(logger.Entries.Count > 0);

                var states = new List<CliConnectionState>();
                service.StateChanged += e => states.Add(e.Current);
                service.ApplyConfig(new DataResult<WebConfig>(new WebConfig { cliEnabled = true }));
                CoroutinePump.Run(service.ConnectRoutine());
                Assert.IsTrue(service.IsEnabled);
                Assert.AreEqual(CliConnectionState.Connected, service.State);
                Assert.IsTrue(states.Contains(CliConnectionState.Connecting));
                Assert.IsTrue(states.Contains(CliConnectionState.Connected));

                var commandDone = 0;
                service.RegisterCommandHandler("ping", (request, complete) =>
                {
                    commandDone++;
                    return CommandRoutine();

                    // 工具方法
                    System.Collections.IEnumerator CommandRoutine()
                    {
                        yield break;
                    }
                });
                var eventsReceived = 0;
                service.RegisterEventHandler("notice", e => eventsReceived++);

                var send = service.SendEventAsync("notice", "{\"a\":1}");
                CoroutinePump.Run(send.Routine);
                Assert.IsTrue(send.Result.Ok);
                Assert.AreEqual(1, transport.SentEvents.Count);
            }
            finally
            {
                service.Shutdown();
                UnityEngine.Object.DestroyImmediate(host);
            }
        }

        [Test]
        public void T_BR_01_02_BridgeHandlersDispatchAndOutbound()
        {
            var transport = new MemoryBridgeTransport();
            var logger = new DiagnosticLogger();
            var host = new GameObject("BridgeServiceHost");
            var service = host.AddComponent<FoundationBridgeService>();
            service.SetDependencies(transport, logger);
            try
            {
                service.Initialize();
                Assert.AreEqual(FrameworkBridgeProtocol.UnityObjectName, host.name);
                var received = new List<BridgeMessage>();
                service.MessageReceivedFromJs += received.Add;
                service.RegisterHandler("ping", m => new BridgeResponse("ping", "pong", m.RequestId));

                var outbound = service.SendToJsAsync("hello", "{\"k\":1}");
                CoroutinePump.Run(outbound.Routine);
                Assert.AreEqual(1, transport.Outbound.Count);
                Assert.IsTrue(transport.Outbound[0].Contains("\"hello\""));

                service.OnBridgeMessage("{\"Type\":\"ping\",\"PayloadJson\":\"{}\",\"RequestId\":\"r-1\"}");
                Assert.AreEqual(1, received.Count);
                Assert.AreEqual("ping", received[0].Type);
                Assert.AreEqual(2, transport.Outbound.Count);

                var before = logger.Entries.Count;
                service.OnBridgeMessage("{\"Type\":\"unknown\",\"PayloadJson\":\"{}\",\"RequestId\":\"r-2\"}");
                Assert.AreEqual(before + 1, logger.Entries.Count);

                service.UnregisterHandler("ping");
                service.UnregisterHandler("ping");
                Assert.IsTrue(outbound.Result.Ok);
            }
            finally
            {
                service.Shutdown();
                UnityEngine.Object.DestroyImmediate(host);
            }
        }

        // 工具方法
        private static object GetSingleToken(FakeAudioBackend backend)
        {
            foreach (var token in backend.Volumes.Keys)
            {
                return token;
            }

            return null;
        }
    }
}
