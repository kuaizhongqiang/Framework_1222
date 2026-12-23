// 漫游第一人称控制器配置：由 RoamSession 从 roam-scenes.json 的单个场景转换而来，
// 供 FirstPersonController 落位出生点并按场景覆盖移动/视角参数。
// 参考来源（只读）：F:\Project\MCV_Module_0928\Assets\Scripts\InputController\FirstPersonController\；
// 适配点：用显式结构替代全局管理器与预制体 Inspector 配置。
using UnityEngine;

namespace Framework.Runtime.Roam.InputController.FirstPersonController
{
    /// <summary>漫游第一人称控制器初始化参数：出生姿态、视点高度、移动/视角灵敏度与旋转倍率。</summary>
    public struct RoamFirstPersonSettings
    {
        // 常量
        /// <summary>默认视点高度（米）；与 CharacterController 高度一致，胶囊底部贴脚底。</summary>
        public const float DefaultEyeHeight = 1.7f;

        /// <summary>允许的最小视点高度（米）；CharacterController 半径 0.5 要求高度不小于 1.0。</summary>
        public const float MinEyeHeight = 1.0f;

        /// <summary>默认水平移动速度（米/秒）。</summary>
        public const float DefaultMoveSpeed = 3.2f;

        /// <summary>默认鼠标视角灵敏度（度/像素）。</summary>
        public const float DefaultLookSensitivity = 0.15f;

        /// <summary>默认旋转倍率（与参考 FirstPersonController.RotationSpeed 一致）。</summary>
        public const float DefaultRotationSpeed = 1f;

        /// <summary>俯仰角数值上限（度），由 InputControllerBase.TopClamp 使用。</summary>
        public const float MaxPitch = 89f;

        // 公开参数
        /// <summary>出生点脚底世界坐标；相机置于其上方 EyeHeight 处。</summary>
        public Vector3 SpawnPosition;

        /// <summary>初始偏航角（度），0 朝 +Z。</summary>
        public float Yaw;

        /// <summary>初始俯仰角（度），按 Unity 欧拉 X 约定由俯仰钳制范围约束。</summary>
        public float Pitch;

        /// <summary>视点高度（米）。</summary>
        public float EyeHeight;

        /// <summary>水平移动速度（米/秒）。</summary>
        public float MoveSpeed;

        /// <summary>鼠标拖拽视角灵敏度（度/像素）。</summary>
        public float LookSensitivity;

        /// <summary>旋转倍率；与 LookSensitivity 相乘得到每像素旋转角度。</summary>
        public float RotationSpeed;
    }
}
