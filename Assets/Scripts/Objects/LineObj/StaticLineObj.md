# Contract: StaticLineObj

Role: static line object; builds one tube mesh on its own GameObject from `points` (world positions) in `Start`, and the editor-side preview rebuilds the same mesh through `RebuildLine()`.

Namespace: `Framework.Runtime.Objects.Interactives` (base `InteractiveBase` implements `Framework.Runtime.Foundation.IInteractable`).

Fields:
lineName:string  [SerializeField] line name; Awake copies it onto the GameObject name
lineData:LineDrawData  [SerializeField] tube parameters in `LineDraw.cs` (width / sectionSegments / RadialSegments / useBezier + bezierHandleScale / material / sin² bulge)
points:Transform[]  [SerializeField] path control points; fewer than 2 -> no mesh; edit time it is auto-filled from the direct children of this object in sibling order
LineName / LineData / Points  read-only accessors for the editor preview
meshFilter / meshRenderer  fetched or added in Awake

Methods:
Awake()  base.Awake -> rename to lineName -> ensure MeshFilter + MeshRenderer on this object
Start()  base.Start -> RebuildLine()
OnDestroy()  base.OnDestroy -> LineDraw.ReleaseLine(gameObject)
Reset()  default lineName and LineDrawData.CreateDefault()
RebuildLine()  world points -> local points -> LineDraw.UpdateLine(gameObject, ...)
TryCollectPoints(out Vector3[])  converts each point with transform.InverseTransformPoint; false when count < 2 or a point is null

Notes:

- The mesh is written to **this** object's MeshFilter so edit-time preview and runtime draw the same thing.
- Vertices must be local space: the mesh follows this object's transform, feeding world positions would transform them twice.
- Edit-time rebuild lives in `Assets/Editor/Tools/StaticLineObjEditor.cs`; it marks the generated mesh `HideFlags.DontSave`, so a closed / replayed scene rebuilds it here.
- Authoring convention: put the path as direct child empties of this object - the editor fills `points` from them, so the array rarely has to be dragged by hand. Runtime never re-reads the children, only the serialized `points`.
- Warnings are emitted via `ObjectLog` (delegating to `IFoundationLogger`).
