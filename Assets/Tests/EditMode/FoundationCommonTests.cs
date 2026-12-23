using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using Framework.Runtime.Foundation;
using NUnit.Framework;
using UnityEngine;

namespace Framework.Tests.EditMode
{
    public sealed class FoundationCommonTests
    {
        // 公开方法
        [Test]
        public void T_C_01_EventBus_DispatchSnapshotDedupeAndIsolation()
        {
            var logger = new DiagnosticLogger();
            var bus = new EventBus(logger);
            var received = new List<int>();
            var outer = new Action<int>(v =>
            {
                received.Add(v);
                if (v == 1)
                {
                    bus.Publish(2);
                }
            });
            var sub = bus.Subscribe(outer);
            bus.Subscribe(outer);
            var throwing = bus.Subscribe<int>(v => { throw new InvalidOperationException("boom"); });
            bus.Subscribe<int>(v => received.Add(-v));

            bus.Publish(1);
            Assert.AreEqual(new[] { 1, 2, -2, -1 }, received.ToArray());
            Assert.IsTrue(new List<string>(logger.Entries).Exists(e => e.Contains("boom")));

            throwing.Dispose();
            throwing.Dispose();
            sub.Dispose();
            received.Clear();
            bus.Publish(3);
            Assert.AreEqual(new[] { -3 }, received.ToArray());
            bus.Clear();
        }

        [Test]
        public void T_C_02_ObjectPool_LifecycleAndErrors()
        {
            var spawned = 0;
            var events = "";
            var pool = new ObjectPool<object>(() => { spawned++; return new object(); }, 2, 1,
                o => events += "S", o => events += "D");
            object first;
            object second;
            object third;
            FoundationError err;

            Assert.IsTrue(pool.TrySpawn(out first, out err));
            Assert.IsTrue(pool.TrySpawn(out second, out err));
            Assert.AreEqual(2, spawned);
            Assert.IsFalse(pool.TrySpawn(out third, out err));
            Assert.AreEqual(FoundationErrors.PoolExhausted, err.Code);
            Assert.AreEqual(2, pool.ActiveCount);

            Assert.IsTrue(pool.TryDespawn(first, out err));
            Assert.IsFalse(pool.TryDespawn(first, out err));
            Assert.AreEqual(FoundationErrors.PoolDoubleDespawn, err.Code);
            Assert.IsFalse(pool.TryDespawn(new object(), out err));
            Assert.AreEqual(FoundationErrors.PoolOwnership, err.Code);
            Assert.AreEqual("SSD", events);
        }

        [Test]
        public void T_C_03_TextDataSource_DesktopReadAndErrors()
        {
            var tempRoot = Path.Combine(Path.GetTempPath(), "framework1222_data_" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(tempRoot);
            try
            {
                File.WriteAllText(Path.Combine(tempRoot, "sample.json"), "{\"schemaVersion\":1}");
                var source = new FileTextDataSource(tempRoot, new DiagnosticLogger());
                var ok = source.ReadAllText("sample.json");
                CoroutinePump.Run(ok.Routine);
                Assert.IsTrue(ok.IsDone);
                Assert.IsTrue(ok.Result.Ok);
                Assert.AreEqual("{\"schemaVersion\":1}", ok.Result.Text);

                var missing = source.ReadAllText("missing.json");
                CoroutinePump.Run(missing.Routine);
                Assert.IsFalse(missing.Result.Ok);
                Assert.AreEqual(FoundationErrors.DataNotFound, missing.Result.Errors[0].Code);

                var badPath = source.ReadAllText("../secret.json");
                CoroutinePump.Run(badPath.Routine);
                Assert.AreEqual(FoundationErrors.DataPathInvalid, badPath.Result.Errors[0].Code);
            }
            finally
            {
                Directory.Delete(tempRoot, true);
            }
        }

        [Test]
        public void T_C_04_CoroutineOperation_PumpCancelAndIdempotence()
        {
            var steps = 0;
            var op = new CoroutineOperation<int>(CountRoutine(), () => steps);
            Assert.IsFalse(op.IsDone);
            op.Cancel();
            op.Cancel();
            Assert.IsTrue(op.IsCancellationRequested);
            CoroutinePump.Run(op.Routine);
            Assert.IsTrue(op.IsDone);
            Assert.AreEqual(0, op.Result);

            var normal = new CoroutineOperation<int>(CountRoutine(), () => steps);
            CoroutinePump.Run(normal.Routine);
            Assert.IsTrue(normal.IsDone);
            Assert.AreEqual(3, normal.Result);
            normal.Cancel();
            Assert.AreEqual(3, normal.Result);

            var cancelled = CoroutineOperation<int>.Completed(-1);
            Assert.IsTrue(cancelled.IsDone);
            Assert.AreEqual(-1, cancelled.Result);

            // 工具方法
            IEnumerator CountRoutine()
            {
                steps++;
                yield return Nested();
                steps++;
            }

            IEnumerator Nested()
            {
                steps++;
                yield break;
            }
        }
    }
}
