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
            var order = new[] { 80, 70, 60, 50, 40, 30, 20, 10 };
            for (var i = 0; i < names.Length; i++)
            {
                var fake = host.AddComponent<FakeService>();
                fake.ServiceNameValue = names[i];
                fake.InitializationOrderValue = order[i];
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

        [Test]
        public void T_SET_07_StaticServiceLocatorResolvesByInterfaceAndConcreteType()
        {
            var host = new GameObject("FoundationLocatorTestHost");
            var root = host.AddComponent<FoundationRoot>();
            var data = host.AddComponent<FoundationDataService>();
            data.SetDependencies(new FakeTextSource(), new FakeUserDataStore(), new DiagnosticLogger());
            try
            {
                CoroutinePump.Run(root.StartupRoutine());
                Assert.AreSame(data, FoundationServices.Get<IDataService>());
                Assert.AreSame(data, FoundationServices.Get<FoundationDataService>());
                Assert.AreSame(data, root.GetService<IDataService>());
                IDataService resolved;
                Assert.IsTrue(FoundationServices.TryGet<IDataService>(out resolved));
                Assert.AreSame(data, resolved);
                Assert.AreSame(data, FoundationServices.Require<IDataService>());
                Assert.IsTrue(FoundationServices.IsReady<IDataService>());
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(host);
            }

            Assert.IsNull(FoundationServices.Get<IDataService>());
            Assert.IsNull(FoundationServices.Get<FoundationDataService>());
        }

        [Test]
        public void T_SET_08_BaseServiceLifecycleIsIdempotentAndSelfRegistering()
        {
            var host = new GameObject("FoundationBaseServiceTestHost");
            var service = host.AddComponent<FakeBaseService>();
            var awake = typeof(FakeBaseService).GetMethod(
                "Awake", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic);
            try
            {
                Assert.IsNotNull(awake);
                awake.Invoke(service, null);
                Assert.AreEqual(FoundationServiceState.Created, service.LifecycleState);
                Assert.AreSame(service, FoundationServices.Get<IFoundationService>());

                service.Initialize();
                service.Initialize();
                Assert.AreEqual(FoundationServiceState.Ready, service.LifecycleState);
                Assert.AreEqual(1, service.BindCount);
                Assert.AreEqual(1, service.InitializeCount);

                service.Shutdown();
                service.Shutdown();
                Assert.AreEqual(FoundationServiceState.Disposed, service.LifecycleState);
                Assert.AreEqual(1, service.ShutdownCount);
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(host);
            }

            Assert.AreEqual(1, service.ShutdownCount);
            Assert.IsNull(FoundationServices.Get<IFoundationService>());
        }

        [Test]
        public void T_SET_09_BaseServiceFailureTransitionsToFailedState()
        {
            var host = new GameObject("FoundationBaseFailureTestHost");
            var service = host.AddComponent<FakeBaseService>();
            service.FailOnInitialize = true;
            try
            {
                UnityEngine.TestTools.LogAssert.Expect(UnityEngine.LogType.Error,
                    "[Foundation] initialize failed: fake initialize failure");
                Assert.Throws<System.InvalidOperationException>(() => service.Initialize());
                Assert.AreEqual(FoundationServiceState.Failed, service.LifecycleState);
                Assert.Throws<System.InvalidOperationException>(() => service.Initialize());
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(host);
            }
        }

        [Test]
        public void T_SET_10_RootStartupFailureIsIsolatedAndReported()
        {
            var host = new GameObject("FoundationStartupFailureTestHost");
            var root = host.AddComponent<FoundationRoot>();
            var broken = host.AddComponent<FakeService>();
            broken.ServiceNameValue = "Broken";
            broken.InitializationOrderValue = 10;
            broken.Callback = delegate(string entry)
            {
                if (entry == "init:Broken")
                {
                    throw new System.InvalidOperationException("broken service");
                }
            };
            var healthy = host.AddComponent<FakeService>();
            healthy.ServiceNameValue = "Healthy";
            healthy.InitializationOrderValue = 20;
            try
            {
                UnityEngine.TestTools.LogAssert.Expect(UnityEngine.LogType.Error,
                    "[Foundation] service initialize failed: Broken: broken service");
                CoroutinePump.Run(root.StartupRoutine());
                Assert.AreEqual(FoundationStartupState.Failed, root.State);
                Assert.IsTrue(root.StartupError.HasValue);
                Assert.AreEqual(FoundationErrors.ServiceInitializeFailed, root.StartupError.Value.Code);
                Assert.AreEqual(0, healthy.InitializeCount);
            }
            finally
            {
                var onDestroy = typeof(FoundationRoot).GetMethod(
                    "OnDestroy", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic);
                Assert.IsNotNull(onDestroy);
                onDestroy.Invoke(root, null);
                UnityEngine.Object.DestroyImmediate(host);
            }

            Assert.AreEqual(1, broken.ShutdownCount);
            Assert.AreEqual(1, healthy.ShutdownCount);
        }
    }
}
