// 电机元件：驱动指定 Transform 绕配置轴旋转，转速按变速时长在当前值与目标值之间平滑过渡。
// 文件内容：ElementObjMotor。对应 ElementType.M 元件的表现实现。
using System;
using UnityEngine;

namespace Framework.Runtime.Objects.Interactives.ElementObjs
{
    /// <summary>
    /// 电机元件：让 <see cref="rotateObj"/> 绕 <see cref="rotateAxis"/> 旋转。
    /// 目标转速 = 基准转速 × 转速倍率（带方向）；转速变化用时由 speedDelayTime（变速时长）控制。
    /// </summary>
    public class ElementObjMotor : ElementObjBase
    {
        /// <summary>旋转轴。</summary>
        [Serializable]
        public enum RotateAxis
        {
            X,
            Y,
            Z,
        }

        // 公开参数
        /// <summary>当前转速（度/秒，带方向；负值表示反转）。</summary>
        public float CurrentSpeed
        {
            get { return _currentSpeed; }
        }

        /// <summary>目标转速（度/秒，带方向）；修改后经过 speedDelayTime 从当前转速平滑过渡到该值。</summary>
        public float TargetSpeed
        {
            get { return _targetSpeed; }
            set
            {
                float clamped = Mathf.Clamp(value, -Mathf.Abs(rotateSpeed), Mathf.Abs(rotateSpeed));
                if (Mathf.Approximately(_targetSpeed, clamped)) return;
                BeginSpeedChange(clamped);
            }
        }

        /// <summary>转速倍率（-1~1，负值反转）；赋值等价于修改 <see cref="TargetSpeed"/>。</summary>
        public float SpeedMultiplier
        {
            get { return rotateSpeed > 0f ? _targetSpeed / rotateSpeed : 0f; }
            set { TargetSpeed = rotateSpeed * value; }
        }

        // 序列化参数
        [SerializeField] Transform rotateObj;
        [SerializeField, Range(-1f, 1f)] float rotateMultiplier = 0f;
        /// <summary>变速时长（秒）：当前转速变化到目标转速所需时间；小于等于 0 时立即变速。</summary>
        [SerializeField] float speedDelayTime = 2f;
        [SerializeField] RotateAxis rotateAxis = RotateAxis.Z;
        [SerializeField] float rotateSpeed = 500f;

        // 私有参数
        float _currentSpeed;
        float _targetSpeed;
        float _speedFrom;
        float _speedChangeElapsed;
        float _speedChangeDuration;

        // 生命周期
        /// <summary>初始化目标转速，从静止开始按变速时长启动。</summary>
        protected override void Start()
        {
            base.Start();
            _currentSpeed = 0f;
            BeginSpeedChange(rotateSpeed * rotateMultiplier);
        }

        void Update()
        {
            if (_speedChangeDuration > 0f)
            {
                _speedChangeElapsed += Time.deltaTime;
                if (_speedChangeElapsed >= _speedChangeDuration)
                {
                    _currentSpeed = _targetSpeed;
                    _speedChangeDuration = 0f;
                }
                else
                {
                    _currentSpeed = Mathf.Lerp(_speedFrom, _targetSpeed, _speedChangeElapsed / _speedChangeDuration);
                }
            }

            if (rotateObj != null && _currentSpeed != 0f)
            {
                ObjRotate();
            }
        }

        // 公开方法
        /// <summary>立即停止旋转并清空目标转速（不经过变速过渡）。</summary>
        public void StopImmediate()
        {
            _currentSpeed = 0f;
            _targetSpeed = 0f;
            _speedChangeDuration = 0f;
        }

        // 私有方法
        /// <summary>以当前转速为起点、speedDelayTime 为时长，向新目标转速平滑过渡。</summary>
        void BeginSpeedChange(float newTargetSpeed)
        {
            _targetSpeed = newTargetSpeed;
            _speedFrom = _currentSpeed;
            _speedChangeElapsed = 0f;
            _speedChangeDuration = Mathf.Max(0f, speedDelayTime);
            if (_speedChangeDuration <= 0f)
            {
                _currentSpeed = _targetSpeed;
            }
        }

        void ObjRotate()
        {
            Vector3 axis = rotateAxis == RotateAxis.X ? Vector3.up : rotateAxis == RotateAxis.Y ? Vector3.right : Vector3.forward;
            rotateObj.Rotate(axis, _currentSpeed * Time.deltaTime);
        }

        void OnValidate()
        {
            rotateSpeed = Mathf.Max(0f, rotateSpeed);
            speedDelayTime = Mathf.Max(0f, speedDelayTime);
        }
    }
}
