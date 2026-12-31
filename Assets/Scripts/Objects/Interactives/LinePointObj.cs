
using System.Collections;
using UnityEngine;

namespace Framework.Runtime.Objects.Interactives
{
    public class LinePointObj : InteractiveBase
    {
        [SerializeField] string pointId;
        [SerializeField] string elementId;
        public bool isInitialized = false;
        public string PointId => pointId;
        public string ElementId => elementId;

        protected override void Awake()
        {
            base.Awake();
            StartCoroutine(DelayInitialize());
        }

        IEnumerator DelayInitialize()
        {
            var parent = GetComponentInParent<ElementObjBase>();
            if (parent == null)
            {
                Debug.LogError($"[LinePointObj] {name} 没有找到父 ElementObj");
                yield break;
            }
            string parentName = parent.gameObject.name;

            elementId = parentName;
            pointId = $"{parentName}_{transform.name}";
            gameObject.name = pointId;
            yield return null;
            isInitialized = true;
        }
    }
}