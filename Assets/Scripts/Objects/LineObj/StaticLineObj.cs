// 静态连线物体：按控制点生成本物体上的管状网格；编辑期由 StaticLineObjEditor 驱动重建。
// 文件内容：StaticLineObj。对应契约见同级 StaticLineObj.md。
using System.Collections;
using UnityEngine;

namespace Framework.Runtime.Objects.Interactives
{
    /// <summary>静态连线物体：按控制点生成本物体上的管状网格；编辑期由 StaticLineObjEditor 驱动重建。</summary>
    public class StaticLineObj : InteractiveBase
    {
        // 序列化参数
        [SerializeField] string lineName;
        [SerializeField] LineDrawData lineData;
        [SerializeField] Transform[] points;
        [SerializeField] LinePointObj[] pointObjs;
        public bool isInitialized = false;

        // 私有参数
        MeshFilter meshFilter;
        MeshRenderer meshRenderer;

        // 公开参数
        /// <summary>线名（运行期 Awake 同步成物体名）。</summary>
        public string LineName => lineName;
        /// <summary>管线绘制参数。</summary>
        public LineDrawData LineData => lineData;
        /// <summary>路径控制点（取世界坐标）。</summary>
        public Transform[] Points => points;

        // 生命周期
        /// <summary>确保本物体挂有 MeshFilter / MeshRenderer，并同步线名。</summary>
        protected override void Awake()
        {
            base.Awake();
            if (!string.IsNullOrEmpty(lineName)) gameObject.name = lineName;
            meshFilter = GetComponent<MeshFilter>();
            if (meshFilter == null) meshFilter = gameObject.AddComponent<MeshFilter>();
            meshRenderer = GetComponent<MeshRenderer>();
            if (meshRenderer == null) meshRenderer = gameObject.AddComponent<MeshRenderer>();

            StartCoroutine(GetNameCoroutine());

            isInitialized = true;
        }

        /// <summary>补登记交互物，并按当前控制点重建一次连线。</summary>
        protected override void Start()
        {
            base.Start();
            RebuildLine();
        }

        /// <summary>销毁时释放本工具创建的独占网格，避免网格泄漏。</summary>
        protected override void OnDestroy()
        {
            base.OnDestroy();
            LineDraw.ReleaseLine(gameObject);
        }

        // Inspector 默认值：新建组件即带可用绘制参数与线名。
        void Reset()
        {
            lineName = gameObject.name;
            lineData = LineDrawData.CreateDefault();
        }

        // 公开方法
        // WHY: 网格必须写在本物体上（原实现另开一个根物体），否则编辑期预览和运行期各画一份。
        /// <summary>按当前控制点重建本物体上的管状网格（运行期 Start 与编辑期预览共用）。</summary>
        public void RebuildLine()
        {
            if (!TryCollectPoints(out Vector3[] vertices)) return;
            LineDraw.UpdateLine(gameObject, vertices, lineData);
        }

        // 私有方法
        // WHY: 网格跟随本物体 Transform，顶点必须是局部坐标；直接塞世界坐标会被二次变换。
        /// <summary>世界坐标控制点 → 本物体局部坐标；少于 2 点或有空引用时返回 false。</summary>
        bool TryCollectPoints(out Vector3[] vertices)
        {
            vertices = null;
            if (points == null || points.Length < 2)
            {
                ObjectLog.Warning($"[StaticLineObj] {name} 至少需要 2 个控制点，跳过连线");
                return false;
            }

            vertices = new Vector3[points.Length];
            for (int i = 0; i < points.Length; i++)
            {
                if (points[i] == null)
                {
                    ObjectLog.Warning($"[StaticLineObj] {name} 第 {i} 个控制点为空，跳过连线");
                    vertices = null;
                    return false;
                }
                vertices[i] = transform.InverseTransformPoint(points[i].position);
            }
            return true;
        }
        IEnumerator GetNameCoroutine()
        {
            if (points == null || points.Length == 0) yield break;

            while (!AllPointsReady())
            {
                yield return null;
            }

            lineName = $"Line_{pointObjs[0].gameObject.name}_{pointObjs[1].gameObject.name}";
            gameObject.name = lineName;
        }

        bool AllPointsReady()
        {
            if (pointObjs == null || pointObjs.Length == 0) return false;
            for (int i = 0; i < pointObjs.Length; i++)
            {
                if (pointObjs[i] == null || !pointObjs[i].isInitialized) return false;
            }
            return true;
        }
    }
}
