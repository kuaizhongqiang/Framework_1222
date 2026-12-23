// 漫游数据契约与校验：roam-scenes.json 的强类型模型（场景、出生点、分块、展品与展板），
// 以及加载前对版本、必填字段、取值范围、重复标识与素材引用的整份校验。
// 设计依据：docs/design/03-non-electrical-business.md §3.5 与 GitHub issue #42。
using System;
using System.Collections.Generic;
using UnityEngine;
using Framework.Runtime.Foundation;
using Framework.Runtime.Roam.InputController.FirstPersonController;

namespace Framework.Runtime.Roam
{
    /// <summary>roam-scenes.json 顶层文档；schemaVersion 固定为 1，业务数据不允许部分成功。</summary>
    [Serializable]
    public sealed class RoamScenesDocument
    {
        // 公开参数
        /// <summary>数据信封版本；当前仅支持 1，由数据服务与漫游校验器双重校验。</summary>
        public int schemaVersion;

        /// <summary>漫游场景列表；至少包含一个场景。</summary>
        public RoamSceneSpec[] scenes;
    }

    /// <summary>单个漫游场景定义：出生点、相机参数与分块列表。</summary>
    [Serializable]
    public sealed class RoamSceneSpec
    {
        // 公开参数
        /// <summary>场景唯一标识。</summary>
        public string id;

        /// <summary>场景标题。</summary>
        public string title;

        /// <summary>场景简介。</summary>
        public string summary;

        /// <summary>出生点（y 为脚底高度，相机置于 y + eyeHeight）。</summary>
        public RoamSpawnSpec spawn;

        /// <summary>相机相对脚底的高度；省略或为 0 时采用默认值，非零须在允许范围内。</summary>
        public float eyeHeight;

        /// <summary>水平移动速度（米/秒）；省略或为 0 时采用默认值。</summary>
        public float moveSpeed;

        /// <summary>鼠标拖拽视角灵敏度（度/像素）；省略或为 0 时采用默认值。</summary>
        public float lookSensitivity;

        /// <summary>第一人称视角旋转倍率（与 lookSensitivity 相乘）；省略或为 0 时采用默认值 1。</summary>
        public float rotationSpeed;

        /// <summary>分块列表；至少包含一个分块，且出生点须落在至少一个分块的加载区域内。</summary>
        public RoamChunkSpec[] chunks;
    }

    /// <summary>出生点姿态：位置、偏航角与俯仰角（单位：米与度）。</summary>
    [Serializable]
    public sealed class RoamSpawnSpec
    {
        // 公开参数
        /// <summary>脚底 X 坐标。</summary>
        public float x;

        /// <summary>脚底 Y 坐标。</summary>
        public float y;

        /// <summary>脚底 Z 坐标。</summary>
        public float z;

        /// <summary>初始偏航角（度），0 朝 +Z。</summary>
        public float yaw;

        /// <summary>初始俯仰角（度），正值向上，范围 -80 至 80。</summary>
        public float pitch;
    }

    /// <summary>场景分块的平面包围盒（XZ 平面，米）。</summary>
    [Serializable]
    public sealed class RoamBoundsSpec
    {
        // 公开参数
        /// <summary>X 最小值。</summary>
        public float minX;

        /// <summary>Z 最小值。</summary>
        public float minZ;

        /// <summary>X 最大值。</summary>
        public float maxX;

        /// <summary>Z 最大值。</summary>
        public float maxZ;
    }

    /// <summary>单个场景分块：对应一个可叠加加载的 Unity 场景及其展品、展板清单。</summary>
    [Serializable]
    public sealed class RoamChunkSpec
    {
        // 公开参数
        /// <summary>分块唯一标识（场景内与全部展品/展板标识不重复）。</summary>
        public string id;

        /// <summary>向 ISceneService 注册与加载时使用的场景键。</summary>
        public string sceneKey;

        /// <summary>场景资产路径，须为 Assets/ 下的 .unity 路径。</summary>
        public string scenePath;

        /// <summary>分块的 XZ 包围盒。</summary>
        public RoamBoundsSpec bounds;

        /// <summary>加载边距：注视点进入包围盒外扩该边距的范围时加载本块，须大于等于 0。</summary>
        public float activationMargin;

        /// <summary>卸载边距：已加载后，注视点离开包围盒外扩该边距的范围才卸载；须大于等于 activationMargin（迟滞）。</summary>
        public float deactivationMargin;

        /// <summary>本块内的展品（图片素材）；可为空数组。</summary>
        public RoamPlacementSpec[] exhibits;

        /// <summary>本块内的展板（文本素材）；可为空数组。</summary>
        public RoamPlacementSpec[] boards;
    }

    /// <summary>展品或展板的放置与素材触发定义；展品使用 texture，展板使用 text。</summary>
    [Serializable]
    public sealed class RoamPlacementSpec
    {
        // 公开参数
        /// <summary>展品或展板的唯一标识（场景内与其它展品、展板、分块标识不重复）。</summary>
        public string id;

        /// <summary>展示标题。</summary>
        public string title;

        /// <summary>StreamingAssets 相对路径的素材键；同一素材键可被多个同类别条目共享，只加载一次。</summary>
        public string assetKey;

        /// <summary>素材类别：展品为 "texture"，展板为 "text"。</summary>
        public string category;

        /// <summary>世界位置（米）；素材触发使用 XZ 平面水平距离。</summary>
        public RoamPointSpec position;

        /// <summary>进入触发半径（米），须大于 0；注视点水平距离不大于该值时加载素材。</summary>
        public float triggerRadius;

        /// <summary>离开释放半径（米），须大于等于 triggerRadius；用于避免在边界反复加载卸载。</summary>
        public float releaseRadius;
    }

    /// <summary>三维位置（米）。</summary>
    [Serializable]
    public sealed class RoamPointSpec
    {
        // 公开参数
        /// <summary>X 坐标。</summary>
        public float x;

        /// <summary>Y 坐标。</summary>
        public float y;

        /// <summary>Z 坐标。</summary>
        public float z;
    }

    /// <summary>
    /// 漫游数据校验器：对整份文档做无副作用校验，失败返回首个类型化错误；不修改传入对象。
    /// 校验项包括 schemaVersion、必填字段、数值范围、分块包围盒、重复标识、素材键安全与类别匹配。
    /// </summary>
    public static class RoamSceneDataValidator
    {
        // 常量
        /// <summary>当前支持的漫游数据 schemaVersion。</summary>
        public const int SupportedSchemaVersion = 1;

        /// <summary>漫游场景清单在数据服务根目录下的相对路径。</summary>
        public const string DataRelativePath = "roam-scenes.json";

        /// <summary>展品素材类别标识。</summary>
        public const string CategoryTexture = "texture";

        /// <summary>展板素材类别标识。</summary>
        public const string CategoryText = "text";

        // 公开方法
        /// <summary>校验整份漫游文档；成功返回 Ok，失败在 Errors 中返回类型化错误，不返回部分数据。</summary>
        public static RoamOperationResult Validate(RoamScenesDocument document)
        {
            FoundationError error = ValidateDocument(document);
            if (error.Code == null)
            {
                return new RoamOperationResult();
            }

            return new RoamOperationResult(error);
        }

        /// <summary>按场景标识查找场景；不存在时返回 null。</summary>
        public static RoamSceneSpec FindScene(RoamScenesDocument document, string sceneId)
        {
            if (document == null || document.scenes == null || string.IsNullOrEmpty(sceneId))
            {
                return null;
            }

            for (var i = 0; i < document.scenes.Length; i++)
            {
                var scene = document.scenes[i];
                if (scene != null && string.Equals(scene.id, sceneId, StringComparison.Ordinal))
                {
                    return scene;
                }
            }

            return null;
        }

        // 私有方法
        private static FoundationError ValidateDocument(RoamScenesDocument document)
        {
            if (document == null)
            {
                return Invalid("roam document is null");
            }

            if (document.schemaVersion != SupportedSchemaVersion)
            {
                return new FoundationError(RoamErrors.DataVersionUnsupported,
                    "unsupported roam schemaVersion: " + document.schemaVersion);
            }

            if (document.scenes == null || document.scenes.Length == 0)
            {
                return Invalid("scenes must contain at least one scene");
            }

            var sceneIds = new HashSet<string>(StringComparer.Ordinal);
            // 素材键 -> 类别；同一素材键可被多个条目共享，但类别必须一致。
            var assetCategories = new Dictionary<string, string>(StringComparer.Ordinal);
            for (var i = 0; i < document.scenes.Length; i++)
            {
                var scene = document.scenes[i];
                if (scene == null)
                {
                    return Invalid("scene at index " + i + " is null");
                }

                if (IsBlank(scene.id))
                {
                    return Invalid("scene at index " + i + " has no id");
                }

                if (!sceneIds.Add(scene.id))
                {
                    return new FoundationError(RoamErrors.DuplicateId, "duplicate scene id: " + scene.id);
                }

                if (IsBlank(scene.title))
                {
                    return Invalid("scene '" + scene.id + "' has no title");
                }

                if (IsBlank(scene.summary))
                {
                    return Invalid("scene '" + scene.id + "' has no summary");
                }

                if (scene.spawn == null)
                {
                    return Invalid("scene '" + scene.id + "' has no spawn");
                }

                if (!IsFinite(scene.spawn.x) || !IsFinite(scene.spawn.y) || !IsFinite(scene.spawn.z) ||
                    !IsFinite(scene.spawn.yaw) || !IsFinite(scene.spawn.pitch))
                {
                    return Invalid("scene '" + scene.id + "' spawn contains non-finite values");
                }

                if (scene.spawn.pitch < -RoamFirstPersonSettings.MaxPitch ||
                    scene.spawn.pitch > RoamFirstPersonSettings.MaxPitch)
                {
                    return Invalid("scene '" + scene.id + "' spawn.pitch is outside the pitch limit");
                }

                var eyeHeight = scene.eyeHeight == 0f ? RoamFirstPersonSettings.DefaultEyeHeight : scene.eyeHeight;
                if (!IsFinite(eyeHeight) || eyeHeight < RoamFirstPersonSettings.MinEyeHeight || eyeHeight > 10f)
                {
                    return Invalid("scene '" + scene.id + "' eyeHeight is out of range");
                }

                var moveSpeed = scene.moveSpeed == 0f ? RoamFirstPersonSettings.DefaultMoveSpeed : scene.moveSpeed;
                if (!IsFinite(moveSpeed) || moveSpeed < 0.1f || moveSpeed > 20f)
                {
                    return Invalid("scene '" + scene.id + "' moveSpeed is out of range");
                }

                var lookSensitivity = scene.lookSensitivity == 0f
                    ? RoamFirstPersonSettings.DefaultLookSensitivity
                    : scene.lookSensitivity;
                if (!IsFinite(lookSensitivity) || lookSensitivity < 0.01f || lookSensitivity > 2f)
                {
                    return Invalid("scene '" + scene.id + "' lookSensitivity is out of range");
                }

                var rotationSpeed = scene.rotationSpeed == 0f
                    ? RoamFirstPersonSettings.DefaultRotationSpeed
                    : scene.rotationSpeed;
                if (!IsFinite(rotationSpeed) || rotationSpeed < 0.1f || rotationSpeed > 10f)
                {
                    return Invalid("scene '" + scene.id + "' rotationSpeed is out of range");
                }

                if (scene.chunks == null || scene.chunks.Length == 0)
                {
                    return Invalid("scene '" + scene.id + "' must define at least one chunk");
                }

                var sceneIdsAll = new HashSet<string>(StringComparer.Ordinal);
                var sceneKeys = new HashSet<string>(StringComparer.Ordinal);
                for (var chunkIndex = 0; chunkIndex < scene.chunks.Length; chunkIndex++)
                {
                    var error = ValidateChunk(scene, scene.chunks[chunkIndex], sceneIdsAll, sceneKeys,
                        assetCategories);
                    if (error.Code != null)
                    {
                        return error;
                    }
                }

                var covered = false;
                for (var chunkIndex = 0; chunkIndex < scene.chunks.Length; chunkIndex++)
                {
                    if (WithinChunkLoadArea(scene.chunks[chunkIndex], scene.spawn.x, scene.spawn.z))
                    {
                        covered = true;
                        break;
                    }
                }

                if (!covered)
                {
                    return Invalid("scene '" + scene.id + "' spawn is outside every chunk activation area");
                }
            }

            return default(FoundationError);
        }

        private static FoundationError ValidateChunk(RoamSceneSpec scene, RoamChunkSpec chunk,
            HashSet<string> sceneIds, HashSet<string> sceneKeys, Dictionary<string, string> assetCategories)
        {
            if (chunk == null)
            {
                return Invalid("scene '" + scene.id + "' contains a null chunk");
            }

            if (IsBlank(chunk.id))
            {
                return Invalid("scene '" + scene.id + "' has a chunk without id");
            }

            if (!sceneIds.Add(chunk.id))
            {
                return new FoundationError(RoamErrors.DuplicateId,
                    "duplicate id in scene '" + scene.id + "': " + chunk.id);
            }

            if (IsBlank(chunk.sceneKey))
            {
                return Invalid("chunk '" + chunk.id + "' has no sceneKey");
            }

            if (!sceneKeys.Add(chunk.sceneKey))
            {
                return new FoundationError(RoamErrors.DuplicateId,
                    "duplicate sceneKey in scene '" + scene.id + "': " + chunk.sceneKey);
            }

            if (IsBlank(chunk.scenePath) ||
                !chunk.scenePath.StartsWith("Assets/", StringComparison.Ordinal) ||
                !chunk.scenePath.EndsWith(".unity", StringComparison.Ordinal))
            {
                return Invalid("chunk '" + chunk.id + "' scenePath must be an Assets/ .unity path");
            }

            if (chunk.bounds == null)
            {
                return Invalid("chunk '" + chunk.id + "' has no bounds");
            }

            var bounds = chunk.bounds;
            if (!IsFinite(bounds.minX) || !IsFinite(bounds.minZ) ||
                !IsFinite(bounds.maxX) || !IsFinite(bounds.maxZ) ||
                bounds.minX >= bounds.maxX || bounds.minZ >= bounds.maxZ)
            {
                return Invalid("chunk '" + chunk.id + "' has invalid bounds");
            }

            if (!IsFinite(chunk.activationMargin) || chunk.activationMargin < 0f ||
                !IsFinite(chunk.deactivationMargin) || chunk.deactivationMargin < chunk.activationMargin)
            {
                return Invalid("chunk '" + chunk.id + "' has invalid activation/deactivation margins");
            }

            var error = ValidatePlacements(scene, chunk, chunk.exhibits, true, sceneIds, assetCategories);
            if (error.Code != null)
            {
                return error;
            }

            return ValidatePlacements(scene, chunk, chunk.boards, false, sceneIds, assetCategories);
        }

        private static FoundationError ValidatePlacements(RoamSceneSpec scene, RoamChunkSpec chunk,
            RoamPlacementSpec[] placements, bool exhibit, HashSet<string> sceneIds,
            Dictionary<string, string> assetCategories)
        {
            if (placements == null)
            {
                return default(FoundationError);
            }

            var expectedCategory = exhibit ? CategoryTexture : CategoryText;
            var kind = exhibit ? "exhibit" : "board";
            for (var i = 0; i < placements.Length; i++)
            {
                var placement = placements[i];
                if (placement == null)
                {
                    return Invalid("chunk '" + chunk.id + "' contains a null " + kind);
                }

                if (IsBlank(placement.id))
                {
                    return Invalid("chunk '" + chunk.id + "' has a " + kind + " without id");
                }

                if (!sceneIds.Add(placement.id))
                {
                    return new FoundationError(RoamErrors.DuplicateId,
                        "duplicate id in scene '" + scene.id + "': " + placement.id);
                }

                if (IsBlank(placement.title))
                {
                    return Invalid(kind + " '" + placement.id + "' has no title");
                }

                if (!IsSafeAssetKey(placement.assetKey))
                {
                    return Invalid(kind + " '" + placement.id + "' has an unsafe assetKey");
                }

                if (!string.Equals(placement.category, expectedCategory, StringComparison.Ordinal))
                {
                    return Invalid(kind + " '" + placement.id + "' category must be '" + expectedCategory + "'");
                }

                string knownCategory;
                if (assetCategories.TryGetValue(placement.assetKey, out knownCategory))
                {
                    if (!string.Equals(knownCategory, placement.category, StringComparison.Ordinal))
                    {
                        return Invalid("assetKey '" + placement.assetKey + "' is used with different categories");
                    }
                }
                else
                {
                    assetCategories.Add(placement.assetKey, placement.category);
                }

                if (placement.position == null || !IsFinite(placement.position.x) ||
                    !IsFinite(placement.position.y) || !IsFinite(placement.position.z))
                {
                    return Invalid(kind + " '" + placement.id + "' has an invalid position");
                }

                if (!IsFinite(placement.triggerRadius) || placement.triggerRadius <= 0f ||
                    !IsFinite(placement.releaseRadius) || placement.releaseRadius < placement.triggerRadius)
                {
                    return Invalid(kind + " '" + placement.id + "' has invalid trigger/release radii");
                }
            }

            return default(FoundationError);
        }

        private static bool IsSafeAssetKey(string assetKey)
        {
            if (string.IsNullOrWhiteSpace(assetKey) || assetKey.IndexOf('\\') >= 0 ||
                assetKey.StartsWith("/", StringComparison.Ordinal) || assetKey.IndexOf(':') >= 0)
            {
                return false;
            }

            var segments = assetKey.Split('/');
            for (var i = 0; i < segments.Length; i++)
            {
                if (segments[i].Length == 0 || segments[i] == "." || segments[i] == "..")
                {
                    return false;
                }
            }

            return true;
        }

        private static bool WithinChunkLoadArea(RoamChunkSpec chunk, float x, float z)
        {
            return x >= chunk.bounds.minX - chunk.activationMargin &&
                   x <= chunk.bounds.maxX + chunk.activationMargin &&
                   z >= chunk.bounds.minZ - chunk.activationMargin &&
                   z <= chunk.bounds.maxZ + chunk.activationMargin;
        }

        private static bool IsFinite(float value)
        {
            return !float.IsNaN(value) && !float.IsInfinity(value);
        }

        private static bool IsBlank(string value)
        {
            return string.IsNullOrWhiteSpace(value);
        }

        private static FoundationError Invalid(string message)
        {
            return new FoundationError(RoamErrors.DataInvalid, message);
        }
    }
}
