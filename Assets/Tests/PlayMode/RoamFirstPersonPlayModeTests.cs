using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using Framework.Runtime.Foundation;
using Framework.Runtime.Roam.InputController;
using Framework.Runtime.Roam.InputController.Common.InputSystem;
using Framework.Runtime.Roam.InputController.FirstPersonController;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.TestTools;

namespace Framework.Tests.PlayMode
{
    public sealed class RoamFirstPersonPlayModeTests
    {
        // 常量
        private const float WallFrontZ = 2.75f;
        private const int PlayerLayer = 2;

        // 公开方法
        [UnityTest]
        public IEnumerator T_ROAM_FPS_PM_01_ForwardMovementStopsAtWallAndStaysAboveGround()
        {
            var ground = CreateBox("RoamFpsGround", new Vector3(0f, -0.5f, 5f), new Vector3(30f, 1f, 30f));
            var wall = CreateBox("RoamFpsWall", new Vector3(0f, 1.5f, 3f), new Vector3(6f, 3f, 0.5f));
            var cameraHost = new GameObject("RoamFpsWallCamera");
            StarterAssetsInputs inputs;
            RoamPlayInputService inputService;
            var controller = PrepareController(cameraHost, out inputs, out inputService);
            try
            {
                // 先落地稳定，再持续按住前进（W）推向正前方 z=2.75 的墙面。
                for (var i = 0; i < 20; i++)
                {
                    controller.Step(0.02f);
                }

                Assert.IsTrue(controller.Grounded, "sphere ground check should settle on the floor");
                var settled = cameraHost.transform.position;
                Assert.Greater(settled.y, 1.5f, "camera must not fall through the ground");

                inputs.MoveInput(new Vector2(0f, 1f));
                for (var i = 0; i < 150; i++)
                {
                    controller.Step(0.03f);
                }

                var final = cameraHost.transform.position;
                Assert.Greater(final.z, 1.2f, "camera should move forward before reaching the wall");
                Assert.Less(final.z, WallFrontZ, "camera root must not pass the wall front face");
                Assert.Less(final.z, 2.5f, "0.5m capsule radius should keep the camera center in front of the wall");
                Assert.Greater(final.y, 1.5f, "camera must stay above the ground while colliding");
                Assert.IsTrue(controller.Grounded);
                WriteEvidence("T_ROAM_FPS_PM_01 settledY=" + settled.y.ToString("F3") +
                              " final=(" + final.x.ToString("F3") + "," + final.y.ToString("F3") + "," +
                              final.z.ToString("F3") + ") wallFrontZ=" + WallFrontZ.ToString("F2") +
                              " yaw=" + controller.PlayerYaw.ToString("F2"));
                yield return null;
            }
            finally
            {
                DestroyObject(cameraHost);
                DestroyObject(wall);
                DestroyObject(ground);
            }
        }

        [UnityTest]
        public IEnumerator T_ROAM_FPS_PM_02_JumpRisesThroughAirAndLandsWithGroundedCheck()
        {
            var ground = CreateBox("RoamFpsJumpGround", new Vector3(0f, -0.5f, 0f), new Vector3(30f, 1f, 30f));
            var cameraHost = new GameObject("RoamFpsJumpCamera");
            StarterAssetsInputs inputs;
            RoamPlayInputService inputService;
            var controller = PrepareController(cameraHost, out inputs, out inputService);
            controller.JumpTimeout = 0f;
            try
            {
                for (var i = 0; i < 20; i++)
                {
                    controller.Step(0.02f);
                }

                Assert.IsTrue(controller.Grounded);
                var startY = cameraHost.transform.position.y;
                inputs.JumpInput(true);
                controller.Step(0.02f);
                inputs.JumpInput(false);
                Assert.Greater(controller.VerticalVelocity, 0f, "jump should produce upward velocity");
                Assert.Greater(cameraHost.transform.position.y, startY, "jump should leave the floor");

                var maxY = cameraHost.transform.position.y;
                var sawAirborne = false;
                for (var i = 0; i < 120; i++)
                {
                    controller.Step(0.02f);
                    maxY = Mathf.Max(maxY, cameraHost.transform.position.y);
                    if (!controller.Grounded)
                    {
                        sawAirborne = true;
                    }
                }

                Assert.IsTrue(sawAirborne, "sphere ground check should report airborne during the jump");
                Assert.Greater(maxY, startY + 0.5f, "jump apex should be measurably above the start height");
                Assert.IsTrue(controller.Grounded, "player should land back on the ground");
                Assert.That(cameraHost.transform.position.y, Is.EqualTo(startY).Within(0.15f),
                    "landing height should return near the original eye height");
                Assert.LessOrEqual(controller.VerticalVelocity, 0f);
                WriteEvidence("T_ROAM_FPS_PM_02 startY=" + startY.ToString("F3") + " maxY=" + maxY.ToString("F3") +
                              " landedY=" + cameraHost.transform.position.y.ToString("F3") +
                              " sawAirborne=" + sawAirborne + " grounded=" + controller.Grounded);
                yield return null;
            }
            finally
            {
                DestroyObject(cameraHost);
                DestroyObject(ground);
            }
        }

        [UnityTest]
        public IEnumerator T_ROAM_FPS_PM_03_GravityFallsToGroundWithoutTunnelingAndTerminalVelocityCaps()
        {
            var ground = CreateBox("RoamFpsGravityGround", new Vector3(0f, -0.5f, 0f), new Vector3(30f, 1f, 30f));
            var cameraHost = new GameObject("RoamFpsGravityCamera");
            StarterAssetsInputs inputs;
            RoamPlayInputService inputService;
            var controller = PrepareController(cameraHost, out inputs, out inputService);
            try
            {
                // 从 6 米视点高度自由落体，CharacterController 不得穿地。
                Assert.IsTrue(controller.Teleport(new Vector3(0f, 6f, 0f), Quaternion.identity));
                Assert.IsFalse(controller.Grounded, "high above the floor should not be grounded");
                var sawAirborne = false;
                var minY = cameraHost.transform.position.y;
                for (var i = 0; i < 240; i++)
                {
                    controller.Step(0.03f);
                    minY = Mathf.Min(minY, cameraHost.transform.position.y);
                    if (!controller.Grounded)
                    {
                        sawAirborne = true;
                    }

                    if (controller.Grounded && i > 10)
                    {
                        break;
                    }
                }

                Assert.IsTrue(sawAirborne);
                Assert.IsTrue(controller.Grounded, "free fall should land on the floor");
                Assert.GreaterOrEqual(minY, 1.69f, "camera capsule bottom must not tunnel through the ground");
                Assert.Less(cameraHost.transform.position.y, 1.85f);

                // 从很高位置持续下落，终端速度应封顶在 -53 m/s，而不是无限累加。
                Assert.IsTrue(controller.Teleport(new Vector3(0f, 500f, 0f), Quaternion.identity));
                for (var i = 0; i < 100; i++)
                {
                    controller.Step(0.05f);
                }

                Assert.LessOrEqual(controller.VerticalVelocity, -52.9f);
                Assert.GreaterOrEqual(controller.VerticalVelocity, -53.01f);
                Assert.IsFalse(controller.Grounded);
                WriteEvidence("T_ROAM_FPS_PM_03 landedY=" + cameraHost.transform.position.y.ToString("F3") +
                              " minY=" + minY.ToString("F3") + " terminalVelocity=" +
                              controller.VerticalVelocity.ToString("F3"));
                yield return null;
            }
            finally
            {
                DestroyObject(cameraHost);
                DestroyObject(ground);
            }
        }

        [UnityTest]
        public IEnumerator T_ROAM_FPS_PM_04_PitchClampLookDirectionAndYaw()
        {
            var ground = CreateBox("RoamFpsPitchGround", new Vector3(0f, -0.5f, 0f), new Vector3(30f, 1f, 30f));
            var cameraHost = new GameObject("RoamFpsPitchCamera");
            StarterAssetsInputs inputs;
            RoamPlayInputService inputService;
            var controller = PrepareController(cameraHost, out inputs, out inputService);
            try
            {
                // feeder 已对鼠标 Y 反相：向上拖拽对应 look.y 为负，控制器累加后应抬头。
                inputs.LookInput(new Vector2(0f, -100000f));
                controller.Step(0.016f);
                Assert.AreEqual(controller.BottomClampValue, controller.CameraTargetPitch, 0.001f);
                Assert.Less(controller.CameraTargetPitch, 0f);
                Assert.Greater(cameraHost.transform.forward.y, 0.9f, "negative pitch should look upward");
                Assert.Greater(cameraHost.transform.up.y, 0f, "camera must not flip upside down when looking up");

                inputs.LookInput(new Vector2(0f, 100000f));
                controller.Step(0.016f);
                Assert.AreEqual(controller.TopClampValue, controller.CameraTargetPitch, 0.001f);
                Assert.Greater(controller.CameraTargetPitch, 0f);
                Assert.Less(cameraHost.transform.forward.y, -0.9f, "positive pitch should look downward");
                Assert.Greater(cameraHost.transform.up.y, 0f, "camera must not flip upside down when looking down");

                inputs.LookInput(Vector2.zero);
                Assert.IsTrue(controller.Teleport(cameraHost.transform.position, Quaternion.identity));
                inputs.LookInput(new Vector2(100f, 0f));
                controller.Step(0.016f);
                Assert.AreEqual(15f, controller.PlayerYaw, 0.001f,
                    "horizontal look delta 100 px * 0.15 deg/px should increase yaw by 15 degrees");
                Assert.Greater(cameraHost.transform.forward.x, 0.2f, "positive yaw should turn right toward +X");
                inputs.LookInput(Vector2.zero);

                WriteEvidence("T_ROAM_FPS_PM_04 pitchClamp=[" + controller.BottomClampValue.ToString("F1") + "," +
                              controller.TopClampValue.ToString("F1") + "] yawAfter100px=" +
                              controller.PlayerYaw.ToString("F2"));
                yield return null;
            }
            finally
            {
                DestroyObject(cameraHost);
                DestroyObject(ground);
            }
        }

        [UnityTest]
        public IEnumerator T_ROAM_FPS_PM_05_TransportTeleportAndObstacleRejection()
        {
            var ground = CreateBox("RoamFpsTeleportGround", new Vector3(0f, -0.5f, 5f), new Vector3(30f, 1f, 30f));
            var target = new GameObject("RoamFpsTeleportTarget");
            var obstacle = CreateBox("RoamFpsTeleportObstacle", new Vector3(8f, 1.7f, 8f), new Vector3(2f, 2f, 2f));
            var cameraHost = new GameObject("RoamFpsTeleportCamera");
            StarterAssetsInputs inputs;
            RoamPlayInputService inputService;
            var controller = PrepareController(cameraHost, out inputs, out inputService);
            var cc = cameraHost.GetComponent<CharacterController>();
            try
            {
                target.transform.SetPositionAndRotation(new Vector3(5f, 1.7f, 5f), Quaternion.Euler(-20f, 180f, 0f));
                controller.Transport(target.transform);
                Assert.AreEqual(new Vector3(5f, 1.7f, 5f), cameraHost.transform.position);
                Assert.AreEqual(-20f, controller.CameraTargetPitch, 0.001f);
                Assert.AreEqual(-180f, controller.PlayerYaw, 0.001f);
                Assert.Less(cameraHost.transform.forward.z, -0.9f, "yaw 180 should face -Z");
                Assert.Greater(cameraHost.transform.forward.y, 0.2f, "negative pitch should look up after teleport");
                Assert.AreEqual(0f, controller.VerticalVelocity, 0.001f);
                Assert.IsTrue(controller.Grounded);
                Assert.IsTrue(cc.enabled, "Teleport must re-enable CharacterController");

                // 目标点位于障碍物内部，带障碍层检测的 Teleport 必须拒绝且不改变位姿。
                var positionBefore = cameraHost.transform.position;
                var blocked = controller.Teleport(new Vector3(8f, 1.7f, 8f), Quaternion.identity, 1 << 0, 0.5f);
                Assert.IsFalse(blocked);
                Assert.AreEqual(positionBefore, cameraHost.transform.position);
                Assert.IsTrue(cc.enabled);

                // 无障碍调用成功，并同步俯仰/偏航。
                Assert.IsTrue(controller.Teleport(new Vector3(2f, 1.7f, 2f), Quaternion.Euler(10f, 90f, 0f)));
                Assert.AreEqual(new Vector3(2f, 1.7f, 2f), cameraHost.transform.position);
                Assert.AreEqual(10f, controller.CameraTargetPitch, 0.001f);
                Assert.AreEqual(90f, controller.PlayerYaw, 0.001f);
                Assert.Greater(cameraHost.transform.forward.x, 0.9f, "yaw 90 should face +X");
                Assert.IsTrue(cc.enabled);
                WriteEvidence("T_ROAM_FPS_PM_05 transportPos=(5,1.7,5) obstacleRejected=True teleportPos=(2,1.7,2) yaw=90");
                yield return null;
            }
            finally
            {
                DestroyObject(cameraHost);
                DestroyObject(obstacle);
                DestroyObject(target);
                DestroyObject(ground);
            }
        }

        [UnityTest]
        public IEnumerator T_ROAM_FPS_PM_06_ZoomCoroutineClampsFovAndRestoresWhenMoving()
        {
            var cameraHost = new GameObject("RoamFpsZoomCamera");
            StarterAssetsInputs inputs;
            RoamPlayInputService inputService;
            var controller = PrepareController(cameraHost, out inputs, out inputService);
            var camera = cameraHost.GetComponent<Camera>();
            try
            {
                Assert.AreEqual(60f, controller.DefaultFieldOfView, 0.001f);

                // 大幅向前滚轮：目标钳制到 zoomMin=20，并在约 0.15 秒内插值到位。
                inputs.ZoomInput(100f);
                controller.Step(0.02f);
                inputs.ZoomInput(0f);
                yield return WaitForFov(camera, 20f, 300);
                Assert.AreEqual(20f, camera.fieldOfView, 0.05f, "zoom-in must clamp at zoomMin");

                // 大幅向后滚轮：目标钳制到 zoomMax=120。
                inputs.ZoomInput(-100f);
                controller.Step(0.02f);
                inputs.ZoomInput(0f);
                yield return WaitForFov(camera, 120f, 300);
                Assert.AreEqual(120f, camera.fieldOfView, 0.05f, "zoom-out must clamp at zoomMax");

                // 产生移动输入：ZoomHandle 触发恢复默认 FOV；即使同时给滚轮也不得继续缩放。
                inputs.MoveInput(new Vector2(0f, 1f));
                inputs.ZoomInput(100f);
                controller.Step(0.02f);
                inputs.ZoomInput(0f);
                yield return WaitForFov(camera, 60f, 300);
                Assert.AreEqual(60f, camera.fieldOfView, 0.1f, "moving should restore default FOV");

                for (var i = 0; i < 15; i++)
                {
                    yield return null;
                }

                Assert.AreEqual(60f, camera.fieldOfView, 0.1f, "zoom input during movement must be ignored");
                inputs.MoveInput(Vector2.zero);
                WriteEvidence("T_ROAM_FPS_PM_06 zoomMin=20 zoomMax=120 restoredDefault=" +
                              camera.fieldOfView.ToString("F2"));
            }
            finally
            {
                DestroyObject(cameraHost);
            }
        }

        // 私有方法
        private static FirstPersonController PrepareController(GameObject cameraHost, out StarterAssetsInputs inputs,
            out RoamPlayInputService inputService)
        {
            var camera = cameraHost.AddComponent<Camera>();
            camera.fieldOfView = 60f;
            cameraHost.layer = PlayerLayer;

            var cc = cameraHost.AddComponent<CharacterController>();
            cc.enabled = true;
            cc.height = 1.7f;
            cc.radius = 0.5f;
            cc.center = new Vector3(0f, -0.85f, 0f);
            cc.slopeLimit = 45f;
            cc.stepOffset = 0.3f;
            cc.skinWidth = 0.08f;
            cc.minMoveDistance = 0f;
            cc.detectCollisions = true;
            cc.enableOverlapRecovery = true;

            inputs = cameraHost.AddComponent<StarterAssetsInputs>();
            var controller = cameraHost.AddComponent<FirstPersonController>();
            controller.EyeHeight = 1.7f;
            controller.MoveSpeed = 3f;
            controller.SprintSpeed = 4.5f;
            controller.RotationSpeed = 1f;
            controller.SpeedChangeRate = 10f;
            controller.JumpHeight = 1.2f;
            controller.Gravity = -15f;
            controller.JumpTimeout = 0f;
            controller.FallTimeout = 0.15f;
            controller.GroundedOffset = -0.14f;
            controller.GroundedRadius = 0.5f;
            controller.GroundLayers = ~(1 << PlayerLayer);
            controller.ResetVerticalVelocityOnTeleport = true;
            controller.ImmediateGroundedCheck = true;
            controller.ConfigureView(0.15f, RoamFirstPersonSettings.MaxPitch, -RoamFirstPersonSettings.MaxPitch);

            inputService = new RoamPlayInputService(CameraControlSuite.None);
            var cameraService = new RoamPlayCameraService { CameraValue = camera };
            controller.Initialize(cameraService, null);
            controller.IsActive = false;

            var spawnTarget = new GameObject("RoamFpsSpawnTarget");
            spawnTarget.transform.SetPositionAndRotation(new Vector3(0f, 1.7f, 0f), Quaternion.identity);
            controller.Transport(spawnTarget.transform);
            UnityEngine.Object.DestroyImmediate(spawnTarget);
            Physics.SyncTransforms();
            return controller;
        }

        private static GameObject CreateBox(string name, Vector3 position, Vector3 size)
        {
            var box = GameObject.CreatePrimitive(PrimitiveType.Cube);
            box.name = name;
            box.transform.position = position;
            box.transform.localScale = size;
            return box;
        }

        private static void DestroyObject(UnityEngine.Object target)
        {
            if (target != null)
            {
                UnityEngine.Object.Destroy(target);
            }
        }

        private static IEnumerator WaitForFov(Camera camera, float expected, int maxFrames)
        {
            for (var i = 0; i < maxFrames; i++)
            {
                if (Mathf.Abs(camera.fieldOfView - expected) <= 0.02f)
                {
                    yield break;
                }

                yield return null;
            }
        }

        private static void WriteEvidence(string line)
        {
            try
            {
                var projectRoot = Path.GetFullPath(Path.Combine(Application.dataPath, ".."));
                var planDirectory = Path.Combine(projectRoot, ".plan");
                Directory.CreateDirectory(planDirectory);
                var path = Path.Combine(planDirectory, "roam-playmode-evidence.txt");
                File.AppendAllText(path, line + "\n", new UTF8Encoding(false));
            }
            catch (Exception)
            {
                // 证据日志只用于本地验证，写入失败不影响物理断言结果。
            }
        }

        // 私有类型
        private sealed class RoamPlayCameraService : ICameraService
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

        private sealed class RoamPlayInputService : IInputService
        {
            public readonly List<CameraControlSuite> SuiteHistory = new List<CameraControlSuite>();
            public CameraControlSuite SuiteValue;

            public RoamPlayInputService(CameraControlSuite initialSuite)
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
                SuiteHistory.Add(suite);
            }

            public bool TryPickInteractable(Vector2 screenPosition, out IInteractable target)
            {
                target = null;
                return false;
            }
        }
    }
}
