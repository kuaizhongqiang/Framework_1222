
using System;
using System.Collections;
using UnityEngine;

namespace Framework.Runtime.Objects.Interactives.ElementObjs
{
    public class ElementObjSb : ElementObjBase
    {
        public override ElementType ElementType
        {
            get
            {
                return ElementType.SB;
            }
        }
    
        [Serializable]
        public enum MoveAxis
        {
            X,
            Y,
            Z,
        }

        [SerializeField] Transform[] moveObjs;
        [SerializeField] MoveAxis moveAxis = MoveAxis.Z;
        [SerializeField] float moveDuration = 0.2f;
        [SerializeField] Vector2 moveLimit = new Vector2(0f, 0f);

        Coroutine moveCoroutine;
        Vector3 GetPostionByAxis(bool isMin)
        {
            Vector3 localPosition = moveObjs[0].localPosition;
            switch (moveAxis)
            {
                case MoveAxis.X:
                    localPosition.x = isMin ? moveLimit.x : moveLimit.y;
                    break;
                case MoveAxis.Y:
                    localPosition.y = isMin ? moveLimit.x : moveLimit.y;
                    break;
                case MoveAxis.Z:
                    localPosition.z = isMin ? moveLimit.x : moveLimit.y;
                    break;
            }
            return localPosition;
        }


        void Move(bool isMin)
        {
            if (moveCoroutine != null)
            {
                StopCoroutine(moveCoroutine);
            }
            moveCoroutine = StartCoroutine(MoveCoroutine(isMin));
        }
        IEnumerator MoveCoroutine(bool isMin)
        {
            Vector3 currentPosition = moveObjs[0].localPosition;
            Vector3 targetPosition = GetPostionByAxis(isMin);
            float t = 0f;
            while (t < 1f)
            {
                t += Time.deltaTime / moveDuration;
                foreach (var obj in moveObjs)
                {
                    obj.localPosition = Vector3.Lerp(currentPosition, targetPosition, t);
                }
                yield return null;
            }
            foreach (var obj in moveObjs)
            {
                obj.localPosition = targetPosition;
            }
            moveCoroutine = null;
        }
    
    
    }
}