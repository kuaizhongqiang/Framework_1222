using System;
using Framework.Runtime.Foundation;
using NUnit.Framework;
using UnityEngine;

namespace Framework.Tests.EditMode
{
    [Serializable]
    public sealed class SampleData
    {
        // 公开参数
        public int schemaVersion;
        public string schema;
        public string name;
    }

    [Serializable]
    public sealed class EnvelopeData
    {
        // 公开参数
        public int schemaVersion;
        public string schema;
        public SampleData payload;
    }

    public sealed class FoundationDataTests
    {
        // 公开方法
        [Test]
        public void T_D_01_LoadAndCache()
        {
            var source = new FakeTextSource();
            source.Files["sample/valid.json"] = "{\"schemaVersion\":1,\"schema\":\"demo.v1\",\"name\":\"alpha\"}";
            var service = CreateService(source, new DiagnosticLogger());
            try
            {
                var first = service.LoadAsync<SampleData>("sample/valid.json");
                CoroutinePump.Run(first.Routine);
                Assert.IsTrue(first.Result.Ok);
                Assert.AreEqual("alpha", first.Result.Value.name);
                Assert.AreEqual("demo.v1", first.Result.Value.schema);

                var second = service.LoadAsync<SampleData>("sample/valid.json");
                CoroutinePump.Run(second.Routine);
                Assert.AreEqual(1, source.ReadCount);
                Assert.AreEqual(first.Result.Value, second.Result.Value);

                service.Invalidate("sample/valid.json");
                var third = service.LoadAsync<SampleData>("sample/valid.json");
                CoroutinePump.Run(third.Routine);
                Assert.AreEqual(2, source.ReadCount);
            }
            finally
            {
                service.Shutdown();
                UnityEngine.Object.DestroyImmediate(service.gameObject);
            }
        }

        [Test]
        public void T_D_02_SchemaVersionValidation()
        {
            var source = new FakeTextSource();
            source.Files["missing.json"] = "{\"name\":\"x\"}";
            source.Files["float.json"] = "{\"schemaVersion\":1.5,\"name\":\"x\"}";
            source.Files["unsupported.json"] = "{\"schemaVersion\":2,\"name\":\"x\"}";
            var logger = new DiagnosticLogger();
            var service = CreateService(source, logger);
            try
            {
                foreach (var path in new[] { "missing.json", "float.json", "unsupported.json" })
                {
                    var op = service.LoadAsync<SampleData>(path);
                    CoroutinePump.Run(op.Routine);
                    Assert.IsFalse(op.Result.Ok, path);
                    Assert.IsNull(op.Result.Value, path);
                    Assert.AreEqual(FoundationErrors.DataSchemaUnsupported, op.Result.Errors[0].Code, path);
                }

                Assert.IsTrue(logger.Entries.Count >= 3);
            }
            finally
            {
                service.Shutdown();
                UnityEngine.Object.DestroyImmediate(service.gameObject);
            }
        }

        [Test]
        public void T_D_03_InvalidJsonMissingAndPathTraversal()
        {
            var source = new FakeTextSource();
            source.Files["broken.json"] = "not-json";
            var service = CreateService(source, new DiagnosticLogger());
            try
            {
                var expected = new[]
                {
                    Tuple.Create("broken.json", FoundationErrors.DataInvalidJson),
                    Tuple.Create("unknown.json", FoundationErrors.DataNotFound),
                    Tuple.Create("Upper.json", FoundationErrors.DataPathInvalid),
                    Tuple.Create("a b.json", FoundationErrors.DataPathInvalid),
                    Tuple.Create("../outside.json", FoundationErrors.DataPathInvalid),
                    Tuple.Create("/abs.json", FoundationErrors.DataPathInvalid),
                    Tuple.Create("dir\\file.json", FoundationErrors.DataPathInvalid),
                    Tuple.Create("dir/../other.json", FoundationErrors.DataPathInvalid)
                };
                foreach (var item in expected)
                {
                    var op = service.LoadAsync<SampleData>(item.Item1);
                    CoroutinePump.Run(op.Routine);
                    Assert.IsFalse(op.Result.Ok, item.Item1);
                    Assert.AreEqual(item.Item2, op.Result.Errors[0].Code, item.Item1);
                }
            }
            finally
            {
                service.Shutdown();
                UnityEngine.Object.DestroyImmediate(service.gameObject);
            }
        }

        [Test]
        public void T_D_04_UserDataStoreRoundTrip()
        {
            var store = new FakeUserDataStore();
            string value;
            Assert.IsFalse(store.TryGet("framework.user.demo.key", out value));
            store.Set("framework.user.demo.key", "abc");
            Assert.IsTrue(store.TryGet("framework.user.demo.key", out value));
            Assert.AreEqual("abc", value);
            Assert.IsTrue(store.Remove("framework.user.demo.key"));
            Assert.IsFalse(store.Remove("framework.user.demo.key"));
        }

        [Test]
        public void T_D_05_WebConfigDefaultAndFallback()
        {
            var source = new FakeTextSource();
            source.Files[FoundationDataService.ConfigRelativePath] =
                "{\"schemaVersion\":1,\"webConfig\":{\"cliEnabled\":false}}";
            var service = CreateService(source, new DiagnosticLogger());
            try
            {
                var ok = service.GetWebConfigAsync();
                CoroutinePump.Run(ok.Routine);
                Assert.IsTrue(ok.Result.Ok);
                Assert.IsFalse(ok.Result.Value.cliEnabled);

                source.Files[FoundationDataService.ConfigRelativePath] = "{\"schemaVersion\":99}";
                service.Invalidate(FoundationDataService.ConfigRelativePath);
                var bad = service.GetWebConfigAsync();
                CoroutinePump.Run(bad.Routine);
                Assert.IsFalse(bad.Result.Ok);
                Assert.IsNotNull(bad.Result.Value);
                Assert.IsFalse(bad.Result.Value.cliEnabled);
                Assert.IsTrue(bad.Result.Errors.Count > 0);

                source.Files.Remove(FoundationDataService.ConfigRelativePath);
                service.Invalidate(FoundationDataService.ConfigRelativePath);
                var missing = service.GetWebConfigAsync();
                CoroutinePump.Run(missing.Routine);
                Assert.IsFalse(missing.Result.Ok);
                Assert.IsFalse(missing.Result.Value.cliEnabled);
            }
            finally
            {
                service.Shutdown();
                UnityEngine.Object.DestroyImmediate(service.gameObject);
            }
        }

        [Test]
        public void T_D_06_SchemaCoexistenceAndEnvelope()
        {
            var source = new FakeTextSource();
            source.Files["native.json"] = "{\"schemaVersion\":1,\"schema\":\"circuit.netlist.v1\",\"name\":\"n\"}";
            source.Files["envelope.json"] =
                "{\"schemaVersion\":1,\"schema\":\"circuit.netlist.v1\",\"payload\":{\"schemaVersion\":1,\"schema\":\"circuit.netlist.v1\",\"name\":\"n\"}}";
            source.Files["1130.json"] = "{\"schema\":\"circuit.netlist.v1\",\"name\":\"n\"}";
            var service = CreateService(source, new DiagnosticLogger());
            try
            {
                var native = service.LoadAsync<SampleData>("native.json");
                CoroutinePump.Run(native.Routine);
                Assert.IsTrue(native.Result.Ok);
                Assert.AreEqual("circuit.netlist.v1", native.Result.Value.schema);

                var envelope = service.LoadAsync<EnvelopeData>("envelope.json");
                CoroutinePump.Run(envelope.Routine);
                Assert.IsTrue(envelope.Result.Ok);
                Assert.AreEqual("n", envelope.Result.Value.payload.name);

                var legacy = service.LoadAsync<SampleData>("1130.json");
                CoroutinePump.Run(legacy.Routine);
                Assert.IsFalse(legacy.Result.Ok);
                Assert.AreEqual(FoundationErrors.DataSchemaUnsupported, legacy.Result.Errors[0].Code);
            }
            finally
            {
                service.Shutdown();
                UnityEngine.Object.DestroyImmediate(service.gameObject);
            }
        }

        // 工具方法
        private static FoundationDataService CreateService(FakeTextSource source, DiagnosticLogger logger)
        {
            var host = new GameObject("DataTestHost");
            var service = host.AddComponent<FoundationDataService>();
            service.SetDependencies(source, new FakeUserDataStore(), logger);
            service.Initialize();
            return service;
        }
    }
}
