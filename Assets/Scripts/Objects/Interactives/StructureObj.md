# Contract: StructureObj

Role: one interactive outdoor-unit component — highlights on hover / selection, raises the component selection request on click, carries its own push-in camera and is the object the manager writes visibility / translucency onto.

Fields:
partId:string  join key; must equal ProjectData `taskStructureListData.parts[].partId` (e.g. `body`) — the scene nodes are import-generated names, so the node path is NOT usable as a key
cam:CinemachineVirtualCamera  the component's own camera; switched off in Awake, switched on by the manager on selection
zoomInStartFov / zoomInTargetFov / zoomInDuration:float  push-in 60 → 42 over 0.5s
translucentAlpha:float  opacity used by the translucent mode, default 0.35
zoomInAnim:Coroutine  private; handle of the running push-in
m_Renderers / m_Colliders  private; renderers and colliders of the component subtree, collected in Awake
m_Originals / m_Instances:List<Material[]>  private; original shared materials and the runtime translucent instances
m_IsTranslucent:bool  private; current translucent state

Properties:
PartId:string  join key (never derived from the node name)
Cam:CinemachineVirtualCamera  the component camera, handed to StructureRoomDynamicMgr
IsTranslucent:bool  whether the translucent material set is currently applied

Methods:
Awake()  base.Awake(), validates cam / partId, switches its own camera off, collects renderers / colliders, then HighlightInit()
MoEnterEvent() / MoExitEvent()  toggle the HighlightPlus effect
MoClickEvent()  publishes StructureSelectRequestEvent(PartId) so a 3D click enters the same selection path as a row click
SetVisible(bool)  public; toggles every renderer **and** collider and drops the highlight when hiding
SetTranslucent(bool)  public; swaps in runtime transparent material instances (URP `_Surface` / blend / `ZWrite` / keyword / render queue + alpha) or restores the original shared materials
SetSelectedHighlight(bool)  public; the selection highlight shares the same HighlightPlus profile as hover
SetZoomInAnim()  public; plays one push-in, re-called interrupts the previous one
CollectTargets / EnsureTargets / ApplyTranslucentMaterials / RestoreMaterials / MakeTransparent  private helpers
ZoomIn()  private coroutine; lerps from the fixed start FOV with a cubic ease-out 1-(1-t)^3

Notes:
- `partId` is the only stable key: the five component nodes under `StructureRoomDynamicMgr/ObjRoot/0` are named `1`, `2`, `1_1`, `2_2` … by the model import.
- Materials are per-component runtime copies: `sharedMaterial` is never mutated, because several components share the same scene material and a direct alpha write would tint all of them.
- The component does not decide *who* is visible / translucent: `StructureRoomDynamicMgr` computes the modes and calls these setters; the list panel only raises events.
