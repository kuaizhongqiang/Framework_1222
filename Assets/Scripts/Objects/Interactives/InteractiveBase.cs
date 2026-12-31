// 可交互场景物基类：实现底座 IInteractable，把输入服务的交互事件转成 Mo* 事件与虚钩子。
// 文件内容：InteractiveBase。对应设计见 docs/design/01-foundation.md §3.4.3。
using System;
using Framework.Runtime.Foundation;
using UnityEngine;
using HighlightPlus;

namespace Framework.Runtime.Objects.Interactives
{
    /// <summary>
    /// 可交互物基类：登记到底座 <see cref="IInputService"/>，接收进入/离开/按下/抬起/点击事件并转发到 Mo* 钩子；
    /// 悬停高亮等表现由宿主订阅 Mo* 自行实现，本框架不内置高亮表现。
    /// </summary>
    public abstract class InteractiveBase : MonoBehaviour, IInteractable
    {
        // 公开参数
        /// <summary>交互对象标识（注册键）；未配置时取物体名。</summary>
        public string InteractableId
        {
            get { return string.IsNullOrEmpty(interactableId) ? gameObject.name : interactableId; }
        }

        // WHY: 登记状态与 isInteractable 解耦 —— 运行期切换时即时登记/注销，避免关闭过的物体再也收不到事件。
        /// <summary>是否可交互（Inspector 可配、运行期可切）；为 false 时不登记到输入服务。</summary>
        public bool IsInteractable
        {
            get { return isInteractable; }
            set
            {
                if (isInteractable == value) return;
                isInteractable = value;
                if (isInteractable) TryRegister();
                else TryUnregister();
            }
        }

        // 事件
        /// <summary>指针进入（由输入服务悬停跟踪触发）。</summary>
        public event Action MoEnter;
        /// <summary>指针离开（由输入服务悬停跟踪触发）。</summary>
        public event Action MoExit;
        /// <summary>点击。</summary>
        public event Action MoClick;
        /// <summary>右键点击（由宿主触发）。</summary>
        public event Action MoClickRight;
        /// <summary>双击（由宿主触发）。</summary>
        public event Action MoClickDouble;
        /// <summary>指针按下。</summary>
        public event Action MoDown;
        /// <summary>指针抬起。</summary>
        public event Action MoUp;
        /// <summary>指针移动（由宿主拖拽逻辑触发）。</summary>
        public event Action<Vector2> MoMove;

        // 序列化参数
        [SerializeField] string interactableId;
        [SerializeField] protected bool isInteractable = true;

        // 私有参数
        bool _registered;

        // 生命周期
        /// <summary>绑定 Mo* 虚钩子并尝试登记到输入服务。</summary>
        protected virtual void Awake()
        {
            SubscribeMouseEvents();
            TryRegister();
        }

        // WHY: 输入服务可能在其它物体的 Awake 中才完成定位器注册，Start 补登记一次。
        /// <summary>补一次交互物登记，覆盖服务 Awake 晚于本物体的情况。</summary>
        protected virtual void Start()
        {
            TryRegister();
        }

        /// <summary>物体重新激活时补登记，恢复交互事件接收。</summary>
        protected virtual void OnEnable()
        {
            TryRegister();
        }

        // WHY: 物体禁用后 Collider 与拾取表仍在，立即注销避免隐形物体仍被射线命中。
        /// <summary>物体禁用时立即注销。</summary>
        protected virtual void OnDisable()
        {
            TryUnregister();
        }

        /// <summary>解绑虚钩子并从输入服务注销。</summary>
        protected virtual void OnDestroy()
        {
            UnsubscribeMouseEvents();
            TryUnregister();
        }

        // 公开方法
        /// <summary>接收底座输入服务派发的交互事件。</summary>
        public void OnInteraction(in InteractionEvent evt)
        {
            if (!isInteractable) return;

            switch (evt.Kind)
            {
                case InteractionKind.PointerEnter:
                    InvokeMoEnter();
                    break;
                case InteractionKind.PointerExit:
                    InvokeMoExit();
                    break;
                case InteractionKind.PointerDown:
                    InvokeMoDown();
                    break;
                case InteractionKind.PointerUp:
                    InvokeMoUp();
                    break;
                case InteractionKind.Click:
                    InvokeMoClick();
                    break;
            }
        }

        /// <summary>取本物体上的组件（射线拾取要求同物体挂有 Collider）。</summary>
        public T GetObj<T>() where T : Component
        {
            return GetComponent<T>();
        }

        // 事件触发（供输入服务或宿主调用）
        /// <summary>触发指针进入。</summary>
        public void InvokeMoEnter() => MoEnter?.Invoke();
        /// <summary>触发指针离开。</summary>
        public void InvokeMoExit() => MoExit?.Invoke();
        /// <summary>触发点击。</summary>
        public void InvokeMoClick() => MoClick?.Invoke();
        /// <summary>触发右键点击。</summary>
        public void InvokeMoClickRight() => MoClickRight?.Invoke();
        /// <summary>触发双击。</summary>
        public void InvokeMoClickDouble() => MoClickDouble?.Invoke();
        /// <summary>触发指针按下。</summary>
        public void InvokeMoDown() => MoDown?.Invoke();
        /// <summary>触发指针抬起。</summary>
        public void InvokeMoUp() => MoUp?.Invoke();
        /// <summary>触发指针移动。</summary>
        public void InvokeMoMove(Vector2 delta) => MoMove?.Invoke(delta);

        // 虚钩子
        /// <summary>指针进入虚钩子。</summary>
        protected virtual void MoEnterEvent() { }
        /// <summary>指针离开虚钩子。</summary>
        protected virtual void MoExitEvent() { }
        /// <summary>点击虚钩子。</summary>
        protected virtual void MoClickEvent() { }
        /// <summary>右键点击虚钩子。</summary>
        protected virtual void MoClickRightEvent() { }
        /// <summary>双击虚钩子。</summary>
        protected virtual void MoClickDoubleEvent() { }
        /// <summary>指针按下虚钩子。</summary>
        protected virtual void MoDownEvent() { }
        /// <summary>指针抬起虚钩子。</summary>
        protected virtual void MoUpEvent() { }
        /// <summary>指针移动虚钩子。</summary>
        protected virtual void MoMoveEvent(Vector2 pos) { }

        // 私有方法
        /// <summary>把 Mo* 接到虚钩子上（先减后加，避免重复订阅）。</summary>
        void SubscribeMouseEvents()
        {
            UnsubscribeMouseEvents();

            MoEnter += MoEnterEvent;
            MoExit += MoExitEvent;
            MoClick += MoClickEvent;
            MoClickRight += MoClickRightEvent;
            MoClickDouble += MoClickDoubleEvent;
            MoDown += MoDownEvent;
            MoUp += MoUpEvent;
            MoMove += MoMoveEvent;
        }

        /// <summary>拆掉 Mo* 上的虚钩子，成对调用。</summary>
        void UnsubscribeMouseEvents()
        {
            MoEnter -= MoEnterEvent;
            MoExit -= MoExitEvent;
            MoClick -= MoClickEvent;
            MoClickRight -= MoClickRightEvent;
            MoClickDouble -= MoClickDoubleEvent;
            MoDown -= MoDownEvent;
            MoUp -= MoUpEvent;
            MoMove -= MoMoveEvent;
        }

        /// <summary>登记到当前已注册的输入服务；服务尚未就绪时静默等待下次机会。</summary>
        void TryRegister()
        {
            if (_registered || !isInteractable || !isActiveAndEnabled) return;
            var service = FoundationServices.Get<IInputService>();
            if (service == null) return;

            service.RegisterInteractable(this);
            _registered = true;
        }

        /// <summary>从输入服务注销；服务已销毁时只清本地状态。</summary>
        void TryUnregister()
        {
            if (!_registered) return;
            var service = FoundationServices.Get<IInputService>();
            if (service != null) service.UnregisterInteractable(this);
            _registered = false;
        }

        protected void HighlightInit()
        {
            var highlight = GetComponent<HighlightEffect>();
            if (highlight == null) highlight = gameObject.AddComponent<HighlightEffect>();
            var profile = Resources.Load<HighlightProfile>("Highlight");
            if (profile != null)
            {
                highlight.ProfileLoad(profile);
                Highlighted(false);
            }
        }

        protected void Highlighted(bool open)
        {
            var highlight = GetComponent<HighlightEffect>();
            if (highlight != null)
            {
                highlight.highlighted = open;
            }
        }
    }
}
