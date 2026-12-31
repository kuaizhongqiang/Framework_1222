# Contract: InteractiveBase

Role: base of every clickable object; implements `IInteractable`, registers with `IInputService` and turns interaction events into Mo* events and virtual hooks. Hover presentation is not part of the framework: a host that wants highlight subscribes to MoEnter / MoExit.

Fields:
interactableId:string  [SerializeField] optional explicit id; defaults to gameObject.name
isInteractable:bool  [SerializeField] default true; runtime switch, registration follows it
MoEnter / MoExit / MoClick / MoClickRight / MoClickDouble / MoDown / MoUp:event Action  pointer events (MoMove is `Action<Vector2>`)
InteractableId  registration key
IsInteractable  get/set gate; false == unregistered from IInputService

Methods:
Awake()  SubscribeMouseEvents() -> TryRegister()
OnEnable()  TryRegister() again after reactivation
Start()  TryRegister() again in case the input service registered after this object's Awake
OnDisable()  TryUnregister() so a disabled object is no longer picked
OnDestroy()  UnsubscribeMouseEvents() -> TryUnregister()
OnInteraction(in InteractionEvent evt)  maps PointerEnter/Exit/Down/Up/Click to InvokeMoEnter/Exit/Down/Up/Click; gated by IsInteractable
SubscribeMouseEvents() / UnsubscribeMouseEvents()  private; wire / unwire Mo* to virtual hooks
TryRegister() / TryUnregister()  private; resolve IInputService via FoundationServices
GetObj`T`()  GetComponent`T`()
Mo*Event()  empty virtual hooks; subclasses override
InvokeMo*()  re-raise the matching event; called by the input service pipeline or host

Notes:

- Registration uses `FoundationServices.Get<IInputService>()`; when the service is not yet ready, Start retries. The default camera raycast picker matches a hit Collider to the nearest registered ancestor, so colliders on the GameObject or on any of its children are picked; for nested interactables the deepest registered one wins.
- Hover: the input service tracks the per-frame pick result and emits PointerEnter / PointerExit through the same `OnInteraction` + `Interaction` pipeline (exit before enter when the target switches); a hover target that unregisters is cleared silently.
- MoClickRight / MoClickDouble / MoMove stay host-triggered: the input service polls only the left button, position and keys.
- There is no highlight service: MoEnter / MoExit are the only hooks a host gets.
- Subclasses overriding Awake/OnDestroy/Start/OnEnable/OnDisable must call base.
