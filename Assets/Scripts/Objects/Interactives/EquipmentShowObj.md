# Contract: EquipmentShowObj

Role: registration marker for one placeholder model under the equipment room's show root — it exists only so the object is an `InteractiveBase`; it declares no behaviour.

Fields:
(none)

Methods:
(none beyond the inherited `InteractiveBase` registration and the empty `Mo*Event()` hooks)

Notes:
- `EquipmentRoomDynamicMgr` collects the show-root children by node name and switches them with `SetActive`; nothing reads this component at runtime, so adding logic here would duplicate the manager.
- Hover / click on a placeholder model is meaningless (the interactive copy is the `EquipmentObj` under the interaction root), so all `Mo*Event()` hooks must stay empty.
