// AA 场景配置表：列出哪些场景走 Addressables 及各自的 address；编辑器镜像注册与运行时按名解析共用的事实源。
// 文件内容：SceneAAConfig、SceneAAEntry。资产固定落位 Assets/Resources/Config/SceneAAConfig.asset
// （放 Resources 是为了让运行时 Resources.Load 必可读，不依赖 AA catalog）。对应参考实现：
// 只读工程 MCV_Module_1102 Assets/Scripts/Models/Addressable/SceneAddressableConfig.cs（未整体复制）。
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    /// <summary>AA 场景配置表：编辑器按它镜像注册 AA 条目（组内与配置严格一致），运行时按 sceneName 解析 address。</summary>
    [CreateAssetMenu(fileName = "SceneAAConfig", menuName = "Framework/Scene AA Config")]
    public sealed class SceneAAConfig : ScriptableObject
    {
        // 序列化参数
        /// <summary>需要走 AA 的场景列表。</summary>
        [SerializeField] private List<SceneAAEntry> scenes = new List<SceneAAEntry>();

        // 公开参数
        /// <summary>配置的场景条目（只读访问）。</summary>
        public IReadOnlyList<SceneAAEntry> Scenes
        {
            get { return scenes; }
        }

        // 公开方法
        /// <summary>按场景名查找条目；未配置返回 null。</summary>
        public SceneAAEntry GetEntryBySceneName(string sceneName)
        {
            if (string.IsNullOrEmpty(sceneName) || scenes == null)
            {
                return null;
            }

            for (var i = 0; i < scenes.Count; i++)
            {
                var entry = scenes[i];
                if (entry != null && entry.sceneName == sceneName)
                {
                    return entry;
                }
            }

            return null;
        }

        /// <summary>按场景名解析 AA 地址：命中条目且 address 非空返回 address；命中但 address 为空返回场景名本身；未命中返回 null。</summary>
        public string ResolveAddress(string sceneName)
        {
            var entry = GetEntryBySceneName(sceneName);
            if (entry == null)
            {
                return null;
            }

            return string.IsNullOrEmpty(entry.address) ? sceneName : entry.address;
        }
    }

    /// <summary>AA 场景配置条目。</summary>
    [Serializable]
    public sealed class SceneAAEntry
    {
        /// <summary>场景名（运行时查找键，与 FoundationRoot.aaTestSceneName 比对；建议填场景文件名）。</summary>
        public string sceneName;

        /// <summary>Addressables 地址；留空时注册阶段按场景文件名注册。</summary>
        public string address;

#if UNITY_EDITOR
        /// <summary>场景资源引用（Editor 注册用；运行时序列化里不含该字段）。</summary>
        public UnityEditor.SceneAsset sceneAsset;
#endif
    }
}
