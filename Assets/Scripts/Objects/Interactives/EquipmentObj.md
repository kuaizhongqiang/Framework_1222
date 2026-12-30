# Contract: EquipmentObj

Role: one interactive device in the equipment room — carries its own Cinemachine camera, raises highlight on hover and is the node the list / detail windows address by name; only the device activated from the list reacts to the mouse (2026-10-29).

Fields:
cam:CinemachineVirtualCamera  the device's own camera; switching cameras SetActive()s this node (missing = error at Awake)
zoomInStartFov:float  push-in start FOV, 60
zoomInTargetFov:float  push-in end FOV, 42
zoomInDuration:float  push-in duration, 0.5s
id:string  private; captured from the GameObject name in Awake
zoomInAnim:Coroutine  private; handle of the running push-in

Properties:
Id:string  the device name (= GameObject name, must equal the ProjectData model key)
Cam:CinemachineVirtualCamera  the device camera handed to EquipmentRoomDynamicMgr
IsInteractable:bool  inherited gate, default true; EquipmentRoomDynamicMgr switches it off for every device at scene entry and on for the selected one only

Methods:
Awake()  base.Awake(), caches id, logs an error when cam is missing, then HighlightInit()
SetActivated(bool)  public; writes `IsInteractable` (false also drops a running highlight) — the single-choice activation gate driven by EquipmentRoomDynamicMgr
MoEnterEvent()  highlight on hover
MoExitEvent()  clears the highlight
MoClickEvent()  publishes EquipmentPreviewRequestEvent(Id) (open the standalone preview); it no longer re-selects anything, so a 3D click cannot replay the camera push-in
SetZoomInAnim()  public; plays one push-in (start → target FOV over duration), re-called interrupts the previous one
ZoomIn()  private coroutine; lerps from the fixed start FOV (never from the current value, which would never reach the target) with a cubic ease-out 1-(1-t)^3, so the push starts fast and settles

Notes:
- The GameObject name is the join key: EquipmentListController puts the ProjectData model key into EquipmentRowData.prefabKey / infoPrefabKey, and EquipmentRoomDynamicMgr matches those against the node names collected under interactiveRoot / showObjRoot.
- `SetActivated` relies on the 2026-10-29 `InteractiveBase` change (Mo* subscription decoupled from `isInteractable`): GlobalInteractiveMgr drops the dispatch for a device with `IsInteractable == false`, so a deactivated device receives neither MoEnter nor MoClick — no extra check is needed inside the hooks.
- Renaming a device node breaks the camera / show-model lookup, so rename the JSON key too.
