// 设备交互物：以物体名为设备标识，运行期可切换可交互状态。
// 文件内容：EquipmentObj。
using UnityEngine;

namespace Framework.Runtime.Objects.Interactives
{
    /// <summary>设备交互物标记：继承交互基类，提供设备标识与激活态切换。</summary>
    public class EquipmentObj : InteractiveBase
    {
        // 公开参数
        /// <summary>设备标识（= 节点名）。</summary>
        public string Id => gameObject.name;

        // 公开方法
        /// <summary>设置激活态；未激活时不接收底座输入服务的交互事件。</summary>
        public void SetActivated(bool value)
        {
            IsInteractable = value;
        }
    }
}
