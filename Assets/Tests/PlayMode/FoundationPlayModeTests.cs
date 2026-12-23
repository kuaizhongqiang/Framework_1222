using System.Collections;
using System.Collections.Generic;
using Framework.Runtime.Foundation;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.UI;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace Framework.Tests.PlayMode
{
    public sealed class FoundationPlayModeTests
    {
        // 常量
        private const string SetupScenePath = "Assets/Scenes/0_Setup.unity";
        private const string MainContentScenePath = "Assets/Scenes/1_MainContent.unity";

        // 私有参数
        private FoundationRoot _root;

        // 公开方法
        [UnityTest]
        public IEnumerator T_SET_01_02_03_05_06_07_StartupSwitchesToMainContentAndKeepsPersistentStructure()
        {
            yield return LoadSetupAndWaitForRunning();

            Assert.AreEqual(FoundationStartupState.Running, _root.State);
            Assert.AreEqual(8, _root.Services.Count);
            Assert.IsNotNull(_root.GetService<IDataService>());
            Assert.IsNotNull(_root.GetService<ICameraService>());
            Assert.IsNotNull(_root.GetService<IInputService>());
            Assert.IsNotNull(_root.GetService<IAssetService>());
            Assert.IsNotNull(_root.GetService<IAudioService>());
            Assert.IsNotNull(_root.GetService<ISceneService>());
            Assert.IsNotNull(_root.GetService<ICliService>());
            Assert.IsNotNull(_root.GetService<IBridgeService>());
            Assert.IsFalse(_root.GetService<ICliService>().IsEnabled);

            // 常驻物体：脱离启动场景根并进入 DontDestroyOnLoad 场景
            Assert.IsNull(_root.transform.parent, "FoundationServices should be a root object after DontDestroyOnLoad");
            Assert.AreEqual("DontDestroyOnLoad", _root.gameObject.scene.name);

            // 启动场景已卸载，内容场景已加载并处于活动状态
            var setupScene = SceneManager.GetSceneByPath(SetupScenePath);
            Assert.IsFalse(setupScene.IsValid() && setupScene.isLoaded, "0_Setup should be unloaded after startup");
            var contentScene = SceneManager.GetSceneByPath(MainContentScenePath);
            Assert.IsTrue(contentScene.IsValid() && contentScene.isLoaded, "1_MainContent should be loaded after startup");
            Assert.AreEqual(contentScene, SceneManager.GetActiveScene());

            // MainCamera 为常驻物体子物体，且只有一个相机与一个 AudioListener
            var cameraService = _root.GetService<ICameraService>();
            var camera = cameraService.MainCamera;
            Assert.IsNotNull(camera);
            Assert.IsTrue(camera.transform.IsChildOf(_root.transform), "MainCamera should be a child of FoundationServices");
            Assert.AreEqual(_root.transform, camera.transform.parent);
            Assert.AreEqual("MainCamera", camera.gameObject.name);
            Assert.AreEqual("MainCamera", camera.gameObject.tag);
            Assert.AreEqual(1, Object.FindObjectsOfType<Camera>().Length);
            Assert.AreEqual(1, Object.FindObjectsOfType<AudioListener>().Length);

            // EventSystem 为常驻物体子物体并带输入模块
            var eventSystem = _root.GetComponentInChildren<EventSystem>(true);
            Assert.IsNotNull(eventSystem);
            Assert.AreEqual(_root.transform, eventSystem.transform.parent);
            Assert.IsNotNull(eventSystem.GetComponent<InputSystemUIInputModule>());

            // 配置读取与缓存
            var data = _root.GetService<IDataService>();
            var config = data.GetWebConfigAsync();
            yield return config.Routine;
            Assert.IsTrue(config.Result.Ok);
            Assert.IsFalse(config.Result.Value.cliEnabled);
            var cachedConfig = config.Result.Value;

            // 切换重载内容场景后服务实例、数据缓存与常驻子物体保持
            var scene = _root.GetService<ISceneService>();
            var switchOp = scene.SwitchAsync("1_MainContent");
            yield return switchOp.Routine;
            Assert.IsTrue(switchOp.Result.Ok);
            Assert.AreSame(_root, FoundationRoot.Current);
            Assert.AreEqual(FoundationStartupState.Running, _root.State);
            Assert.IsFalse(SceneManager.GetSceneByPath(SetupScenePath).isLoaded);
            Assert.IsTrue(SceneManager.GetSceneByPath(MainContentScenePath).isLoaded);
            Assert.IsTrue(cameraService.MainCamera.transform.IsChildOf(_root.transform));
            Assert.IsNotNull(_root.GetComponentInChildren<EventSystem>(true));

            var again = _root.GetService<IDataService>().GetWebConfigAsync();
            yield return again.Routine;
            Assert.IsTrue(again.Result.Ok);
            Assert.AreSame(cachedConfig, again.Result.Value);
        }

        [UnityTest]
        public IEnumerator T_SC_02_DefaultSceneRegistryExcludesSampleSceneAndActivatesContent()
        {
            yield return LoadSetupAndWaitForRunning();
            var scene = _root.GetService<ISceneService>();
            var list = new List<string>(scene.GetSceneList());
            Assert.AreEqual(new[] { "0_Setup", "1_MainContent" }, list.ToArray());

            var sample = scene.LoadAsync("SampleScene", SceneLoadMode.Additive);
            yield return sample.Routine;
            Assert.AreEqual(FoundationErrors.SceneUnknownKey, sample.Result.Errors[0].Code);

            Assert.AreEqual(FoundationErrors.SceneUnknownKey, scene.SetActiveScene("SampleScene").Errors[0].Code);
            Assert.AreEqual(FoundationErrors.SceneLoadFailed, scene.SetActiveScene("0_Setup").Errors[0].Code);
            Assert.IsTrue(scene.SetActiveScene("1_MainContent").Ok);
            Assert.AreEqual(SceneManager.GetSceneByPath(MainContentScenePath), SceneManager.GetActiveScene());
        }

        // 私有方法
        private IEnumerator LoadSetupAndWaitForRunning()
        {
            var previous = FoundationRoot.Current;
            if (previous != null)
            {
                Object.Destroy(previous.gameObject);
                var destroyGuard = 0;
                while (FoundationRoot.Current != null && destroyGuard++ < 30)
                {
                    yield return null;
                }
            }

            yield return SceneManager.LoadSceneAsync(SetupScenePath, LoadSceneMode.Single);
            var watchdog = 0;
            while ((FoundationRoot.Current == null ||
                    (FoundationRoot.Current.State != FoundationStartupState.Running &&
                     FoundationRoot.Current.State != FoundationStartupState.Failed)) && watchdog++ < 600)
            {
                yield return null;
            }

            _root = FoundationRoot.Current;
            Assert.IsNotNull(_root, "FoundationRoot should be created by 0_Setup");
            Assert.AreEqual(FoundationStartupState.Running, _root.State);
        }
    }
}
