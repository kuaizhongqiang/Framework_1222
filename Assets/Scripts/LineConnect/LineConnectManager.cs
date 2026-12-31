using System.Collections;
using System.Collections.Generic;
using Framework.Runtime.Objects.Interactives;
using UnityEngine;

namespace Framework.Runtime.LineConnect
{
    public class LineConnectManager : MonoBehaviour
    {
        static LineConnectManager instance;
        public static LineConnectManager Instance
        {
            get
            {
                if (instance == null)
                {
                    instance = FindObjectOfType<LineConnectManager>();
                }
                return instance;
            }
            set
            {
                instance = value;
            }
        }
    
        [SerializeField] Transform elementRoot;
        [SerializeField] Transform lineRoot;

        StaticLineObj[] staticLineObjs;
        LinePointObj[] linePointObjs;
        ElementObjBase[] elementObjs;
        
        void Awake()
        {
            if (instance == null)
            {
                instance = this;
            }
            else
            {
                Destroy(this);
            }

            if (elementRoot == null || lineRoot == null)
            {
                return;
            }

            staticLineObjs = lineRoot.GetComponentsInChildren<StaticLineObj>();
            linePointObjs = elementRoot.GetComponentsInChildren<LinePointObj>();
        }

        void Start()
        {
            
        }
    }

    public static class LineConnectMatch
    {
        public static bool Match()
        {
            return false;
        }
    }
}
