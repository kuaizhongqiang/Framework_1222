// StaticLineObj 的 Inspector 扩展与编辑期预览：按直接子物体顺序填充控制点并重建管线网格。
// 文件内容：StaticLineObjEditor、StaticLinePreview。对应契约见 Assets/Scripts/Objects/LineObj/StaticLineObj.md。
using System.Collections.Generic;
using Framework.Runtime.Objects;
using Framework.Runtime.Objects.Interactives;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

// WHY: StaticLineObj 只在 Start 里建网格，编辑期看不到线；本扩展复用 RebuildLine 重建预览，
//      并把生成的预览网格标为 DontSave，避免写进场景或预制体资产。
/// <summary>StaticLineObj 的 Inspector 扩展：子物体自动填 points + 编辑期预览 + 手动重填/重建按钮。</summary>
[CustomEditor(typeof(StaticLineObj))]
public class StaticLineObjEditor : Editor
{
    void OnEnable()
    {
        var line = (StaticLineObj)target;
        StaticLinePreview.SyncPoints(line, false);
        StaticLinePreview.Rebuild(line, false);
    }

    public override void OnInspectorGUI()
    {
        var line = (StaticLineObj)target;

        int childCount = line.transform.childCount;
        if (childCount >= 2)
            EditorGUILayout.HelpBox($"检测到 {childCount} 个子物体：points 按 Hierarchy 顺序自动填充。", MessageType.Info);
        else if (line.Points == null || line.Points.Length < 2)
            EditorGUILayout.HelpBox("points 至少要有 2 个控制点（放到本物体下作为子物体即可自动填充）。", MessageType.Warning);

        DrawDefaultInspector();

        if (line.LineData.material == null)
            EditorGUILayout.HelpBox("lineData.material 为空：网格能生成，但 Scene 视图里看不见。", MessageType.Warning);

        GUILayout.Space(6);
        if (GUILayout.Button("按子物体重填 points"))
        {
            StaticLinePreview.SyncPoints(line, true);
            StaticLinePreview.Rebuild(line, true);
            Repaint();
        }
        if (GUILayout.Button("重建连线（编辑期预览）"))
            StaticLinePreview.Rebuild(line, true);
    }
}

/// <summary>编辑期连线预览驱动：按控制点与参数签名变化重建网格，并按子物体顺序同步 points。</summary>
[InitializeOnLoad]
static class StaticLinePreview
{
    const double ScanInterval = 0.1;

    static readonly List<StaticLineObj> s_Lines = new List<StaticLineObj>();
    static readonly Dictionary<StaticLineObj, ulong> s_Signatures = new Dictionary<StaticLineObj, ulong>();
    static readonly List<StaticLineObj> s_Dead = new List<StaticLineObj>();
    static double s_NextScan;
    static bool s_CacheDirty = true;
    static bool s_RepaintRequested;

    static StaticLinePreview()
    {
        EditorApplication.update += Tick;
        EditorApplication.hierarchyChanged += MarkCacheDirty;
        Undo.undoRedoPerformed += MarkCacheDirty;
        EditorSceneManager.sceneOpened += OnSceneOpened;
        SceneView.duringSceneGui += OnSceneGui;
    }

    static void MarkCacheDirty() => s_CacheDirty = true;

    static void OnSceneOpened(Scene scene, OpenSceneMode mode) => s_CacheDirty = true;

    static void Tick()
    {
        if (Application.isPlaying || EditorApplication.isPlayingOrWillChangePlaymode) return;
        if (EditorApplication.timeSinceStartup < s_NextScan) return;
        s_NextScan = EditorApplication.timeSinceStartup + ScanInterval;

        if (s_CacheDirty) RefreshCache();
        for (int i = 0; i < s_Lines.Count; i++)
        {
            SyncPoints(s_Lines[i], false);
            Rebuild(s_Lines[i], false);
        }

        if (s_RepaintRequested)
        {
            s_RepaintRequested = false;
            SceneView.RepaintAll();
        }
    }

    /// <summary>重建一根连线的编辑期预览网格；force 为 false 且签名未变时跳过。</summary>
    public static void Rebuild(StaticLineObj line, bool force)
    {
        if (!CanPreview(line)) return;

        ulong signature = Signature(line);
        if (!force && s_Signatures.TryGetValue(line, out ulong last) && last == signature) return;

        ReleasePreviewMesh(line);
        line.RebuildLine();

        var meshFilter = line.GetComponent<MeshFilter>();
        if (meshFilter != null && meshFilter.sharedMesh != null && !AssetDatabase.Contains(meshFilter.sharedMesh))
            meshFilter.sharedMesh.hideFlags = HideFlags.DontSave;

        s_Signatures[line] = signature;
        s_RepaintRequested = true;
    }

    /// <summary>按 Hierarchy 顺序把直接子物体填进 points；force 为 false 时只接管空数组或全为子物体的配置。</summary>
    public static void SyncPoints(StaticLineObj line, bool force)
    {
        if (!CanPreview(line)) return;

        Transform parent = line.transform;
        if (parent.childCount < 2) return;

        if (!force)
        {
            Transform[] points = line.Points;
            if (points != null && points.Length > 0)
            {
                if (!AllPointsAreChildren(parent, points)) return;
                if (MatchesChildren(parent, points)) return;
            }
        }

        WritePoints(line, GetChildPoints(parent));
    }

    static Transform[] GetChildPoints(Transform parent)
    {
        var children = new Transform[parent.childCount];
        for (int i = 0; i < children.Length; i++) children[i] = parent.GetChild(i);
        return children;
    }

    static bool MatchesChildren(Transform parent, Transform[] points)
    {
        if (points.Length != parent.childCount) return false;
        for (int i = 0; i < points.Length; i++)
            if (points[i] != parent.GetChild(i)) return false;
        return true;
    }

    static bool AllPointsAreChildren(Transform parent, Transform[] points)
    {
        for (int i = 0; i < points.Length; i++)
        {
            Transform point = points[i];
            if (point == null) continue;
            if (point.parent != parent) return false;
        }
        return true;
    }

    // WHY: 走 SerializedProperty 写数组，保证进 Undo 与脏标记。
    static void WritePoints(StaticLineObj line, Transform[] children)
    {
        Undo.RecordObject(line, "从子物体填充 points");

        var serialized = new SerializedObject(line);
        SerializedProperty points = serialized.FindProperty("points");
        if (points == null) return;

        points.arraySize = children.Length;
        for (int i = 0; i < children.Length; i++)
            points.GetArrayElementAtIndex(i).objectReferenceValue = children[i];
        serialized.ApplyModifiedProperties();
    }

    /// <summary>重建前丢掉上一版预览网格，避免每次改点都堆一张。</summary>
    static void ReleasePreviewMesh(StaticLineObj line)
    {
        LineDraw.ReleaseLine(line.gameObject);

        var meshFilter = line.GetComponent<MeshFilter>();
        if (meshFilter == null) return;
        Mesh mesh = meshFilter.sharedMesh;
        if (mesh == null || AssetDatabase.Contains(mesh)) return;
        meshFilter.sharedMesh = null;
        Object.DestroyImmediate(mesh);
    }

    static void RefreshCache()
    {
        s_CacheDirty = false;
        s_Lines.Clear();

        foreach (var line in Object.FindObjectsOfType<StaticLineObj>(true))
            s_Lines.Add(line);

        var stage = PrefabStageUtility.GetCurrentPrefabStage();
        if (stage != null && stage.prefabContentsRoot != null)
        {
            foreach (var line in stage.prefabContentsRoot.GetComponentsInChildren<StaticLineObj>(true))
                if (!s_Lines.Contains(line)) s_Lines.Add(line);
        }

        s_Dead.Clear();
        foreach (var pair in s_Signatures)
            if (pair.Key == null) s_Dead.Add(pair.Key);
        for (int i = 0; i < s_Dead.Count; i++) s_Signatures.Remove(s_Dead[i]);
        s_Dead.Clear();
    }

    static bool CanPreview(StaticLineObj line)
    {
        if (line == null) return false;
        if (Application.isPlaying || EditorApplication.isPlayingOrWillChangePlaymode) return false;
        if (EditorApplication.isCompiling || EditorApplication.isUpdating) return false;

        GameObject go = line.gameObject;
        if (!go.scene.IsValid()) return false;
        return PrefabStageUtility.GetPrefabStage(go) != null || !PrefabUtility.IsPartOfPrefabAsset(go);
    }

    static ulong Signature(StaticLineObj line)
    {
        ulong hash = 14695981039346656037UL;

        Transform[] points = line.Points;
        hash = Combine(hash, points == null ? -1 : points.Length);
        if (points != null)
        {
            for (int i = 0; i < points.Length; i++)
            {
                Transform point = points[i];
                if (point == null)
                {
                    hash = Combine(hash, -1);
                    continue;
                }
                Vector3 position = point.position;
                hash = Combine(hash, position.x);
                hash = Combine(hash, position.y);
                hash = Combine(hash, position.z);
            }
        }

        LineDrawData data = line.LineData;
        hash = Combine(hash, data.width);
        hash = Combine(hash, data.sectionSegments);
        hash = Combine(hash, data.RadialSegments);
        hash = Combine(hash, data.useBezier ? 1 : 0);
        hash = Combine(hash, data.bezierHandleScale);
        hash = Combine(hash, data.material == null ? 0 : data.material.GetInstanceID());
        hash = Combine(hash, data.bazierOffsetDirection.x);
        hash = Combine(hash, data.bazierOffsetDirection.y);
        hash = Combine(hash, data.bazierOffsetDirection.z);
        hash = Combine(hash, data.bazierOffsetDistance);
        return hash;
    }

    static ulong Combine(ulong hash, float value) => Combine(hash, value.GetHashCode());

    static ulong Combine(ulong hash, int value)
    {
        unchecked
        {
            hash ^= (uint)value;
            hash *= 1099511628211UL;
        }
        return hash;
    }

    static void OnSceneGui(SceneView view)
    {
        if (s_CacheDirty) RefreshCache();
        if (Event.current == null || Event.current.type != EventType.Repaint) return;

        Handles.color = Color.red;
        for (int i = 0; i < s_Lines.Count; i++)
        {
            StaticLineObj line = s_Lines[i];
            if (line == null) continue;
            Transform[] points = line.Points;
            if (points == null) continue;
            for (int j = 0; j < points.Length; j++)
            {
                Transform point = points[j];
                if (point == null) continue;
                Vector3 position = point.position;
                Handles.SphereHandleCap(0, position, Quaternion.identity,
                    HandleUtility.GetHandleSize(position) * 0.1f, EventType.Repaint);
            }
        }
    }
}
