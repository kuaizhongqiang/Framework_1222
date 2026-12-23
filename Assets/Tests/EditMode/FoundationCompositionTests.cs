using System.Collections.Generic;
using Framework.Runtime.Foundation;
using NUnit.Framework;
using UnityEngine;

namespace Framework.Tests.EditMode
{
    public sealed class FoundationCompositionTests
    {
        // 公开方法
        [Test]
        public void T_SET_04_InitOrderAndReverseShutdown()
        {
            var host = new GameObject("FoundationRootTestHost");
            var root = host.AddComponent<FoundationRoot>();
            var log = new List<string>();
            var names = new[] { "Scene", "Audio", "Asset", "Input", "Camera", "Bridge", "CLI", "Data" };
            foreach (var name in names)
            {
                var fake = host.AddComponent<FakeService>();
                fake.ServiceNameValue = name;
                fake.Callback = log.Add;
            }

            try
            {
                CoroutinePump.Run(root.StartupRoutine());
                Assert.AreEqual(FoundationStartupState.Running, root.State);
                Assert.AreEqual(8, root.Services.Count);
                var expectedInit = new[]
                {
                    "init:Data", "init:CLI", "init:Bridge", "init:Camera", "init:Input",
                    "init:Asset", "init:Audio", "init:Scene"
                };
                Assert.AreEqual(expectedInit, log.ToArray());

                log.Clear();
                var onDestroy = typeof(FoundationRoot).GetMethod(
                    "OnDestroy", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic);
                Assert.IsNotNull(onDestroy);
                onDestroy.Invoke(root, null);
                var expectedShutdown = new[]
                {
                    "shutdown:Scene", "shutdown:Audio", "shutdown:Asset", "shutdown:Input",
                    "shutdown:Camera", "shutdown:Bridge", "shutdown:CLI", "shutdown:Data"
                };
                Assert.AreEqual(expectedShutdown, log.ToArray());
            }
            finally
            {
                if (root != null)
                {
                    UnityEngine.Object.DestroyImmediate(host);
                }
            }
        }
    }
}
