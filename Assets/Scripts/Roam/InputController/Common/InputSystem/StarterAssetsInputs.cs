// 漫游第一人称输入状态缓存：move/look/jump/sprint/zoomDelta 是 FirstPersonController 的唯一输入出口。
// 参考来源（只读）：F:\Project\MCV_Module_0928\Assets\Scripts\InputController\Common\InputSystem\StarterAssetsInputs.cs；
// 适配点：移除旧 UnityEngine.Input 鼠标判断；运行时由 RoamInputFeeder 从阶段 1 IInputService 写入，
// 默认不挂 PlayerInput；保留参考的 On*/MoveInput 等方法签名供兼容，不建立第二套输入入口。
using UnityEngine;
using UnityEngine.InputSystem;

namespace Framework.Runtime.Roam.InputController.Common.InputSystem
{
    /// <summary>第一人称输入缓存：把 feeder 的移动/视角/跳跃/冲刺/缩放增量转存为字段供控制器读取。</summary>
    public sealed class StarterAssetsInputs : MonoBehaviour
    {
        // 公开参数
        [Header("Character Input Values")]
        /// <summary>移动输入：X 为左右平移，Y 为前后移动；范围 -1 至 1。</summary>
        public Vector2 move;

        /// <summary>视角输入（已按鼠标拖拽转成增量并反相 Y，X 向右为正、Y 向下为正的控制器约定）。</summary>
        public Vector2 look;

        /// <summary>是否保持跳跃键。</summary>
        public bool jump;

        /// <summary>是否保持冲刺键。</summary>
        public bool sprint;

        /// <summary>本帧滚轮/键盘缩放增量（以滚轮格数为单位，正数放大视角）。</summary>
        public float zoomDelta;

        [Header("Movement Settings")]
        /// <summary>是否按输入向量长度做模拟量调速；feeder 默认写入归一化的按键向量。</summary>
        public bool analogMovement;

        [Header("Mouse Cursor Settings")]
        /// <summary>失去焦点时是否请求锁定光标（由后续界面模块决定，本组件默认不改变系统光标状态）。</summary>
        public bool cursorLocked = true;

        /// <summary>是否接收视角输入。</summary>
        public bool cursorInputForLook = true;

        // 公开方法
        // 以下 On* 方法保留参考的 InputValue 回调签名，方便未来接入 Input System 资产；
        // 本项目默认不挂 PlayerInput，真实运行时输入只经 RoamInputFeeder 写入。
        /// <summary>InputValue 回调兼容：写入移动向量。</summary>
        public void OnMove(InputValue value)
        {
            if (value != null)
            {
                MoveInput(value.Get<Vector2>());
            }
        }

        /// <summary>InputValue 回调兼容：光标允许且存在值时写入视角向量。</summary>
        public void OnLook(InputValue value)
        {
            if (cursorInputForLook && value != null)
            {
                LookInput(value.Get<Vector2>());
            }
            else
            {
                LookInput(Vector2.zero);
            }
        }

        /// <summary>InputValue 回调兼容：写入跳跃保持状态。</summary>
        public void OnJump(InputValue value)
        {
            if (value != null)
            {
                JumpInput(value.isPressed);
            }
        }

        /// <summary>InputValue 回调兼容：写入冲刺保持状态。</summary>
        public void OnSprint(InputValue value)
        {
            if (value != null)
            {
                SprintInput(value.isPressed);
            }
        }

        /// <summary>写入移动输入。</summary>
        public void MoveInput(Vector2 newMoveDirection)
        {
            move = newMoveDirection;
        }

        /// <summary>写入视角输入。</summary>
        public void LookInput(Vector2 newLookDirection)
        {
            look = newLookDirection;
        }

        /// <summary>写入跳跃保持状态。</summary>
        public void JumpInput(bool newJumpState)
        {
            jump = newJumpState;
        }

        /// <summary>写入冲刺保持状态。</summary>
        public void SprintInput(bool newSprintState)
        {
            sprint = newSprintState;
        }

        /// <summary>写入本帧缩放增量（滚轮格数；正数放大视角）。</summary>
        public void ZoomInput(float newZoomDelta)
        {
            zoomDelta = newZoomDelta;
        }

        /// <summary>清空全部输入缓存；供 feeder 停止或退出时调用。</summary>
        public void ClearAllInputs()
        {
            move = Vector2.zero;
            look = Vector2.zero;
            jump = false;
            sprint = false;
            zoomDelta = 0f;
        }

        // 生命周期
        private void OnApplicationFocus(bool hasFocus)
        {
            SetCursorState(cursorLocked);
        }

        // 私有方法
        private void SetCursorState(bool newState)
        {
            // 光标锁定由后续界面状态统一决定；此处不直接调用 Cursor，避免无 UI 场景下影响测试与 WebGL 指针。
        }
    }
}
