// AA 场景打包工具（Editor）：以 SceneAAConfig 为唯一事实源，把配置场景镜像注册进 Addressables 的 Scenes 组并构建 AA 内容包。
// 菜单：AA 场景流水线（注册并构建）/ 构建 AA 内容包 / 清理 AA 场景组。
// 流程参考只读工程 MCV_Module_1102 的 SceneAddressableTools（未复制其出包流水线与索引环节）。
// 依赖：Packages/manifest.json 的 com.unity.addressables（负责人手动安装）。
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Framework.Runtime.Foundation;
using UnityEditor;
using UnityEditor.AddressableAssets;
using UnityEditor.AddressableAssets.Build;
using UnityEditor.AddressableAssets.Settings;
using UnityEditor.AddressableAssets.Settings.GroupSchemas;
using UnityEngine;

namespace Framework.EditorTools
{
    /// <summary>AA 场景打包工具：按 SceneAAConfig 镜像注册场景到 Scenes 组并构建 AA 内容包（菜单 Framework Build）。</summary>
    public static class SceneAddressableTools
    {
        // 常量
        private const string ConfigPath = "Assets/Resources/Config/SceneAAConfig.asset";
        private const string GroupName = "Scenes";

        // 菜单
        /// <summary>流水线：读取 SceneAAConfig，镜像注册进 AA 组（含清残留、移出 Build Settings）并构建内容包。</summary>
        [MenuItem("Framework Build/AA 场景流水线（注册并构建）", false, 10)]
        public static void PipelineMenu()
        {
            var config = LoadOrCreateConfig();
            if (config == null)
            {
                return;
            }

            var registration = RegisterScenes(config);
            if (registration == null)
            {
                return;
            }

            if (registration.Total == 0)
            {
                EditorUtility.DisplayDialog("AA 场景流水线",
                    "SceneAAConfig 中没有可用场景（" + registration.configured +
                    " 条配置的 sceneAsset 未赋值，或 sceneName 未填写）\n\n配置路径: " + ConfigPath, "确定");
                return;
            }

            if (!BuildContent(out var error, out var durationSeconds, out var outputPath))
            {
                EditorUtility.DisplayDialog("AA 场景流水线失败", "[FAIL] " + error, "确定");
                return;
            }

            EditorUtility.DisplayDialog("AA 场景流水线完成",
                "[OK] 注册 " + registration.Total + " 个场景（新增 " + registration.added +
                " / 已存在 " + registration.existed + "）\n" +
                (registration.removed > 0 ? "[OK] 清理残留条目 " + registration.removed + " 个\n" : string.Empty) +
                "[OK] 已把配置场景移出 Build Settings\n" +
                "[OK] 构建用时 " + durationSeconds.ToString("F0") + "s\n" +
                "[OK] 输出: " + outputPath, "确定");
        }

        /// <summary>仅构建 AA 内容包（config 未变更、只需重建时用）。</summary>
        [MenuItem("Framework Build/构建 AA 内容包", false, 20)]
        public static void BuildContentMenu()
        {
            if (BuildContent(out var error, out var durationSeconds, out var outputPath))
            {
                EditorUtility.DisplayDialog("AA 内容构建完成",
                    "[OK] 用时 " + durationSeconds.ToString("F0") + "s\n[OK] 输出: " + outputPath, "确定");
            }
        }

        /// <summary>清理 AA 场景组：移除 Scenes 组及其全部条目（config 重新组织时用）。</summary>
        [MenuItem("Framework Build/清理 AA 场景组", false, 90)]
        public static void CleanAaScenesMenu()
        {
            var settings = AddressableAssetSettingsDefaultObject.Settings;
            if (settings == null)
            {
                EditorUtility.DisplayDialog("清理 AA 场景", "Addressables 设置不存在，无需清理", "确定");
                return;
            }

            var group = settings.FindGroup(GroupName);
            if (group == null)
            {
                EditorUtility.DisplayDialog("清理 AA 场景", "场景组不存在，无需清理", "确定");
                return;
            }

            var removed = group.entries.Count();
            foreach (var entry in group.entries.ToArray())
            {
                settings.RemoveAssetEntry(entry.guid, false);
            }

            settings.RemoveGroup(group);
            EditorUtility.SetDirty(settings);
            AssetDatabase.SaveAssets();

            Debug.Log("[SceneAA] 清理完成，移除了 " + removed + " 个场景 AA 条目");
            EditorUtility.DisplayDialog("清理 AA 场景", "移除了 " + removed + " 个场景 AA 条目", "确定");
        }

        // 结果模型
        /// <summary>注册结果统计。</summary>
        private sealed class SceneRegistration
        {
            public int configured;
            public int added;
            public int existed;
            public int removed;

            /// <summary>配置表里可用场景数（新增 + 已存在）。</summary>
            public int Total
            {
                get { return added + existed; }
            }
        }

        // 私有方法
        /// <summary>把 config 的场景镜像进 AA 组：新增/更新配置条目、删除组内残留、从 Build Settings 移除；基础设施失败返回 null。</summary>
        private static SceneRegistration RegisterScenes(SceneAAConfig config)
        {
            if (!CheckScriptCompilation())
            {
                return null;
            }

            var registration = new SceneRegistration();
            registration.configured = config.Scenes.Count;

            var settings = GetOrCreateSettings();
            if (settings == null)
            {
                EditorUtility.DisplayDialog("AA 场景流水线", "Addressables 设置创建失败", "确定");
                return null;
            }

            var group = GetOrCreateGroup(settings);
            if (group == null)
            {
                EditorUtility.DisplayDialog("AA 场景流水线", "AA 组 " + GroupName + " 创建失败", "确定");
                return null;
            }

            // WHY: 组内条目必须与 config 严格镜像 —— PackSeparately 下每个残留条目都会多出一个包，
            //      删了场景不同步就会打出幽灵包；同时统计已存在条目，二次运行 added==0 也要照常构建。
            var configGuids = new HashSet<string>();

            foreach (var entry in config.Scenes)
            {
                if (entry == null || entry.sceneAsset == null)
                {
                    Debug.LogWarning("[SceneAA] 跳过 " + (entry != null ? entry.sceneName : "<空条目>") + "，sceneAsset 未赋值");
                    continue;
                }

                var scenePath = AssetDatabase.GetAssetPath(entry.sceneAsset);
                if (string.IsNullOrEmpty(scenePath))
                {
                    Debug.LogWarning("[SceneAA] 跳过 " + entry.sceneName + "，无法获取场景路径");
                    continue;
                }

                if (string.IsNullOrEmpty(entry.sceneName))
                {
                    // WHY: sceneName 是运行时查找键（FoundationRoot.aaTestSceneName 与它比对），缺失会让注册结果查不到。
                    Debug.LogWarning("[SceneAA] 跳过 " + scenePath + "，sceneName 未填写（运行时按名解析会找不到该场景）");
                    continue;
                }

                var guid = AssetDatabase.AssetPathToGUID(scenePath);
                if (string.IsNullOrEmpty(guid))
                {
                    Debug.LogWarning("[SceneAA] 跳过 " + entry.sceneName + "，无法获取 GUID");
                    continue;
                }

                var isNew = settings.FindAssetEntry(guid) == null;
                var aaEntry = settings.CreateOrMoveEntry(guid, group, false, true);
                if (aaEntry == null)
                {
                    continue;
                }

                // WHY: address 留空时按场景文件名注册，与 sceneName 的默认口径一致。
                aaEntry.address = string.IsNullOrEmpty(entry.address)
                    ? Path.GetFileNameWithoutExtension(scenePath)
                    : entry.address;
                configGuids.Add(guid);
                if (isNew) registration.added++; else registration.existed++;

                Debug.Log("[SceneAA] " + (isNew ? "添加" : "更新") + ": " + entry.sceneName +
                          " → address: " + aaEntry.address);
            }

            registration.removed = RemoveStaleEntries(settings, group, configGuids);
            RemoveFromBuildSettings(config);
            EditorUtility.SetDirty(settings);
            AssetDatabase.SaveAssets();

            return registration;
        }

        /// <summary>删掉组内不在 config 里的条目，返回删除数。</summary>
        private static int RemoveStaleEntries(
            AddressableAssetSettings settings, AddressableAssetGroup group, HashSet<string> configGuids)
        {
            var stale = new List<AddressableAssetEntry>();
            foreach (var entry in group.entries)
            {
                if (!configGuids.Contains(entry.guid))
                {
                    stale.Add(entry);
                }
            }

            foreach (var entry in stale)
            {
                Debug.Log("[SceneAA] 移除残留条目: " + entry.address + "（不在 SceneAAConfig 中）");
                settings.RemoveAssetEntry(entry.guid, false);
            }

            return stale.Count;
        }

        /// <summary>把 config 里的场景从 Build Settings 移除（AA 场景经 catalog 加载，留在 Build Settings 会双重入包）。</summary>
        private static void RemoveFromBuildSettings(SceneAAConfig config)
        {
            var configPaths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var entry in config.Scenes)
            {
                if (entry == null || entry.sceneAsset == null)
                {
                    continue;
                }

                var path = AssetDatabase.GetAssetPath(entry.sceneAsset);
                if (!string.IsNullOrEmpty(path))
                {
                    configPaths.Add(path);
                }
            }

            var kept = new List<EditorBuildSettingsScene>();
            var removedCount = 0;
            foreach (var scene in EditorBuildSettings.scenes)
            {
                if (configPaths.Contains(scene.path))
                {
                    removedCount++;
                    continue;
                }

                kept.Add(scene);
            }

            if (removedCount > 0)
            {
                EditorBuildSettings.scenes = kept.ToArray();
            }

            Debug.Log("[SceneAA] Build Settings 已更新，移除了 " + removedCount + " 个场景");
        }

        /// <summary>构建 AA 内容包；失败返回 false 并落 error。</summary>
        private static bool BuildContent(out string error, out float durationSeconds, out string outputPath)
        {
            durationSeconds = 0f;
            outputPath = null;

            if (!CheckScriptCompilation())
            {
                error = "编辑器处于脚本编译失败状态，已中止 AA 构建";
                return false;
            }

            AddressablesPlayerBuildResult result;
            AddressableAssetSettings.BuildPlayerContent(out result);

            // WHY: 构建必须显式判错，否则 "scripts have compile errors" 之类失败会被伪装成成功。
            if (result == null || !string.IsNullOrEmpty(result.Error))
            {
                error = result == null ? "AA 内容构建未返回结果" : result.Error;
                Debug.LogError("[SceneAA] AA 内容构建失败: " + error);
                return false;
            }

            durationSeconds = (float)result.Duration;
            outputPath = result.OutputPath;
            Debug.Log("[SceneAA] AA 内容构建完成，用时 " + durationSeconds.ToString("F1") + "s → " + outputPath);
            error = null;
            return true;
        }

        /// <summary>编译就绪守卫：编辑器卡在脚本编译失败状态时 SBP 会秒退。</summary>
        private static bool CheckScriptCompilation()
        {
            if (!EditorUtility.scriptCompilationFailed)
            {
                return true;
            }

            Debug.LogError("[SceneAA] 编辑器处于脚本编译失败状态，已中止 AA 构建");
            return false;
        }

        /// <summary>读取或创建 SceneAAConfig 资产；新建时选中它并弹窗提示填写，返回 null 表示本次终止。</summary>
        private static SceneAAConfig LoadOrCreateConfig()
        {
            var config = AssetDatabase.LoadAssetAtPath<SceneAAConfig>(ConfigPath);
            if (config != null)
            {
                return config;
            }

            EnsureFolder("Assets/Resources");
            EnsureFolder("Assets/Resources/Config");

            config = ScriptableObject.CreateInstance<SceneAAConfig>();
            AssetDatabase.CreateAsset(config, ConfigPath);
            AssetDatabase.SaveAssets();

            Debug.Log("[SceneAA] 已创建新配置: " + ConfigPath);
            EditorUtility.DisplayDialog("AA 场景配置",
                "已创建新配置，请编辑:\n" + ConfigPath + "\n\n拖入场景、填写 sceneName 后再执行流水线", "确定");

            Selection.activeObject = config;
            return null;
        }

        /// <summary>逐级确保 Assets 子目录存在（父目录先建）。</summary>
        private static void EnsureFolder(string folderPath)
        {
            if (AssetDatabase.IsValidFolder(folderPath))
            {
                return;
            }

            var parentIndex = folderPath.LastIndexOf('/');
            AssetDatabase.CreateFolder(folderPath.Substring(0, parentIndex), folderPath.Substring(parentIndex + 1));
        }

        /// <summary>取或创建 AddressableAssetSettings（默认落位 Assets/AddressableAssetsData）。</summary>
        private static AddressableAssetSettings GetOrCreateSettings()
        {
            var settings = AddressableAssetSettingsDefaultObject.Settings;
            if (settings != null)
            {
                return settings;
            }

            var path = "Assets/AddressableAssetsData";
            if (!AssetDatabase.IsValidFolder(path))
            {
                AssetDatabase.CreateFolder("Assets", "AddressableAssetsData");
            }

            settings = AddressableAssetSettings.Create(path, "AddressableAssetSettings", true, true);
            AddressableAssetSettingsDefaultObject.Settings = settings;
            return settings;
        }

        /// <summary>取或创建 Scenes 组，并强制 PackSeparately（组内每个场景一个包）。</summary>
        private static AddressableAssetGroup GetOrCreateGroup(AddressableAssetSettings settings)
        {
            var group = settings.FindGroup(GroupName);
            if (group == null)
            {
                group = settings.CreateGroup(GroupName, false, false, false, null);
            }

            var bundled = group.GetSchema<BundledAssetGroupSchema>();
            if (bundled == null)
            {
                bundled = group.AddSchema<BundledAssetGroupSchema>();
            }

            // WHY: 默认 PackTogether 会把全部场景打进同一个包，改一个场景就得整包替换；
            //      PackSeparately 才是每个场景一个包；重复执行时按当前值自愈。
            if (bundled != null && bundled.BundleMode != BundledAssetGroupSchema.BundlePackingMode.PackSeparately)
            {
                bundled.BundleMode = BundledAssetGroupSchema.BundlePackingMode.PackSeparately;
                EditorUtility.SetDirty(bundled);
                Debug.Log("[SceneAA] 组打包方式已切到 PackSeparately（每个场景一个包）");
            }

            if (group.GetSchema<ContentUpdateGroupSchema>() == null)
            {
                group.AddSchema<ContentUpdateGroupSchema>();
            }

            return group;
        }
    }
}
