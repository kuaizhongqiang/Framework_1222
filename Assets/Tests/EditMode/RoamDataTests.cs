using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using Framework.Runtime.Foundation;
using Framework.Runtime.Roam;
using Framework.Runtime.Roam.InputController.FirstPersonController;
using NUnit.Framework;
using UnityEngine;

namespace Framework.Tests.EditMode
{
    public sealed class RoamDataTests
    {
        // 常量
        private const string CatalogPath = "StreamingAssets/Data/roam-scenes.json";

        // 公开方法
        [Test]
        public void T_ROAM_DATA_01_RealCatalogLoadsThroughDataServiceAndPassesValidation()
        {
            var fullPath = Path.Combine(Application.dataPath, CatalogPath.Replace('/', Path.DirectorySeparatorChar));
            var bytes = File.ReadAllBytes(fullPath);
            Assert.IsFalse(bytes.Length >= 3 && bytes[0] == 0xef && bytes[1] == 0xbb && bytes[2] == 0xbf,
                "roam-scenes.json must not contain a UTF-8 BOM");
            var text = Encoding.UTF8.GetString(bytes);
            Assert.IsFalse(text.Contains("\r"), "roam-scenes.json must use LF line endings");

            using (var env = new RoamTestEnvironment())
            {
                env.UseRealCatalog();
                var op = env.Data.LoadAsync<RoamScenesDocument>(RoamSceneDataValidator.DataRelativePath);
                CoroutinePump.Run(op.Routine);
                Assert.IsTrue(op.Result.Ok, FirstError(op.Result.Errors));
                var document = op.Result.Value;
                Assert.IsNotNull(document);
                Assert.AreEqual(1, document.schemaVersion);

                var validation = RoamSceneDataValidator.Validate(document);
                Assert.IsTrue(validation.Ok, FirstError(validation.Errors));
                Assert.AreEqual(2, document.scenes.Length);
                var gallery = RoamSceneDataValidator.FindScene(document, "roam-gallery");
                Assert.IsNotNull(gallery);
                Assert.AreEqual(2, gallery.chunks.Length);
                Assert.AreEqual("gallery-hall-a", gallery.chunks[0].id);
                Assert.AreEqual("gallery-hall-b", gallery.chunks[1].id);
                Assert.AreEqual(1, gallery.chunks[0].exhibits.Length);
                Assert.AreEqual(1, gallery.chunks[0].boards.Length);
                Assert.AreEqual("texture", gallery.chunks[0].exhibits[0].category);
                Assert.AreEqual("text", gallery.chunks[0].boards[0].category);
                var annex = RoamSceneDataValidator.FindScene(document, "roam-annex");
                Assert.IsNotNull(annex);
                Assert.AreEqual(1, annex.chunks.Length);

                for (var i = 0; i < document.scenes.Length; i++)
                {
                    var scene = document.scenes[i];
                    Assert.Greater(scene.eyeHeight == 0f
                            ? RoamFirstPersonSettings.DefaultEyeHeight
                            : scene.eyeHeight,
                        RoamFirstPersonSettings.MinEyeHeight);
                    for (var c = 0; c < scene.chunks.Length; c++)
                    {
                        AssertAssetFilesExist(scene.chunks[c].exhibits);
                        AssertAssetFilesExist(scene.chunks[c].boards);
                    }
                }
            }
        }

        [Test]
        public void T_ROAM_DATA_02_SchemaVersionIsRequiredAndUnsupportedValuesFail()
        {
            var badDocuments = new[]
            {
                "{\"schemaVersion\":2,\"scenes\":[]}",
                "{\"scenes\":[]}",
                "{\"schemaVersion\":\"1\",\"scenes\":[]}",
                "{\"schemaVersion\":1.5,\"scenes\":[]}"
            };
            for (var i = 0; i < badDocuments.Length; i++)
            {
                using (var env = new RoamTestEnvironment())
                {
                    env.UseCatalog(badDocuments[i]);
                    var op = env.Data.LoadAsync<RoamScenesDocument>(RoamSceneDataValidator.DataRelativePath);
                    CoroutinePump.Run(op.Routine);
                    Assert.IsFalse(op.Result.Ok, "bad schema case " + i + " should fail");
                    Assert.AreEqual(FoundationErrors.DataSchemaUnsupported, op.Result.Errors[0].Code,
                        "bad schema case " + i);
                    Assert.IsNull(op.Result.Value);
                }
            }

            var document = RoamTestEnvironment.ParseRealCatalog();
            document.schemaVersion = 2;
            var validation = RoamSceneDataValidator.Validate(document);
            Assert.IsFalse(validation.Ok);
            Assert.AreEqual(RoamErrors.DataVersionUnsupported, validation.Errors[0].Code);
        }

        [Test]
        public void T_ROAM_DATA_03_MalformedJsonFailsWithoutPartialData()
        {
            using (var env = new RoamTestEnvironment())
            {
                env.UseCatalog("{\"schemaVersion\":1,\"scenes\":[");
                var op = env.Data.LoadAsync<RoamScenesDocument>(RoamSceneDataValidator.DataRelativePath);
                CoroutinePump.Run(op.Routine);
                Assert.IsFalse(op.Result.Ok);
                Assert.AreEqual(FoundationErrors.DataInvalidJson, op.Result.Errors[0].Code);
                Assert.IsNull(op.Result.Value);

                env.UseCatalog("{\"schemaVersion\":1}");
                env.Data.Invalidate(RoamSceneDataValidator.DataRelativePath);
                var missingScenes = env.Data.LoadAsync<RoamScenesDocument>(RoamSceneDataValidator.DataRelativePath);
                CoroutinePump.Run(missingScenes.Routine);
                Assert.IsTrue(missingScenes.Result.Ok);
                var validation = RoamSceneDataValidator.Validate(missingScenes.Result.Value);
                Assert.IsFalse(validation.Ok);
                Assert.AreEqual(RoamErrors.DataInvalid, validation.Errors[0].Code);
            }
        }

        [Test]
        public void T_ROAM_DATA_04_DuplicateIdsFailWholeValidation()
        {
            // 重复场景 id
            var duplicateScene = RoamTestEnvironment.ParseRealCatalog();
            duplicateScene.scenes[1].id = duplicateScene.scenes[0].id;
            AssertDuplicate(duplicateScene, "duplicate scene id");

            // 重复分块 id
            var duplicateChunk = RoamTestEnvironment.ParseRealCatalog();
            duplicateChunk.scenes[0].chunks[1].id = duplicateChunk.scenes[0].chunks[0].id;
            AssertDuplicate(duplicateChunk, "duplicate chunk id");

            // 展品与展板跨列表重复 id
            var duplicatePlacement = RoamTestEnvironment.ParseRealCatalog();
            duplicatePlacement.scenes[0].chunks[0].boards[0].id =
                duplicatePlacement.scenes[0].chunks[0].exhibits[0].id;
            AssertDuplicate(duplicatePlacement, "duplicate placement id");

            // 重复场景键
            var duplicateKey = RoamTestEnvironment.ParseRealCatalog();
            duplicateKey.scenes[0].chunks[1].sceneKey = duplicateKey.scenes[0].chunks[0].sceneKey;
            AssertDuplicate(duplicateKey, "duplicate sceneKey");
        }

        [Test]
        public void T_ROAM_DATA_05_MissingOrInvalidFieldsAreRejected()
        {
            AssertInvalid(null, "null document");

            var noScenes = RoamTestEnvironment.ParseRealCatalog();
            noScenes.scenes = new RoamSceneSpec[0];
            AssertInvalid(noScenes, "empty scenes");

            var blankTitle = RoamTestEnvironment.ParseRealCatalog();
            blankTitle.scenes[0].title = " ";
            AssertInvalid(blankTitle, "blank title");

            var nullSpawn = RoamTestEnvironment.ParseRealCatalog();
            nullSpawn.scenes[0].spawn = null;
            AssertInvalid(nullSpawn, "null spawn");

            var badPitch = RoamTestEnvironment.ParseRealCatalog();
            badPitch.scenes[0].spawn.pitch = RoamFirstPersonSettings.MaxPitch + 1f;
            AssertInvalid(badPitch, "pitch beyond limit");

            var negativeEyeHeight = RoamTestEnvironment.ParseRealCatalog();
            negativeEyeHeight.scenes[0].eyeHeight = -1f;
            AssertInvalid(negativeEyeHeight, "negative eye height");

            var badBounds = RoamTestEnvironment.ParseRealCatalog();
            badBounds.scenes[0].chunks[0].bounds.maxX = badBounds.scenes[0].chunks[0].bounds.minX;
            AssertInvalid(badBounds, "inverted bounds");

            var badMargins = RoamTestEnvironment.ParseRealCatalog();
            badMargins.scenes[0].chunks[0].deactivationMargin = 0.1f;
            AssertInvalid(badMargins, "deactivation margin below activation margin");

            var badCategory = RoamTestEnvironment.ParseRealCatalog();
            badCategory.scenes[0].chunks[0].exhibits[0].category = "text";
            AssertInvalid(badCategory, "exhibit category mismatch");

            var unsafeAssetKey = RoamTestEnvironment.ParseRealCatalog();
            unsafeAssetKey.scenes[0].chunks[0].exhibits[0].assetKey = "../escape.png";
            AssertInvalid(unsafeAssetKey, "unsafe asset key");

            var badTrigger = RoamTestEnvironment.ParseRealCatalog();
            badTrigger.scenes[0].chunks[0].exhibits[0].triggerRadius = 0f;
            AssertInvalid(badTrigger, "zero trigger radius");

            var badRelease = RoamTestEnvironment.ParseRealCatalog();
            badRelease.scenes[0].chunks[0].exhibits[0].releaseRadius = 1f;
            AssertInvalid(badRelease, "release radius below trigger radius");

            var missingChunks = RoamTestEnvironment.ParseRealCatalog();
            missingChunks.scenes[0].chunks = new RoamChunkSpec[0];
            AssertInvalid(missingChunks, "missing chunks");

            var spawnOutside = RoamTestEnvironment.ParseRealCatalog();
            spawnOutside.scenes[0].spawn.x = 100f;
            AssertInvalid(spawnOutside, "spawn outside every chunk");

            var categoryConflict = RoamTestEnvironment.ParseRealCatalog();
            categoryConflict.scenes[0].chunks[0].boards[0].assetKey =
                categoryConflict.scenes[0].chunks[0].exhibits[0].assetKey;
            AssertInvalid(categoryConflict, "same asset key with different category");
        }

        // 私有方法
        private static void AssertAssetFilesExist(RoamPlacementSpec[] placements)
        {
            if (placements == null)
            {
                return;
            }

            for (var i = 0; i < placements.Length; i++)
            {
                var path = Path.Combine(Application.streamingAssetsPath,
                    placements[i].assetKey.Replace('/', Path.DirectorySeparatorChar));
                Assert.IsTrue(File.Exists(path), "missing roam asset: " + placements[i].assetKey);
            }
        }

        private static void AssertDuplicate(RoamScenesDocument document, string label)
        {
            var result = RoamSceneDataValidator.Validate(document);
            Assert.IsFalse(result.Ok, label);
            Assert.AreEqual(RoamErrors.DuplicateId, result.Errors[0].Code, label);
        }

        private static void AssertInvalid(RoamScenesDocument document, string label)
        {
            var result = RoamSceneDataValidator.Validate(document);
            Assert.IsFalse(result.Ok, label);
            Assert.AreEqual(RoamErrors.DataInvalid, result.Errors[0].Code, label);
        }

        private static string FirstError(IReadOnlyList<FoundationError> errors)
        {
            return errors != null && errors.Count > 0 ? errors[0].ToString() : "no error details";
        }
    }
}
