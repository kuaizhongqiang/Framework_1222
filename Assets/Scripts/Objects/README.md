# Objects —— 场景可交互物与静态连线物体的分层入口

读者：AI
类型：功能文档
权威：说明
状态：2026-12-30 适配到 Framework.Runtime 底座（交互并入 IInputService，移除 VRF 依赖）
依赖：Interactives/README.md、LineObj/README.md

> 路径：`Assets/Scripts/Objects/` ｜ 程序集：`Framework.Runtime` ｜ 命名空间：`Framework.Runtime.Objects[.Interactives]`

场景可交互物体的分层入口；交互统一由底座输入服务 `IInputService` 的射线拾取与交互事件驱动。

## 选文件

- `ObjectBase.cs` — 场景对象最底层的标识基类（无行为）
- `ObjectLog.cs` — 场景对象层日志门面，转发到底座 `IFoundationLogger` 实现
- `Interactives/` — 交互物基类层 → `Interactives/README.md`
- `LineObj/` — 静态连线物体与管状网格工具 → `LineObj/README.md`

## 跨文件约定

- 交互方向单向：`IInputService` 射线拾取 → `IInteractable.OnInteraction` → `InvokeMo*()` → `Mo*Event` 虚钩子；对象侧不主动查询设备。
- 交互件必须与拾取用 Collider 在同一 GameObject，且注册时物体处于激活态。
- 运行期通过 `InteractiveBase.IsInteractable` 切换可交互状态；切 false 会即时从输入服务注销。
- 编辑期连线预览在 `Assets/Editor/Tools/StaticLineObjEditor.cs`，运行期与编辑期共用 `LineDraw`。
