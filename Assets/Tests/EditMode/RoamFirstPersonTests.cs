using System.Collections.Generic;
using Framework.Runtime.Foundation;
using Framework.Runtime.Roam.InputController;
using Framework.Runtime.Roam.InputController.Common.InputSystem;
using NUnit.Framework;
using UnityEngine;

namespace Framework.Tests.EditMode
{
    public sealed class RoamFirstPersonTests
    {
        // 公开方法
        [Test]
        public void T_ROAM_FPS_EDIT_01_StarterAssetsInputsSettersAndClear()
        {
            var host = new GameObject("RoamInputsTest");
            var inputs = host.AddComponent<StarterAssetsInputs>();
            try
            {
                inputs.MoveInput(new Vector2(1f, -1f));
                inputs.LookInput(new Vector2(4f, -3f));
                inputs.JumpInput(true);
                inputs.SprintInput(true);
                inputs.ZoomInput(2.5f);
                Assert.AreEqual(new Vector2(1f, -1f), inputs.move);
                Assert.AreEqual(new Vector2(4f, -3f), inputs.look);
                Assert.IsTrue(inputs.jump);
                Assert.IsTrue(inputs.sprint);
                Assert.AreEqual(2.5f, inputs.zoomDelta);

                inputs.ClearAllInputs();
                Assert.AreEqual(Vector2.zero, inputs.move);
                Assert.AreEqual(Vector2.zero, inputs.look);
                Assert.IsFalse(inputs.jump);
                Assert.IsFalse(inputs.sprint);
                Assert.AreEqual(0f, inputs.zoomDelta);
            }
            finally
            {
                Object.DestroyImmediate(host);
            }
        }

        [Test]
        public void T_ROAM_FPS_EDIT_02_FeederMapsInputServiceSnapshotsToStarterAssetsInputs()
        {
            var host = new GameObject("RoamFeederTest");
            var inputs = host.AddComponent<StarterAssetsInputs>();
            var feeder = host.AddComponent<RoamInputFeeder>();
            var inputService = new RoamFakeInputService(CameraControlSuite.None);
            try
            {
                feeder.AutomaticUpdate = false;
                feeder.ReadDeviceWheel = false;
                inputService.PointerValue = new PointerSnapshot(new Vector2(100f, 100f), false, false, false);
                inputService.KeyboardValue = new KeyboardSnapshot(null, null);
                feeder.Initialize(inputService, inputs);

                // 首帧按住：move/jump/sprint 生效；指针从非按住变为按住时不产生 look 跳变。
                inputService.PointerValue = new PointerSnapshot(new Vector2(100f, 100f), true, false, true);
                inputService.KeyboardValue = Keyboard(
                    new[] { KeyCode.W, KeyCode.D, KeyCode.Space, KeyCode.LeftShift }, null);
                feeder.Feed();
                Assert.AreEqual(new Vector2(1f, 1f), inputs.move);
                Assert.AreEqual(Vector2.zero, inputs.look);
                Assert.IsTrue(inputs.jump);
                Assert.IsTrue(inputs.sprint);

                // 连续拖拽：像素增量转换为 look，Y 取反（向上拖拽得到负 Y，对齐参考 Look 输入的反相处理器）。
                inputService.PointerValue = new PointerSnapshot(new Vector2(112f, 104f), false, false, true);
                inputService.KeyboardValue = Keyboard(new[] { KeyCode.S, KeyCode.LeftArrow, KeyCode.RightShift }, null);
                feeder.Feed();
                Assert.AreEqual(new Vector2(-1f, -1f), inputs.move);
                Assert.AreEqual(new Vector2(12f, -4f), inputs.look);
                Assert.IsFalse(inputs.jump);
                Assert.IsTrue(inputs.sprint);

                // 指针位置不变则无视角增量；松开后 look 归零。
                feeder.Feed();
                Assert.AreEqual(Vector2.zero, inputs.look);
                inputService.PointerValue = new PointerSnapshot(new Vector2(130f, 90f), false, true, false);
                feeder.Feed();
                Assert.AreEqual(Vector2.zero, inputs.look);

                // 键盘方向键也可驱动移动；组合相反方向抵消。
                inputService.KeyboardValue = Keyboard(new[] { KeyCode.UpArrow, KeyCode.DownArrow, KeyCode.A }, null);
                feeder.Feed();
                Assert.AreEqual(new Vector2(-1f, 0f), inputs.move);

                // 键盘缩放：= 放大一格，- 缩小一格；每次按下只产生一次增量。
                inputService.KeyboardValue = Keyboard(new KeyCode[0], new[] { KeyCode.Equals });
                feeder.Feed();
                Assert.AreEqual(1f, inputs.zoomDelta);
                inputService.KeyboardValue = Keyboard(new KeyCode[0], new[] { KeyCode.Equals });
                feeder.Feed();
                Assert.AreEqual(1f, inputs.zoomDelta);
                inputService.KeyboardValue = Keyboard(new KeyCode[0], new[] { KeyCode.Minus });
                feeder.Feed();
                Assert.AreEqual(-1f, inputs.zoomDelta);

                inputs.MoveInput(new Vector2(1f, 1f));
                inputs.LookInput(new Vector2(1f, 1f));
                inputs.ZoomInput(1f);
                feeder.Shutdown();
                Assert.AreEqual(Vector2.zero, inputs.move);
                Assert.AreEqual(Vector2.zero, inputs.look);
                Assert.AreEqual(0f, inputs.zoomDelta);
            }
            finally
            {
                Object.DestroyImmediate(host);
            }
        }

        [Test]
        public void T_ROAM_FPS_EDIT_03_ZoomDeltasAndTargetFovClamp()
        {
            Assert.AreEqual(1f, RoamInputFeeder.WheelScrollToZoomDelta(120f), 0.0001f);
            Assert.AreEqual(-2f, RoamInputFeeder.WheelScrollToZoomDelta(-240f), 0.0001f);
            Assert.AreEqual(0.5f, RoamInputFeeder.WheelScrollToZoomDelta(60f), 0.0001f);
            Assert.AreEqual(0f, RoamInputFeeder.WheelScrollToZoomDelta(float.NaN));
            Assert.AreEqual(0f, RoamInputFeeder.WheelScrollToZoomDelta(float.PositiveInfinity));

            var wheelOnly = RoamInputFeeder.ResolveZoomDelta(null, 120f);
            Assert.AreEqual(1f, wheelOnly, 0.0001f);
            var plusKey = RoamInputFeeder.ResolveZoomDelta(
                Keyboard(new KeyCode[0], new[] { KeyCode.KeypadPlus }), 120f);
            Assert.AreEqual(2f, plusKey, 0.0001f);
            var minusKey = RoamInputFeeder.ResolveZoomDelta(
                Keyboard(new KeyCode[0], new[] { KeyCode.PageDown }), 0f);
            Assert.AreEqual(-1f, minusKey, 0.0001f);

            Assert.AreEqual(55f, InputControllerBase.ComputeZoomTargetFov(60f, 1f, 20f, 120f, 5f), 0.0001f);
            Assert.AreEqual(20f, InputControllerBase.ComputeZoomTargetFov(60f, 100f, 20f, 120f, 5f), 0.0001f);
            Assert.AreEqual(120f, InputControllerBase.ComputeZoomTargetFov(100f, -100f, 20f, 120f, 5f), 0.0001f);
            Assert.AreEqual(60f, InputControllerBase.ComputeZoomTargetFov(60f, 0f, 20f, 120f, 5f), 0.0001f);
        }

        [Test]
        public void T_ROAM_FPS_EDIT_04_DefaultFovCachedOnceAndRestoredOnControllerShutdown()
        {
            var cameraHost = new GameObject("RoamZoomProbeCamera");
            var camera = cameraHost.AddComponent<Camera>();
            camera.fieldOfView = 58f;
            var cameraService = new RoamFakeCameraService { CameraValue = camera };
            var controllerHost = new GameObject("RoamZoomProbeController");
            var controller = controllerHost.AddComponent<ZoomProbeController>();
            try
            {
                controller.Initialize(cameraService, new DiagnosticLogger());
                Assert.IsTrue(controller.IsInitialized);
                Assert.IsTrue(controller.IsActive);
                Assert.AreSame(camera, controller.MainCamera);
                Assert.AreEqual(58f, controller.DefaultFieldOfView, 0.001f);
                Assert.AreEqual(58f, controller.CurrentFieldOfView, 0.001f);

                camera.fieldOfView = 80f;
                controller.RefreshCameraForTest();
                Assert.AreEqual(58f, controller.DefaultFieldOfView, 0.001f,
                    "defaultFov must only be cached on the first successful camera lookup");
                Assert.AreEqual(80f, controller.CurrentFieldOfView, 0.001f);

                controller.Shutdown();
                Assert.AreEqual(58f, camera.fieldOfView, 0.001f,
                    "controller shutdown should restore the cached default FOV");
                controller.Shutdown();
                Assert.AreEqual(58f, camera.fieldOfView, 0.001f,
                    "controller shutdown must be idempotent");
            }
            finally
            {
                if (controllerHost != null)
                {
                    Object.DestroyImmediate(controllerHost);
                }

                Object.DestroyImmediate(cameraHost);
            }
        }

        // 私有方法
        private static KeyboardSnapshot Keyboard(KeyCode[] held, KeyCode[] down)
        {
            return new KeyboardSnapshot(
                new HashSet<KeyCode>(down ?? new KeyCode[0]),
                new HashSet<KeyCode>(held ?? new KeyCode[0]));
        }

        // 私有类型
        private sealed class ZoomProbeController : InputControllerBase
        {
            public override void Transport(Transform target)
            {
            }

            protected override void OnDestroy()
            {
                base.OnDestroy();
            }

            public void RefreshCameraForTest()
            {
                Camera camera;
                TryGetMainCamera(out camera);
            }
        }
    }
}
