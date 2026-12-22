# 阶段 7 电路解算 Demo 详细方案

- 读者：项目负责人、阶段 7 实施 agent、阶段 6 电业务与阶段 8 Lit 套件负责人、R0 方案审查与 R7 阶段退出审查 agent
- 类型：阶段实施方案（阶段 7 电路解算 Demo）；只细化 #19、#9、#15 已定范围，不新增物理模型、精度指标或 Demo 内容决策
- 权威范围：执行顺序、阶段边界与验收口径以 [GitHub #19 首轮实施方案（简版）](https://github.com/kuaizhongqiang/Framework_1222/issues/19) 正文及 2026-12-22 Owner 评论为准；电路解算路线以 [#9](https://github.com/kuaizhongqiang/Framework_1222/issues/9) 为准，首期范围以 [#15](https://github.com/kuaizhongqiang/Framework_1222/issues/15) 为准；上游编排以 [总体方案](00-overall-plan.md)、[审查阶段方案](99-review-stage-plan.md) 为准。事实基线见 [初步调研报告](../research/01-initial-research.md) 与 [参考项目复用调研](../research/02-reference-reuse.md)；原始需求见 [requirement.md](../raw/requirement.md)。本文件中“已拍板”指来自上述 issue 的结论，“拟定/实现默认”指 #19 未定稿、由实现侧采用的工作口径，“未决”指需另立 `type/decision` issue 或进入阶段时由负责人拍板，不作为既定事实。
- 状态：2026-12-22，v1.0；规划稿，尚未进入实施，不含 1222 实机验证结果
- 适用平台：Windows / WebGL（阶段 7 全部交付物）；引擎基线为团结引擎 `2022.3.62t16`（Tuanjie `1.10.4`）、URP `14.2.0-t1`；现阶段不做 VR（#4/#19）
- 不适用范围：VR 专属实现；瞬态波形、示波器与完整仪表范围；电路精度指标、故障态与电机动态模型的最终物理口径（#15 未决）；阶段 6 的接线交互与几何寻路实现；阶段 8 的材质与 Lit 套件；Demo 具体题材、场景、元件清单与数据（#19 明确进本阶段再定）
- 依赖：#19、#9、#15；#4/#5/#6/#13/#18 的平台、包、数据与交付口径；[总体方案](00-overall-plan.md)、[审查阶段方案](99-review-stage-plan.md)、[阶段 6 电业务详细方案](06-electrical-business.md)（上游拓扑快照与标识）；[requirement.md](../raw/requirement.md)（电路解算模块）；[01-initial-research.md](../research/01-initial-research.md)、[02-reference-reuse.md](../research/02-reference-reuse.md)；根 [AGENTS.md](../../AGENTS.md)、[docs/AGENTS.md](../AGENTS.md)、[design/AGENTS.md](AGENTS.md)、[Assets/Scripts/AGENTS.md](../../Assets/Scripts/AGENTS.md)

## 1. 目标与边界

### 1.1 阶段目标

按 #19 顺序，阶段 7 排在阶段 6 之后、阶段 8 之前，目标为：

1. 以 1130 `CircuitCore` 为起点（`Assets/Experiment/CircuitMin2D/CircuitCore`，纯 C# 复数 MNA 实验原型，见 [02-reference-reuse.md](../research/02-reference-reuse.md) §4“电路解算”行），先让它在 1222 工程（`2022.3.62t16` / URP `14.2.0-t1`）编译通过。
2. 在 1222 建立最小测试与算例，形成可复现的验证基线。
3. 在阶段 7 内交付 #15 已拍板的首期范围，形成可演示的“电路解算 Demo”最小闭环（场景与元件数据进阶段再定）。

### 1.2 首期范围（#15 已拍板）

- 三相稳态相量解（复数相量、节点法/改进节点法 MNA 路线）。
- 开关、接触器、继电器、时间继电器逻辑（操作事件、动作时序与状态机）。
- 基础 RLC 与电机（稳态相量参与求解与读数）。
- 节点读数与读数呈现。
- 以 1130 `CircuitCore` 为起点完成 1222 编译、最小测试与最小算例；Demo 演示素材进本阶段立项再定。

### 1.3 后续范围与明确不做（不代表首期承诺）

- **后续**：瞬态波形、示波器；完整仪表范围（功耗表、多功能万用表等独立仪表元件）。#15 明确“仪表先做节点读数与读数呈现；瞬态波形、示波器等后续”，原型亦缺这三类仪表独立元件（[02-reference-reuse.md](../research/02-reference-reuse.md) §4“电路解算”行）。
- **不替阶段 6 做**：接线/端子/导线交互、几何寻路、端子配对 UI；阶段 6 不含解算核心，阶段 7 不重做接线交互（#19）。
- **不带入 1130 的视图与资产**：#19 只拍板以 `CircuitCore` 为起点；1130 `CircuitMin2D` 的 `CircuitView2D`、`CircuitView3D`、`WireGeometry`、`WireMesh`、`Editor`、`Prefabs/`、`Models/`、`Scenes/`、`Data/elements3d.json` 等不在带入范围。若后续需要其中的接线寻路或视图思路，另行立项并核对许可。
- **不预设 Demo 内容**：演示场景、题材、元件清单、算例数据与读数呈现载体不在本方案编造，进入阶段 7 时另立 issue 确认（#19）。
- **不裁决未定物理口径**：精度指标、故障态范围、电机动态模型与仪表范围未拍板，见 §6。
- **不做 VR**：按 #4/#19 走 Windows/WebGL 路线。

## 2. 已拍板口径与来源

### 2.1 已拍板口径（决策）

| 编号 | 口径 | 来源 |
| --- | --- | --- |
| D1 | 执行顺序为 底座 → UI Mockup → 其余非电业务 → Web 基线 → 步骤 Demo → 电业务 → 电路解算 Demo → Lit 套件；阶段 7 排第 7，Lit 套件不提前开工 | #19 正文及 2026-12-22 Owner 评论 |
| D2 | 电路解算路线选 A：以 1130 `Assets/Experiment/CircuitMin2D/CircuitCore` 为实验起点，扩展到三相交流与动作；物理范围与仪表范围待下一轮确认 | #9 负责人结论 |
| D3 | 首期选 B：三相稳态相量解 + 开关/接触器/继电器/时间继电器逻辑 + 基础 RLC / 电机；仪表先做节点读数与读数呈现；瞬态波形、示波器等后续 | #15 负责人结论 |
| D4 | 阶段 7 交付物与验收：`CircuitCore` 首期范围编译、测试与最小算例通过；Demo 内容届时定；每个 PR 通过 `static-gate`、关联 issue、说明验证证据并同步 PlasticSCM | #19 “分阶段范围”“交付物与验收标准” |
| D5 | 以 1130 `CircuitCore` 为实验起点；先让 `CircuitCore` 在 1222 编译通过、建立最小测试与算例 | #19 阶段 7；[总体方案](00-overall-plan.md) §5 阶段 7 |
| D6 | 平台不做 VR；Vite Web 与 Electron Windows EXE 共用同一份 WebGL 内容 | #4、#18、#19 |
| D7 | 权威数据源为 `Assets/StreamingAssets/Data/`；UTF-8 JSON、英文小写文件名、顶层 `schemaVersion`；Unity 与 Web 共读同一发布源，运行期只读，用户数据写 `PlayerPrefs` / `IndexedDB`；`schemaVersion` 具体数值与业务 schema 由技术侧后续拟定 | #6、#13、#19 |
| D8 | 包版本由实现侧选定，以在 1222 编译通过为准；当前不安装、不定版 | #5、#19 |
| D9 | 阶段 6 负责电路接线、元件/端子/导线交互、相关 UI 与数据，不含解算核心；阶段 7 单列解算 | #19 阶段 6、阶段 7 |

### 2.2 工程与原型事实（可复查，非决策）

| 编号 | 事实 | 证据 |
| --- | --- | --- |
| F1 | 1222 工程当前基线：`ProjectVersion.txt` 为 `2022.3.62t16` / Tuanjie `1.10.4`；`Packages/manifest.json` 含 URP `14.2.0-t1`、`com.unity.test-framework` `1.1.33` 等；`Assets/Scripts/` 只有 `Framework.Runtime.asmdef`（程序集名 `Framework.Runtime`），无任何 `.cs` 与测试程序集 | [01-initial-research.md](../research/01-initial-research.md) §3；本仓库 `ProjectSettings/ProjectVersion.txt`、`Packages/manifest.json`、`Assets/Scripts/Framework.Runtime.asmdef` |
| F2 | 1130 `CircuitCore` 位置为 `Framework_1130/Assets/Experiment/CircuitMin2D/CircuitCore`；`CircuitCore.asmdef` 的 `name` 为 `CircuitCore`、`rootNamespace` 为 `CircuitCore`、`references` 为空、`noEngineReferences: true`、`autoReferenced: false` | 1130 该目录实读（2026-12-22） |
| F3 | `CircuitCore` 共 55 个 `.cs`：`Model/` 8、`Elements/` 19、`Solver/` 11、`Topology/` 2、`Diagnose/` 8、`Io/` 5、`Fault/` 1、根 `ILogSink.cs`；`using` 仅 `System`、`System.Collections.Generic`、`System.Globalization`、`System.IO`、`System.Text` 与 `CircuitCore.*`，无 UnityEngine、无 Newtonsoft.Json 等第三方依赖；自带 JSON 读写 `Io/JsonReader.cs`、`Io/JsonWriter.cs` | 1130 目录扫描与文件实读（2026-12-22） |
| F4 | `CircuitCore` 对外入口为 `Solver/CircuitSession.cs`：`ICircuitSession`（`Load`、`Apply(OperationEvent)`、`AdvanceTo(double)`、`Snapshot()`、`Trace`）、`CircuitSession`（另有 `PinVoltage(elementId, pinIndex)`、`VoltageBetween(elementId, pinA, pinB)`、`TryGetMotorLineCurrent` 等）；返回快照含 `CircuitSolution { Time, Singular, Converged, StateIterations, NodeRows, AuxUsed, SolveCount, Topology, Solve, NetVoltage, States, Diagnoses }` | 1130 `Solver/CircuitSession.cs`、`Solver/MnaBuilder.cs` |
| F5 | `ElementRegistry.CreateDefault()` 注册的原型类型键：`KnifeSwitch`、`Breaker`、`Fuse`、`PushButton`、`Contactor`、`Relay`、`TimeRelay`、`Lamp`、`LimitSwitch`、`PhotoResistor`、`Resistor`、`Impedance`、`VoltageSource1P`、`VoltageSource3P`、`ThermalRelay`、`InductionMotor`、`Transformer`、`PiecewiseLinearElement`；R/L/C 由 `Impedance` 的 `R`、`X`、`L`、`C` 字段表达（`ReactanceAt(f)` 按 `ωL - 1/(ωC)` 计算）；无独立电容/电感/接线端子/旋钮开关/万用表/示波器/功耗表类型 | 1130 `Elements/ElementRegistry.cs`、`Elements/Passive.cs`、`Elements/InductionMotor.cs` |
| F6 | `CircuitCore` 负载数据 schema 为自有格式：`Io/NetlistJson.cs` 校验 `schema == "circuit.netlist.v1"` 且根对象仅允许 `schema`、`elements`、`lines`、`junctions`；`Io/OpsJson.cs` 为 `circuit.ops.v1`；`Io/ParamTable.cs` 为 `circuit.params.v1`（字段含 `value`/`unit`/`source`） | 1130 `Io/*.cs` |
| F7 | 1130 证据文档记录其编辑器中 EditMode 测试 114 项通过（含工程原有测试），并称经 dotnet harness 对内核另做验证；该证据属于 1130 工程与环境，不构成 1222 的验证结果 | 1130 `docs/circuit-min-2d/evidence/editmode-summary.md` |
| F8 | 1130 代码审查文档（2026-12-18）记录的已知局限包括：参考节点与连通性只在单电源、引脚基本接满时可靠；缺通用支路电流回收；非线性元件在相量域判断；只支持 50 Hz 单一频率；电机与继电器模型为近似/需按型号标定；500 节点时每仿真秒约 4 s 计算；该审查用 .NET 8 单独编译内核并改副本实测，未打开 Unity | 1130 `Assets/Framework/Docs/Review/CircuitMin2D 电路计算代码审查与优化建议.md` |
| F9 | 1130 的测试程序集 `CircuitMin2D.Tests.asmdef` 同时引用 `CircuitCore`、`WireGeometry`、`WireMesh`、`CircuitView2D`、`CircuitView3D`、NUnit 与 TestRunner；其中仅 `LinearSolverTests`（11 个测试）、`TopologyTests`（4 个）是纯 `CircuitCore` 依赖，`StarDeltaStructureTests`（3 个）还引用 `CircuitView2D.Driver.NetlistFactory` 与 `UnityEngine`；其余测试文件依赖视图/寻路/Addressables，超出本阶段带入范围 | 1130 `Tests/EditMode/*.cs` 与 asmdef |
| F10 | 原始需求电路解算模块要求：计算三相电路、电源电压可调、按实际拓扑解算每一个元件接点的电压/电流/相位；清单逐项列出 18 个条目（15 个电气元件：三相电源、断路器、熔断器、热继电器、接触器、继电器、时间继电器、电阻、电感、电容、指示灯、旋钮开关、按钮开关、接线端子、三相异步电动机；3 个仪表：功耗表、多功能万用表、示波器） | [requirement.md](../raw/requirement.md) 电路解算模块 |
| F11 | 1130 `CircuitMin2D/Data/` 有可参考的算例与参数文件：`params.json`、`circuits/stardelta_380.json`、`circuits/small_control.json`、`circuits/circuit3d_demo.json`、`circuits/circuit3d_demo_qf.json`、`ops/stardelta_380_ops.json` | 1130 `Assets/Experiment/CircuitMin2D/Data/` |

### 2.3 调研判断与建议（不是决定）

- #15 的调研建议提出“先建立可复现基线”“若范围要先定，建议 B 作为最小可验收边界”；负责人已据此在 #15 拍板选 B，但“先盘点再定”的建议本身不是决定。
- #9 调研建议“先写 3-5 个可计算的样例与边界（如三相星/角负载、开关动作），再选定模型深度；不要先承诺全元件瞬态”，属于建议，本方案仅把它作为阶段 7 测试与算例的拟定组织方式。
- [02-reference-reuse.md](../research/02-reference-reuse.md) §4“电路解算”行判断：原型“在 `Experiment/` 未定稿；缺万用表/示波器/功耗表等独立元件；精度、稳态/暂态边界、动作语义未验证”，采用前必须按 1222 实测；这是调研判断，不是验收结论。
- 1130 审查报告中的改造顺序（参考节点与连通性、支路电流回收、元件接口、电机与继电器、性能缓存）是审查建议，不是本阶段已拍板任务；是否纳入首期或后续需另立 decision/task issue。

## 3. 详细方案

以下目录、类型名与步骤中，凡标注“拟定”的均为实现默认，实施首改时须与代码、数据同批落入设计并由负责人确认；不得据此声称已获 #15 物理口径授权。

### 3.1 1222 目标目录与程序集约定（拟定）

```text
Assets/
  Scripts/
    CircuitCore/                     # 从 1130 CircuitCore/ 移植的纯 C# 内核（以 55 个 .cs 为起点）
      CircuitCore.asmdef             # name: CircuitCore；noEngineReferences: true；autoReferenced: false
      Model/ Elements/ Solver/ Topology/ Diagnose/ Io/ Fault/ ILogSink.cs
  Tests/
    EditMode/
      CircuitCore/
        CircuitCore.Tests.asmdef     # Editor-only 测试程序集，仅引用 CircuitCore 与 NUnit/TestRunner
        *.cs
Assets/StreamingAssets/Data/
  circuit/                           # 权威数据根子目录（与阶段 6 方案 §3.2/§4.4 一致）；文件归属、命名与 schema 归一见 §3.1 第 5 条
```

约定要点：

1. **保持内核引擎无关**：`CircuitCore.asmdef` 保留 1130 的 `noEngineReferences: true` 与空 `references`，不并入 `Framework.Runtime`，不改 `Framework.Runtime.asmdef`（现有内容仅 `name: Framework.Runtime`）。若后续需要 Unity 侧封装引用内核，须另按 `Assets/Scripts/AGENTS.md` 第 1、3 条提出并确认后再改 asmdef。
2. **测试程序集最小引用**：`CircuitCore.Tests.asmdef` 只引用 `CircuitCore`、`UnityEngine.TestRunner`、`UnityEditor.TestRunner`，`includePlatforms: ["Editor"]`、`overrideReferences: true`、`precompiledReferences: ["nunit.framework.dll"]`、`defineConstraints: ["UNITY_INCLUDE_TESTS"]`；不引用任何 View、寻路、TMP、Addressables 或 `Framework.*` 程序集，避免重演 1130 混合测试程序集的依赖耦合。
3. **命名空间与类型名不改**：沿用 `CircuitCore`、`CircuitCore.Model`、`CircuitCore.Elements`、`CircuitCore.Solver`、`CircuitCore.Topology`、`CircuitCore.Diagnose`、`CircuitCore.Io`、`CircuitCore.Fault`；不因移植批量改名、重构或调整物理实现，先保证“原样可编译、可测”。
4. **不手写 `.meta`**：新增/移动目录与文件经 Unity 编辑器或 MCP 刷新导入，由 Unity 生成 `.meta` 并配对；同一时刻只让一个 agent 独占 Unity MCP（根 [AGENTS.md](../../AGENTS.md) §3 第 4、5 条）。
5. **数据目录与文件归属（拟定，与 [阶段 6 方案](06-electrical-business.md) §3.2/§4.4 对齐）**：权威数据唯一根为 `Assets/StreamingAssets/Data/`，电路数据位于其 `circuit/` 子目录（与阶段 6 方案一致）。文件归属：阶段 6 负责元件类型定义（如 `circuit/components.json`，文件名拟定，含 `schemaVersion`、`componentTypes[]`/`terminalDefs[]`）与电路文档 `CircuitDocument` 的字段与落位；阶段 7 负责解算侧只读数据（参数表如 `circuit/params.json`，以及算例/操作序列等）的字段与落位，不在该目录存放几何或接线交互数据。命名：英文小写文件名、UTF-8 JSON、顶层 `schemaVersion`，具体数值与拆分按 #13 由技术侧拟定。schema 归一方式：在阶段 1 数据契约与阶段 7 实施首改同批确认前，**不把 1130 原型 `schema` 字段格式 JSON 直接落盘进 `Assets/StreamingAssets/Data/circuit/`**，先在测试夹具以原型格式验证内核；落盘时由加载适配层按已确认映射把顶层 `schemaVersion` 与原型 `schema`（`circuit.netlist.v1` 等）归一，保持单源、不绕过校验（差异仍列未决，见 §4.4 第 4 条与 §6.1）。运行期只读，用户操作/状态不写回该目录（#13）。

### 3.2 带入与不带入清单

| 带入（来源 1130 `CircuitCore/`） | 内容 | 备注 |
| --- | --- | --- |
| `Model/` | `ElementBase`、`PinSpec`（含 `PinRef`、`PinRole`）、`ElementParams`、`ElementState`、`SimState`、`Ops`（`Netlist`、`OperationEvent`、`OpKind`）、`LineElement`、`JunctionElement` | 拓扑、参数与运行时状态的基础数据结构 |
| `Elements/` | 元件模型与 `ElementRegistry`、`MotorNameplateConverter`、`Passive`（`Impedance`/`Resistor`）、`VoltageSource1P/3P`、`Breaker`、`Fuse`、`KnifeSwitch`、`PushButton`、`Contactor`、`Relay`、`TimeRelay`、`ThermalRelay`、`Lamp`、`LimitSwitch`、`PhotoResistor`、`InductionMotor`、`Transformer`、`PiecewiseLinearElement` | 带入代码不等于全部纳入首期 Demo 范围，见 §3.3 对照 |
| `Solver/` | `Complex`、`ILinearSolver`、`DenseLuSolver`、`MnaContext`、`MnaBuilder`、`EventQueue`、`CircuitSession`、`SimulationTrace`、`StateEvaluator`、`TimeStepper`、`T3StateAdapter` | 复数相量 MNA 解算与事件驱动会话 |
| `Topology/` | `NetBuilder`、`UnionFind`、`NetBuildResult` | 端子/连线/汇接 → 电气节点 |
| `Diagnose/` | `Diagnosis`、`IDiagnosisRule`、`IDiagnosisSink`、`InvariantChecker`、`L1StructuralRules`、`L2NumericRules`、`L3TraceRules`、`RuleTable` | 诊断输出随内核编译；其 UI 呈现不在首期承诺 |
| `Io/` | `JsonReader`、`JsonWriter`、`NetlistJson`、`OpsJson`、`ParamTable` | 自带 JSON；与 1222 数据契约的衔接见 §4.4 |
| `Fault/` | `FaultInjector` | 随内核编译；故障态未拍板，不作首期验收承诺 |
| 根 `ILogSink.cs` | 日志下沉接口 | 保持无引擎依赖 |

**不带入**：`CircuitView2D`、`CircuitView3D`、`WireGeometry`、`WireMesh`、`Editor`、`Tests` 原 asmdef 与视图/寻路/集成测试、`Prefabs/`、`Models/`、`Scenes/`、`Data/elements3d.json`、`Data/layouts/`。1130 根目录有 MIT LICENSE（[02-reference-reuse.md](../research/02-reference-reuse.md) §2），但带入仍限于 #19 认可的 `CircuitCore` 起点；测试素材只按 §5 的清单移植/改写。

### 3.3 原始需求元件清单与原型能力对照（长期边界，不改变 #15 首期口径）

> 表格中“首期归类”按 #15 原文区分；“是否纳入 Demo”与“物理细节”不在此裁决。原始需求清单在 [requirement.md](../raw/requirement.md) 电路解算模块，本节不复制其段落。

| 需求条目（18 项） | 1130 `CircuitCore` 原型对应（事实） | 首期归类（依据 #15） |
| --- | --- | --- |
| 三相电源 | `VoltageSource3P`（另 `VoltageSource1P`）；三相 3 线 380V，正序 ABC，每相 Thevenin 支路到内部星点 `N*` | 三相稳态相量解首期覆盖；输出电压可调按原型参数/实现验证 |
| 电阻 | `Resistor`（`Impedance` 子类） | 基础 RLC 首期覆盖 |
| 电感 | `Impedance` 的 `L`/`X` | 基础 RLC 首期覆盖 |
| 电容 | `Impedance` 的 `C`/`X`（无独立电容类型） | 基础 RLC 首期覆盖；是否需独立电容名类进立项确认 |
| 接触器 | `Contactor`（主触点、辅助触点、线圈状态机） | 首期逻辑覆盖 |
| 继电器 | `Relay`（复用 `Contactor` 结构，`TypeKey` 为 `Relay`） | 首期逻辑覆盖 |
| 时间继电器 | `TimeRelay`（延时吸合/释放） | 首期逻辑覆盖 |
| 旋钮开关 | 原型无同名类型；`KnifeSwitch` 为多极刀开关，`ElementRegistry` 可用工厂注册新类型 | 是否归入 #15 首期“开关”由阶段 7 立项确认；不预先判定其为首期物理范围之外 |
| 按钮开关 | `PushButton`（支持常开/常闭构造参数） | 是否归入 #15 首期“开关”由阶段 7 立项确认（不由本表判定排除） |
| 断路器 | `Breaker` | 同上 |
| 熔断器 | `Fuse`（多极、`I2tLimit`、`InstantTripCurrent`） | 同上 |
| 热继电器 | `ThermalRelay`（热积累/冷却参数） | 同上 |
| 指示灯 | `Lamp` | 同上 |
| 接线端子 | 原型无独立端子元件；以 `LineElement`（理想连线）与 `JunctionElement`（汇接）表达电气连接，导线几何属阶段 6 | 拓扑接口见 §4.2 |
| 三相异步电动机 | `InductionMotor`（6 端子 U1/V1/W1/U2/V2/W2，Y 等效稳态模型 + `TimeStepper` 机械方程，正序平衡） | 基础电机首期覆盖；动态模型口径未决（#15） |
| 功耗表 | 原型无独立元件 | 后续；不写为首期交付（#15 仪表先做节点读数与呈现） |
| 多功能万用表 | 原型无独立元件 | 后续；不写为首期交付 |
| 示波器 | 原型无独立元件 | 明确后续（#15） |

说明：原型中的 `LimitSwitch`、`PhotoResistor`、`Transformer`、`PiecewiseLinearElement`、`VoltageSource1P` 属于 1130 实验扩展，不在原始需求 18 项内，也不在 #15 首期点名范围；保留其代码随内核编译，是否用于 Demo 进立项确认。

### 3.4 实施步骤（可执行）

- **S0 阶段立项（进入阶段 7 前）**：确认阶段 6 R6 已通过；按 #19 用 `type/task` issue（模板 + `type/*`、`area/*` 标签 + milestone）登记本阶段 Demo 具体内容（题材、场景、元件清单、算例数据、读数呈现载体）；精度指标、故障态、电机动态模型、仪表与支路电流范围另立 `type/decision` issue 或明确留待后续，不得在实现中悄悄定版。
- **S1 移植内核**：把 1130 `CircuitCore` 的 55 个 `.cs` 带到 `Assets/Scripts/CircuitCore/` 并保留 `CircuitCore.asmdef`（`noEngineReferences: true`）；不手写 `.meta`，在单一编辑器/MCP 会话下刷新导入，取回 Unity 生成的 `.meta` 并核对配对。
- **S2 1222 编译通过**：触发 Unity 刷新与编译，读取 Console，确认无编译错误、无新增警告（如仅有既有警告须记录）；若出现版本/语言兼容编译错误，只做最小兼容修复并逐项记录差异，不顺手重构内核或改动物理语义；若无可用编辑器/MCP，按 §5.3 记为“未验证”，不写成通过。
- **S3 最小测试程序集**：建立 `Assets/Tests/EditMode/CircuitCore/CircuitCore.Tests.asmdef`（仅引用 `CircuitCore` 与 NUnit/TestRunner）。先移植纯内核测试 `LinearSolverTests`（11 项）与 `TopologyTests`（4 项）；`StarDeltaStructureTests`（3 项）改写为不依赖 `CircuitView2D.Driver.NetlistFactory` 与 `UnityEngine` 的版本（可在测试程序集内放一份最小工厂或夹具，或先把 1130 `NetlistFactory` 的构造逻辑作为测试夹具复制，禁止引用 View 程序集）。视图/寻路/Addressables 相关测试不移植。
- **S4 最小算例与数据**：以 1130 `Data/params.json`、`circuits/stardelta_380.json`、`ops/stardelta_380_ops.json` 为素材起点（[事实 F11](#22-工程与原型事实可复查非决策)）；schema 归一确认前只作为测试夹具内嵌，确认后按 §3.1 第 5 条落位数据目录；在 1222 复现“星形/角形 380V 结构自检 + 一次开关动作序列”的最小算例。处理 `schemaVersion` 差异（见 §4.4）后再与阶段 1 数据服务对接；对接前不得声称“已接入 1222 数据服务”。
- **S5 读数适配层**：在不污染 `CircuitCore` 引擎无关边界的前提下，增加阶段 7 的只读读数导出（拟名 `CircuitReadingSet`，见 §3.6）；输入为 `CircuitSession.Snapshot()`、`PinVoltage` 与拓扑表 `NetBuildResult`，输出为纯数据 DTO 供呈现侧消费。适配层放哪一程序集（阶段 7 Demo 层或后续公共程序集）在实现首改时确认，不得把 UnityEngine 类型引入 `CircuitCore`。
- **S6 Demo 最小闭环**：按 S0 立项确认的 Demo 场景、元件与呈现载体，接入“加载拓扑/参数 → 操作事件 → 时间推进 → 读数导出 → 界面呈现”；首期只呈现节点读数与读数呈现，不预先实现示波器、功耗表、万用表。若呈现走 Web UI 或依赖阶段 4 基线与阶段 1 数据/桥服务，按实际依赖接入并保持单一数据源。
- **S7 补齐首期最小测试**：按 §5.2 测试清单补齐读取、事件、动作、读数与诊断测试；每加一个首期范围能力补测试。
- **S8 验证与交付**：运行 `node .github/scripts/check.mjs`、Unity 编译/Console 读取、EditMode 测试、最小算例；把命令输出、测试结果与 Console 证据写进 PR 正文/评论；按 §7 完成 GitHub 与 PlasticSCM 流程并回读 `cs:N`。

### 3.5 模块职责与关键接口（来自原型现状）

| 模块 | 关键类型/方法（事实，来自 1130 `CircuitCore`） | 职责 |
| --- | --- | --- |
| 模型 | `Netlist { Elements[], Lines[], Junctions[], Frequency }`、`ElementBase { Id, Name, TypeKey, Pins, Params }`、`PinRef { ElementId, PinIndex }`、`PinSpec { Name, Role, Polarity }`、`LineElement { A, B, WireLabel }`、`JunctionElement { Terminals }`、`SimState`、`OperationEvent`、`OpKind` | 拓扑、引脚与运行时状态 |
| 元件 | `ElementRegistry.CreateDefault()`、各元件 `Stamp`/`ConductiveGroups`/`InternallyJoins`/`AuxCount`、`InductionMotor` | 元件模型与登记工厂 |
| 拓扑 | `NetBuilder.BuildTerminalIndex(out count)`、`Build(...) → NetBuildResult { TerminalCount, TermToNet, NetCount, NetTerminals, LineNames, LineDuplicate }`、`UnionFind` | 端子/连线/汇接归并成电气节点 |
| 求解 | `MnaBuilder.Solve(in SimState[]) → MnaSolveResult { Singular, NetVoltage, AuxCurrent, NodeRows, AuxUsed, SolveMs }`、`DenseLuSolver`、`MnaContext` | 复数相量 MNA 装配与线性求解 |
| 会话与事件 | `CircuitSession.Load(Netlist, SimState[])`、`Load(Netlist, object, SimState[])`、`Apply(OperationEvent)`、`AdvanceTo(double)`、`Snapshot() → CircuitSolution`、`PinVoltage`、`VoltageBetween`、`TryGetMotorLineCurrent`；`OpKind` 含 `SwitchOpen`、`SwitchClose`、`ButtonPress`、`ButtonRelease`、`EventInject`、`EventClear`、`LoadTorqueChange`、`FrReset`、`SetLux`、`LimitSwitchSet`、`LineChange`、`SetExpected` | 事件驱动时间推进、快照与引脚读数 |
| 诊断与故障 | `Diagnosis { Code, Layer, Level（类型 Severity）, RelatedElements, RelatedPins, RelatedNets, RelatedLines, MessageKey, Params }`、`DiagnoseContext`、`InvariantChecker`、`FaultInjector` | 结构/数值/时间诊断与故障注入实验；故障不作首期承诺 |
| IO | `NetlistJson.LoadFile/Parse`、`OpsJson.LoadFile/Parse`、`ParamTable.LoadFromFile`、`JsonReader`、`JsonWriter` | 网表/操作/参数 JSON 校验与读写 |

原型内部流程（事实，用于对接与测试设计，不代表精度承诺）：`CircuitSession` 按 `(Time, Sequence, ElementId, Kind)` 处理到期操作 → 瞬时固定点（最多 32 次扫描）→ 到期的定时器统一提交 → 连续推进到下一事件时间（子步不超过 1 ms）→ 循环至 `AdvanceTo` 目标时间。集成与算例以原型现有行为为基线，改动必须补测试说明。

### 3.6 读数导出契约（拟定 DTO，供阶段 7 呈现与阶段 6 消费）

```text
CircuitReadingSet（拟定；字段名与承载程序集在实施首改时确认）
  double TimeSec
  bool Singular
  bool Converged
  int NodeRows
  int AuxUsed
  int StateIterations
  NodeReading[] Nodes
    { int NetIndex; double VRe; double VIm; double Magnitude; double PhaseRad }
  ElementReading[] Elements
    { int ElementId; string Name; string TypeKey; int StateCode;
      int[] PoleStates;
      PinReading[] Pins }
  PinReading
    { int PinIndex; string PinName; int NetIndex; double VRe; double VIm;
      double Magnitude; double PhaseRad }
  Diagnosis[] Diagnoses（结构只读拷贝，不新增诊断语义）
```

- 相位单位：原型 `Complex.Phase` 为弧度（`Math.Atan2(Im, Re)`），DTO 保留弧度；呈现若显示角度由呈现侧换算并统一标注单位。
- 节点读数可取 `CircuitSolution.NetVoltage[netIndex]`；引脚读数与引脚到节点映射取 `Topology.TermToNet`、`Snapshot.NetVoltage` 或 `CircuitSession.PinVoltage(elementId, pinIndex)`；`PinName` 取 `ElementBase.Pins[pinIndex].Name`。
- **电流读数的现状限制**：原型没有通用支路/元件电流回收（[事实 F8](#22-工程与原型事实可复查非决策)）；目前可见电流为电源与辅助支路的 `MnaSolveResult.AuxCurrent`，以及 `CircuitSession.TryGetMotorLineCurrent(motorId, phase, out Complex current)`。首期“节点读数与读数呈现”可按节点电压/相位与既有电流输出实现；把“每个元件接点的电流/相位”完整纳入首期需要补支路电流回收与对应物理口径，属未决，见 §6.1 与 §6.2。
- 读数只由阶段 7 解算侧产生，呈现侧与阶段 6 只读消费，不在界面层重算或维护第二份电气量。

### 3.7 关键流程

1. **接线到解算（输入流程）**：阶段 6 在编辑态维护元件、端子、导线与拓扑；阶段 7 通过 `ICircuitTopologyProvider.TryGetSnapshot` 读取只读 `CircuitTopologySnapshot`（`revision`、`terminals[]`、`wires[]`、`nodes[]`、`components[]`，见 §4.2）→ 按阶段 7 维护的映射表（`typeId` + `terminalCode` → `CircuitCore` 元件类型与引脚序号）组装 `Netlist`（`ElementId` 连续索引，`LineElement`/`JunctionElement` 引用 `PinRef`；导线连接取自快照 `wires[]`，快照 `nodes[]` 为导线连通分量、不含元件内部导通，只用于包含关系校验）→ 校验引脚存在、类型可创建、参数完整 → `CircuitSession.Load(netlist, initialStates)` → 得到初始 `Snapshot` 与读数。`revision` 变化时重建映射并按需重新 `Load`。
2. **操作到解算（事件流程）**：界面/步骤触发操作 → 阶段 6 或阶段 7 适配层生成 `OperationEvent`（`Time`、`Sequence`、`Kind`、`ElementId`、`Pole`、`Key`、`Value`、`Text`）→ `Apply(op)` → `AdvanceTo(time)` → `Snapshot()` → 读数导出 → 呈现刷新。事件可重放、确定性优先；`Pole = -1` 表示元件级动作（见原型约定）。
3. **读数呈现流程**：`CircuitReadingSet` → 呈现层按元件/节点展示电压、相位、状态（`StateCode`/`PoleStates`）与诊断；`Singular == true` 或 `Converged == false` 时明确显示不可解/未收敛，不用 0 值掩盖。
4. **错误处理**：未知元件类型、越界引脚、缺失参数、非法 schema 在进入解算前拒绝并给出可定位错误（字段路径/元件标识）；原型 `JsonSchemaException`/`JsonParseException` 携带字段路径或行列号，适配层据此呈现，不静默吞错。
5. **数据只读**：网表/参数/操作序列若存 `Assets/StreamingAssets/Data/`，运行期只读；用户改动与运行态写 `PlayerPrefs`/`IndexedDB` 或内存会话（#13）。

## 4. 依赖与接口契约

### 4.1 阶段依赖

| 方向 | 依赖对象 | 内容 | 缺失时处理 |
| --- | --- | --- | --- |
| 上游 | 阶段 1 底座 | 数据服务与 `Assets/StreamingAssets/Data/` 只读加载、`schemaVersion` 校验、日志/错误约定；若读数呈现走 Web 或需跨端，还依赖 JS-bridge 契约 | 阶段 7 不另建第二套数据服务；先以纯 C# 夹具验证内核，再接入阶段 1 服务 |
| 上游 | 阶段 4 Web 基线 | 若 Demo 呈现放在 Web 页面，依赖 Vite 前端、WebGL 加载与同源数据发布映射 | 呈现载体进阶段 7 立项确认；不新建第二套前端 |
| 上游 | 阶段 5 步骤 Demo | 若 Demo 用步骤驱动操作序列，依赖其步骤/条件接口 | 首期最小算例可不依赖步骤，不提前改步骤模块 |
| 上游 | 阶段 6 电业务 | 只读拓扑快照 `CircuitTopologySnapshot`（`terminals`/`wires`/`nodes`/`components`、`revision`）与 `ICircuitTopologyProvider`，操作事件；阶段 6 不含解算核心 | 以阶段 6 方案 [4.3 节](06-electrical-business.md) 契约为上游；字段命名随阶段 7 首个提交对齐后冻结，阶段 7 在适配层转换，不改物理口径 |
| 自身 | 1130 `CircuitCore`（只读参考） | 内核起点与回归基线 | 已复制后以 1222 内副本为准，不反向修改参考工程 |
| 下游 | 阶段 8 Lit 套件 | 无直接接口；Demo 若需展示元件材质，只按 #16/#19 已定贴图口径预留，不在阶段 7 引入 Lit 套件 | 不阻塞阶段 7 退出 |

### 4.2 输入契约：阶段 6 拓扑快照 → 阶段 7 解算（拟定映射）

阶段 6 方案 §4.3 预留只读 `CircuitTopologySnapshot` 与 `ICircuitTopologyProvider.TryGetSnapshot`（字段与 C# 名称为实现拟定，随阶段 7 首个提交对齐后冻结）；本阶段以其为上游输入，并**由阶段 7 维护**“元件 `typeId` + 端子 `terminalCode` → `CircuitCore` 元件类 + 引脚序号”的映射表（阶段 6 方案 §4.3 边界约定）。快照到 `Netlist` 的拟定映射：

| 快照字段（阶段 6 方案 §4.3） | 阶段 7 处理（拟定） | `CircuitCore` 对应结构 | 约束 |
| --- | --- | --- | --- |
| `components[].instanceId`、`displayName` | 生成稳定 `elementId` 并写入 `name`，建立 `instanceId ↔ elementId` 映射 | `ElementBase.Id`、`Name`、`Netlist.Elements[Id]` | 快照字段名与阶段 6 统一为 `displayName`；`Id` 为数组索引且唯一；映射按快照重建，不写回阶段 6 编辑态 |
| `components[].typeId` + 阶段 7 映射表 | 映射为 `CircuitCore` 类型键并通过 `ElementRegistry` 或工厂创建 | `ElementBase.TypeKey`、`ElementRegistry.CreateDefault()` | 无映射的类型按阶段 6 约定忽略或报告，不因此删减阶段 6 几何与命名数据；忽略项须在实现说明登记 |
| `terminals[]`（`terminalRef`=`<instanceId>.<terminalCode>`、`instanceId`、`typeId`） | 用映射表把 `terminalRef` 解析为 `PinRef(elementId, pinIndex)`；保留反向表供读数按 `terminalRef` 回挂 | `PinRef { ElementId, PinIndex }`、`PinSpec { Name, Role, Polarity }` | `terminalRef` 是稳定标识；不靠显示名/导线名反推端点 |
| `wires[]`（`wireId`、`name`、`from`、`to`） | `from`/`to` 解析为两端 `PinRef`，生成 `LineElement`（`WireLabel` 取 `name`） | `LineElement { A, B, WireLabel }` | 理想导通；导线几何/路径属阶段 6，不进解算 |
| `nodes[]`（`nodeId`、`terminalRefs[]`，导线连通分量、不含元件内部导通） | 用于导线归并核对与按需生成 `JunctionElement`；核对口径为**包含关系校验**：每个 `nodeId` 的端子集合必须是 `NetBuilder` 某个 net 的子集，不做相等比较（`NetBuilder` 的电气节点可因元件内部导通而更大） | `JunctionElement { Terminals: PinRef[] }`、`NetBuilder` | 只做子集校验；若某 `nodeId` 的端子跨越多个 `NetBuilder` net，说明导线拓扑不一致则拒绝解算并报错（避免两份拓扑口径漂移） |
| `revision`、`circuitId`、`schemaVersion` | 作为快照版本、失效与数据校验依据；适配层持有，不写入 `Netlist` | 无直接对应字段，由适配层保存 | `revision` 变化触发重新映射/重建；`schemaVersion` 与原型 `circuit.*.v1` 的 `schema` 差异见 §4.4 |
| 元件电气参数 | 阶段 6 不解释电气行为参数；由阶段 7 参数表默认值 + 实例覆盖提供 | `ParamTable`（`circuit.params.v1`）、`ElementSpec.Params/Overrides`、`ElementParams` | 参数表 `source: "placeholder"` 为原型占位值，不得当实测参数对外承诺 |
| 操作事件 | 界面/步骤动作映射到 `elementId`、极号与动作种类 | `OperationEvent { Time, Sequence, Kind, ElementId, Pole, Key, Value, Text }`、`OpKind` | 可重放、确定性；`Kind` 取原型枚举值；故障注入类操作不在首期承诺 |

### 4.3 输出契约：阶段 7 解算 → 读数呈现 / 阶段 6（拟定）

- 输出为只读 `CircuitReadingSet`（§3.6）加诊断列表；不规定具体 UI 布局（阶段 7 立项时结合 UI Mockup 决定）。
- 与阶段 6 视图的衔接：读数可按 `terminalRef`（经 §4.2 反向映射）与 `wireId` 回挂为只读标签；阶段 6 仅预留挂点，不定义读数格式与计算（[阶段 6 方案](06-electrical-business.md) §4.3）。导线/支路电流读数同样受 §3.6 所述原型电流回收限制。
- 输出面向阶段 6 与呈现层均为只读消费：阶段 6 或呈现层发现读数异常时，通过新操作事件或重新解算获取新读数，不直接修改解算快照。
- 元件状态字段：`ElementReading.StateCode` 为原型状态码（如 `CoilState`、`BreakerState`、`TimeRelayState`、`InductionMotor` 状态码 0–3 等，见 `Model/ElementState.cs` 与各元件类），`PoleStates` 为每极通断 0/1；呈现层不自行推断状态。
- 诊断：`Diagnosis[]` 保持原型 `Code`/`Layer`/`Level`（类型 `Severity`）/`Related*`/`MessageKey`/`Params` 结构只读输出；是否对用户显示、如何映射文案进立项确认。
- 精度、容差与单位口径：不在此处定义；原型 `Complex.Phase` 为弧度，`Magnitude` 为相量幅值，显示换算由呈现侧负责并标注单位。

### 4.4 单一真源与兼容性约束

1. **拓扑唯一来源**：阶段 6 的编辑态模型（`CircuitDocument`）是接线拓扑唯一真源，`CircuitTopologySnapshot` 是其只读派生视图；阶段 7 的 `Netlist` 是解算侧只读映射，不另建第二份接线表，不回写或修改阶段 6 的编辑态数据（[阶段 6 方案](06-electrical-business.md) §4.3、§4.4）。
2. **读数唯一来源**：电气量只由 `CircuitCore` 解算产生并由阶段 7 导出；阶段 6、呈现层、Web 页面不重算潮流/电压/相位。
3. **数据唯一来源**：电路数据落 `Assets/StreamingAssets/Data/circuit/` 时遵循 #6/#13/#19 与 §3.1 第 5 条的文件归属：阶段 6 管元件类型定义与电路文档，阶段 7 管参数表/算例等解算侧只读数据；UTF-8 JSON、英文小写文件名、顶层 `schemaVersion`、运行期只读、发布映射为同一站点 URL、不建第二份真源。
4. **schema 兼容冲突（需显式处理，确认前不落盘）**：1130 `NetlistJson` 要求根字段 `schema: "circuit.netlist.v1"` 且只允许 `schema/elements/lines/junctions`，与 1222 数据约定的顶层 `schemaVersion` 不一致。拟定处理：确认前原型格式 JSON 只在测试夹具验证，不直接落盘进 `Assets/StreamingAssets/Data/circuit/`；落盘时在 1222 适配/加载层按已确认映射同时校验 `schemaVersion` 与原型 `schema`，或由 `NetlistJson` 扩展接受 `schemaVersion`（保持对原型 schema 兼容）；具体字段归属与 `schemaVersion` 数值由阶段 1 数据契约与阶段 7 实施首改同批确认，确认前不写成已定字段。
5. **程序集单一来源**：`CircuitCore` 只维护一份（`Assets/Scripts/CircuitCore/`）；不复制到 `Framework.Runtime` 或 Web 侧另写一份求解器。契约字段变更须设计与实现同批更新（[design/AGENTS.md](AGENTS.md) 第 3 条）。

## 5. 验收标准与验证方法

### 5.1 验收总则

- 阶段 7 退出（R7）必须同时满足：§5.2 各项验证动作已执行且通过；`node .github/scripts/check.mjs` 通过与 PR `static-gate` 绿色；GitHub 合并与 PlasticSCM `cs:N` 回读完成（§7）。
- **未实际执行或环境不可用的项目一律记为“未验证”并写明补验条件，不得写成通过**；PTC 模式下 Unity MCP 不可用时，不因等待或绕过验证而宣称完成（#19 风险段、根 [AGENTS.md](../../AGENTS.md) §5）。
- 本方案未虚构具体算例数值；测试断言以原型已有用例与解析推导为准，新增断言的期望值须在测试代码与验证记录中可复查。

### 5.2 验证动作、通过判据与测试清单

| 编号 | 验证动作（可复现） | 通过判据 | 证据记录 |
| --- | --- | --- | --- |
| V1 | Unity 编辑器（单一实例/MCP 会话）刷新并导入 `Assets/Scripts/CircuitCore/` 与测试程序集后编译；读取 Console | 无编译错误；`CircuitCore`、`CircuitCore.Tests` 程序集编译成功；无孤立/重复 GUID，`.meta` 与资产配对 | Console 输出摘要、编辑器日志位置；缺编辑器/MCP 时记“未验证” |
| V2 | 运行 `node .github/scripts/check.mjs` | 退出码 0，输出 `[OK] gate: N checks passed`；PR `static-gate` 绿色 | 命令输出、PR 检查状态 |
| V3 | Unity Test Runner 运行 EditMode 测试 `CircuitCore.Tests` | 全部通过，0 failed；记录总用例数与失败数为 0；未运行不得记通过 | Test Runner 结果/日志、PR 验证说明 |
| V4 | 运行最小算例（星/角 380V 结构与动作序列；解析算例） | 各算例测试通过，结果与解析期望在容差内（容差由现有测试/实施首改确认并记录，不声称满足未拍板的全局精度指标） | 测试输出或算例运行日志 |
| V5 | 读数导出与呈现最小验证（按 S0 立项确认的载体） | 节点读数、元件状态、奇异/未收敛提示与 `Snapshot()` 一致；界面不在前端重算；若呈现未实现则该项不通过、阶段 7 未完成 | 截图/运行记录、对比说明 |
| V6 | 静态与流程检查 | 新文件 UTF-8 无 BOM、LF；路径用 `/`；无 emoji；无手改 `.meta`/生成物；无新增过程台账；文档链接有效 | `check.mjs` 输出、PR diff |

**测试清单**：

1. 移植基线（须在 1222 复跑，来源 1130 `Tests/EditMode`）：
   - `LinearSolverTests`（11）：`VoltageDividerAnalytic`、`CurrentDivisionAnalytic`、`RlPhaseMinus45Degrees`、`SourceWithInternalResistanceExact`、`ShortedIdealSourceReportsSingular`、`SeriesSourcesAddUp`、`ThreePoleFuseOnlyOnePoleWiredIsNotSingular`、`IndependentIslandsDoNotLeakCurrent`、`InductiveReactanceFollowsFrequency`、`PiecewiseLinearConductionIsPhaseInvariant`、`FuseAndLampReactToRecoveredCurrent`。
   - `TopologyTests`（4）：`TwoWiresMergeIntoOneNet`、`LineNameIsNormalizedAndDuplicatesGetSuffix`、`JunctionMergesAllTerminals`、`RandomUnionFindMatchesIndependentBfs`。
   - `StarDeltaStructureTests`（3）：`AllEndpointsResolveToValidPins`、`Km2ClosedFormsStarPoint`、`Km3ClosedFormsDeltaWithoutShortingWindings`（改写去掉 View/UnityEngine 依赖后运行）。
   - 说明：以上共 18 项为 1130 纯内核/结构基线；1130 记录的 114 项通过含视图、寻路等非本阶段测试，不能直接引用为 1222 结果。
2. 阶段 7 新增最小测试（拟定，实施时补齐并随 PR 交付）：
   - IO 与契约：`NetlistJson`/`OpsJson`/`ParamTable` 正例解析、缺失/未知字段报错、`schemaVersion` 兼容策略测试；`OperationEvent` 名称/id 解析。
   - 三相稳态相量：三相电源电压/相位（ABC 正序、线电压与相电压关系）按解析值断言；星形/角形负载节点电压、相位关系。
   - 开关/接触器/继电器/时间继电器逻辑：`SwitchOpen`/`SwitchClose`/`ButtonPress`/`ButtonRelease` 的状态变化；`Contactor` 吸合/释放延时（`PullTimeMs`/`ReleaseTimeMs`）、`TimeRelay` 延时（`DelaySec`）在 `AdvanceTo` 下的时序断言；辅助触点联动。
   - 基础 RLC/电机：`Impedance` 的 R/L/C 频域电抗、频率变化；`InductionMotor` 端口绕组求解与基本运行态读数（不把未拍板的动态模型精度写成验收项）。
   - 读数导出：`CircuitReadingSet` 的节点/引脚电压与 `CircuitSession.PinVoltage`/`NetVoltage` 一致、相位为弧度、奇异/未收敛标志透传。
   - 诊断与边界：奇异拓扑返回 `Singular == true`；非法引脚/未知类型被拒绝。
3. 结果标注规则：每项按“通过 / 不通过 / 未验证”记录并附证据；测试清单未跑完或 V5 未做均不得宣布阶段 7 验收通过。

### 5.3 环境不可用时的处理

- 若 PTC 模式下 Unity MCP/编辑器不可用：允许先交付可静态检查的代码、测试与设计并运行 `check.mjs`；Unity 编译（V1）、测试（V3）、算例（V4）与呈现（V5）须显式标“未验证”，在关联 issue/PR 中写明补验条件与责任人，待编辑器/MCP 可用时补做后再做 R7 审查。不得另起批处理实例、不得杀死活动编辑器、不得手写 `.meta` 伪装导入成功。
- 若第三方包或许可问题阻塞：按 #5/#19 由实现侧选可编译方案；不因包问题跳过验证或降低验收标准。

## 6. 风险、未决与应对

### 6.1 未决项（不在本方案裁决）

| 未决项 | 现状与影响 | 指向与去向 | 本方案不做什么 |
| --- | --- | --- | --- |
| 精度指标（电压/电流/相位误差容限、数值方法升级） | #15 结论未包含精度指标；原型精度未在 1222 验证，1130 审查记录了通用性局限 | #15 未定项；进入阶段 7 立项时登记 `type/decision` issue 拍板 | 不写具体误差阈值、不承诺全局精度 |
| 故障态范围 | #15 未定；原型带 `FaultInjector`，但故障类型与呈现未拍板 | #15；另立 decision/task issue | 不把故障注入写进首期验收与交付 |
| 电机动态模型 | #15 只定“基础 RLC / 电机”，动态模型口径未定；原型 `InductionMotor` 含机械方程与 RK2 子步 | #15；进入阶段 7 时确认首期电机验收边界 | 不把启动/堵转/转速动态精度写成首期承诺 |
| 仪表范围与“节点读数”细节 | #15 只定“仪表先做节点读数与读数呈现；瞬态、示波器等后续”；功耗表/多功能万用表/示波器不在首期；原型缺通用支路电流回收，原始需求要求每个元件接点电流/相位 | #15；支路电流回收、功耗/万用表/示波器范围另立 decision issue | 不把三表或通用支路电流写入首期交付；不宣称已满足“每个元件电流” |
| Demo 具体内容 | #19 明确 Demo 场景、元件与数据到本阶段再定 | #19 阶段 7；S0 用 `type/task` issue 立项 | 不编造场景、元件清单、数据与呈现布局 |
| `schemaVersion` 数值与电路 JSON 字段归属 | #13/#19 授权技术侧拟定；原型 `circuit.*.v1` 使用 `schema` 且字段白名单严格，与顶层 `schemaVersion` 及业务 schema 需对齐 | #13/#19；阶段 1 数据契约与阶段 7 实施首改同批确认 | 不写死版本号或最终字段 |
| 读数呈现载体与刷新节拍/性能目标 | 呈现走 Unity 侧还是 Web 侧、刷新频率与性能目标未定；原型审查提示 500 节点每仿真秒约 4 s 计算 | 阶段 7 立项与后续任务 | 不写性能指标、不提前做复杂优化 |
| 原型已知局限的整改范围 | 1130 审查提及参考节点/连通性、支路电流回收、非线性相量判断、单一 50 Hz 频率等；其是否已修复及哪些纳入首期未核实 | 1130 审查文档为参考；整改项在阶段 7 立项/后续 issue 确认 | 不把审查建议当已定任务，也不宣称这些问题已解决 |

### 6.2 风险与应对

| 风险 | 依据 | 应对 |
| --- | --- | --- |
| PTC 模式下 Unity MCP 不可用，编译、`.meta` 导入、测试与呈现无法即时验证 | #19 风险段；总体方案 §6.2 | 先做可静态检查的移植、测试与文档；未跑项标“未验证”并登记补验；不写成通过、不绕过验证 |
| 1130 原型代码在 1222 未编译验证，可能暴露引擎/C# 版本或依赖问题 | F2–F5；[02-reference-reuse.md](../research/02-reference-reuse.md) §4 | S2 优先编译；仅做最小兼容修复并记录；不复用 1130 的验证结论代替 1222 结果 |
| 原型只在有限场景可靠，通用性与精度未验证 | F8（1130 审查记录） | 首期验收限定为已拍板范围与可解析验证的最小算例；精度/整改另立 issue；Demo 结论不外推到任意拓扑 |
| “节点读数”被误读为已含全部支路/元件电流 | F8 与 #15 原文差异 | 在 §3.6/§6.1 显式披露限制；支路电流回收与仪表范围另立 decision |
| 数据 schema 冲突导致网表无法进 1222 数据服务或校验失败 | F6 与 #13/#19 | §4.4 拟定兼容处理，首改同批确认字段与版本；不静默绕过 schema 校验 |
| 范围蔓延（带视图/寻路/资产、提前做示波器/万用表/瞬态、顺手重构） | #15/#19；根手册 §3 第 1 条 | 只带 §3.2 清单；Demo 内容走 S0 立项；新需求登记 issue |
| 契约与阶段 6 不一致造成二次接线/重复拓扑 | D9；[docs/AGENTS.md](../AGENTS.md) 第 2 条 | 以阶段 6 接线数据契约为上游，阶段 7 只映射不另建；契约变更双边确认并同批更新 |
| 参考工程许可与资产扩散 | 仅 1130 根目录有 MIT；其余参考项目未见根许可（[02-reference-reuse.md](../research/02-reference-reuse.md) §2、§4） | 只取 #19 指定的 `CircuitCore` 源码起点；不扩带 Prefab/模型/贴图/场景；如取用 1130 其他代码须另核许可与范围 |
| 移植时改名/重构导致与原型基线漂移、回归难对照 | 1130 审查与测试依赖类型名 | §3.1 约定不批量改名重构；先原样可编译可测，再另行改造 |
| 原型性能开销影响 Demo 交互流畅度 | F8（约 4 s/仿真秒@500 节点） | 首期最小算例控制规模；性能目标未定，若 Demo 需要优化另立任务，不在首期硬承诺 |

## 7. 流程与双仓库要求

1. **进入与退出关口**：阶段 7 在 R0 方案审查通过、阶段 6 R6 审查通过后进入；退出走 R7（[审查阶段方案](99-review-stage-plan.md) §7），审查对象为“`CircuitCore` 1222 编译、最小测试与算例”及本阶段交付证据。进入前先完成 S0 立项，Demo 具体内容不在实施中临时决定。
2. **立项与分支**：按 [.github/README.md](../../.github/README.md) 用 issue 模板建 `type/task`/`type/decision` issue（至少一个 `type/*`、`area/*` 标签与 milestone）；分支名 `<type>/<slug>`，提交与 PR 标题用 Conventional Commits 前缀；禁止直接向 `main` 提交或推送。
3. **提交纪律**：只按显式路径 `git add -- <路径...>`；不提交 `Library/`、`Temp/`、`Logs/`、`obj/`、`UserSettings/`、生成的 `.csproj`/`.sln`、`packages-lock.json`、构建产物等；`Packages/manifest.json` 与 `packages-lock.json` 如需变更须同批且锁文件只由 Unity 更新（根 [AGENTS.md](../../AGENTS.md) §3 第 3 条、§4.1）。
4. **门禁与 PR**：提交前运行 `node .github/scripts/check.mjs`；PR 用模板正文，写 `Closes #<issue>`，列出验证证据（Console、测试结果、算例输出、`check.mjs` 输出）并说明未验证项；`static-gate` 通过后按 rebase merge 合并并删除源分支，本地切回 `main` 并 `git pull --ff-only`。
5. **双仓库同步**：GitHub 合并完成后，在同一工作副本按 [.agents/skills/dual-repo.md](../../.agents/skills/dual-repo.md) 用 `cm status` 读取状态、显式路径 `cm co`/`cm add`、UTF-8 说明文件 `cm checkin`，回读新 changeset 并核对路径与 `.meta` 配对，在 PR 下补评论记录 `cs:N`。不在 Plastic 绕过 PR 评审，不使用 `cm add .`、`cm co .`、`cm undo`。
6. **Unity 操作纪律**：同一工程同时只有一个编辑器实例；同一时刻只让一个 agent 独占 Unity MCP（含只读）；活动编辑器未关闭时不对同工程启动第二个批处理实例；`Assets/` 新增/移动/删除后经编辑器或 MCP 刷新导入并取回 `.meta`，不手写 `.meta`、不伪造 GUID、不手改场景/预制体序列化资产。
7. **文档与过程记录**：只把稳定结论写入 `docs/design/` 并链接来源 issue；TODO、待拍板、进度、补验安排进 GitHub issue，不在仓库新建 `TODO.md`/`DECISION.md`/`ROADMAP.md` 等台账；接口/字段/契约变更与文档、实现同批交付；新增或修改文档后运行门禁。
8. **dsh 徽章**：由 dsh 产出的文档与 PR 正文末尾保留官方徽章及指向 `https://github.com/deepseek-ai/deepseek-harness` 的链接，不改色、文案、项目链接；代码、日志与 commit message 不塞徽章（根 [AGENTS.md](../../AGENTS.md) §3 第 12 条）。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
