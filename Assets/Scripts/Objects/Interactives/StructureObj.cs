// 结构件交互物：提供稳定部件标识及显隐 / 半透明状态落地。
// 文件内容：StructureObj。
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Objects.Interactives
{
    /// <summary>结构件交互物：自带部件标识，支持显隐与半透明切换（运行期材质实例，不污染共享材质）。</summary>
    public class StructureObj : InteractiveBase
    {
        // 序列化参数
        [SerializeField] string partId;
        [Header("半透明")]
        [Tooltip("半透明时的不透明度")]
        [SerializeField, Range(0f, 1f)] float translucentAlpha = 0.35f;

        // 私有参数
        Renderer[] m_Renderers;
        Collider[] m_Colliders;
        readonly List<Material[]> m_Originals = new List<Material[]>();
        readonly List<Material[]> m_Instances = new List<Material[]>();
        bool m_IsTranslucent;

        // 公开参数
        /// <summary>结构件的稳定 id。</summary>
        public string PartId => partId;
        /// <summary>当前是否半透明。</summary>
        public bool IsTranslucent => m_IsTranslucent;

        // 生命周期
        /// <summary>校验部件标识并收集自身及子物体上的渲染器与碰撞体。</summary>
        protected override void Awake()
        {
            base.Awake();
            if (string.IsNullOrEmpty(partId))
            {
                ObjectLog.Error("[StructureObj] partId 需要手动配置", this);
                return;
            }

            CollectTargets();
        }

        // 公开方法
        /// <summary>显隐：同时切渲染与拾取，隐藏的件不再阻挡射线。</summary>
        public void SetVisible(bool visible)
        {
            EnsureTargets();

            for (int i = 0; i < m_Renderers.Length; i++)
            {
                if (m_Renderers[i] != null) m_Renderers[i].enabled = visible;
            }

            for (int i = 0; i < m_Colliders.Length; i++)
            {
                if (m_Colliders[i] != null) m_Colliders[i].enabled = visible;
            }
        }

        /// <summary>半透明开关：开后换成运行期透明材质实例，关后还原原始材质。</summary>
        public void SetTranslucent(bool translucent)
        {
            if (m_IsTranslucent == translucent) return;

            EnsureTargets();
            m_IsTranslucent = translucent;

            if (translucent) ApplyTranslucentMaterials();
            else RestoreMaterials();
        }

        // 私有方法
        void CollectTargets()
        {
            m_Renderers = GetComponentsInChildren<Renderer>(true);
            m_Colliders = GetComponentsInChildren<Collider>(true);
        }

        void EnsureTargets()
        {
            if (m_Renderers == null || m_Renderers.Length == 0) CollectTargets();
        }

        void ApplyTranslucentMaterials()
        {
            ReleaseInstances();

            for (int i = 0; i < m_Renderers.Length; i++)
            {
                Renderer renderer = m_Renderers[i];
                if (renderer == null) continue;

                Material[] originals = renderer.sharedMaterials;
                Material[] instances = new Material[originals.Length];
                for (int j = 0; j < originals.Length; j++)
                {
                    if (originals[j] == null) continue;
                    instances[j] = new Material(originals[j]) { name = originals[j].name + "_Translucent" };
                    MakeTransparent(instances[j], translucentAlpha);
                }

                m_Originals.Add(originals);
                m_Instances.Add(instances);
                renderer.sharedMaterials = instances;
            }
        }

        void RestoreMaterials()
        {
            for (int i = 0; i < m_Instances.Count; i++)
            {
                Material[] instances = m_Instances[i];
                for (int j = 0; j < instances.Length; j++)
                {
                    if (instances[j] == null) continue;
                    if (Application.isPlaying) Destroy(instances[j]);
                    else DestroyImmediate(instances[j]);
                }
            }

            if (m_Instances.Count == m_Originals.Count)
            {
                int rendererIndex = 0;
                for (int i = 0; i < m_Renderers.Length && rendererIndex < m_Originals.Count; i++)
                {
                    Renderer renderer = m_Renderers[i];
                    if (renderer == null) continue;
                    renderer.sharedMaterials = m_Originals[rendererIndex];
                    rendererIndex++;
                }
            }

            ReleaseInstances();
            m_Originals.Clear();
        }

        void ReleaseInstances()
        {
            m_Instances.Clear();
        }

        static void MakeTransparent(Material material, float alpha)
        {
            material.SetOverrideTag("RenderType", "Transparent");
            material.SetFloat("_Surface", 1f);
            material.SetFloat("_Blend", 0f);
            material.SetFloat("_SrcBlend", (float)UnityEngine.Rendering.BlendMode.SrcAlpha);
            material.SetFloat("_DstBlend", (float)UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha);
            material.SetFloat("_ZWrite", 0f);
            material.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            material.DisableKeyword("_ALPHATEST_ON");
            material.renderQueue = (int)UnityEngine.Rendering.RenderQueue.Transparent;

            if (material.HasProperty("_BaseColor"))
            {
                Color color = material.GetColor("_BaseColor");
                color.a = alpha;
                material.SetColor("_BaseColor", color);
            }

            if (material.HasProperty("_Color"))
            {
                Color color = material.GetColor("_Color");
                color.a = alpha;
                material.SetColor("_Color", color);
            }
        }
    }
}
