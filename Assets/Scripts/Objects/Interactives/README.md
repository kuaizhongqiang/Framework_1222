# Objects/Interactives —— 交互物基类层

读者：AI
类型：功能文档
权威：说明
状态：2026-12-30 适配到底座 `IInputService` 与 `IInteractable`，移除 VRF/HighlightPlus/Cinemachine 依赖
依赖：Foundation/Input/IInputService.cs

> 路径：`Assets/Scripts/Objects/Interactives/` ｜ 程序集：`Framework.Runtime` ｜ 命名空间：`Framework.Runtime.Objects.Interactives`

交互层的根：`InteractiveBase` 是所有可交互物体的统一基类，实现 `IInteractable`、登记到 `IInputService` 并把按下/抬起/点击转成 Mo* 事件与虚钩子；**框架不做任何高亮表现**，宿主若要悬停高亮就订阅 `MoEnter` / `MoExit`。

## 选文件

- `InteractiveBase.cs` — 可交互物基类：登记/注销 + Mo* 事件与虚钩子
- `EquipmentObj.cs` — 设备交互物标记（键 = 节点名），提供激活态切换
- `StructureObj.cs` — 结构件交互物（键 = `partId`），提供显隐与半透明落地
- `EquipmentShowObj.cs` — 展示根下的占位模型标记（无逻辑）

## 跨文件约定

- 交互方向单向：`IInputService` → `OnInteraction(in InteractionEvent)` → `InvokeMo*()` → 子类 `Mo*Event()` 虚钩子；`MoEnter` / `MoExit` / `MoClickRight` / `MoClickDouble` / `MoMove` 由宿主按需触发。
- 交互件必须与拾取用 Collider 同一 GameObject，且不要挂在未激活节点下——未激活物不会登记进输入服务，射线判不到。
- `IsInteractable` 支持运行期切换：切 false 立即注销，切 true 重新登记。示例 `EquipmentObj.SetActivated`。
- 本层脚本不碰 UI：只报名称与状态、只发事件；悬停高亮、机位与预览请求由宿主按业务实现。
