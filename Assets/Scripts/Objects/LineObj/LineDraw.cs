// 管状网格绘制工具 — 给定局部控制点序列与配置参数，生成闭合圆管网格并写入目标物体的 MeshFilter。
// 文件内容：LineDrawData、LineDraw。移植自 VRF 的管状算法（VRF.Utils.LineDraw），适配 Framework.Runtime.Objects。
// 对应契约见同级 StaticLineObj.md；运行期与编辑期预览共用本工具。
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Objects
{
    /// <summary>
    /// 管状网格绘制工具 — 把局部坐标控制点序列沿 Catmull-Rom 或分段三次贝塞尔路径采样，
    /// 以平行传输框架生成闭合圆管截面，写入目标 GameObject 的 MeshFilter/MeshRenderer。
    /// 独立工具类，任何模块均可调用，无需挂载到场景对象。
    /// </summary>
    public static class LineDraw
    {
        // 私有参数
        // WHY: 重建网格是高频路径，复用工作区数组降低 GC；嵌套调用时回退为新分配以保证正确性。
        static Vector3[] s_ScratchVertices;
        static Vector3[] s_ScratchNormals;
        static Vector2[] s_ScratchUv;
        static int[] s_ScratchTriangles;
        static float[] s_ScratchArcLengths;
        static Vector3[] s_ScratchTangents;
        static int s_ScratchDepth;

        // WHY: MeshFilter 的网格引用会被 Instantiate 复制（副本与模板指向同一张 Mesh），预制体自带的
        //      网格也可能被多个对象共用；一旦复用这种共享网格，多条线就会互相覆盖顶点，只剩最后一条可见。
        static readonly Dictionary<GameObject, Mesh> s_OwnedMeshes = new Dictionary<GameObject, Mesh>();
        static readonly List<KeyValuePair<GameObject, Mesh>> s_DeadEntries = new List<KeyValuePair<GameObject, Mesh>>();

        // 公开方法
        /// <summary>创建并返回一根带管状网格的物体；控制点不足 2 个时返回 null。</summary>
        /// <param name="name">生成对象的名称。</param>
        /// <param name="points">路径控制点序列（局部坐标，至少 2 个点：起点, 途经点..., 终点）。</param>
        /// <param name="data">管线绘制参数。</param>
        public static GameObject CreateLine(string name, Vector3[] points, LineDrawData data)
        {
            if (!ValidatePoints(points)) return null;

            var go = new GameObject(name, typeof(MeshFilter), typeof(MeshRenderer));
            return RebuildMesh(go, points, data);
        }

        /// <summary>更新已有管线的控制点和/或参数，重建管状网格后写入原 GameObject。</summary>
        /// <param name="lineObj">目标管线物体。</param>
        /// <param name="points">新的控制点序列（局部坐标）。</param>
        /// <param name="data">新的绘制参数。</param>
        /// <returns>传入的 lineObj（方便链式调用）；参数非法时为 null。</returns>
        public static GameObject UpdateLine(GameObject lineObj, Vector3[] points, LineDrawData data)
        {
            if (lineObj == null)
            {
                ObjectLog.Error("[LineDraw] LineDraw.UpdateLine: lineObj 不能为 null");
                return null;
            }
            if (!ValidatePoints(points)) return lineObj;

            if (lineObj.GetComponent<MeshFilter>() == null)
                lineObj.AddComponent<MeshFilter>();
            if (lineObj.GetComponent<MeshRenderer>() == null)
                lineObj.AddComponent<MeshRenderer>();

            return RebuildMesh(lineObj, points, data);
        }

        /// <summary>释放本工具为该物体独占创建的网格；预制体自带或他处共享的网格不会被销毁。</summary>
        public static void ReleaseLine(GameObject lineObj)
        {
            if (lineObj == null) return;
            Mesh owned;
            if (!s_OwnedMeshes.TryGetValue(lineObj, out owned)) return;
            s_OwnedMeshes.Remove(lineObj);
            if (owned == null) return;

            var mf = lineObj.GetComponent<MeshFilter>();
            if (mf != null && mf.sharedMesh == owned) mf.sharedMesh = null;
            DestroyMesh(owned);
        }

        // 工具方法
        static bool ValidatePoints(Vector3[] points)
        {
            if (points == null || points.Length < 2)
            {
                ObjectLog.Error("[LineDraw] 至少需要 2 个控制点");
                return false;
            }
            return true;
        }

        static GameObject RebuildMesh(GameObject go, Vector3[] controlPoints, LineDrawData data)
        {
            Vector3[] path = GeneratePath(controlPoints, data);
            ApplyTubeMesh(go, path, data);
            return go;
        }

        // 路径生成：Catmull-Rom 样条与分段三次贝塞尔二选一（LineDrawData.useBezier）。
        // 两者都经过所有控制点；偏移非零时以 sin² 混合在段中点达到最大，端点平滑过渡。

        static Vector3[] GeneratePath(Vector3[] controlPoints, LineDrawData data)
        {
            int segmentCount = controlPoints.Length - 1;
            int samplesPerSegment = Mathf.Max(1, data.sectionSegments / segmentCount);
            int totalSamples = samplesPerSegment * segmentCount + 1;

            var path = new Vector3[totalSamples];

            // WHY: 首尾用镜像点，保证边界段的切线自然连续。
            var extended = new Vector3[controlPoints.Length + 2];
            extended[0] = controlPoints[0] + (controlPoints[0] - controlPoints[1]);
            for (int i = 0; i < controlPoints.Length; i++)
                extended[i + 1] = controlPoints[i];
            extended[extended.Length - 1] = controlPoints[controlPoints.Length - 1] +
                (controlPoints[controlPoints.Length - 1] - controlPoints[controlPoints.Length - 2]);

            Vector3 offset = data.bazierOffsetDirection == Vector3.zero
                ? Vector3.zero
                : data.bazierOffsetDirection.normalized * data.bazierOffsetDistance;
            bool useDisplacement = offset != Vector3.zero;

            // WHY: bezierHandleScale 是后加字段，老数据反序列化出来是 0；按 1 兜底，否则手柄长度为 0 会退化成直线。
            float handleScale = data.bezierHandleScale > 0f ? data.bezierHandleScale : 1f;

            int idx = 0;
            for (int i = 0; i < segmentCount; i++)
            {
                Vector3 p0 = extended[i];
                Vector3 p1 = extended[i + 1];
                Vector3 p2 = extended[i + 2];
                Vector3 p3 = extended[i + 3];

                // 每段只算一次手柄（贝塞尔分支才需要）
                Vector3 handle1 = p1;
                Vector3 handle2 = p2;
                if (data.useBezier)
                {
                    float chord = Vector3.Distance(p1, p2);
                    handle1 = p1 + (p2 - p0).normalized * (chord * handleScale / 3f);
                    handle2 = p2 - (p3 - p1).normalized * (chord * handleScale / 3f);
                }

                for (int s = 0; s < samplesPerSegment; s++)
                {
                    float t = (float)s / samplesPerSegment;
                    Vector3 point = data.useBezier
                        ? CubicBezier(p1, handle1, handle2, p2, t)
                        : CatmullRom(p0, p1, p2, p3, t);

                    if (useDisplacement)
                    {
                        // sin² 混合：端点处位移=0 且导数为0 → G1 连续
                        float blend = Mathf.Sin(Mathf.PI * t);
                        point += offset * blend * blend;
                    }

                    path[idx++] = point;
                }
            }

            path[idx] = controlPoints[controlPoints.Length - 1];
            return path;
        }

        /// <summary>三次贝塞尔求值（Bernstein 展开式），返回 p0→p3 之间 t 处的点。</summary>
        static Vector3 CubicBezier(Vector3 p0, Vector3 p1, Vector3 p2, Vector3 p3, float t)
        {
            float u = 1f - t;
            float u2 = u * u;
            float t2 = t * t;
            return u2 * u * p0
                + 3f * u2 * t * p1
                + 3f * u * t2 * p2
                + t2 * t * p3;
        }

        /// <summary>Catmull-Rom 样条插值（张力 0.5），返回 p1→p2 之间 t 处的点。</summary>
        static Vector3 CatmullRom(Vector3 p0, Vector3 p1, Vector3 p2, Vector3 p3, float t)
        {
            float t2 = t * t;
            float t3 = t2 * t;
            float s = 0.5f;
            return s * (2f * p1
                + (-p0 + p2) * t
                + (2f * p0 - 5f * p1 + 4f * p2 - p3) * t2
                + (-p0 + 3f * p1 - 3f * p2 + p3) * t3);
        }

        // 管状网格构建
        // WHY: 只有最外层重建才能复用共享缓冲，嵌套重建时内层复用会把外层还没赋值进网格的数据冲掉。
        static void ApplyTubeMesh(GameObject go, Vector3[] path, LineDrawData data)
        {
            bool canReuseScratch = s_ScratchDepth == 0;
            s_ScratchDepth++;
            try
            {
                ApplyTubeMeshCore(go, path, data, canReuseScratch);
            }
            finally
            {
                s_ScratchDepth--;
            }
        }

        static void ApplyTubeMeshCore(GameObject go, Vector3[] path, LineDrawData data, bool canReuseScratch)
        {
            int pathLen = path.Length;
            int radial = Mathf.Max(3, data.RadialSegments);
            float radius = data.width * 0.5f;

            int vertexCount = pathLen * radial;
            int triCount = (pathLen - 1) * radial * 6;

            Vector3[] vertices = GetScratch(canReuseScratch, ref s_ScratchVertices, vertexCount);
            Vector3[] normals = GetScratch(canReuseScratch, ref s_ScratchNormals, vertexCount);
            Vector2[] uv = GetScratch(canReuseScratch, ref s_ScratchUv, vertexCount);
            int[] triangles = GetScratch(canReuseScratch, ref s_ScratchTriangles, triCount);
            float[] arcLengths = GetScratch(canReuseScratch, ref s_ScratchArcLengths, pathLen);

            arcLengths[0] = 0f;
            for (int i = 1; i < pathLen; i++)
                arcLengths[i] = arcLengths[i - 1] + Vector3.Distance(path[i], path[i - 1]);
            float totalLength = arcLengths[pathLen - 1];

            // 切线一次算好，供逐帧传递的截面框架使用（重合点会得到零向量，沿用上一点切线）
            Vector3[] tangents = GetScratch(canReuseScratch, ref s_ScratchTangents, pathLen);
            for (int i = 0; i < pathLen; i++)
            {
                Vector3 tangent = ComputeTangent(path, i);
                tangents[i] = tangent.sqrMagnitude > 1e-8f
                    ? tangent
                    : (i > 0 ? tangents[i - 1] : Vector3.forward);
            }

            // 平行传输框架（rotation minimizing frame）：首帧取任意不退化法线，之后每帧把上一帧法线按
            // 相邻切线的最小旋转带过来。WHY: 每帧独立 LookRotation(tangent, up) 在竖直段（切线贴近 up）
            // 会让 up 退化、roll 突跳 180°，截面在两点之间翻转 → 管身拧麻花。
            Vector3 frameNormal = ComputeInitialNormal(tangents[0]);
            for (int i = 0; i < pathLen; i++)
            {
                Vector3 tangent = tangents[i];

                if (i > 0) frameNormal = Quaternion.FromToRotation(tangents[i - 1], tangent) * frameNormal;
                frameNormal = Orthogonalize(frameNormal, tangent); // 去掉径向漂移，保持与切线正交
                Vector3 frameBinormal = Vector3.Cross(tangent, frameNormal);

                float v = totalLength > 0f ? arcLengths[i] / totalLength : (float)i / (pathLen - 1);

                for (int j = 0; j < radial; j++)
                {
                    float angle = 2f * Mathf.PI * j / radial;
                    Vector3 radialDir = frameNormal * Mathf.Cos(angle) + frameBinormal * Mathf.Sin(angle);

                    int idx = i * radial + j;
                    vertices[idx] = path[i] + radialDir * radius;
                    normals[idx] = radialDir; // 法线 = 径向方向（框架正交归一，已是单位向量）
                    uv[idx] = new Vector2((float)j / radial, v);
                }
            }

            int t = 0;
            for (int i = 0; i < pathLen - 1; i++)
            {
                for (int j = 0; j < radial; j++)
                {
                    int bl = i * radial + j;
                    int br = i * radial + (j + 1) % radial;
                    int tl = (i + 1) * radial + j;
                    int tr = (i + 1) * radial + (j + 1) % radial;

                    triangles[t++] = bl;
                    triangles[t++] = br;
                    triangles[t++] = tl;

                    triangles[t++] = br;
                    triangles[t++] = tr;
                    triangles[t++] = tl;
                }
            }

            var mf = go.GetComponent<MeshFilter>();
            var mr = go.GetComponent<MeshRenderer>();
            Mesh mesh = AcquireMesh(go, mf);

            mesh.vertices = vertices;
            mesh.normals = normals;
            mesh.uv = uv;
            mesh.triangles = triangles;
            mesh.RecalculateBounds();

            // 必须写 sharedMaterial：写 material 会在运行期实例化一份材质并写进对象，
            // 导致同材质的连线各自持有一份副本（且可能把实例材质残留进场景）。
            mr.sharedMaterial = data.material;
        }

        // 网格所有权
        /// <summary>取得本对象用于绘线的独占网格：是自己的就清空复用，否则换一张新的，避免多条线写进同一张网格互相覆盖。</summary>
        static Mesh AcquireMesh(GameObject go, MeshFilter mf)
        {
            Mesh mesh = mf.sharedMesh;
            if (mesh != null && s_OwnedMeshes.TryGetValue(go, out Mesh owned) && owned == mesh)
            {
                mesh.Clear();
                return mesh;
            }

            mesh = new Mesh { name = go.name + "_LineMesh" };
            s_OwnedMeshes[go] = mesh;
            mf.sharedMesh = mesh;
            PruneDestroyed();
            return mesh;
        }

        /// <summary>清理已销毁对象残留的记账，防止表格随时间增长。</summary>
        static void PruneDestroyed()
        {
            if (s_OwnedMeshes.Count == 0) return;

            foreach (var kv in s_OwnedMeshes)
            {
                if (kv.Key == null) s_DeadEntries.Add(kv);
            }
            if (s_DeadEntries.Count == 0) return;

            for (int i = 0; i < s_DeadEntries.Count; i++)
            {
                s_OwnedMeshes.Remove(s_DeadEntries[i].Key);
                DestroyMesh(s_DeadEntries[i].Value);
            }
            s_DeadEntries.Clear();
        }

        /// <summary>销毁运行期创建的网格资源（编辑期用 DestroyImmediate，运行期用 Destroy）。</summary>
        static void DestroyMesh(Mesh mesh)
        {
            if (mesh == null) return;
            if (Application.isPlaying) Object.Destroy(mesh);
            else Object.DestroyImmediate(mesh);
        }

        static T[] GetScratch<T>(bool canReuse, ref T[] scratch, int size)
        {
            if (!canReuse || scratch == null || scratch.Length != size)
                scratch = new T[size];
            return scratch;
        }

        static Vector3 ComputeTangent(Vector3[] path, int index)
        {
            if (path.Length == 1) return Vector3.forward;

            if (index == 0)
                return (path[1] - path[0]).normalized;
            if (index == path.Length - 1)
                return (path[index] - path[index - 1]).normalized;

            return (path[index + 1] - path[index - 1]).normalized;
        }

        static Vector3 ComputeInitialNormal(Vector3 tangent)
        {
            Vector3 reference = Mathf.Abs(Vector3.Dot(tangent, Vector3.up)) < 0.9f ? Vector3.up : Vector3.right;
            Vector3 normal = Vector3.Cross(reference, tangent);
            if (normal.sqrMagnitude < 1e-8f) normal = Vector3.Cross(Vector3.forward, tangent);
            return normal.normalized;
        }

        static Vector3 Orthogonalize(Vector3 normal, Vector3 tangent)
        {
            normal -= Vector3.Dot(normal, tangent) * tangent;
            return normal.sqrMagnitude > 1e-8f ? normal.normalized : ComputeInitialNormal(tangent);
        }
    }

    // 数据模型
    /// <summary>管线绘制参数：控制直径、采样密度、曲线算法、材质与 sin² 侧向鼓包。</summary>
    [System.Serializable]
    public struct LineDrawData
    {
        // 公开参数
        /// <summary>管道直径。</summary>
        [Tooltip("管道直径")] public float width;
        /// <summary>沿路径采样总段数，自动均分到每对控制点之间。</summary>
        [Tooltip("沿路径采样段数（总段数，自动均分到每对控制点之间）")] public int sectionSegments;
        /// <summary>截面圆周分段数（不小于 3）。</summary>
        [Tooltip("截面圆周分段数（≥3，越大越圆润）")] public int RadialSegments;
        /// <summary>曲线算法开关：勾选 = 分段三次贝塞尔，不勾 = 均匀 Catmull-Rom 样条。</summary>
        [Tooltip("曲线算法开关：勾选 = 分段三次贝塞尔；不勾 = 均匀 Catmull-Rom 样条")] public bool useBezier;
        /// <summary>贝塞尔手柄长度系数；≤0 按 1 处理。仅 useBezier 生效。</summary>
        [Tooltip("贝塞尔手柄长度系数：1 = 弦长 1/3（默认），越大越松；≤0 按 1 处理。仅 useBezier 生效")] public float bezierHandleScale;
        /// <summary>管线材质；为空时网格能生成但不可见。</summary>
        public Material material;
        /// <summary>侧向鼓包方向（sin² 位移，非零时启用弯曲，归一化后乘以偏移距离）。</summary>
        [Tooltip("侧向鼓包方向（sin² 位移，不是手柄；非零时启用弯曲，整条线朝同一侧，归一化后乘以偏移距离）")] public Vector3 bazierOffsetDirection;
        /// <summary>侧向鼓包距离。</summary>
        [Tooltip("侧向鼓包距离")] public float bazierOffsetDistance;

        // 静态方法
        /// <summary>返回 Inspector 可用的默认绘制参数。</summary>
        public static LineDrawData CreateDefault()
        {
            return new LineDrawData
            {
                width = 0.05f,
                sectionSegments = 30,
                RadialSegments = 12,
                useBezier = true,
                bezierHandleScale = 1f
            };
        }
    }
}
