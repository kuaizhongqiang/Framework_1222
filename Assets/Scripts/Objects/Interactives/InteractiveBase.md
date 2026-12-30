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
Start()  TryRegister() again in case the input service registered after this object's Awake
OnDestroy()  UnsubscribeMouseEvents() -> TryUnregister()
OnInteraction(in InteractionEvent evt)  maps PointerDown/Up/Click to InvokeMoDown/Up/Click; gated by IsInteractable
SubscribeMouseEvents() / UnsubscribeMouseEvents()  private; wire / unwire Mo* to virtual hooks
TryRegister() / TryUnregister()  private; resolve IInputService via FoundationServices
GetObj`T`()  GetComponent`T`()
Mo*Event()  empty virtual hooks; subclasses override
InvokeMo*()  re-raise the matching event; called by input service or host

Notes:

- Registration uses `FoundationServices.Get<IInputService>()`; when the service is not yet ready, Start retries. The component needs a Collider on the same GameObject to be picked by the default camera raycast picker.
- There is no highlight service: MoEnter / MoExit are the only hooks a host gets.
- Subclasses overriding Awake/OnDestroy/Start must call base.
