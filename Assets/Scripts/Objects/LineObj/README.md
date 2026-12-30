# LineObj —— 静态连线物体

读者：AI
类型：功能文档
权威：说明
状态：2026-12-30 适配到 Framework.Runtime，补齐 LineDraw / LineDrawData 与编辑期预览
依赖：同级 `StaticLineObj.md`、`LineDraw.cs`、`Assets/Editor/Tools/StaticLineObjEditor.cs`

> 路径：`Assets/Scripts/Objects/LineObj/` ｜ 程序集：`Framework.Runtime` ｜ 命名空间：`Framework.Runtime.Objects.Interactives`（静态连线）；`Framework.Runtime.Objects`（LineDraw / LineDrawData / ObjectLog）

## 选文件

- `StaticLineObj.cs` — 静态连线物体：按 `points` 世界坐标生成一根管状网格，挂在本物体自己的 MeshFilter 上
- `LineDraw.cs` — `LineDrawData` 参数模型与 `LineDraw` 管状网格算法（运行期与编辑期共用）

## 跨文件约定

- 摆点约定：控制点直接做成**本物体的子物体**，顺序即 Hierarchy 顺序；编辑期由 `StaticLineObjEditor` 自动填进 `points`（也可用 Inspector 的「按子物体重填 points」强制重填）。运行时只认序列化好的 `points`，不再读子物体。
- 网格一律由 `LineDraw` 生成，**顶点传局部坐标**（网格跟随本物体 Transform）；不要在别处另抄一套管状网格算法。`LineDraw` 按物体独占记账网格，销毁时由 `StaticLineObj.OnDestroy` 调用 `ReleaseLine` 清理。
- 曲线算法在 `lineData.useBezier` 里二选一：不勾 = 均匀 Catmull-Rom 样条，勾选 = 分段三次贝塞尔（手柄长度由 `bezierHandleScale` 调节，默认 1，≤0 按 1）。等距点上两者几乎重合，间距不均或改系数才看得出差别。`bazierOffsetDirection` 非零时叠加 sin² 侧向鼓包。
- 运行期只在 `Start` 建一次；编辑期由 `Assets/Editor/Tools/StaticLineObjEditor.cs` 复用同一个 `RebuildLine()` 重建预览，两边参数同源（`lineData`），不得各存一份。预览网格标为 `HideFlags.DontSave`，不写进场景或预制体。
- `points` 少于 2 个或含空引用时不建网格，只由 `ObjectLog` 告警；编辑期预览同样跳过。
- `lineData.material` 为空时网格能生成但不可见，Inspector 会给告警；`Reset()` 提供一组可直接使用的默认参数。
