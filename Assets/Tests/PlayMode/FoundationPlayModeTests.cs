using System.Collections;
using Framework.Runtime.Foundation;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace Framework.Tests.PlayMode
{
    public sealed class FoundationPlayModeTests
    {
        // 公开方法
        [UnityTest]
        public IEnumerator T_SET_01_02_03_05_06_SetupResidentAndContentSwitchRetainsServices()
        {
            yield return SceneManager.LoadSceneAsync("Assets/Scenes/0_Setup.unity", LoadSceneMode.Single);
            var root = FoundationRoot.Current;
            Assert.IsNotNull(root, "FoundationRoot should exist in 0_Setup");

            var watchdog = 0;
            while (root.State != FoundationStartupState.Running && watchdog++ < 600)
            {
                yield return null;
            }

            Assert.AreEqual(FoundationStartupState.Running, root.State);
            Assert.AreEqual(8, root.Services.Count);
            Assert.IsNotNull(root.GetService<FoundationDataService>());
            Assert.IsNotNull(root.GetService<FoundationCameraService>());
            Assert.IsNotNull(root.GetService<FoundationInputService>());
            Assert.IsNotNull(root.GetService<FoundationAssetService>());
            Assert.IsNotNull(root.GetService<FoundationAudioService>());
            Assert.IsNotNull(root.GetService<FoundationSceneService>());
            Assert.IsNotNull(root.GetService<FoundationCliService>());
            Assert.IsNotNull(root.GetService<FoundationBridgeService>());
            Assert.IsFalse(root.GetService<FoundationCliService>().IsEnabled);

            var data = root.GetService<FoundationDataService>();
            var config = data.GetWebConfigAsync();
            yield return config.Routine;
            Assert.IsTrue(config.Result.Ok);
            Assert.IsFalse(config.Result.Value.cliEnabled);
            var cachedConfig = config.Result.Value;

            var scene = root.GetService<FoundationSceneService>();
            Assert.IsTrue(SceneManager.GetSceneByPath("Assets/Scenes/1_MainContent.unity").IsValid());

            var unload = scene.UnloadAsync("1_MainContent");
            yield return unload.Routine;
            Assert.IsTrue(unload.Result.Ok);

            var reload = scene.LoadAsync("1_MainContent", SceneLoadMode.Additive);
            yield return reload.Routine;
            Assert.IsTrue(reload.Result.Ok);

            Assert.AreSame(root, FoundationRoot.Current);
            Assert.AreEqual(FoundationStartupState.Running, root.State);
            var again = data.GetWebConfigAsync();
            yield return again.Routine;
            Assert.AreSame(cachedConfig, again.Result.Value);
        }

        [UnityTest]
        public IEnumerator T_SC_02_SampleSceneAdditiveLoadAndUnload()
        {
            yield return SceneManager.LoadSceneAsync("Assets/Scenes/0_Setup.unity", LoadSceneMode.Single);
            var root = FoundationRoot.Current;
            var watchdog = 0;
            while (root.State != FoundationStartupState.Running && watchdog++ < 600)
            {
                yield return null;
            }

            var scene = root.GetService<FoundationSceneService>();
            var op = scene.LoadAsync("SampleScene", SceneLoadMode.Additive);
            yield return op.Routine;
            Assert.IsTrue(op.Result.Ok);
            Assert.IsTrue(SceneManager.GetSceneByPath("Assets/Scenes/SampleScene.scene").IsValid());

            var unload = scene.UnloadAsync("SampleScene");
            yield return unload.Routine;
            Assert.IsTrue(unload.Result.Ok);
            Assert.IsFalse(SceneManager.GetSceneByPath("Assets/Scenes/SampleScene.scene").IsValid());
        }
    }
}
