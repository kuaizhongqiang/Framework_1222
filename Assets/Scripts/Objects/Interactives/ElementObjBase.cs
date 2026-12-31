
using System;
using UnityEngine;

namespace Framework.Runtime.Objects.Interactives
{
    public abstract class ElementObjBase : InteractiveBase
    {
        [SerializeField] ElementType elementType = ElementType.None;
        public virtual ElementType ElementType => elementType;
        LinePointObj[] linePointObjs;

        protected override void Awake()
        {
            base.Awake();
            linePointObjs = GetComponentsInChildren<LinePointObj>();
            HighlightInit();
        }

        protected override void MoEnterEvent()
        {
            Highlighted(true);
        }
        protected override void MoExitEvent()
        {
            Highlighted(false);
        }
    }
    [Serializable]    
    public enum ElementType
    {
        None,
        EL,
        KM,
        QS,
        FR,
        FU,
        M,
        SB,
    }
}
