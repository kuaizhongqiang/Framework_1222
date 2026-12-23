# 阶段 5 步骤 Demo 详细方案（VRF 底本、首批 8 条件、跳转专题）

- 读者：项目负责人、阶段 5 实施 agent、阶段 1/4/6/7 方案与实施 owner、R0/R5 审查方
- 类型：实施方案（阶段详细方案）；只落实 #8、#14、#19 与已拍板决策口径，给出可执行的设计、契约与验收，不新增技术决策
- 权威范围：执行顺序、平台与阶段边界以 [GitHub #19 首轮实施方案（简版）](https://github.com/kuaizhongqiang/Framework_1222/issues/19) 正文及 2026-12-22 Owner 评论为准；步骤底本与条件范围以 [#8](https://github.com/kuaizhongqiang/Framework_1222/issues/8)、[#14](https://github.com/kuaizhongqiang/Framework_1222/issues/14) 结论为准；总体编排见 [总体方案](00-overall-plan.md) 与 [审查阶段方案](99-review-stage-plan.md)；原始需求见 [requirement.md](../raw/requirement.md)“业务模块 / 步骤模块”；调研事实见 [初步调研报告](../research/01-initial-research.md) 与 [参考项目复用调研](../research/02-reference-reuse.md)；协作纪律见根 [AGENTS.md](../../AGENTS.md)、[docs/AGENTS.md](../AGENTS.md)、[design/AGENTS.md](AGENTS.md)。
- 状态：2026-12-22，v1.0。文中“已拍板”只指 #8/#14/#19 与 #4–#18 的结论；“实现默认/实现拟定”是本方案为可执行给出的工作口径，名称、字段、数值在实现首次改动时与设计、测试同批定稿，不构成新决策；“未决”须另开 `type/decision` 或 `type/task` issue。
- 依赖：[阶段 1 底座详细方案](01-foundation.md)（输入、相机、事件、数据、日志等服务的拟定契约与命名，本文 §4.2 按其对齐；该方案全部接口仍为拟定，待 R0/实现首改确认）；阶段 4 Web 基线（进入阶段 5 的前置，见 #19 与 [总体方案](00-overall-plan.md) §4）；参考实现 VRF 四份文档及 1130 `steps.md`（只读证据，见 §2.1）；`com.unity.test-framework` `1.1.33` 已声明但当前无测试程序集（见 [初步调研报告](../research/01-initial-research.md) §3.2）。
- 适用平台：Windows / WebGL（现阶段不做 VR，#4/#19）；Unity 团结引擎 `2022.3.62t16`、URP；步骤核心逻辑与单元测试不依赖 PlayMode 帧循环。
- 不适用范围：Demo 主题、场景、题目/文案等内容（#19 明示届时另定，未决）；`LineConnect`、`MeasurePair`、`GearAdjust` 条件（仅有枚举残留，不在首批，#14/#19）；阶段 6 电业务接线与阶段 7 电路解算；步骤编辑器工具（#19 阶段 5 交付未列）；VR 的 Unity UI 路线；`assistant/` 首版实现（#12）。

## 1 目标与边界

### 1.1 阶段目标

以 VRF `StepManager` 为底本，在 `Framework.Runtime` 内交付一套与 VRF 业务字段、`GlobalUIMgr`/`GlobalControllerMgr`/`GlobalCameraMgr`/`GlobalDataMgr` 等全局业务耦合解耦的通用步骤模块（#14/#19）：

1. **形态**：管理（`StepManager`，MonoBehaviour、静态实例）→ 进程（`ProcessingHandler`，仅分组）→ 步骤（`StepHandler`，挂在空物体上承载引用与输入参数）→ 阶段（`Prepare` → `Waiting` → `Complete`）。
2. **首批条件恰为 8 个**：`Click`、`Drag`、`Tool`、`UI`、`Question`、`Start`、`Finish`、`Default`；`LineConnect`、`MeasurePair`、`GearAdjust` 不迁入首批。
3. **跳转语义**：按 #14/#19 的五步语义与防坑原则实现，并作为本文单列专题（§3.8）给出可执行算法与边界矩阵。
4. **去耦合与新服务接口**：条件通过注入的服务契约获取交互事件、指针、面板、动画驱动、事件发布与日志；VRF 的 `GlobalUIMgr`、`InteractiveBase`、Input System 直连与业务字段全部剥离或隔离到适配层。
5. **可验证**：提供 EditMode 单元测试，覆盖跳转、回退、跨进程、当前步重跑、连续请求、Finish 六类验收场景及 8 个条件的行为、打断与降级；每加一个条件补测试（#19）。

### 1.2 交付物清单

| 编号 | 交付物 | 说明 |
| --- | --- | --- |
| D1 | 步骤运行时（`Assets/Scripts/Steps/`） | `StepManager`、`ProcessingHandler`、`StepHandler`、`ConditionBase`、8 个条件、条件注册表、服务契约与默认适配器 |
| D2 | 事件与结果契约 | 步骤阶段事件、进程变化事件、全部完成事件、请求结果码（值载荷，无对象引用） |
| D3 | 跳转专题实现 | ① 停止当前推进 → ② 全员 Reset + Prepare 归位 → ③ 严格前缀 `FastForward` → ④ 目标步起正常三阶段 → ⑤ 继续推进后续步骤/进程直到 Finish 或末步；越界拒绝；当前步重跑；连续请求后者覆盖 |
| D4 | EditMode + PlayMode 测试程序集与用例 | `Assets/Tests/EditMode/Steps/`（`Framework.Tests.Steps.EditMode.asmdef`，纯逻辑：`StepDriver` + 替身宿主/条件/服务 + 手动协程泵）与 `Assets/Tests/PlayMode/Steps/`（`Framework.Tests.Steps.PlayMode.asmdef`，MonoBehaviour/GameObject/StartCoroutine/Legacy Animation 集成）与 §5.3 测试清单；不依赖真实时间 |
| D5 | 验证证据 | 静态门禁输出、Unity 刷新编译后 Console 读取结果、测试运行结果；未执行项如实标“未验证” |
| D6 | 阶段退出输入 | 阶段 6/7 可引用的公开 API、条件扩展点与服务契约；Demo 内容另立 issue 后作为该阶段验收补充 |

### 1.3 明确不做与边界

- 不在本文预设 Demo 主题、场景、模型、动画片段、题目或 UI 文案（#19“Demo 展示的主题与内容届时再定”）；需要 Demo 内容时在进入阶段 5 时另立 issue（§6.2）。
- 不把 `LineConnect`、`MeasurePair`、`GearAdjust` 加入首批，也不在首批预留它们的枚举值或分支（§3.5）；阶段 6 若需接线条件，按 §3.6 扩展点与宿主绑定流程新增并另立 decision issue（见 `06-electrical-business.md` SG4/U5）。
- 不做步骤编辑器/Inspector 扩展（VRF `StepHandlerEditor` 等），不新建业务侧 JSON schema；步骤结构与引用仍保存在场景/预制体序列化字段中（§3.3.4），内容类数据 schema 属 #13 后续技术侧拟定。
- 不改 `Framework.Runtime.asmdef` 的程序集名与位置；不新建运行时全局管理器或第二套步骤机；不重复实现输入拾取射线（由阶段 1 输入服务唯一提供，§4.2）。
- 不把 VRF 参考代码整文件照搬；只参考实现思路并按本文设计重写（VRF 根目录未发现 LICENSE，见 [参考项目复用调研](../research/02-reference-reuse.md) §2）。
- 不因 PTC 模式下 Unity MCP 可能不可用而跳过验证或把未验证项写成通过（#19 风险段、根 [AGENTS.md](../../AGENTS.md) §5）。
- Unity 侧异步不使用 `Task`/`async-await`：步骤机、条件与所有运行时 C# 异步统一按协程口径（`IEnumerator` + `StartCoroutine`/可泵送调度），遵守 [总体方案](00-overall-plan.md) §3.7 与 [审查阶段方案](99-review-stage-plan.md) R-C32。

## 2 已拍板口径与来源

### 2.1 事实（2026-12-22 实读，参考实现与工程现状）

参考简称：`VRF` = `F:/Project/VRFInstallationCommissioningTrainingSimulation/trunk`；`1130` = `F:/Project/Framework_1130`。两者均为只读参考；以代码为准，不把文档中的过期描述当事实（根 [AGENTS.md](../../AGENTS.md) §3 第 2 条）。

**F-1 VRF 步骤模块结构与生命周期（已读 `StepManager.md`、`StepHandler.md`、`ConditionBase.md`、`Steps/README.md`、`Managers/Steps/README.md`、`Conditions/README.md` 与源码）**

- `StepManager`（MonoBehaviour，`SingletonBase`，静态 `Instance`）挂在场景节点，子节点为 `ProcessingHandler`（进程，仅收集子步骤，不执行逻辑），其直接子节点为 `StepHandler`（步骤，MonoBehaviour，挂在空物体上，序列化字段承载引用与输入参数）。`ProcessingHandler` 按子节点顺序收集步骤（`ProcessingHandler.md`）；`StepHandler` 在 `Awake` 生成 id（显式 `id` 优先，空则 `Step_{processingIndex}_{index}`）、由 `ConditionType` 经 `CreateCondition()` 创建条件并 `ConditionInit`（`StepHandler.cs:54-67`、`StepHandler.cs:152-165`）。
- 阶段：`StepManager` 用协程逐步驱动 `Prepare` → `Waiting` → `Complete`，每阶段后发布事件（`StepPreparedEvent` / `StepWaitingEvent` / `StepCompletedEvent`）；`Finish` 步骤先正常走完三阶段，随后 `EndChain()` 置 `isFinished`、回 `Idle` 并发布 `AllStepsCompletedEvent`（`StepManager.cs:233-284`、`StepManager.md` §Notes）。`StepLifecycle` 为 `Idle | Prepare | Waiting | Complete`。
- `ConditionBase` 是纯 C# 抽象类：`Prepare()` = `step.SetObjsActive()` + `step.HideAnimations()` + `OnPrepare()`；`Complete()` = `OnCompleteHide()` + `PlayAnimations()` + `WaitUntil(() => !AnyAnimationPlaying())` + `HideAnimationsOnComplete()`；`FastForward()` = `FastComplete()` = `OnCompleteHide()` + `StopAtLastFrame()` + `HideAnimationsOnComplete()`；`ForceComplete()` 置 `forceComplete` 与 `Status=Complete`；`WaitUntilOrForceComplete(Func<bool>)` 每帧轮询并在 `forceComplete` 时退出（`ConditionBase.cs:53-116`、`ConditionBase.md`）。
- 8 个有实现的条件：`Click`、`Drag`、`Tool`、`UI`、`Question`、`Start`、`Finish`、`Default`，由 `StepHandler.CreateCondition()` 的 `switch` 映射（`StepHandler.cs:152-165`）；`ConditionType` 枚举共 11 个值，其中 `LineConnect`、`MeasurePair`、`GearAdjust` 在 2026-09-30 随元件业务清理后仅剩枚举残留（`Steps/Conditions/README.md:23`、`Models/EnumAll.cs:479-503`）。
- `StepHandler` 序列化字段含 `id`、`displayName`、`description`、`conditionType`、`showObjs`、`hideObjs`、`animations`（`StepAnimation{animation, clip, hideOnComplete}`，Legacy `Animation` 精确控帧）、`tipsId`、`audioId`、`targetObj`、`dragObj`、`usingId`、`lines`、`points`、`gearType`（`StepHandler.cs:12-26`）。其中 `lines`/`points`/`gearType` 为 2026-09-30 随元件业务移除的条件残留；`tipsId` 在 `StepHandler.md:12` 标注映射 `StepContentData` 的 `StepTipsData.id`，但步骤流程与 8 个条件中无消费者（`TipsController` 使用自身字面量 id，未读取 `StepHandler.tipsId`）；`audioId` 在 `StepHandler.md:13` 明确标注 `reserved, no consumer`；`description` 在 `StepHandler.md:8` 记为原 `TipsController` fallback 的步骤文案（该 fallback 已移除）。`displayName` 运行时被改写为 `{id}_{Type}`，不得当 UI 文案（`StepHandler.md`）。
- 条件侧约定（`Conditions/README.md:26-30`）：`Waiting()` 的阻塞点必须可被 `ForceComplete` 打断；交互订阅成对且可幂等退订；面板/题目/工具在服务缺失或内容缺失时告警并跳过，不阻塞链条；Drag 以按下事件 + 松开帧查询判定，不用 Up 事件；Tool 为“点两次”。

**F-2 VRF 与 #19/防坑原则冲突的实现点（需在 1222 修正，不是要照搬的行为）**

- `StepManager.JumpToStep` 用 `Mathf.Clamp` 静默把越界下标钳到边界（`StepManager.cs:148-150`），与“越界拒绝而非静默 clamp”冲突。
- `StepManager.JumpTo` 在归位后遍历全部进程/步骤，前缀步骤走 `FastForward()`，但从 p=0 起重发 `ProcessChangedEvent` 并对 `p>0` 插入 `processingDelayTime` 等待（`StepManager.cs:293-311`）；即在快进阶段既发事件又耗真实时间。
- `ConditionBase.Complete()` 的动画播放等待用 `WaitUntil`，不响应 `ForceComplete`（`ConditionBase.cs:74`）；VRF 靠 `StopCoroutine` 硬停止当前推进来打断，而不是协作式标志。
- VRF `Managers/Steps/README.md:23` 写“`ConditionType.Finish` 特判：不走三阶段”，与 `StepManager.md`、`ConditionFinish.md` 及 `StepManager.cs:264-269` 的实际实现（Finish 走完三阶段后 `EndChain`）矛盾；以代码与 `StepManager.md` 为准。
- VRF 条件直接依赖 `GlobalControllerMgr`（按类名字符串找面板：`ConditionTool.cs:23-25` 找 `"ToolController"`，`ConditionStepPanelBase` 与 `ConditionQuestion` 同样按控制器类名查找）、`GlobalCameraMgr.Camera`、`EventBus<GlobalInteractionEventData>`、`InteractiveBase`、`UnityEngine.InputSystem.Mouse`、`GlobalUIMgr.CanvasRebuildVersion` / `IsSwitching`（`ConditionBase.cs:145-165`、`StepManager.cs:24-28,98-119`）。`StepContentData.json` / `QuestionData.json` 不是由条件读取，而是由 VRF `GlobalDataMgr` 加载并持有（`Managers/GlobalDataMgr.cs:25-38,183-192`），再由 `StepConditionUIController` / `QuestionController` / `ToolController` 经 `GlobalDataMgr` 取内容后向条件提供面板方法（如 `StepConditionUIController.ShowData(uiId)`，`Controllers/StepConditionUIController.cs:63`）；条件只把 `step.UsingId` 交给面板（`ConditionStepPanelBase.cs:41`、`ConditionTool.cs`、`ConditionQuestion.cs`）。

**F-3 1130 `steps.md` 的跳转与坑位记录（已读 `Assets/Framework/Docs/design/steps.md`）**

- 状态是“重放”出来的而非存快照：归零（全部条件与动作槽复位）→ 严格前缀重放到终态 → 目标步起正常执行（`steps.md` §5 第 160-167 行）。
- 边界：跳转到当前步 = 重跑；越界（进程或步骤）拒绝，不钳制（参考 VRF 的 `Mathf.Clamp` 是已知坑）；连续请求后者覆盖（单槽 + 序号，参考实现为“先到者胜”）；前缀阶段静默，不发进入/完成事件；`AllCompleted` 每个 run 一次；链结束后仍允许跳转（`steps.md` §5 第 176-185 行）。
- 打断：所有 `Waiting` 阻塞点必须走可打断原语（`steps.md` §1.1 第 26 行、§3 第 117 行）；一次推进只让一步完成数 +1；`Prepare` 期间到达的推进请求记为 pending，进入 `Waiting` 后立即生效。
- 动作槽 `ApplyFinalState()` = `Prepare` 的进入槽 + `Complete` 的退出槽都生效，漏进入槽会让“进入该步时隐藏罩子”在跳转后失效（`steps.md` §1.2、§5 第 175 行）。
- 结果码与拒绝语义：越界/未启动/链首等返回明确结果码，拒绝只记 Warning、不改变状态、不发事件（`steps.md` §4.1–§4.2）；事件载荷只用值类型与字符串，不带对象引用（§6 第 211 行）。
- 1130 以纯 C# `StepRunner` + 宿主协程运行，并用 EditMode 手动协程泵（`Assets/Framework/Tests/EditMode/Support/StepPump.cs`）做确定性断言；1130 根目录有 MIT LICENSE。

**F-4 当前工程基线**

- `Assets/Scripts/` 仅有 `Framework.Runtime.asmdef`（程序集名 `Framework.Runtime`）与 `AGENTS.md`，无任何 `.cs`、无测试程序集；`com.unity.test-framework` `1.1.33` 已在 `Packages/manifest.json` 声明；Input System、Cinemachine、Addressables、Highlight 均未声明（[初步调研报告](../research/01-initial-research.md) §3.2–§3.3）。
- `docs/design/` 已有总体方案、审查阶段方案与并行的阶段 1–8 详细方案（含 [阶段 1 底座详细方案](01-foundation.md)、`04-web-baseline.md`、`06-electrical-business.md`、`07-circuit-solver-demo.md`）；阶段 1 方案的接口、类型名与目录均为“拟定契约”，不是负责人已拍板细节（`01-foundation.md` §2/§3）。

**F-5 MCV `StepSystem_Manual.md` 的跳转基线（2026-12-22 实读 `F:/Project/MCV_Module_0802/docs/StepSystem_Manual.md` §4.1、§4.2、§4.3、§8）**

- §4.1“核心原则：所有跳转从 P0S0 重置”：任意跳转（向前或向后）统一为 `StopAllCoroutines`（中断当前执行）→ `PrepareAllConditions()`（所有条件 Reset + Prepare，隐藏动画物体）→ 从 P0S0 起目标之前逐步 `FastForward` 到末帧 → 目标及之后正常执行；跳转代价与距离成正比。
- §4.1/§4.3 明确：归位阶段动画物体是隐藏（`HideAnimations`），不是定格首帧；“定格首帧”只发生在目标步进入 `Waiting` 时（`ShowAnimationsAtFirstFrame`）；`showObjs/hideObjs` 在 `Prepare` 设定一次。
- §4.2：三阶段为 `Prepare`（`SetObjsActive` + `HideAnimations` + `OnPrepare`）→ `Waiting`（子类首行定格首帧 + 交互循环）→ `Complete`（`OnCompleteHide` + `PlayAnimations` + 等播完 + `HideAnimationsOnComplete`），每阶段后发对应事件。§8：`JumpTo` = 中断当前 → `PrepareAllConditions()` → 目标之前 `FastForward` → 目标及之后 `ExecuteStep` → 继续正常推进。
- 该手册是 MCV 参考工程文档（其 §4.2/§9 写 Finish 不执行三阶段，1222 以 #19 与 VRF 代码的“Finish 走完三阶段再 `EndChain`”为准）；它确认“全员 Reset + Prepare 归位”是所有跳转的统一基线，对目标之后步骤执行 Prepare 属设计本身，不作为缺陷或未决项。

### 2.2 已拍板结论（逐条来源）

| 编号 | 已拍板内容 | 来源 |
| --- | --- | --- |
| P-01 | 步骤模块以 VRF/MCV 的 `StepManager` 为蓝本；后续细化确认以 **VRF 的 `StepManager`** 为底本 | #8、#14（选 B） |
| P-02 | 首批纳入 VRF 现有全部有实现的条件：Click / Drag / Tool / UI / Question / Start / Finish / Default；`LineConnect`、`MeasurePair`、`GearAdjust` 仅有枚举残留，不在首批 | #14、#19 |
| P-03 | 步骤模块采用线性单步、管理-进程-步骤-阶段形态；管理为 `StepManager` 单例 Mono 类，进程只分组不执行逻辑，步骤 Handler 挂在空物体上编辑引用与输入参数，阶段为 prepare / waiting / complete | #19 阶段 5；[requirement.md](../raw/requirement.md)“步骤模块” |
| P-04 | 跳转语义：① 停止当前推进 → ② 全部条件 Reset + Prepare 归位 → ③ 严格前缀按顺序 FastForward 到终态（不跑 Waiting、不发完成事件） → ④ 从目标步起正常 Prepare/Waiting/Complete → ⑤ 继续推进后续步骤与进程直到 Finish 或末步 | #14、#19 |
| P-05 | `NextStep` / `Skip` / `CompleteCurrentStep` 只对当前条件 `ForceComplete`；`PrevStep` 等统一走 `JumpToStep` | #19（补充 #14 未逐字回答的语义） |
| P-06 | 防坑原则：越界拒绝而非静默 clamp；被前缀跳过的步骤不发完成事件；目标步为当前步时从头重跑；所有 Waiting 阻塞点走可打断原语；跳转后动画/显隐状态与正向执行完前缀一致 | #14、#19（引用 1130 `steps.md`） |
| P-07 | 拆掉 VRF 的 `GlobalUIMgr`/业务字段耦合，保留 Prepare/Waiting/Complete、`ForceComplete`、条件扩展与新服务接口；每加条件补测试 | #19 |
| P-08 | 验收：跳转 / 回退 / 跨进程 / 当前步重跑 / 连续请求 / Finish 的单元测试通过；Demo 主题与内容届时另定 | #19 阶段 5 与交付物第 5 项 |
| P-09 | 阶段顺序：… → 阶段 4 Web 基线 → 阶段 5 步骤 Demo → 阶段 6 电业务 → …；阶段 6/7 以阶段 5 交付为前置；阶段 3 不含步骤 Demo | #19 正文与 Owner 评论；[总体方案](00-overall-plan.md) §4 |
| P-10 | 现阶段不做 VR；Windows 与 WebGL 按 WebGL 路线走；Vite Web 与 Electron Windows EXE 共用同一份 Web/WebGL 内容 | #4、#18、#19 |
| P-11 | `PTC` 模式下 Unity MCP 可能不可用；先写可静态检查的代码/设计，未实机验证项标“未验证”，不写成通过；包版本由实现侧按编译通过选定（#5） | #19 风险段、#5、根 [AGENTS.md](../../AGENTS.md) §5 |
| P-12 | 过程记录只进 GitHub issue；PR 必须关联 issue 并通过 `static-gate`；GitHub 合并后同步 PlasticSCM 并在 PR 记录 `cs:N`；文档与 PR 末尾保留官方 dsh 徽章 | 根 [AGENTS.md](../../AGENTS.md) §3、§4 |

### 2.3 本方案的判断与实现默认（不是已拍板）

以下是为“可执行、可测试”给出的实现拟定，R0 或实现首改时可调整；调整须同步本文、实现与测试。

- J-01 驱动例程以协程 `IEnumerator` 表达（沿用 VRF `Prepare/Waiting/Complete` 协程形态）；步骤/进程延迟不使用 `WaitForSeconds`，改用可识别的 `StepDelay` 延迟令牌（`CustomYieldInstruction`）：Unity 运行期以该令牌等待，EditMode 手动协程泵把它视为“时间已过”并记录请求时长而不真实等待。Unity 侧异步（驱动、条件、延迟）一律使用协程，不使用 `Task`/`async-await`（[总体方案](00-overall-plan.md) §3.7、[审查阶段方案](99-review-stage-plan.md) R-C32）。
- J-02 条件不访问任何全局单例或 `InputSystem` 静态 API，所需能力全部从注入的 `StepServices` 契约取得；服务缺失或内容不可解析时告警并跳过（不卡链），沿用 VRF 降级约定。
- J-03 条件创建从 `StepHandler.Awake` 的 `switch` 提升为 `StepConditionRegistry`（注册表）：默认注册首批 8 个条件；外部模块（如阶段 6 接线）可注册新条件并用闭包注入自己的事件适配器。未注册或未知的类型报 Error 并阻止链启动，不静默降级为 `Default`。`ConditionType` 首批 8 值由阶段 5 固定；后续阶段新增条件时由**新增条件所属阶段**在其 PR 中于枚举尾部追加新值并完成注册（只增不改、不重排，不改阶段 5 核心逻辑），同批补测试与文档。
- J-04 `FastForward()` 在 VRF `FastComplete`（`OnCompleteHide` + 末帧 + `hideOnComplete`）之前重新应用该步的进入态（`SetObjsActive` + `OnPrepare`），以落实 P-06“跳转后动画/显隐状态与正向执行完前缀一致”（对应 1130 `ApplyFinalState` = 进入槽 + 退出槽）；要求 `Prepare/OnPrepare/OnCompleteHide` 幂等。
- J-05 前缀快进期间不发任何步骤事件（不只“完成事件”）、不加步骤/进程延迟，同步完成；`ProcessChangedEvent` 仅在目标进程相对跳转前发生进程变化时发一次（参考 1130 “前缀阶段静默”与 `_lastEmittedProcess`）；目标步及其后按正常时序发事件与延迟。
- J-06 连续请求采用“后者覆盖”：每次合法请求先停止当前推进协程，再从归位重新开始；被拒绝的请求不停止当前推进、不改状态、不发事件。依据 1130 `steps.md` §5（后者覆盖）；#19 未逐字规定，按实现默认并用测试锁定。
- J-07 `ForceComplete` 只打断 `Waiting`（含 `Prepare` 期间置位、进入 `Waiting` 即退出）；`Complete` 的动画播放等待不因 `ForceComplete` 截断（与 VRF 一致，避免 `NextStep` 把动画播一半掐掉）；跳转仍通过停止当前协程立即打断 `Complete` 等待。
- J-08 `ResetCondition()` 增加虚拟钩子 `OnReset()`，由条件释放自身临时态（关面板、清拾取态、退订）；`Prepare` 负责场景归位。VRF 的 `WaitCanvasRebuild`/`canvasRebuildWaitTimeout` 属 `GlobalUIMgr` 耦合，移除；启动前就绪由宿主决定何时调用 `StartExecution`。
- J-09 事件载荷只用索引、字符串与枚举，不带 GameObject/MonoBehaviour/Handler 引用（参考 1130 §6）；事件时序沿用 VRF 代码：`StepPrepared` 在 Prepare 后、`StepWaiting` 在 Waiting 后、`StepCompleted` 在 Complete 后发布。
- J-10 步骤序列化字段只保留 8 条件实际使用的项（`id`、`conditionType`、`showObjs`、`hideObjs`、`animations`、`targetObj`、`dragObj`、`usingId`）；不迁入 `lines`/`points`/`gearType`、`tipsId`/`audioId`、`description`、`displayName`（运行期计算 `{id}_{Type}`）。步骤数据留在预制体/场景，不写 JSON；内容数据 schema 属 #13 后续决定。
- J-11 目录、命名空间、文件名、接口名、结果码取值、测试程序集名均为实现拟定（§3.2、§3.3）；阶段 1 方案已约定底座命名空间 `Framework.Runtime.Foundation`、目录 `Assets/Scripts/Foundation/<域>/`；测试按 `01-foundation.md` §3.6“根 `Assets/Tests/EditMode/` + 根程序集 `Framework.Tests.EditMode`，各业务域在子目录放独立 asmdef”的统一约定，阶段 5 使用 `Assets/Tests/EditMode/Steps/Framework.Tests.Steps.EditMode.asmdef` 与 `Assets/Tests/PlayMode/Steps/Framework.Tests.Steps.PlayMode.asmdef`（均拟定，见 §3.2）。步骤业务不放进 `Framework.Runtime.Foundation`，用 `Assets/Scripts/Steps/` 与 `Framework.Steps`。
- J-12 首批不做 `NextProcess`/`PrevProcess`/`JumpTo(displayId)` 等 #19 未要求的便捷 API（VRF 未提供、1130 有，但不在阶段 5 验收范围）；需要时由消费方用 `JumpToStep(p, s)` 组合或另立 issue。
- J-13 阶段 1 输入契约（`01-foundation.md` §3.4.3）已固化：`InteractionEvent { InteractionKind Kind; IInteractable Target; Vector2 ScreenPosition }`（命中已注册交互物时 `Target` 为该物、无命中 `Target = null`，不另设独立 ID 字段；目标 ID 经 `Target?.InteractableId` 取得）；`InteractionKind` 至少 `PointerDown`/`PointerUp`/`Click`；去重规则为“命中时先同步调 `Target.OnInteraction(evt)` 一次，再向 `Interaction` 订阅者广播同一事件一次；未命中不调 `OnInteraction`，仅广播一次 `Target = null`；目标组件只处理 `OnInteraction`，全局观察者只订阅 `Interaction`，不得重复计数”；不提供独立 Drag 事件，拖拽由 `PointerSnapshot` 屏幕坐标 + 本帧按下/松开 + `TryPickInteractable(Vector2 screenPosition, out IInteractable target)` 组合；`ICameraService.MainCamera` 为唯一主相机入口。阶段 5 的 `IStepInteractionSource` 默认适配器只订阅 `IInputService.Interaction`（全局观察者出口），`IStepPointer` 默认适配器包 `PointerSnapshot` 与 `TryPickInteractable`，条件只认阶段 5 契约。
- J-14 为落实可测接缝与 01 §5.2 分层：步骤执行逻辑收敛到纯 C# 的 `StepDriver`（internal，按 `IStepProcess`/`IStepHost` 接口工作，返回 `IEnumerator` 供 Unity 协程或手动泵驱动）；`StepManager`（MonoBehaviour，静态实例）保留 VRF 公开 API，仅负责绑定、`StartCoroutine`/`StopCoroutine` 协程启动与停止及 Unity 生命周期，校验与状态委托 `StepDriver`；`ProcessingHandler` 实现 `IStepProcess`，`StepHandler` 实现 `IStepHost`，条件依赖 `IStepHost` 而非 MonoBehaviour。纯逻辑用例（驱动、跳转、条件、注册表）在 EditMode 用替身宿主/条件/服务驱动 `StepDriver`；依赖真实 `GameObject`/MonoBehaviour/`StartCoroutine`/Legacy `Animation` 的用例放 PlayMode。
- J-15 运行期启动默认自动：序列化 `autoStart = true`（沿用 VRF 自动启动）；宿主扩展接管流程为 `StepConditionRegistry.CreateDefault()` → `Register(...)` → `StepManager.Bind(services, registry)` → `StartExecution()`（`Bind` 表示宿主接管，`StepManager.Start()` 不再自动绑定/启动；只设 `autoStart = false` 而不 `Bind` 时，`Start()` 仍用默认服务/注册表绑定但不自动启动，由宿主调用 `StartExecution()`）。测试/宿主可用替身服务显式 `Bind` 后手动驱动。

### 2.4 冲突与覆盖关系

1. #8 先定“VRF/MCV 底本”；#14 明确为 VRF `StepManager` 并纳入全部有实现的条件；#19 进一步补全 `NextStep`/`Skip`/`CompleteCurrentStep` 只做 `ForceComplete`、`PrevStep` 等统一走 `JumpToStep`、残留三项不在首批。以 #14/#19 为准。
2. 1130 不是底本（#14 选 VRF）；1130 `steps.md` 只作为 P-06 防坑原则与测试方法（手动协程泵、结果码、后者覆盖、静默前缀）的参照。凡 VRF 代码与 P-06 冲突处（F-2 的 clamp、前缀发事件与延迟、Finish 文档矛盾），按 #19 与 P-06 修正，并在 §6.1 风险表与测试中对齐。
3. #19 要求“全部条件 Reset + Prepare 归位”与“跳转后动画/显隐状态与正向执行完前缀一致”并存。MCV `StepSystem_Manual.md` §4.1/§4.3/§8 确认：全员 Reset + Prepare 归位是所有跳转统一基线，对目标之后步骤执行 `Prepare` 属设计本身；#19 的前缀一致指前缀步骤与目标步的状态一致（见 §3.8.4）。本方案以 J-04 让前缀步骤的显隐终态在快进时最后生效，不引入快照/归位槽机制。

## 3 详细方案

### 3.1 总体结构与职责

```
场景节点：StepManager（MonoBehaviour，静态 Instance；门面/宿主，负责绑定、StartCoroutine/StopCoroutine 与公开 API 转发）
  ├─ 持有 internal StepDriver（纯 C# 步骤驱动核心：下标/阶段状态、校验、ExecuteAll/ExecuteStep/JumpTo/StopCurrentAdvance）
  └─ 子节点：ProcessingHandler（进程，MonoBehaviour : IStepProcess，仅分组与收集）
        └─ 子节点：StepHandler（步骤，MonoBehaviour : IStepHost，挂空物体，序列化引用与参数）
              └─ 运行期条件：ConditionBase 子类（纯 C# 类，非 MonoBehaviour，只依赖 IStepHost 与注入服务）
```

| 角色 | 类型 | 职责 | 不做的事 |
| --- | --- | --- | --- |
| 管理（门面） | `StepManager`（MonoBehaviour） | 绑定服务/注册表与 `autoStart`；启动/停止协程；把公开 API（`StartExecution`/`JumpToStep`/`PrevStep`/`NextStep` 等）转发给 `StepDriver`；`Awake`/`Start`/`OnDestroy` 生命周期 | 不复制驱动逻辑；不直接操作场景业务对象；不解析内容数据；不查全局 UI/相机/交互管理器 |
| 驱动核心 | `StepDriver`（internal 纯 C#） | 持有 `(currentProcessingIndex, currentStepIndex, currentStep, lifecycle, isFinished)`；校验请求并返回 `StepRequestResult`；提供 `ExecuteAll`/`ExecuteStep`/`JumpTo`/`PrepareAllConditions`/`StopCurrentAdvance`/`EndChain` 等 `IEnumerator` 例程；经 `IStepProcess`/`IStepHost` 与 `IStepEventSink`/`IStepLog` 工作，不依赖 MonoBehaviour | 不调用 `StartCoroutine`；不访问场景单例；不自己创建条件或收集层级 |
| 进程 | `ProcessingHandler`（MonoBehaviour，实现 `IStepProcess`） | 持有本进程步骤列表（按子节点顺序）；提供按序号/id 取步骤；`StepCount` | 不执行逻辑、不推进、不发事件 |
| 步骤 | `StepHandler`（MonoBehaviour，实现 `IStepHost`） | 承载序列化参数；提供阶段场景操作（`SetObjsActive`、动画控制六法）；持有运行期条件实例；把动画操作转给 `StepServices.Animations` | 不自行推进、不直接读取服务单例 |
| 条件 | `ConditionBase` 及其子类（纯 C#） | 实现 `Prepare`/`Waiting`/`Complete`/`FastForward`/`ResetCondition`/`ForceComplete` 的协作式生命周期；经 `IStepHost` 操作步骤视图 | 不推进下标、不改驱动状态、不在 `Waiting` 里用不可打断等待、不依赖具体 `StepHandler`/MonoBehaviour |
| 服务 | `StepServices` 及 `Contracts/*` | 交互事件、指针、面板/题目/工具服务、动画驱动、事件出口、日志的可注入接口 | 不持有步骤状态；测试与运行期可替换 |

### 3.2 目录、命名空间与约定（实现拟定；与 [阶段 1 底座详细方案](01-foundation.md) §3.6 拟定命名对齐）

- 程序集：沿用 `Assets/Scripts/Framework.Runtime.asmdef`（程序集名 `Framework.Runtime`），不改名、不新增运行时 asmdef。新增 C# 文件后由 Unity 编辑器/MCP 刷新生成 `.meta`，不手写 `.meta`（根 [AGENTS.md](../../AGENTS.md) §3 第 4 条）。
- 命名空间：步骤业务根命名空间拟 `Framework.Steps`（条件 `Framework.Steps.Conditions`、契约 `Framework.Steps.Contracts`、适配器 `Framework.Steps.Services`）；底座服务在 `Framework.Runtime.Foundation`（`01-foundation.md` §3.6，拟定），步骤模块只在适配层引用它，不把业务类型放进底座命名空间。
- 运行时目录（`Assets/Scripts/Steps/`，与阶段 1 的 `Assets/Scripts/Foundation/<域>/` 平级）：

```
Steps/
  StepManager.cs              // 管理者门面：静态 Instance、Bind/autoStart、StartCoroutine/StopCoroutine、公开 API 转发
  StepDriver.cs               // internal 纯 C# 驱动核心：状态、校验、ExecuteAll/ExecuteStep/JumpTo/StopCurrentAdvance
  IStepProcess.cs             // 进程视图契约（IStepProcess：Id/StepCount/GetStep/GetSteps）
  IStepHost.cs                // 步骤视图契约（IStepHost：Id/Type/Condition/显隐与动画六法/目标与 usingId）
  ProcessingHandler.cs        // 进程：收集与查询，实现 IStepProcess
  StepHandler.cs              // 步骤：序列化参数、场景操作、条件持有，实现 IStepHost
  StepLifecycle.cs            // StepLifecycle、StepStatus
  StepRequestResult.cs        // StepRequestCode、StepRequestResult
  StepEvents.cs               // 阶段/进程/全部完成事件载荷
  StepDelay.cs                // 延迟令牌（CustomYieldInstruction）
  StepServices.cs             // 服务束
  Conditions/
    ConditionType.cs          // 首批 8 值枚举；后续阶段在尾部追加
    StepConditionRegistry.cs  // 条件注册/创建（默认 8 个），工厂 Func<IStepHost, ConditionBase>
    ConditionBase.cs
    ConditionStepPanelBase.cs // UI / Start / Finish 共用面板流程
    ConditionClick.cs
    ConditionDrag.cs
    ConditionTool.cs
    ConditionUI.cs
    ConditionQuestion.cs
    ConditionStart.cs
    ConditionFinish.cs
    ConditionDefault.cs
  Contracts/
    IStepInteractionSource.cs
    IStepPointer.cs
    IStepUiPanelService.cs
    IStepToolPanelService.cs
    IStepQuestionPanelService.cs
    IStepAnimationDriver.cs
    IStepEventSink.cs
    IStepLog.cs
  Services/
    LegacyAnimationDriver.cs  // 运行时 Legacy Animation 实现（Play+Sample+Stop）
    Stage1StepServices.cs     // 阶段 1 服务适配（命名与解析方式以 01 为准）
  AssemblyInfo.cs             // [assembly: InternalsVisibleTo("Framework.Tests.Steps.EditMode")] 与 "...PlayMode"
```

- 测试按 [阶段 1 底座详细方案](01-foundation.md) §3.6“根 `Assets/Tests/EditMode/` + 根 asmdef `Framework.Tests.EditMode`，各业务域在子目录放独立 asmdef”的约定；阶段 5 在 `Steps/` 子目录放独立程序集（均为实现拟定，随阶段 5 首个 PR 经确认后由 Unity 生成 `.meta`）：

```
Assets/Tests/EditMode/Steps/
  Framework.Tests.Steps.EditMode.asmdef   // 纯逻辑用例（驱动、跳转、条件、注册表）
  Support/StepPump.cs                     // 手动协程泵（借鉴 1130 思路自行编写）
  Support/StepTestBuilder.cs              // 纯 C# 替身宿主/进程/条件/服务装配，不创建 GameObject
  Support/Fakes/…                         // 交互源、指针、面板、题目、工具、动画驱动、事件、日志替身
  StepManagerRunTests.cs                  // 正常流程、Finish、NextStep 语义、StepDelay
  StepJumpTests.cs                        // 跳转、回退、跨进程、当前步重跑、连续请求、StartExecution 语义
  StepConditionTests.cs                   // 8 条件行为、打断、降级、清理
  StepConditionExtensionTests.cs          // 注册表与扩展
Assets/Tests/PlayMode/Steps/
  Framework.Tests.Steps.PlayMode.asmdef   // MonoBehaviour/GameObject/StartCoroutine/Legacy Animation 集成用例
  StepSceneIntegrationTests.cs            // 层级收集、Awake/Start/autoStart/OnDestroy、StartCoroutine 下公共 API
  StepHandlerObjectTests.cs               // 真实 StepHandler 显隐/目标激活/LegacyAnimationDriver 控帧
```

`Framework.Tests.Steps.EditMode.asmdef` 字段（与 07/08 测试 asmdef 模板一致）：

```json
{
  "name": "Framework.Tests.Steps.EditMode",
  "rootNamespace": "Framework.Tests.Steps",
  "references": ["Framework.Runtime", "UnityEngine.TestRunner", "UnityEditor.TestRunner"],
  "includePlatforms": ["Editor"],
  "excludePlatforms": [],
  "allowUnsafeCode": false,
  "overrideReferences": true,
  "precompiledReferences": ["nunit.framework.dll"],
  "autoReferenced": false,
  "defineConstraints": ["UNITY_INCLUDE_TESTS"],
  "versionDefines": [],
  "noEngineReferences": false
}
```

`Framework.Tests.Steps.PlayMode.asmdef` 字段（同模板，PlayMode 不限 Editor 平台）：

```json
{
  "name": "Framework.Tests.Steps.PlayMode",
  "rootNamespace": "Framework.Tests.Steps",
  "references": ["Framework.Runtime", "UnityEngine.TestRunner", "UnityEditor.TestRunner"],
  "includePlatforms": [],
  "excludePlatforms": [],
  "allowUnsafeCode": false,
  "overrideReferences": true,
  "precompiledReferences": ["nunit.framework.dll"],
  "autoReferenced": false,
  "defineConstraints": ["UNITY_INCLUDE_TESTS"],
  "versionDefines": [],
  "noEngineReferences": false
}
```

- 新增测试程序集属于阶段 5 实施内容：按 `Assets/Scripts/AGENTS.md` 第 1、3 条，新增 asmdef 与引用方向随阶段 5 首个 PR 说明；依赖方向只有“测试程序集 → `Framework.Runtime`”，运行时不引用测试；测试代码经 `InternalsVisibleTo` 访问 `internal StepDriver`，不依赖 `Framework.Runtime.Foundation` 之外的新运行时程序集。
- 禁止在条件/管理器中散布 `Debug.Log`；所有日志走 `StepServices.Log`（J-02），运行期默认适配器转发到阶段 1 日志门面或 Unity 控制台。

### 3.3 核心类型、数据结构与公开 API

#### 3.3.1 枚举与结果

```csharp
public enum StepLifecycle { Idle, Prepare, Waiting, Complete }   // 管理器当前阶段（沿用 VRF 名称）
public enum StepStatus { Ready, Waiting, Complete }              // 条件状态（VRF 的 StepStutus 为笔误，1222 更正）

public enum StepRequestCode { Ok, NotReady, NotRunning, UnknownProcess, UnknownStep, AtStart }
public readonly struct StepRequestResult
{
    public StepRequestCode Code { get; }
    public bool Ok => Code == StepRequestCode.Ok;
}
```

- 结果码语义：`Ok` 已受理；`UnknownProcess` 进程下标越界；`UnknownStep` 步骤下标越界或目标进程无步骤；`AtStart` 已在链首无上一步（`PrevStep`）；`NotRunning` 尚未启动/无当前步（`PrevStep`）；`NotReady` 未绑定、条件创建失败或链不可用。拒绝只记 Warning（`NotReady` 的初始化失败记 Error），不改变任何状态、不停止当前推进、不发事件（1130 §4.2 口径，P-06）。
- 布尔化的 `Ok`/`Code` 名称与取值是实现拟定，测试按语义断言，不依赖具体数字。

#### 3.3.2 `StepManager`（门面）、`StepDriver`（驱动核心）与公开 API

**职责切分（J-14）**：`StepManager : MonoBehaviour` 保留 VRF 的单例与公开 API，负责 `Instance`、`autoStart`、服务/注册表绑定、`StartCoroutine`/`StopCoroutine` 与 Unity 生命周期；执行状态、请求校验与协程例程收敛到 `internal sealed class StepDriver`（纯 C#，按 `IStepProcess`/`IStepHost` 接口工作，不引用 MonoBehaviour、不调用 Unity 协程），使纯逻辑用例可在 EditMode 直接驱动 `StepDriver`，Unity 集成用例在 PlayMode 驱动 `StepManager`。

`StepManager` 字段：`Instance`（静态，`Awake` 绑定、`OnDestroy` 清空）、`processingHandlers`（`Awake` 从直接子节点收集）、`services`、`registry`、`executionCoroutine`、`driver`（`StepDriver`）；序列化参数 `stepDelayTime`（默认 0.5s）、`processingDelayTime`（默认 0.3s）、`autoStart`（默认 `true`，见 §3.6/§3.7）；移除 `canvasRebuildWaitTimeout` 与 `WaitCanvasRebuild()`。属性：`CurrentProcessing`、`CurrentStep`、`CurrentLifecycle`、`IsRunning`（`lifecycle != Idle`）、`Services`，均转发 `driver`/绑定结果。
`StepDriver` 状态：`CurrentProcessingIndex` / `CurrentStepIndex`（初始 `-1`）、`CurrentStep`（`IStepHost`）、`Lifecycle`、`IsFinished`、`CurrentProcessing`；方法/例程（`internal`，测试经 `InternalsVisibleTo` 可见）：`StepRequestResult ValidateJump(int p, int s)`、`StepRequestResult ResolvePrevStep(out int p, out int s)`、`IEnumerator ExecuteAll(int startP, int startS)`、`IEnumerator ExecuteStep(IStepHost step, int p, int s)`、`IEnumerator JumpTo(int tp, int ts, int previousProcess)`、`IEnumerator PrepareAllConditions()`、`void StopCurrentAdvance()`、`void ForceCompleteCurrent()`、`void ResetAllConditions()`、`void EndChain()`。

**`StopCurrentAdvance()`（停止当前推进的明确定义）**：
- `StepManager` 先 `StopCoroutine(executionCoroutine)`（硬终止当前 `ExecuteAll`/`JumpTo` 及其嵌套枚举器），再调用 `driver.StopCurrentAdvance()`：`Lifecycle = Idle`、`CurrentStep = null`，**保留 `CurrentProcessingIndex` / `CurrentStepIndex`**（供 `PrevStep` 与 `CurrentProcessing` 读取）。
- 不调用 `ForceComplete`、不补发 `StepCompleted`/`AllStepsCompleted`；被中断步的订阅/面板由随后的归位（`ResetCondition()` + `Prepare()`）清理。
- 归位/前缀期间 `Lifecycle == Idle` 且 `CurrentStep == null`：`NextStep`/`SkipCurrentStep`/`CompleteCurrentStep` 不生效；目标步 `ExecuteStep` 开始时才重新设置 `CurrentStep` 并进入 `Prepare`，目标步 `Waiting` 仍需真实触发（交互/面板确认）才完成。

```csharp
public class StepManager : MonoBehaviour
{
    public static StepManager Instance { get; set; }

    public ProcessingHandler CurrentProcessing { get; }
    public StepHandler CurrentStep { get; }
    public StepLifecycle CurrentLifecycle { get; }
    public bool IsRunning { get; }
    public StepServices Services { get; }

    // 绑定与生命周期（默认绑定/自动启动规则见 §3.7；宿主扩展接管流程见 §3.6）
    public void Bind(StepServices services, StepConditionRegistry registry);
    public void StartExecution();
    public void StopExecution();

    // 跳转类：校验失败拒绝；成功则停止当前推进并从归位开始
    public StepRequestResult JumpToStep(int processingIndex, int stepIndex);
    public StepRequestResult JumpToStep(int stepIndex);            // 当前进程内
    public StepRequestResult JumpToProcessing(int processingIndex); // == JumpToStep(p, 0)
    public StepRequestResult SetProcessing(int processingIndex);    // VRF 别名 == JumpToStep(p, 0)
    public StepRequestResult PrevStep();

    // 推进类：只对当前条件 ForceComplete，不改下标
    public void NextStep();
    public void SkipCurrentStep();      // == NextStep
    public void CompleteCurrentStep();  // == NextStep
}
```

方法语义（标“已拍板”者来自 #14/#19；校验、状态变更与例程由 `StepDriver` 实现，`StepManager` 只做协程启动/停止与转发）：

| 方法 | 语义 | 边界/拒绝 |
| --- | --- | --- |
| `Bind(services, registry)` | 收集子节点进程/步骤；生成 step id；赋 `step.Services`；按注册表创建条件并 `ConditionInit`；创建/重置 `StepDriver`；标记“已绑定（宿主接管）”；**不启动** | 条件创建失败（未知/未注册类型）、无进程/空步骤：记 Error，标记 `NotReady`，不得静默降级 |
| `StartExecution()` | 若未绑定先按默认配置绑定（运行期）；停止当前协程并 `driver.StopCurrentAdvance()`（含正在归位/前缀/目标执行的跳转）；`currentProcessingIndex<0` 置 0、`currentStepIndex<0` 置 0；`isFinished=false`；启动 `driver.ExecuteAll(currentProcessingIndex, currentStepIndex)`，从该步重新走三阶段并继续推进。**归位/前缀期间调用**：放弃当前跳转，按保留下标重新正常推进（不续跑归位/前缀）；**链结束后调用**：从保留的最后执行步重新执行（不自动回链首；要从头开始用 `JumpToStep(0, 0)`） | 无任何进程/步骤、条件创建失败或链 `NotReady`：记 Warning/Error，保持 `Idle`，不启动 |
| `StopExecution()` | 停止协程；`driver.StopCurrentAdvance()`（`Lifecycle=Idle`、`CurrentStep=null`，保留下标）；全部条件 `ResetCondition()` | 幂等 |
| `JumpToStep(p, s)` | 校验通过后：记录 `previousProcess = CurrentProcessingIndex` → `StopCoroutine` → `driver.StopCurrentAdvance()` → 启动 `driver.JumpTo(p, s, previousProcess)`（§3.8） | `p` 不在 `[0, count)` → `UnknownProcess`；`s` 不在 `[0, steps(p).Count)` 或该进程无步骤 → `UnknownStep`；均不钳制、不改状态、不停止当前推进、不发事件（已拍板 P-06） |
| `JumpToStep(s)`（当前进程重载） | `currentProcessingIndex < 0 || currentStepIndex < 0` → `NotRunning`；否则 `JumpToStep(currentProcessingIndex, s)` | 下标越界 → `UnknownStep` |
| `JumpToProcessing(p)` / `SetProcessing(p)` | 等价 `JumpToStep(p, 0)` | 同上 |
| `PrevStep()` | 未绑定 → `NotReady`；`currentProcessingIndex < 0 || currentStepIndex < 0` → `NotRunning`；`currentStepIndex > 0` → `JumpToStep(p, s-1)`；否则 `currentProcessingIndex > 0` → `JumpToStep(p-1, steps(p-1).Count-1)`；否则 `AtStart` | 统一走 `JumpToStep`（已拍板 P-05）；归位/前缀期间下标保留，仍按保留下标计算；链首拒绝不改状态、不发事件 |
| `NextStep()` | 仅当 `Lifecycle ∈ {Prepare, Waiting}` 且 `CurrentStep != null` 且当前步条件非空时，调用 `CurrentStep.Condition.ForceComplete()`（已拍板 P-05） | 其它阶段（`Idle`/`Complete`）、归位/前缀期间（`CurrentStep == null`）静默忽略；不直接改下标、不发事件；协程在 `Waiting` 退出后正常走 `Complete` 并推进 |
| `SkipCurrentStep()` / `CompleteCurrentStep()` | 与 `NextStep()` 完全等价（VRF 别名） | 同上 |

说明：`PrevStep` 依赖“当前下标”；链启动或跳转完成后下标为当前步下标。链结束（`Finish` 或末步自然走完）后下标保留在最后执行步（`ExecuteAll` 进程末尾只清 `CurrentStep`，不改 `currentStepIndex`），此时 `PrevStep` 可回退一步（合法目标则重新启动跳转），`JumpToStep` 同样允许在 `Idle` 后重新启动；`isFinished` 在新一轮执行/跳转开始时清 `false`，`AllStepsCompletedEvent` 每轮恰一次（VRF `isFinished` 语义 + 1130 “链结束后仍允许跳转”口径 + §3.8.2 自然走完补发）。

#### 3.3.3 `ProcessingHandler`

- `ProcessingHandler : MonoBehaviour, IStepProcess`。
- 序列化字段：`id`、`displayName`、`description`（保留 VRF 字段以承载进程标识；不参与执行逻辑）。
- 运行期：`List<StepHandler> steps`；`Collect()` 从直接子节点按 `Transform` 顺序收集（含未激活子节点，与 VRF `StepHandler`/`ProcessingHandler` 收集方式一致）；实现 `IStepProcess`（`Id`、`StepCount`、`IStepHost GetStep(int)` 越界返回 null、`IReadOnlyList<IStepHost> GetSteps()`）；Mono 侧另提供 `GetStep(string stepId)` 按 id 线性查找。
- 不在运行时改写 `GameObject.name`（去掉 VRF `Processing_{index}`/`displayName` 改名副作用，避免测试与层级引用受扰）；`DisplayName` 作为属性提供。

#### 3.3.4 `StepHandler`

序列化字段（首批，J-10）：

| 字段 | 类型 | 使用者 | 说明 |
| --- | --- | --- | --- |
| `id` | `string` | 全部 | 显式 id 优先；为空按 `Step_{processingIndex}_{index}` 生成；有外部引用的步骤必须显式填写（`StepHandler.md`、`Steps/README.md:17`） |
| `conditionType` | `ConditionType` | 全部 | 首批 8 值（§3.5）；决定条件实例 |
| `showObjs` / `hideObjs` | `List<GameObject>` | 全部 | `Prepare()` 时应用显隐（通用步骤级归位） |
| `animations` | `List<StepAnimation>` | 全部 | `StepAnimation { Animation animation; AnimationClip clip; bool hideOnComplete; }`，用 Legacy `Animation` 精确控帧（Play + Sample + Stop） |
| `targetObj` | `MonoBehaviour`（绑定校验其实现阶段 1 的 `Framework.Runtime.Foundation.IInteractable`，`01-foundation.md` §3.4.3 拟定） | Click / Drag / Tool | 被点击/拖拽目标/工具使用目标；条件只做 `gameObject.SetActive` 与 `IInteractable` 实例相等比较 |
| `dragObj` | `MonoBehaviour`（同上，实现 `IInteractable`） | Drag | 被拖拽源物体 |
| `usingId` | `string` | Tool（工具 id）/ UI、Start、Finish（内容 id）/ Question（题目 id） | 由面板服务解析，不在步骤模块内查数据文件 |

- 移除：`lines`、`points`、`gearType` 与 `MultimeterGearType`、`InteractiveBase`（VRF 业务类型）、`tipsId`、`audioId`、`description`、序列化 `displayName`（运行期 `DisplayName => $"{Id}_{Type}"`，不得作 UI 文案）。
- `StepHandler : MonoBehaviour, IStepHost`：`IStepHost` 向条件与 `StepDriver` 暴露只读视图（`Id`、`DisplayName`、`Type`、`Condition`、`Services`、`TargetObj`/`DragObj`（序列化的 `MonoBehaviour`）及其 `IInteractable` 视图、`UsingId` 与下列显隐/动画七法）；条件与 `StepDriver` 只依赖 `IStepHost`，不依赖具体 `StepHandler`。
- 公开属性：`Id`、`DisplayName`、`Type`、`TargetObj` / `DragObj`（序列化的 `MonoBehaviour`，同时提供其 `IInteractable` 视图供事件与拾取比较）、`UsingId`、`Condition`（运行期条件，由 `StepManager.Bind` 经注册表创建并注入）、`Services`（`StepServices`，绑定后可用）。`Bind` 时若 `targetObj` / `dragObj` 非空但未实现 `IInteractable`，记 Warning 并按缺失引用处理（对应条件降级跳过）。
- 场景操作方法（由条件经 `IStepHost` 调用，内部经 `Services.Animations` 驱动的统一实现，便于替身测试）：

| 方法 | 行为 | VRF 对应 |
| --- | --- | --- |
| `SetObjsActive()` | `showObjs` 激活、`hideObjs` 失活 | 同 |
| `HideAnimations()` | 每个动画物体失活 | 同 |
| `ShowAnimationsAtFirstFrame()` | 显示并停在归一化时间 0 | 同（`Play + Sample + Stop` 由驱动实现） |
| `PlayAnimations()` | 从头播放全部动画 | 同 |
| `StopAtLastFrame()` | 显示并停在归一化时间 1（不冻结在运行时） | 同 |
| `AnyAnimationPlaying()` | 是否仍有动画在播 | 同 |
| `HideAnimationsOnComplete()` | 只隐藏 `hideOnComplete` 的动画物体 | 同 |

- `Awake` 仅保存自身、不创建条件；`Bind` 阶段完成 id 计算、`Services` 注入、条件创建与 `ConditionInit(IStepHost)`（避免依赖 Unity `Awake` 顺序，测试可显式调用）。

#### 3.3.5 事件载荷（`StepEvents.cs`，J-09）

| 事件 | 载荷（值类型/字符串） | 何时发布 |
| --- | --- | --- |
| `StepPreparedEvent` | `ProcessIndex`、`StepIndex`、`StepId`、`Type` | 当前步 `Prepare()` 结束后（VRF 时序） |
| `StepWaitingEvent` | 同上 | 当前步 `Waiting()` 结束后（VRF 时序；即准备进入 `Complete` 前） |
| `StepCompletedEvent` | 同上 | 当前步 `Complete()` 结束后；`Finish` 步骤也会发一次（其完整走完三阶段） |
| `ProcessChangedEvent` | `ProcessIndex`、`ProcessId` | 先设置 `currentProcessingIndex = p`，再在进入该进程的第一步之前发布（`ExecuteAll` 每个进程一次；`JumpTo` 仅在目标进程相对跳转前变化时一次，之后进程切换照常） |
| `AllStepsCompletedEvent` | `TotalSteps`（可选值） | `EndChain()`（Finish 步骤三阶段后）或正常走完末步后发布：`ExecuteAll` 与 `JumpTo` 一致（`lifecycle=Idle` 后发布），每轮恰一次 |

- 事件载荷为普通引用类型对象（索引/字符串/枚举字段）；发布走 `IStepEventSink`，默认适配器转发到阶段 1 的 `IEventBus.Publish<T>(T evt)`（`01-foundation.md` §3.2 拟定；`IEventBus` 的 `Subscribe<T>(Action<T>)` / `Publish<T>(T evt)` / `Clear()` 均不对 `T` 施加 `class` 约束，本方案同样不施加）。
- `ExecuteAll` 与 `JumpTo` 共用同一收尾逻辑：正常走到末步（未遇 Finish）时置 `lifecycle=Idle` 并发布 `AllStepsCompletedEvent`；遇到 Finish 时由 `StepManager`/`StepDriver` 在本步三阶段后 `EndChain()` 发布；同一轮不会重复发布（“每轮恰一次”）。
- 前缀快进步骤不发任何步骤事件（§3.8）；初始化失败、请求被拒不发事件。

#### 3.3.6 `StepDelay`

```csharp
public sealed class StepDelay : CustomYieldInstruction
{
    public StepDelay(float seconds);
    public float Seconds { get; }
    public override bool keepWaiting { get; }   // 以 Time.unscaledTime 计时，seconds <= 0 立即结束
}
```

- 步骤间延迟用 `StepDelay(stepDelayTime)`，进程间延迟用 `StepDelay(processingDelayTime)`；不使用 `WaitForSeconds`（避免 `ConditionBase.md` 指出的“长等待让 Skip 变卡”，也让测试泵可确定性推进）。
- 测试泵把 `StepDelay` 当成“瞬时经过”，并允许断言被请求的延迟时长；不真实等待。整套步骤驱动、条件与延迟均为协程实现，不使用 `Task`/`async-await`（[总体方案](00-overall-plan.md) §3.7、R-C32）。

#### 3.3.7 可测接缝：`IStepProcess` 与 `IStepHost`（实现拟定，J-14）

```csharp
namespace Framework.Steps
{
    public interface IStepProcess
    {
        string Id { get; }
        int StepCount { get; }
        IStepHost GetStep(int index);              // 越界返回 null
        IReadOnlyList<IStepHost> GetSteps();
    }

    public interface IStepHost
    {
        string Id { get; }
        string DisplayName { get; }
        ConditionType Type { get; }
        ConditionBase Condition { get; }
        StepServices Services { get; }
        MonoBehaviour TargetObj { get; }           // 序列化字段载体；其 IInteractable 视图供事件/拾取比较
        MonoBehaviour DragObj { get; }
        string UsingId { get; }

        void SetObjsActive();
        void HideAnimations();
        void ShowAnimationsAtFirstFrame();
        void PlayAnimations();
        void StopAtLastFrame();
        bool AnyAnimationPlaying();
        void HideAnimationsOnComplete();
    }
}
```

- `StepHandler` 实现 `IStepHost`、`ProcessingHandler` 实现 `IStepProcess`；`StepDriver` 与 `ConditionBase` 只依赖这两个接口及 `StepServices`、`IStepEventSink`、`IStepLog`，从而纯逻辑用例可在 EditMode 直接驱动（无需 `GameObject`/MonoBehaviour/`StartCoroutine`）。
- EditMode 测试替身：`FakeStepProcess`/`FakeStepHost`（记录显隐/动画七法调用计数与状态、可设定 `AnyAnimationPlaying()`、可挂任意 `ConditionBase`、不创建 `GameObject`）；PlayMode 测试用真实 `StepManager`/`ProcessingHandler`/`StepHandler` + `LegacyAnimationDriver` 验证场景对象与 Unity 协程行为。
- 接口放在 `Framework.Steps` 命名空间、`Framework.Runtime` 程序集内，不新增运行时 asmdef；`StepDriver` 为 `internal`，仅测试程序集通过 `InternalsVisibleTo` 访问。

### 3.4 服务契约（实现拟定名称，签名见 §4.3）

`StepServices` 是注入条件与管理器的只读服务束。运行期工厂 `StepServices.CreateDefault()` 由默认适配器 `Stage1StepServices` 按 [阶段 1 底座详细方案](01-foundation.md) 的拟定契约包装 `IInputService`、`ICameraService`、`IEventBus`、`IFoundationLogger` 并构造服务束（均为 01 拟定名，非已拍板）；测试直接 `new StepServices(...)` 或测试工厂注入替身：

| 服务 | 用途 | 缺失/异常时的行为 |
| --- | --- | --- |
| `IStepInteractionSource Interaction` | 订阅/退订交互事件（`Down`、`Click`，带命中的 `IInteractable`）；默认适配器只订阅 `IInputService.Interaction`（全局观察者出口；不再订阅 `Target.OnInteraction`，遵守 01 §3.4.3“目标组件只处理 `OnInteraction`、全局观察者只订阅 `Interaction`，不得重复计数”的去重规则），把 `InteractionKind.PointerDown`→`Down`、`Click`→`Click`（`PointerUp` 首批不消费）；无独立 Drag 事件 | Click / Drag 在 `Waiting` 开始时告警并跳过 |
| `IStepPointer Pointer` | 主指针本帧按下/松开查询；`TryPickTarget(target)` 用与输入服务同一套拾取判断命中；默认适配器包 `IInputService.Pointer`（`PointerSnapshot` 的屏幕坐标与本帧按下/松开）与 `IInputService.TryPickInteractable(screenPosition, out IInteractable)`（内部使用 `ICameraService.MainCamera` 做共享射线，01 §3.4.3）；Drag 的“Down + 本帧松开 + TryPickTarget”为 01 指定的拖拽组合口径 | Drag / Tool 告警并跳过（不另写第二份射线） |
| `IStepUiPanelService UiPanel` | UI / Start / Finish：按 `usingId` 显示说明面板并等关闭 | 服务缺失或 `TryShow` 返回 false：告警并跳过 |
| `IStepToolPanelService ToolPanel` | Tool：工具表存在性、工具按下事件、面板显示/关闭、拾取高亮 | 服务缺失或 `HasTool(usingId)` 为 false：告警并跳过 |
| `IStepQuestionPanelService QuestionPanel` | Question：按 `usingId` 显示题目并等答对或跳过 | 服务缺失或 `TryShow` 返回 false：告警并跳过 |
| `IStepAnimationDriver Animations` | 封装 Legacy `Animation` 的显隐/首帧/播放/末帧/播放中判定 | 运行期用 `LegacyAnimationDriver`；测试用替身；缺省时不做动画（告警一次） |
| `IStepEventSink Events` | 发布步骤事件；默认适配器转发到阶段 1 `IEventBus.Publish<T>`（`01-foundation.md` §3.2 拟定） | 缺省为空实现 |
| `IStepLog Log` | 统一日志出口；默认适配器转发到 `Framework.Runtime.Foundation.IFoundationLogger`（`Info`/`Warn`/`Error(string tag, string message)`，01 §3.3 拟定） | 缺省退回 Unity 控制台（仅适配层） |

- **步骤核心与条件只依赖接口**。阶段 1 服务若暂不可用，交互/面板类条件按上表降级，不会挂死链条（VRF `Conditions/README.md` 降级约定）。
- 条件获取服务一律经 `step.Services`；禁止在条件内直接 `GlobalXxx`、`EventBus` 静态调用、`Mouse.current` 或 `Camera.main`。
- 步骤模块自身全部为协程实现，不使用 `Task`/`async-await`（00 §3.7、R-C32）；面板/题目/工具/内容服务实现方负责把任何数据加载封装在服务内部，条件与驱动不直接调用异步/任务式数据接口。

### 3.5 首批 8 个条件设计

`ConditionType` 首批只包含 8 个值（J-03）：`Default`、`Click`、`Drag`、`Tool`、`UI`、`Question`、`Start`、`Finish`。VRF 的 `LineConnect`、`MeasurePair`、`GearAdjust` 不迁入枚举，也不在 `CreateCondition`/注册表中保留分支；`StepConditionRegistry.CreateDefault()` 注册以下 8 个工厂（`Default` 亦显式注册，不靠 `default:` 兜底）：

| 条件 | 类 | 参数 | 依赖服务 | 流程 |
| --- | --- | --- | --- | --- |
| Click | `ConditionClick` | `targetObj`（其 `IInteractable` 视为目标） | Interaction | `OnPrepare` 隐藏 `targetObj`；`Waiting`：`targetObj` 为空或未实现 `IInteractable`→告警跳过；否则激活 `targetObj`、`ShowAnimationsAtFirstFrame`、订阅交互、`WaitUntilOrForceComplete(收到 Click 且 Target == targetObj 的 IInteractable)`、退订；`OnCompleteHide` 隐藏 `targetObj`。`ResetCondition` 退订残留 |
| Drag | `ConditionDrag` | `dragObj`、`targetObj` | Interaction + Pointer | `OnPrepare` 隐藏两者；`Waiting`：任一为空→告警跳过；激活两者、`ShowAnimationsAtFirstFrame`、订阅交互；循环：等 `dragObj` 上的 `Down` → 隐藏 `dragObj`（拿起）→ 等 `IsPrimaryReleasedThisFrame` → `TryPickTarget(targetObj)` 命中即成功，否则重新显示 `dragObj` 可重试；每处等待都检查 `IsForceCompleted`；退出退订；`OnCompleteHide` 隐藏两者 |
| Tool | `ConditionTool` | `usingId`（工具 id）、`targetObj` | ToolPanel + Pointer | `OnPrepare` 隐藏 `targetObj`、`SetPicked(null)`、`ClosePanel`；`Waiting`：`ShowAnimationsAtFirstFrame`；服务缺失或 `!HasTool(usingId)`→告警跳过；激活 `targetObj`、**先订阅 `ToolPressed` 再 `ShowPanel()`**（防面板同步状态丢失事件）；循环：① 等按下 `usingId`（按到其它工具→`SetPicked(null)` 继续等）→ `SetPicked(usingId)` → 让出一帧并等主指针松开 → ② 等第二下：期间 `ToolPressed` 任意工具或主指针按在非 `targetObj` → 取消拾取（`SetPicked(null)`、`targetObj` 保持激活；重设激活亦幂等）回到 ①；主指针按下且 `TryPickTarget(targetObj)` 成功即完成；所有等待检查 `IsForceCompleted`；退出退订、`SetPicked(null)`、`ClosePanel`；`OnCompleteHide` 同上清理 |
| UI | `ConditionUI` | `usingId`（内容 id） | UiPanel | 继承 `ConditionStepPanelBase`：`OnPrepare` 关闭残留面板；`Waiting`：`ShowAnimationsAtFirstFrame`；服务缺失或 `TryShow(usingId)` 为 false→告警跳过；先订阅 `Closed` 再 `TryShow`（防同步关闭丢回调，VRF 坑位）；`WaitUntilOrForceComplete(closed)`；退订并 `Close()`；`OnCompleteHide` 关闭面板 |
| Question | `ConditionQuestion` | `usingId`（题目 id） | QuestionPanel | `OnPrepare` 关闭残留面板；`Waiting`：`ShowAnimationsAtFirstFrame`；服务缺失或 `TryShow(usingId)` 为 false→告警跳过；先订阅 `Correct` 与 `Skipped` 再 `TryShow`；`WaitUntilOrForceComplete(答对或跳过)`；退订并 `ClosePanel`；`OnCompleteHide` 关闭面板 |
| Start | `ConditionStart` | `usingId` | UiPanel | 与 UI 共用 `ConditionStepPanelBase`，仅 `Type` 不同；语义为流程起始标记 |
| Finish | `ConditionFinish` | `usingId` | UiPanel | 与 UI 共用 `ConditionStepPanelBase`，仅 `Type` 不同；链条终止由 `StepManager` 在本步三阶段完成后执行 `EndChain()`（P-03/P-08；以 VRF 代码与 `ConditionFinish.md` 为准，不采用 VRF `Managers/Steps/README.md:23` 的过期描述） |
| Default | `ConditionDefault` | 无 | 无 | `Waiting` 覆写：`ShowAnimationsAtFirstFrame` 后立即结束（过渡/自动演示/纯显隐） |

`ConditionBase` 公共契约（VRF 结构 + 本次调整）：

| 成员 | 语义 |
| --- | --- |
| `ConditionInit(IStepHost step)` | 保存宿主并调用 `ResetCondition()`（此时 `step.Services` 必须已绑定）；条件只依赖 `IStepHost`，不依赖具体 `StepHandler` |
| `ResetCondition()` | 清 `forceComplete`、`Status=Ready`、退订残留订阅、调用 `OnReset()`（虚拟钩子，条件释放面板/拾取态等临时状态；J-08） |
| `Prepare()` | `step.SetObjsActive()` → `step.HideAnimations()` → `OnPrepare()`；必须幂等（归位与目标步正常执行会重复调用） |
| `Waiting()` | 抽象；所有阻塞点用 `WaitUntilOrForceComplete` 或每帧检查 `IsForceCompleted`；禁止 `WaitForSeconds`/`WaitUntil`/`WaitWhile`（P-06） |
| `Complete()` | `OnCompleteHide()` → `step.PlayAnimations()` → 等待播放结束（`while (step.AnyAnimationPlaying()) yield return null;`，不检查 `forceComplete`，便于手动协程泵逐帧确定性断言，J-07）→ `step.HideAnimationsOnComplete()` |
| `FastForward()` | 前缀快进：`step.SetObjsActive()` → `OnPrepare()` → `FastComplete()`，即 `OnCompleteHide()` → `step.StopAtLastFrame()` → `step.HideAnimationsOnComplete()`；不跑 `Waiting`、不调 `PlayAnimations`、不发事件、不等待（J-04） |
| `ForceComplete()` | 置 `forceComplete=true`、`Status=Complete`；只影响 `Waiting` 循环（J-07）；由 `NextStep`/`SkipCurrentStep`/`CompleteCurrentStep` 调用（已拍板 P-05） |
| `WaitUntilOrForceComplete(Func<bool> predicate)` | 每帧 `yield return null`，直到 `predicate()` 或 `forceComplete` |
| `SubscribeInteraction` / `UnsubscribeInteraction` | 经 `step.Services.Interaction` 订阅/退订；退订幂等，`ResetCondition` 兜底 |
| `RaycastHitTarget(target)` / `IsMouseUp()` / `IsMouseDown()` | 分别代理 `Services.Pointer.TryPickTarget` / `IsPrimaryReleasedThisFrame` / `IsPrimaryPressedThisFrame`（保留 VRF 命名便于对照） |

说明：Drag 必须以按下事件 + 松开帧查询判定，Tool 以工具按下事件 + 主指针按下/松开帧判定，不能依赖 Up/Click 事件判断空白处松开（VRF `ConditionBase.md` 备注；1130 同源经验）。降级路径（缺引用/缺服务/`TryShow` 返回 false/`HasTool` 为 false）与正常完成一样必须收尾：已订阅的事件（`ToolPressed`、`Closed`、`Correct`、`Skipped`、交互源）在跳过、`ForceComplete`、正常完成与 `ResetCondition()` 时全部退订（“先订阅后 `TryShow`/`ShowPanel`”的路径在返回 false 前也要退订）；面板 `Close*`、`SetPicked(null)` 在 `OnReset`/`OnCompleteHide` 幂等调用。

### 3.6 条件扩展与宿主绑定（供阶段 6 及后续复用，覆盖 `06-electrical-business.md` SG4 / A10）

- 扩展点：`ConditionType`（在枚举尾部追加新值，已发布值只增不改、不重排）+ 新建 `ConditionBase` 子类 + 在 `StepConditionRegistry` 注册工厂；`StepHandler` 内不再硬编码条件 `switch`。
- `ConditionType` 枚举追加归属：首批 8 个值（`Default`、`Click`、`Drag`、`Tool`、`UI`、`Question`、`Start`、`Finish`）由阶段 5 定义并固定；后续阶段（例如阶段 6 接线条件）在各自立项通过后，由**新增条件所属阶段**在自己的 PR 中于 `ConditionType.cs` 枚举尾部追加新成员（显式固定数值或顺序追加，不重排、不复用旧值），同时在该阶段方案/issue 与本文 §3.5 条件表补充条目；阶段 5 核心 `StepManager`/`StepDriver`/`ConditionBase` 不为新条件改逻辑。VRF 的 `LineConnect`/`MeasurePair`/`GearAdjust` 不作为保留值迁入。
- `StepConditionRegistry`（实现拟定）：`static StepConditionRegistry CreateDefault()` 注册首批 8 个工厂（`Func<IStepHost, ConditionBase>`）；`void Register(ConditionType type, Func<IStepHost, ConditionBase> factory)` 允许外部模块（如阶段 6 的接线适配层）注册新条件；重复注册同一 `ConditionType` 抛异常/记 Error（不静默覆盖）；`ConditionBase Create(IStepHost host)`（或 `TryCreate`）对未注册类型返回失败，由 `StepManager.Bind` 报 Error 并阻止链启动（不得降级为 `Default` 或“立即完成”，参考 1130 未注册→Error 不降级）。
- 外部领域事件的接入方式：注册方在自己的工厂闭包中注入领域事件适配器（例如阶段 6 在 `Electrical/Integration/` 将接线完成事件适配为条件可观测信号），条件实现只依赖 `ConditionBase` 与自己的适配器；不要求改 `StepServices` 核心字段。若确需共享服务，须在本文 `StepServices` 增补可选字段并同批更新实现与测试（[design/AGENTS.md](AGENTS.md) 第 3 条）。
- **宿主扩展绑定流程（可执行顺序，C# 伪代码）**：

```csharp
// 1) 宿主（如阶段 6 Electrical/Integration 或 Demo 启动器）构造服务束；默认用 Stage1StepServices，测试用替身
StepServices services = StepServices.CreateDefault();          // 运行期适配器，见 §3.4
// 2) 取默认注册表并追加本域条件（枚举值由本域 PR 在 ConditionType 尾部追加）
StepConditionRegistry registry = StepConditionRegistry.CreateDefault();
registry.Register(ConditionType.Xxx, host => new ConditionXxx(host, wiringEventAdapter));
// 3) Bind：收集层级、生成 id、注入 Services、按注册表创建条件并 ConditionInit；不启动
stepManager.Bind(services, registry);                          // 宿主接管：StepManager.Start() 不再默认绑定/自动启动
// 4) 宿主在合适时机启动（或由宿主显式调用 StartExecution）
stepManager.StartExecution();
```

  - `autoStart`（`[SerializeField] bool autoStart = true`）默认 `true`，沿用 VRF “绑定后自动启动”：`StepManager.Start()` 仅在**未由宿主 `Bind` 接管**时执行默认绑定（`Stage1StepServices` + `CreateDefault()`），并在 `autoStart == true` 时调用 `StartExecution()`。
  - 关闭自动启动有两种等价方式：① Inspector 取消 `autoStart`（`Start()` 仍用默认服务/注册表绑定，但不自动启动，由宿主调用 `StartExecution()`）；② 宿主在 `StepManager.Start()` 之前调用 `Bind(services, registry)` 接管（此时 `Start()` 不默认绑定也不自动启动，由宿主调用 `StartExecution()`）。两种方式都保留 `StartExecution()` 作为唯一显式启动入口。
  - 测试/无自动流程：显式 `Bind(替身服务, 替身注册表)` 后直接驱动（EditMode 驱动 `StepDriver`，PlayMode 调用 `StepManager.StartExecution()` 或公共 API）。
- 新增条件检查清单（每加条件补测试，P-07）：① 枚举尾部追加与归属阶段记录；② 子类实现 `Type`/`Waiting`，只依赖 `IStepHost` 与注入服务；③ 所有阻塞点可被 `ForceComplete` 打断；④ 缺服务/缺引用告警并立即完成（不挂链）且退订；⑤ `OnPrepare`/`OnCompleteHide`/`OnReset` 清理幂等；⑥ 订阅成对且 `ResetCondition` 退订；⑦ 不改 `StepManager`/`StepDriver` 与其它条件；⑧ 补正常完成、`ForceComplete` 打断、被前缀 `FastForward`、跳转后状态、降级五类测试（EditMode 替身为主，涉及真实对象时补 PlayMode）。
- 阶段 6 的 `LineConnect`/`MeasurePair`/`GearAdjust` 是否回归不在本文裁决（`06-electrical-business.md` SG4/U5；#14/#19 已明确不在首批）。阶段 6 通过“宿主扩展绑定流程”把接线事件适配器注入新条件，即可在不修改首批 8 条件语义的前提下满足 A10。

### 3.7 正常执行流程

**生命周期入口（J-15）**：运行期 `Awake` 绑定 `Instance` 并收集 `processingHandlers`；`Start` 仅在未被宿主 `Bind` 接管时用默认的 `StepServices.CreateDefault()` 与 `StepConditionRegistry.CreateDefault()` 绑定（计算 step id、`step.Services` 赋值、创建条件并 `ConditionInit`），且仅当 `autoStart == true` 时调用 `StartExecution()`；宿主接管（先 `Bind` 再自行 `StartExecution()`）或 `autoStart == false` 时不自动启动（流程见 §3.6）。`OnDestroy` 停止执行协程、`driver.StopCurrentAdvance()`、清 `Instance`、退订可选入站事件、对全部条件 `ResetCondition()`。不等待画布重建（J-08）。

**三阶段推进**（`StepDriver.ExecuteAll` / `StepDriver.ExecuteStep`，沿用 VRF 语义，延迟改为 `StepDelay`；`StepManager` 通过 `StartCoroutine` 驱动同一批例程）：

1. `ExecuteAll(int startP, int startS)`：`IsFinished=false`；对 `p = startP..last`：
   - 设 `CurrentProcessingIndex=p`，再发布 `ProcessChangedEvent(p)`（见 §3.3.5：先设下标后发事件）；
   - 若 `p > startP`：`yield return new StepDelay(processingDelayTime)`；
   - 对 `s = (p==startP ? startS : 0)..steps.Count-1`：设 `CurrentStepIndex=s`、`CurrentStep=steps[s]`，`yield return ExecuteStep(CurrentStep, p, s)`；若 `IsFinished` 则 `yield break`；
   - 进程末尾只清 `CurrentStep = null`，保留 `CurrentStepIndex` 为最后执行步下标（供 `PrevStep`/`StartExecution` 语义）。
2. 全部进程自然走完（未遇 Finish）：`Lifecycle=Idle`，发布 `AllStepsCompletedEvent`（每轮恰一次）。
3. `ExecuteStep(IStepHost step, int p, int s)`：
   - `Lifecycle=Prepare`；`yield return step.Condition.Prepare()`；发布 `StepPreparedEvent`；
   - `Lifecycle=Waiting`；`yield return step.Condition.Waiting()`；发布 `StepWaitingEvent`；
   - `Lifecycle=Complete`；`yield return step.Condition.Complete()`；发布 `StepCompletedEvent`；
   - 若 `step.Type == ConditionType.Finish`：`EndChain()`（`IsFinished=true`、`Lifecycle=Idle`、发布 `AllStepsCompletedEvent`）并 `yield break`（后续步骤不执行）；
   - 否则 `yield return new StepDelay(stepDelayTime)`。
4. `EndChain()`：置 `IsFinished`、回 `Idle`、发布 `AllStepsCompletedEvent`；`ExecuteAll`/`JumpTo` 每步后检查 `IsFinished`，保证全部完成事件每轮恰一次、不补发。

**协议细节**：

- 无条件兜底：`Bind` 已保证每个步骤有非空 `Condition`（8 类型之一或已注册类型）；未知/未注册类型在 `Bind` 阶段失败并阻止启动，不存在“无条件的步骤”（J-03）。
- 一次推进只进一步：`NextStep` 只对当前条件置 `ForceComplete`；当前步 `Waiting` 退出后正常 `Complete`，循环再进入下一步，下一步的条件未被置位，不会连带跳过（“一跳一转”，1130 §3）。
- `Prepare` 期间的 `NextStep`：`ForceComplete` 置位保留到 `Waiting` 开始即退出（`Lifecycle` 守卫允许 `Prepare`/`Waiting` 且 `CurrentStep != null`，J-07；与 1130 “Prepare 期间推进请求记 pending，进 Waiting 即生效”一致）。
- `Complete` 期间的 `NextStep`：`Lifecycle==Complete`，守卫直接忽略；动画播放等待不截断（J-07）。
- `Finish` 等待期间 `NextStep`：`Lifecycle==Waiting`，`ForceComplete` 结束其等待，`Complete` 正常执行，随后 `EndChain()`。
- 归位/前缀期间（`Lifecycle==Idle`、`CurrentStep==null`）：`NextStep`/`SkipCurrentStep`/`CompleteCurrentStep` 无效；`StartExecution()` 按 §3.3.2 语义放弃当前跳转并按保留下标重新正常推进；`PrevStep` 按保留下标计算。

### 3.8 跳转专题（单列）

#### 3.8.1 已拍板语义（#14/#19，五步编号）

**跳转不是改索引**，五步顺序：

1. **① 停止当前推进**：校验通过后 `StopCoroutine` 并由 `StepDriver.StopCurrentAdvance()` 置 `Lifecycle=Idle`、`CurrentStep=null`（保留 `CurrentProcessingIndex`/`CurrentStepIndex`）；不补发完成事件。
2. **② 全部条件 Reset + Prepare 归位**：对全链全部步骤按链序执行 `ResetCondition()` + `Prepare()`；对目标之后步骤也执行 Prepare 属设计本身（MCV `StepSystem_Manual.md` §4.1/§4.3/§8 的“全员 Prepare 归位基线”，见 §3.8.4）。
3. **③ 严格前缀按顺序 FastForward 到终态**：仅 `(p < tp) || (p == tp && s < ts)` 的步骤按 `(p, s)` 升序 `FastForward()`；不跑 Waiting、不发完成事件（本方案前缀不发任何步骤事件、不加延迟，J-05）。
4. **④ 从目标步起正常 Prepare/Waiting/Complete**：目标步起 `ExecuteStep` 正常三阶段并发布阶段事件、施加步骤/进程延迟。
5. **⑤ 继续推进**：目标步之后沿链序继续推进后续步骤与进程，直到遇到 `Finish`（三阶段后 `EndChain()`）或链的末步（正常走完后 `Lifecycle=Idle` 并发布 `AllStepsCompletedEvent`，每轮恰一次）。

辅助 API 口径（#19）：`NextStep` / `Skip` / `CompleteCurrentStep` 只对当前条件 `ForceComplete`；`PrevStep` 等统一走 `JumpToStep`。

防坑原则（#19，引用 1130 `steps.md`）：越界拒绝而非静默 clamp；被前缀跳过的步骤不发完成事件；目标步为当前步时从头重跑；所有 Waiting 阻塞点走可打断原语；跳转后动画/显隐状态与正向执行完前缀一致（前缀步骤与目标步范围，见 §3.8.4）。

#### 3.8.2 算法与阶段分解（实现拟定，逐条对应已拍板五步）

```
# StepManager 门面：校验、停止当前协程、启动 JumpTo 协程（校验与例程实现在 internal StepDriver）
StepRequestResult JumpToStep(p, s):
    if !bound/initialized: return NotReady
    if p ∉ [0, processes.Count): return UnknownProcess        # 不 clamp
    if steps(p).Count == 0 or s ∉ [0, steps(p).Count): return UnknownStep
    previousProcess = CurrentProcessingIndex
    StopCoroutine(executionCoroutine)                         # ① 停止当前推进（门面）
    driver.StopCurrentAdvance()                               #    Lifecycle=Idle、CurrentStep=null，保留下标
    executionCoroutine = StartCoroutine(driver.JumpTo(p, s, previousProcess))
    return Ok

# StepDriver.JumpTo（纯 C# 例程；PlayMode 由 StartCoroutine 驱动，EditMode 由 StepPump 驱动）
IEnumerator JumpTo(tp, ts, previousProcess):
    IsFinished = false
    # ② 全部条件 Reset + Prepare 归位（按链序：进程顺序 → 步骤顺序；含目标之后步骤）
    foreach (p, s) in all steps in order:
        cond.ResetCondition()
        yield return cond.Prepare()
    # ③ 严格前缀快进：仅 (p < tp) || (p == tp && s < ts)，按 (p, s) 升序
    foreach (p, s) in prefix order:
        yield return cond.FastForward()        # 不跑 Waiting、不发事件、不加延迟
    # ④ 目标步起正常三阶段
    if previousProcess != tp:
        CurrentProcessingIndex = tp            # 先设下标，再发进程事件
        publish ProcessChangedEvent(tp)
    for p = tp .. last:
        if p > tp:
            CurrentProcessingIndex = p         # 先设下标，再发进程事件
            publish ProcessChangedEvent(p)
            yield return new StepDelay(processingDelayTime)
        for s = (p == tp ? ts : 0) .. steps(p).Count-1:
            CurrentProcessingIndex = p; CurrentStepIndex = s; CurrentStep = steps[s]
            yield return ExecuteStep(steps[s], p, s)   # 正常三阶段 + 事件 + 延迟 + Finish 检查
            if IsFinished: yield break                 # Finish 的 EndChain 已发 AllStepsCompleted（每轮恰一次）
    # ⑤ 继续推进到末步自然结束：与 ExecuteAll 共用同一收尾
    Lifecycle = Idle
    publish AllStepsCompletedEvent             # 未遇 Finish 的 JumpTo 自然走完末步时补发；每轮恰一次
```

要点与判据：

| 环节 | 口径 | 依据/说明 |
| --- | --- | --- |
| ① 停止当前推进 | 校验通过后才停止：`StepManager` 执行 `StopCoroutine`，`driver.StopCurrentAdvance()` 置 `Lifecycle=Idle`、`CurrentStep=null`（保留 `CurrentProcessingIndex`/`CurrentStepIndex` 供 `PrevStep`）；不对当前步调用 `ForceComplete`，被中断的当前步不发 `StepCompleted`；当前协程（含嵌套 `Prepare`/`Waiting`/`Complete` 枚举器）整体终止 | #19 五步第 1 步；VRF `StopCoroutine` 形态；§3.3.2 `StopCurrentAdvance()` 定义；被中断步的订阅/面板等残留在②中清理 |
| ② 归位 | 对**全部**步骤（含目标之后）依次 `ResetCondition()` + `Prepare()`；关残留面板、清拾取态、隐藏目标物、隐藏全部动画、应用各步 `showObjs/hideObjs` | #19 五步第 2 步；MCV `StepSystem_Manual.md` §4.1/§4.3/§8“全员 Prepare 归位基线”；`Prepare/OnReset` 必须幂等 |
| ③ 严格前缀 | 仅满足 `(p < tp) || (p == tp && s < ts)` 的步骤按升序 `FastForward()`；不进入 `Waiting`、不发任何步骤事件、不加延迟；不调用 `PlayAnimations` | #19 五步第 3 步；P-06 前缀不发完成事件；J-05 前缀静默且无延迟 |
| ④ 目标起正常执行 | 目标步起执行 `ExecuteStep`（`Prepare`/`Waiting`/`Complete` + 阶段事件 + `stepDelayTime`） | #19 五步第 4 步；VRF `ExecuteAll` 时序延续 |
| ⑤ 继续推进 | 目标步之后继续沿链序执行后续步骤与进程；跨到下一进程时先设 `CurrentProcessingIndex`、发 `ProcessChangedEvent`、加 `processingDelayTime`；遇到 `Finish` 在其三阶段后 `EndChain()`；未遇 `Finish` 走到末步后 `Lifecycle=Idle` 并发布 `AllStepsCompletedEvent` | #19 五步第 5 步；P-08 Finish/末步测试；每轮恰一次 |
| 目标步为目标进程首步/末步 | 均合法；目标步为末步且非 Finish 时由⑤自然收尾发布 `AllStepsCompletedEvent`（每轮恰一次）；目标步或后续步为 Finish 时在其执行后 `EndChain()` | P-08 Finish 测试；§3.8.2 收尾 |
| 目标 = 当前步 | 不短路：①停止当前推进 → ②归位 → ③前缀不含当前步 → ④从该步 `Prepare` 重新开始（从头重跑，不续跑 Waiting） | #19 防坑原则 |
| 归位/前缀期间 `NextStep` 等 | 无效：`Lifecycle==Idle` 且 `CurrentStep==null`，`ForceCompleteCurrent()` 守卫拒绝（不改状态、不发事件）；目标步进入 `Waiting` 后仍需真实触发（新交互/面板确认）才完成，跳转前的旧交互不补发 | §3.3.2；§5.3 T-12 |
| 跳转期间的进程事件 | 前缀进程不发 `ProcessChangedEvent`；目标进程相对跳转前发生进程变化时先设下标再发一次；目标之后进程切换照常先设下标再发 | J-05（参考 1130 前缀静默）；§3.3.5 |
| 跳转完成后的当前状态 | 停在目标步后续正常流程中；若目标步是末步/Finish 则 `Lifecycle=Idle` 且下标停在末步（自然结束已发布 `AllStepsCompletedEvent`） | 供 `PrevStep`/`NextStep`/`StartExecution` 使用 |
| 归位/前缀中出错 | 条件抛异常：记 Error、`Lifecycle=Idle`、不再推进（本轮中止，不发 `StepCompleted`/`AllStepsCompleted`）；不带着半套状态进入目标步 | 参考 1130 §5“归位或补前缀任一环节报错即停链”；首批条件约定不抛异常，此处为保护 |
| 连续请求 | 每次合法调用都会停止正在进行的 `JumpTo`（无论处于归位、前缀还是目标执行）并从①/②重新开始；后到的合法请求胜出；被拒请求不停当前推进 | J-06（1130“后者覆盖”）；§5.3 T-07/T-08 |
| 链未启动/已结束的跳转 | 合法目标可直接启动 `JumpTo`（①→②→③→④→⑤）；`IsFinished` 重新置 false，`AllStepsCompletedEvent` 按轮计数（每轮恰一次） | 1130 §5“链结束后仍允许 JumpTo”；实现默认 |

#### 3.8.3 事件与延迟对照（正向 vs 跳转）

| 场景 | 正向执行 | 跳转（目标 (tp, ts)） |
| --- | --- | --- |
| 前缀步骤 `(p<tp) 或 (p==tp, s<ts)` | `StepPrepared/Waiting/Completed` 各一次，`stepDelayTime` 延迟 | 仅 `ResetCondition` + `Prepare`（归位）与 `FastForward`；**不发任何步骤事件**、无延迟 |
| 当前步被中断 | —（继续等待/完成） | 不补发 `StepCompleted`；②中 `ResetCondition` 清理订阅/面板 |
| 目标步 `(tp, ts)` | 正常三阶段 | 正常三阶段，事件与延迟同正向；`Prepare` 在②之后再次执行（幂等） |
| 目标之后步骤 | 正常三阶段 | 正常三阶段 |
| 进程变化 | 每个进程一次 `ProcessChangedEvent` | 前缀进程不发；目标进程仅在相对跳转前变化时发一次；之后各进程照常 |
| `Finish` | 三阶段后 `EndChain`，`AllStepsCompleted` 每轮恰一次 | 目标或之后遇到 `Finish` 同样三阶段后 `EndChain`（每轮恰一次）；前缀中的 `Finish` 只被 `Prepare`+`FastForward`，不触发 `EndChain`（未执行到它） |
| 全部完成 | 末步后 `Lifecycle=Idle` 并发布，每轮恰一次 | 目标或之后正常走到 `Finish`（`EndChain`）或末步（⑤自然收尾 `Lifecycle=Idle` 后发布）时发布，每轮恰一次（`JumpTo` 与 `ExecuteAll` 共用收尾） |

#### 3.8.4 显隐与动画终态一致性（P-06）与全员 Prepare 归位基线

- 正向执行完前缀的终态：每个前缀步骤依次经历 `Prepare`（`SetObjsActive`、`HideAnimations`、`OnPrepare`）→ `Complete`（`OnCompleteHide`、动画播到末帧、`HideAnimationsOnComplete`）。
- 跳转：归位阶段对全部步骤执行 `Prepare`（`SetObjsActive` 等按链序后者覆盖先者）；随后前缀步骤按序 `FastForward`，在 `FastComplete` 前**重新应用**该步 `SetObjsActive` 与 `OnPrepare`（J-04），再做 `OnCompleteHide` + `StopAtLastFrame` + `HideAnimationsOnComplete`。因此前缀步骤的显隐终态在其自身链序上最后生效，不被归位阶段后续步骤的 `Prepare` 覆盖；动画统一“末帧 / `hideOnComplete` 后隐藏”，与正向播完一致。
- 目标步起 `ExecuteStep` 会再次 `Prepare`，以目标步的基线覆盖场景，然后正常 `Waiting/Complete`。
- **全员 Prepare 归位基线（已核实，不是缺陷）**：MCV `StepSystem_Manual.md` §4.1“核心原则：所有跳转从 P0S0 重置”、§4.3“状态一致性（动画 + ActiveObj）”与 §8“跳转与导航”明确：任意跳转都先 `StopAllCoroutines` → `PrepareAllConditions()`（所有条件 Reset + Prepare，归位阶段动画物体**隐藏**而非定格首帧）→ 目标之前 `FastForward` 定格末帧 → 目标及之后正常执行并继续推进；因此对目标之后的步骤也执行 `Prepare` 是所有跳转的统一基线，属设计本身。归位阶段动画隐藏，目标步进入 `Waiting` 才由 `ShowAnimationsAtFirstFrame` 定格首帧；`showObjs/hideObjs` 在 `Prepare` 设定一次。`#19` 的“跳转后动画/显隐状态与正向执行完前缀一致”指**前缀步骤与目标步**的动画/显隐状态与正向执行到同一位置一致（T-03/S-01 按此校对），不要求尚未执行的后续步骤保持初始态。
- 幂等要求：`Prepare`、`OnPrepare`、`OnCompleteHide`、`ResetCondition`、`FastForward` 可重复调用且结果一致；跨步共享对象按链序后者覆盖。

### 3.9 与 VRF 的差异对照（拆分与去耦合落点）

| VRF 依赖/行为 | 1222 处置 | 对应条目 |
| --- | --- | --- |
| `GlobalUIMgr.IsSwitching` / `CanvasRebuildVersion` 与 `WaitCanvasRebuild` / `canvasRebuildWaitTimeout` | 移除；启动就绪由宿主决定调用 `StartExecution` 的时机 | J-08、P-07 |
| `GlobalControllerMgr.Find("StepConditionUIController"/"QuestionController"/"ToolController")` | 改为 `StepServices.UiPanel` / `QuestionPanel` / `ToolPanel`；缺服务告警跳过 | J-02、§3.4 |
| `GlobalCameraMgr.Camera` + `Physics.Raycast` + `Mouse.current`（`RaycastHitTarget`/`IsMouseUp`/`IsMouseDown`） | 改为 `IStepPointer`（同一套拾取由输入服务提供，不写第二份射线） | §3.4、§4.2 |
| `EventBus<GlobalInteractionEventData>` 静态订阅与 `GlobalInteractiveMgr` | 改为 `IStepInteractionSource` 注入；订阅/退订成对且 `ResetCondition` 兜底 | §3.4、§3.5 |
| `UnityEngine.InputSystem.Mouse` | 阶段 5 条件不直接引用 Input System 静态 API，经 `IStepPointer` 适配（阶段 1 已按 #82 接入 Input System） | F-4、§4.2 |
| `InteractiveBase`、`MultimeterGearType`、`lines`/`points`/`gearType`、`tipsId`/`audioId`、`description` | 不迁入；目标字段使用实现阶段 1 `IInteractable` 的 `MonoBehaviour`（替代 VRF `InteractiveBase`） | J-10、§3.3.4、§4.2 |
| `StepHandler.Awake` 内 `switch` 创建条件 | 移到 `StepManager.Bind` + `StepConditionRegistry`；未知类型报 Error 不降级 | J-03、§3.6 |
| `StepHandler`/`ProcessingHandler` 运行时改 GameObject 名 | 不改名；`Id`/`DisplayName` 作为属性 | §3.3.3、§3.3.4 |
| `JumpToStep` 的 `Mathf.Clamp` | 越界返回 `UnknownProcess`/`UnknownStep`，不改状态、不停当前推进 | P-06、§3.3.2 |
| `JumpTo` 前缀发 `ProcessChangedEvent` + `processingDelayTime` | 前缀静默、无延迟；目标进程变化时发一次 | J-05、§3.8.3 |
| `JumpTo` 顶层循环遇到 `Finish` 前后把 `isFinished` 与 `AllStepsCompletedEvent` 可能多次触发 | 统一 `EndChain()`/末步自然收尾 + 每步 `isFinished` 检查，保证每轮恰一次 | §3.7、§3.8.2、T-13 |
| `FastComplete` 不重新应用显隐 | `FastForward` 前置 `SetObjsActive` + `OnPrepare` | J-04、§3.8.4 |
| `Complete` 的 `WaitUntil` 不响应打断 | 保持不响应 `ForceComplete`（J-07）；改为每帧 `yield return null` 轮询 `AnyAnimationPlaying()`（行为等价且可被手动泵驱动）；跳转以停止当前协程打断；动画由 `IStepAnimationDriver` 封装并测试 | J-07、§6.1 |
| `WaitForSeconds` 步骤/进程延迟 | `StepDelay` 令牌，测试可确定性推进 | J-01、§3.3.6 |
| 事件载荷带 `StepHandler` 引用 | 值载荷（索引/字符串/枚举），无对象引用 | J-09、§3.3.5 |
| VRF 内容数据实际位置：`GlobalDataMgr` 加载并持有 `StepContentData.json` / `QuestionData.json`（`GlobalDataMgr.cs:25-38,183-192`），由 `StepConditionUIController`/`QuestionController`/`ToolController` 取内容后通过面板接口供给条件，条件只传 `usingId` | 不在步骤模块读取数据文件；`usingId` 交给面板服务；内容 schema 属 #13 后续 | J-10、U3、F-2 |

### 3.10 实施顺序（进入阶段 5 后的可执行步骤）

1. **立项与对齐**：按 #19 创建阶段 5 task issue（模板 + `type/task` + `area/unity` + milestone）；按 `01-foundation.md` §3.2–§3.6 对齐命名空间/服务适配命名/`IInteractable`/`InteractionEvent` 字段与去重规则、确认阶段 4 已通过 R4；Demo 主题与真实面板接线另立 issue（U1/U2/U3），不在首批阻塞单测；新增两个测试 asmdef 按 `Assets/Scripts/AGENTS.md` 第 1、3 条确认。
2. **骨架**：在 `Assets/Scripts/Steps/` 落枚举、结果码、事件载荷、`StepDelay`、`StepServices`、`Contracts/*`、`IStepProcess`/`IStepHost` 契约与 `AssemblyInfo.cs`（`InternalsVisibleTo`）；不改 `Framework.Runtime.asmdef`。
3. **节点与注册表**：实现 `ProcessingHandler : IStepProcess`（收集/查询）、`StepHandler : IStepHost`（序列化字段、场景操作经 `IStepAnimationDriver`、`Bind` 注入条件）、`StepConditionRegistry`（默认 8 个，工厂 `Func<IStepHost, ConditionBase>`）。
4. **条件基类与面板类条件**：`ConditionBase`（依赖 `IStepHost`）、`ConditionStepPanelBase`、`ConditionDefault`、`ConditionUI`、`ConditionStart`、`ConditionFinish`、`ConditionQuestion`。
5. **交互类条件**：`ConditionClick`、`ConditionDrag`、`ConditionTool`（所有等待可打断、订阅成对、降级也退订）。
6. **驱动核心与门面（正常流程）**：`internal StepDriver`（`ValidateJump`/`ExecuteAll`/`ExecuteStep`/`EndChain`/`StopCurrentAdvance`/`ForceCompleteCurrent`、事件发布、结果码与拒绝、`JumpTo` 自然走完末步收尾）与 `StepManager` 门面（`Instance`、`Bind`、`autoStart`、`StartExecution`/`StopExecution`、`StartCoroutine`/`StopCoroutine`、`NextStep` 三别名、`OnDestroy`）。
7. **跳转**：`JumpToStep` 校验与停止当前推进（`StopCoroutine` + `StopCurrentAdvance`）、`JumpTo` ①–⑤（归位/前缀/目标/继续推进）、`PrevStep`（统一走 `JumpToStep`）、连续请求后者覆盖、归位/前缀期间 `NextStep` 无效与 `StartExecution` 语义。
8. **测试**：按 §5.3 在 `Assets/Tests/EditMode/Steps/`（`Framework.Tests.Steps.EditMode.asmdef`，纯逻辑：`StepDriver` + `FakeStepProcess`/`FakeStepHost` + 替身服务 + `StepPump`）与 `Assets/Tests/PlayMode/Steps/`（`Framework.Tests.Steps.PlayMode.asmdef`，真实层级/`StartCoroutine`/`LegacyAnimationDriver`）建立分层用例；每加一个条件同步补测试（P-07）。
9. **运行期适配与实证**：`LegacyAnimationDriver`、`Stage1StepServices`（阶段 1 服务适配）、`Awake/Start/OnDestroy` 自动启动/接管/退订；由 Unity 编辑器/MCP 刷新生成 `.meta`、编译、读 Console、分别运行 EditMode 与 PlayMode 测试并记录证据；未执行项标“未验证”。
10. **交付**：PR 关联 issue、`Closes #<issue>`、写明验证证据与未验证项；`node .github/scripts/check.mjs` 与 `static-gate` 通过后合并；PlasticSCM checkin 同一基线并回读 `cs:N`（§7）。

## 4 依赖与接口契约

### 4.1 上下游输入输出

| 方向 | 对象 | 内容 | 依据 |
| --- | --- | --- | --- |
| 前置输入 | 阶段 1 底座 | 输入服务（交互事件/指针查询/统一拾取）、相机服务（主相机唯一入口，供拾取）、事件机制、数据服务（后续内容数据）、日志门面 | #19 阶段 1；本文 §4.2 |
| 前置输入 | 阶段 4 Web 基线 | Vite/Electron 壳、WebGL 加载、StreamingAssets 同源数据与 CLI 开关最小闭环；阶段 5 不修改 `web/`、`desktop/` | #18/#19；[总体方案](00-overall-plan.md) §4 |
| 前置输入 | 阶段 3 非电业务 | 不实现步骤模块；仅登记机械装配以阶段 5 为前置（`03-non-electrical-business.md`） | #19；总体方案 §4 |
| 阶段 5 输出 | 阶段 6 电业务 | 公开 API、`StepConditionRegistry` 扩展点、`ConditionType` 尾部追加归属、条件基类契约、事件/结果码、宿主扩展绑定流程（`CreateDefault→Register→Bind→StartExecution`）；不修改首批 8 条件语义 | `06-electrical-business.md` F10、SG4、A10 |
| 阶段 5 输出 | 阶段 7 电路解算 Demo（按需可选） | 阶段 7 首期最小算例可不依赖步骤模块；若其 Demo 需要步骤驱动操作序列，再按阶段 5 公开 API/条件扩展接入，不反向修改步骤模块（`07-circuit-solver-demo.md` 上游行：首期最小算例可不依赖步骤） | #19 阶段 7；`07-circuit-solver-demo.md` §4 |
| 后续输入 | Demo 内容 | 主题、场景、资产、真实面板/题目/工具服务在进入阶段时另立 issue；不阻塞首批单测 | #19；U1–U3 |

### 4.2 阶段 1 底座契约对齐（依据 [阶段 1 底座详细方案](01-foundation.md) §3.2–§3.6 的拟定契约）

阶段 1 方案已落盘，以下名称与字段均取自 [阶段 1 底座详细方案](01-foundation.md) §3.2–§3.6（均为 01 拟定契约，不是负责人已拍板细节）；其中 §3.4.3 的 `InteractionEvent` 成员与去重规则已固化：`Kind`、`Target`（`IInteractable`，无命中为 `null`，不另设独立 ID 字段）、`ScreenPosition`。阶段 5 不修改 01 的接口与文件，只在 `Services/Stage1StepServices.cs` 中做适配。

| 阶段 1 拟定契约（`01-foundation.md`） | 阶段 5 所需能力 | 阶段 5 侧使用方式 |
| --- | --- | --- |
| `Framework.Runtime.Foundation` 命名空间与 `Assets/Scripts/Foundation/<域>/` 目录（§3.6） | 底座与业务分命名空间 | 步骤模块放 `Assets/Scripts/Steps/`、`Framework.Steps`，不把业务类型放进底座命名空间 |
| `IInputService.Interaction`（`event Action<InteractionEvent>`，§3.4.3，拟定）与 `InteractionEvent { InteractionKind Kind; IInteractable Target; Vector2 ScreenPosition }`；`InteractionKind` 取 `PointerDown`/`PointerUp`/`Click`；去重规则：命中已注册目标时先同步 `Target.OnInteraction(evt)` 一次、再向 `Interaction` 订阅者广播同一事件一次；未命中只广播一次 `Target = null`；目标组件只处理 `OnInteraction`，全局观察者只订阅 `Interaction`，不得重复计数；无独立 Drag 事件（拖拽由 `PointerSnapshot` + `TryPickInteractable` 组合） | 步骤交互事件：`Down`、`Click` + 命中 `Target`（`IInteractable`）；退订幂等；全局观察者只订阅 `Interaction`，不重复计数 | `Stage1StepServices` 只订阅 `IInputService.Interaction`（不订阅目标 `OnInteraction`），映射为 `StepInteractionEvent`（`PointerDown→Down`、`Click→Click`；`PointerUp` 首批不消费；`Target` 原样传递）；`IStepInteractionSource` 的订阅/退订转给该事件；条件只经 `IStepInteractionSource`/`IStepPointer` 接收 `IInteractable`，不直接调用 `IInputService`/`ICameraService` |
| `IInputService.Pointer`（`PointerSnapshot`：屏幕坐标与本帧按下/松开）与 `IInputService.TryPickInteractable(Vector2 screenPosition, out IInteractable target)`；`ICameraService.MainCamera` 为唯一主相机入口（§3.4.2–§3.4.3，拟定） | 主指针本帧按下/松开；与输入服务同一套拾取（内部已用 `MainCamera` 做共享射线），供 Drag 落点与 Tool 第二击判定，不自写射线；Drag 按 01 §3.4.3“按下起点/移动/释放落点”口径由 `Down` + 本帧松开 + `TryPickTarget` 组合 | `Stage1StepServices` 将 `PointerSnapshot` 的按下/松开映射为 `IStepPointer.IsPrimaryPressedThisFrame`/`IsPrimaryReleasedThisFrame`，将 `TryPickTarget(target)` 实现为取 `PointerSnapshot` 当前屏幕坐标调用 `TryPickInteractable` 并与目标 `IInteractable` 比较；阶段 5 逻辑不直接取相机 |
| `IEventBus`：`IDisposable Subscribe<T>(Action<T>)`、`Publish<T>(T evt)`、`Clear()`；业务事件负载只带值类型/字符串等值，不带对象引用（§3.2，拟定） | 发布阶段/进程/全部完成事件 | `IStepEventSink` 默认适配器转发到 `IEventBus.Publish<T>`；测试用记录型替身；步骤事件载荷按 01 约束只含索引/字符串/枚举 |
| `IFoundationLogger`：`Info/Warn/Error(string tag, string message)`；错误码 `ERR_<域>_<原因>`（§3.3，拟定） | 统一日志出口；条件/管理器不直接 `Debug.Log` | `IStepLog` 以同名方法对齐；默认适配器转发 `IFoundationLogger`；测试记录但不断言文本；步骤模块可预期失败用结果码，契约违规记 `Error` |
| `IDataService.LoadAsync<T>(relativePath)`（§3.4.1，拟定） | 只读数据加载与顶层 `schemaVersion` 校验（#13），用于后续内容数据 | 阶段 5 首批不直接调用，也不在步骤运行时内引用该接口；由面板/题目/工具服务实现方封装 |
| 测试约定（§3.6，拟定）：根 `Assets/Tests/EditMode/` + 根程序集 `Framework.Tests.EditMode`；各业务域在子目录放独立 asmdef；`Assets/Tests/PlayMode/` 同理 | EditMode 纯逻辑用例与 PlayMode 运行时集成用例分别承载；新增测试 asmdef 前按 `Assets/Scripts/AGENTS.md` 确认 | 阶段 5 用 `Assets/Tests/EditMode/Steps/Framework.Tests.Steps.EditMode.asmdef`（引用 `Framework.Runtime`、`UnityEngine.TestRunner`、`UnityEditor.TestRunner`）与 `Assets/Tests/PlayMode/Steps/Framework.Tests.Steps.PlayMode.asmdef`（同模板、`includePlatforms: []`），字段见 §3.2 |

契约微调规则：01 侧接口与字段以 `01-foundation.md` 当前文本为准（`InteractionEvent` 的 `Kind`/`Target`/`ScreenPosition` 与去重规则已固化，不再按“待定字段”处理）；如 01 按自身 §4.3“契约变更同批更新”规则修订字段或名称，只同步 `Services/Stage1StepServices.cs` 与 §3.3.4 的字段类型，不改条件语义与 `StepServices` 接口名；若确需改 `StepServices` 或服务契约，在 PR 中列出对阶段 6/7 的影响并同批修订本文、实现与测试。01 服务实现尚不可用时，运行期交互/面板条件按 §3.4 降级为告警跳过，不挂死链。

### 4.3 阶段 5 对外契约清单（实现拟定签名）

```csharp
using Framework.Runtime.Foundation;   // IInteractable（01-foundation.md §3.4.3 拟定）

namespace Framework.Steps.Contracts
{
    public enum StepInteractionKind { Down, Click }
    public readonly struct StepInteractionEvent
    {
        public StepInteractionKind Kind { get; }
        public IInteractable Target { get; }       // 命中的交互物体；无命中为 null
    }
    public interface IStepInteractionSource
    {
        void Subscribe(Action<StepInteractionEvent> handler);
        void Unsubscribe(Action<StepInteractionEvent> handler);
    }

    public interface IStepPointer
    {
        bool IsPrimaryPressedThisFrame { get; }
        bool IsPrimaryReleasedThisFrame { get; }
        bool TryPickTarget(IInteractable target);  // 与输入服务同一套拾取（内部走 IInputService.TryPickInteractable）
    }

    public interface IStepUiPanelService
    {
        bool TryShow(string contentId);            // false = 内容不可解析/服务未就绪，不弹面板
        event Action Closed;                       // 用户确认或面板关闭；可同步触发，条件先订阅
        void Close();                              // 幂等
    }

    public interface IStepToolPanelService
    {
        bool HasTool(string toolId);
        event Action<string> ToolPressed;          // 任意工具被按下时上报其 id
        void ShowPanel();
        void SetPicked(string toolId);             // null = 清除拾取态与高亮
        void ClosePanel();                         // 幂等
    }

    public interface IStepQuestionPanelService
    {
        bool TryShow(string questionId);           // false = 题目不可用/内容缺失
        event Action Correct;
        event Action Skipped;                      // 不可用放行，保证不挂链
        void ClosePanel();                         // 幂等
    }

    public interface IStepAnimationDriver
    {
        void SetActive(Animation animation, bool active);
        void ShowAtFirstFrame(Animation animation, AnimationClip clip);
        void Play(Animation animation, AnimationClip clip);
        void ShowAtLastFrame(Animation animation, AnimationClip clip);
        bool IsPlaying(Animation animation);
    }

    public interface IStepEventSink
    {
        void Publish<T>(T evt);                    // 与阶段 1 IEventBus.Publish<T>(T evt) 对齐，不约束 T
    }

    public interface IStepLog
    {
        void Info(string tag, string message);
        void Warn(string tag, string message);
        void Error(string tag, string message);
    }
}
```

- `IInteractable` 采用 `01-foundation.md` §3.4.3 的拟定接口（输入服务注册的交互物体）；`StepHandler.targetObj`/`dragObj` 序列化字段为其实现组件（`MonoBehaviour`），绑定校验见 §3.3.4。阶段 5 不再自造第二套交互物体契约。
- `IStepProcess`/`IStepHost` 可测接缝签名见 §3.3.7；`StepConditionRegistry` 工厂为 `Func<IStepHost, ConditionBase>`（§3.6）。
- 公开 API 与数据结构签名见 §3.3.2–§3.3.7；服务契约全文见本节；扩展点与宿主绑定流程见 §3.6。下游只依赖这些契约与行为，不依赖内部协程或私有字段。

### 4.4 单一真源

- 按 [总体方案](00-overall-plan.md) §3.5：**步骤跳转语义、首批条件矩阵与条件扩展契约的单一真源是本文**；阶段 3/6/7 等其他文档只引用、不复制定义或另立平行版本（[docs/AGENTS.md](../AGENTS.md) 第 2 条、[design/AGENTS.md](AGENTS.md) 第 1 条）。
- 本文与实现冲突时以可复现的代码与测试为准并回写本文；字段、契约、事件名、结果码变更须与实现、测试同批交付（[design/AGENTS.md](AGENTS.md) 第 3 条）。
- 上游口径变更（#19 或新 decision issue）须同步更新本文对应条目与来源编号，不保留互相矛盾的平行版本。

### 4.5 契约变更规则

- 新增/修改 `StepServices` 字段、服务接口、事件载荷、结果码、`ConditionType` 值、公开方法：属于契约变更，须在 PR 说明中列出影响的下游阶段（阶段 6/7）与对应测试；`ConditionType` 由新增条件所属阶段在枚举尾部追加（只增不改、不重排、不复用旧值），阶段 5 首批 8 值固定，不预留 VRF 残留三值。
- 阶段 6 通过“宿主扩展绑定流程”（`CreateDefault → Register → Bind → StartExecution`，§3.6）接入，不修改 `StepManager`/`StepDriver` 核心与首批 8 条件；如发现扩展点不足，先在阶段 5 方案与实现中补扩展点并同批测试，不在阶段 6 绕过扩展点另造步骤机（对应 `06-electrical-business.md` SG4/A10）。

## 5 验收标准与验证方法

### 5.1 交付物核对

- 对照 §1.2 的 D1–D6：运行时（含 `IStepProcess`/`IStepHost`/`StepDriver`/`StepManager` 门面）、契约、跳转实现、EditMode 与 PlayMode 两个测试程序集与用例、验证证据、阶段退出输入均存在且与本文一致；`node .github/scripts/check.mjs` 通过；PR 关联阶段 5 issue 并写明验证证据。
- 本文编写时阶段 5 尚未实施，**当前没有任何 Unity 编译或测试结果**；以下“通过判据”是实施后的验收条件，不是已通过声明。

### 5.2 可复现验证动作

1. **静态门禁**：仓库根运行 `node .github/scripts/check.mjs`，输出全绿；PR 上 `static-gate` 绿色（[check.mjs](../../.github/scripts/check.mjs)）。
2. **Unity 导入与编译**：由唯一活动编辑器/MCP 刷新导入新增 C#、两个测试 asmdef 与 `.meta`（`Framework.Tests.Steps.EditMode`、`Framework.Tests.Steps.PlayMode`、`Framework.Runtime`），读取 Console，确认 0 个新增编译错误；MCP 同一时刻只由一人独占（根 [AGENTS.md](../../AGENTS.md) §3 第 5 条）。
3. **EditMode 测试（纯逻辑层，按 01 §5.2）**：在 Unity Test Runner 的 EditMode 页运行 `Assets/Tests/EditMode/Steps` 的 `Framework.Tests.Steps.EditMode` 用例（或 MCP `run_tests` 的 EditMode 模式，以当时可用工具为准）；用例以 `StepDriver` + `FakeStepProcess`/`FakeStepHost` + 替身服务 + `StepPump` 驱动，不创建 `GameObject`、不依赖 `StartCoroutine` 与真实秒数。记录实际通过/失败数量与失败详情。
4. **PlayMode 测试（运行时集成层，按 01 §5.2）**：在 Test Runner 的 PlayMode 页运行 `Assets/Tests/PlayMode/Steps` 的 `Framework.Tests.Steps.PlayMode` 用例（或 MCP 对应模式）；用例创建真实 `StepManager`/`ProcessingHandler`/`StepHandler` 层级，经公共 API 由 `StartCoroutine`/`StopCoroutine` 驱动，并用真实 `LegacyAnimationDriver` 验证 `GameObject`/`Animation` 行为。记录实际通过/失败数量与失败详情。EditMode 通过不能替代 PlayMode。
5. **未验证项处理**：若 PTC/MCP 不可用导致第 2–4 步未执行，PR 与说明中把对应项标为“未验证（待编辑器/MCP 可用时补做）”，不得写成通过；静态门禁不代替编译与测试。
6. **证据记录**：PR 正文或评论附门禁输出、Console 摘要、EditMode 与 PlayMode 各自的运行结果（命令/模式、通过数、失败数）、以及 `cs:N`（合并后 Plastic 同步）。

### 5.3 测试清单与通过判据

分层依据 `01-foundation.md` §5.2：纯逻辑/假输入源/假提供者用例在 EditMode；`GameObject`、MonoBehaviour/`StartCoroutine`、场景与运行时行为用例在 PlayMode。层标记：**E = EditMode（纯逻辑）**，**P = PlayMode（运行时集成）**。

- **EditMode 测试装置**：直接构造 `internal StepDriver`（经 `InternalsVisibleTo`）与 `FakeStepProcess`/`FakeStepHost`（纯 C#，记录显隐/动画七法调用与状态、可设定 `AnyAnimationPlaying()`、可挂任意 `ConditionBase`）及替身服务（交互源、指针、面板/题目/工具、动画驱动、事件记录器、日志记录器）；用 `StepPump` 递归驱动嵌套 `IEnumerator`：`yield return null` 记一帧、`StepDelay` 记“瞬时经过”并累计请求时长、其它 `yield` 对象判失败，设最大帧数保护（参考 1130 `StepPump.cs` 思路自行编写；如直接复用 1130 代码须保留 MIT 许可声明）。每个用例独立构造、`TearDown` 清理替身订阅与静态状态，不共享全局状态。
- **PlayMode 测试装置**：`UnityTest` 协程用例，在场景中构造 `StepManager` + `ProcessingHandler` + `StepHandler` 空物体层级（含未激活子节点用例）与真实 `Animation`/`AnimationClip`（非循环）；交互/面板/工具用替身服务注入，`LegacyAnimationDriver` 使用真实 Legacy `Animation`；用例结束销毁对象并清理 `StepManager.Instance` 与替身订阅。阶段 1 服务未接入时 P-06 标“未验证”。

**A. 验收必测六类与跳转边界（#19 P-08，层 E 为主；公共 API/协程回归见 P-03）**

| 编号 | 层 | 类别 | 用例与场景 | 通过判据 |
| --- | --- | --- | --- | --- |
| T-01 | E | 正常流程（基线） | `StepDriver.ExecuteAll(0,0)` 驱动 2 进程 × 2 步（含 Default 与需替身触发的等待步）按序跑完 | 四步各按 `Prepare→Waiting→Complete` 执行；`StepPrepared/StepWaiting/StepCompleted` 各 4 次且次序正确；`ProcessChanged` 2 次且发布时 `CurrentProcessingIndex` 已更新；`AllStepsCompleted` 恰 1 次；结束 `Lifecycle=Idle`、下标停在最后执行步 |
| T-02 | E | 跳转（同进程前向） | 3 步链，在 s0 `Waiting` 时 `ValidateJump(0,2)` 通过后 `StopCurrentAdvance()` + 泵 `JumpTo(0,2,0)` | 目标 s2 正常三阶段并产生自身事件；s0、s1 无 `StepCompleted`（也不产生归位/前缀阶段的步骤事件）；s0 的交互订阅在归位后归零；前缀 `FastForward` 被调用（替身宿主记录） |
| T-03 | E | 跳转（向后，归位基线） | 在 s2 `Waiting` 时 `JumpTo(0,0,0)` | 归位阶段对全部步骤（含目标之后 s1、s2）执行 `ResetCondition`+`Prepare`（MCV 手册 §4.1/§4.3/§8 的全员 Prepare 归位基线，属设计本身）：s1、s2 面板关闭、目标物隐藏、动画隐藏；随后快进空前缀；s0 从头正常执行；前缀与目标步的显隐/动画与正向执行到 s0 一致（§3.8.4 范围） |
| T-04 | E | 跨进程 | p0s0,p0s1,p1s0,p1s1；在 p0s0 `Waiting` 时 `JumpTo(1,1,0)` | 前缀 p0s0、p0s1、p1s0 仅 `FastForward`、无步骤事件；`ProcessChanged` 只对 p1 发 1 次且发前已设 `CurrentProcessingIndex=1`；p1s1 正常执行并继续到末步；`AllStepsCompleted` 恰 1 次 |
| T-05 | E | 回退 | `ResolvePrevStep` 与跳转组合：① p0s1 `PrevStep`；② p1s0 `PrevStep`；③ p0s0 `PrevStep`；④ 未启动/无当前步 | ① 目标 p0s0；② 目标 p0 末步 p0s1（跨进程退到上一进程末步）；③ 返回 `AtStart`（不改状态、不发事件、无新订阅）；④ 返回 `NotRunning`；`PrevStep` 统一走 `JumpToStep`（P-03 验证公共 API） |
| T-06 | E | 当前步重跑 | 在 s1 `Waiting`（未触发完成）时跳转目标 `(0,1)` | s1 `Prepare` 再次被调用（从头重跑，不是续跑）；旧等待被丢弃且无 `StepCompleted`；跳转后新触发才完成 s1；s1 `StepCompleted` 仅 1 次 |
| T-07 | E | 连续请求（后者覆盖） | 在 s0 `Waiting` 时：先启动目标 `(0,2)` 的 `JumpTo` 枚举器，泵到归位/前缀中间帧后弃用该枚举器（模拟停止当前推进）并启动目标 `(1,0)`；另测第二次 `ValidateJump` 越界 | 前者：最终只在 p1s0 正常执行并完成；被中止的两轮均无 `StepCompleted`、无残留订阅/面板；后者：越界返回 `UnknownStep`，不替换进行中的目标（仍为第一次合法目标）；P-03 用真实 `StopCoroutine` 复验 |
| T-08 | E | 越界拒绝 | 在 p0s1 `Waiting` 时对 `ValidateJump` 依次传 `(-1,0)`、`(0,-1)`、`(0,99)`、`(9,0)`；`JumpToStep(s)` 传非法下标；`PrevStep` 边界见 T-05 | 分别返回 `UnknownProcess`/`UnknownStep`/`NotRunning`；驱动下标、`Lifecycle`、`CurrentStep` 不变；不发事件；不中断当前等待（随后触发可正常完成）；无 Error 级日志（仅 Warn）；不出现静默钳制到边界（P-03 验证公共 API 同样拒绝） |
| T-09 | E | `NextStep`/`Skip`/`CompleteCurrentStep` | 在 s0 `Waiting` 调一次 `ForceCompleteCurrent`（对应三别名）；在 `Idle`、`Complete` 阶段调用 | 每次调用只让当前步完成并前进恰好一步（一跳一转）；下一步不被连带跳过；`Idle`/`Complete` 阶段无效；`Complete` 期间动画等待不被截断（替身宿主 `AnyAnimationPlaying` 保持 true 时完成不结束）；三别名等价（P-03 验证公共 API） |
| T-10 | E | `NextStep` 于 `Prepare` | 用测试条件在 `Prepare` 中让出一帧，期间调 `ForceCompleteCurrent` | `ForceComplete` 保留到进入 `Waiting`，`Waiting` 立即退出并正常进入 `Complete`，不跳步 |
| T-11 | E | Finish | ① `[Default, UI(Finish), Default]`，`Waiting` 中触发面板 `Closed`；② Finish `Waiting` 时 `ForceCompleteCurrent`；③ `JumpTo` 以 Finish 为目标 | ① Finish 先走完 `Prepare/Waiting/Complete`（面板在 `Waiting` 显示），发自身 `StepCompleted`，随后 `EndChain`：`AllStepsCompleted` 恰 1 次，后续步骤不执行，`Lifecycle=Idle`；② 同①（不再等确认）；③ 跳转后 Finish 正常执行并结束，`AllStepsCompleted` 恰 1 次，前缀无完成事件 |
| T-12 | E | 归位/前缀期间 `NextStep` 无效、目标步需真实触发 | 用测试条件（`Prepare`/`FastForward` 各让出一帧）制造归位与前缀窗口：窗口内多次调用 `ForceCompleteCurrent`（`NextStep` 等）；到目标步 `Waiting` 后先回放“跳转前的旧交互事件”，再发新触发 | 归位/前缀期间 `Lifecycle==Idle`、`CurrentStep==null`，`ForceCompleteCurrent` 无效、无状态变化/事件，目标不被跳过；到目标步 `Waiting` 时旧事件不完成该步；只有跳转后新触发才完成并继续推进；下标在归位/前缀期间保留（`PrevStep` 可用） |
| T-13 | E | JumpTo 自然走完补发全部完成 | 链无 Finish（2 进程 × 2 步）：分别从 s0 `JumpTo` 到末步 p1s1 与中间步 p0s1，泵到结束 | 未遇 Finish 时 `JumpTo` 在末步后置 `Lifecycle=Idle` 并发布 `AllStepsCompletedEvent` 恰 1 次；遇 Finish（T-11③）同样恰 1 次；`ExecuteAll` 与 `JumpTo` 语义一致、不重复发布 |
| T-14 | E/P | `StartExecution` 语义 | E：驱动层从保留下标 `(p,s)` 启动 `ExecuteAll`；P-03：① 在归位/前缀期间调 `StartExecution()`；② Finish/末步结束后调 `StartExecution()`；③ 新构造的 `StepManager` 调 `StartExecution()` | ① 放弃跳转、按保留下标重新正常推进（不续跑归位/前缀），无补发事件；② 从保留的最后执行步重新执行（不自动回链首；从头用 `JumpToStep(0,0)`），`AllStepsCompleted` 重新计一轮；③ 从 `(0,0)` 开始；全程 `Lifecycle`/事件与「每轮恰一次」一致 |

**B. 条件行为、打断与降级（8 条件，P-07/P-08；层 E：`ConditionBase` + `FakeStepHost` + 替身服务；P-04 补真实对象）**

| 编号 | 层 | 条件 | 用例与通过判据 |
| --- | --- | --- | --- |
| C-01 | E | Default | 一次执行即完成；`Waiting` 调用了 `ShowAnimationsAtFirstFrame` 后立即返回 |
| C-02 | E | Click | 点击其它目标不完成；点击 `Target == targetObj 的 IInteractable` 完成；`Waiting` 中 `ForceComplete` 退出并退订（订阅计数回 0）；`targetObj` 为空/未实现 `IInteractable`→Warn 且立即完成，订阅计数 0；交互源为空→Warn 且立即完成；`OnPrepare`/`OnCompleteHide` 隐藏 `targetObj` |
| C-03 | E | Drag | `dragObj` 上 `Down` 后隐藏 `dragObj`；主指针松开且 `TryPickTarget(targetObj)` 为 false → 重新显示 `dragObj` 可重试；松开且命中 → 完成；在“等 Down”“等松开”两处分别 `ForceComplete` 均可退出且退订；缺少 `dragObj`/`targetObj` 或指针服务为空→Warn 跳过不挂链、订阅计数 0 |
| C-04 | E | Tool | 先订阅 `ToolPressed` 再 `ShowPanel()`（替身在 `ShowPanel` 内同步触发工具按下也能收到）；工具面板为空或 `HasTool(usingId)` 为 false → Warn 跳过、订阅计数 0、面板关闭；按其它工具清除拾取；按 `usingId` → `SetPicked(usingId)`、松开后按 `targetObj` 命中 → 完成；第二击按空白/其它物体/再按工具 → 取消拾取（`SetPicked(null)`、`targetObj` 保持激活）回到第一击；各等待点 `ForceComplete` 可退出；完成/强制/降级后 `SetPicked(null)`、`ClosePanel()` 被调用、退订 |
| C-05 | E | UI | `Closed` 触发即完成并 `Close()`；`TryShow` 返回 false 或服务为空 → Warn 跳过且**先订阅的 `Closed` 已退订（订阅计数 0）**；`TryShow` 内同步触发 `Closed` 也能完成（先订阅后 `TryShow`）；`ForceComplete` 退出并 `Close()`、退订 |
| C-06 | E | Question | `Correct` 或 `Skipped` 任一触发即完成并关面板；服务为空或 `TryShow` false → Warn 跳过且 `Correct`/`Skipped` 订阅计数 0；`ForceComplete` 退出并 `ClosePanel()`、退订 |
| C-07 | E | Start | 与 UI 同流程（含降级退订）；语义类型为 `Start`，不改变驱动推进逻辑 |
| C-08 | E | Finish | 三阶段正常走完；面板流程同 UI（含降级退订）；链条终止由驱动执行（T-11 覆盖）；`ForceComplete` 可结束其等待 |
| C-09 | E | 统一清理（含降级路径） | 对每个条件在五条路径后断言：正常完成、`ForceComplete`、降级跳过、跳转归位（`ResetCondition`+`Prepare`）、直接 `ResetCondition()`：交互源/面板/工具/题目订阅数均为 0；`Close*` 被调用；Tool 的 `SetPicked(null)` 被调用；`Status=Ready`、`forceComplete=false`、无残留状态 |

**C. 跳转状态一致性与扩展（层 E；P-04/P-05 补真实对象与绑定）**

| 编号 | 层 | 用例与场景 | 通过判据 |
| --- | --- | --- | --- |
| S-01 | E | 归位/前缀显隐与动画对照（`FakeStepHost` 记录显隐/动画状态）：链步骤含 `showObjs`/`hideObjs` 与动画对象；按 §3.8.4 约定只让前缀步骤与目标步涉及对象参与等价对照 | 运行“正向推进到目标步 `Waiting`”与“从更早位置跳转到同目标”两条路径：前缀步骤与目标步控制的 `showObjs`/`hideObjs` 状态、前缀动画对象的末帧/隐藏状态完全一致（`hideOnComplete` 为 true 的末帧后隐藏）；前缀步骤的显隐不受归位阶段后续步骤 `Prepare` 覆盖；目标之后步骤的动画在归位阶段隐藏、显隐为全员 Prepare 基线（MCV 手册 §4.1/§4.3/§8，属设计本身，不作为“与正向一致”的断言对象） |
| S-02 | E | 归位幂等：`Prepare()` 对同一步连续两次 | 替身宿主记录的显隐/动画操作与最终状态一致，订阅计数为 0，面板开关幂等，无重复订阅 |
| S-03 | E | 过程中跳转：在 `Waiting`、`Complete`（替身宿主 `AnyAnimationPlaying` 保持 true）两种阶段启动 `JumpTo` | 旧枚举器被停用；被中断步无 `StepCompleted`；目标状态一致；无残留订阅/面板/拾取态 |
| S-04 | E | 事件载荷与顺序 | `StepPrepared` 在 Prepare 后、`StepWaiting` 在 Waiting 后、`StepCompleted` 在 Complete 后；`ProcessChanged` 在设置 `CurrentProcessingIndex` 后发布；载荷只有索引/字符串/枚举，不含对象引用（反射/类型断言）；`AllStepsCompletedEvent` 每轮恰一次 |
| S-05 | E | 条件注册表与宿主扩展流程 | `CreateDefault()` 后 `Register((ConditionType)999, host => new TestWaitingCondition(host))`：`Bind` 后测试条件正常走三阶段、`ForceComplete` 可打断、`FastForward` 只摆终态不跑 Waiting、可作为前缀快进；重复注册被拒；未注册类型使 `Bind/StartExecution` 报 Error 且链不启动（不降级为 `Default`）；枚举已有 8 值顺序/数值不被改动 |
| S-06 | E | 延迟与可测试性 | 步骤/进程延迟以 `StepDelay` 呈现且测试泵即时通过，不出现 `WaitForSeconds`/其它不可泵送等待；每条用例在帧上限内结束；源码静态检查步骤运行时无 `Task`/`async-await`（00 §3.7、R-C32） |

**D. PlayMode 运行时集成（层 P，真实 `GameObject`/MonoBehaviour/`StartCoroutine`/Legacy Animation）**

| 编号 | 用例与场景 | 通过判据 |
| --- | --- | --- |
| P-01 | 场景层级与生命周期：构造 `StepManager` + `ProcessingHandler` + `StepHandler`（含未激活子节点），默认 `autoStart=true` 走 `Awake`/`Start` 自动启动；随后触发 `OnDestroy` | `Collect` 按 `Transform` 顺序含未激活子节点；id 显式优先/空则 `Step_{p}_{s}`；`Start` 仅默认绑定一次并自动 `StartExecution`；`OnDestroy` 停止协程、清 `Instance`、全部条件 `ResetCondition`、退订成对；无重复推进/无残留订阅 |
| P-02 | 真实 `StepHandler` 与 Legacy Animation：`showObjs`/`hideObjs`、`targetObj`/`dragObj`（实现 `IInteractable` 的 MonoBehaviour）、`animations`（真实非循环 `AnimationClip`）经 `LegacyAnimationDriver` 操作 | `SetObjsActive` 正确切换 `activeSelf`；`ShowAnimationsAtFirstFrame` 显示并停在首帧；`StopAtLastFrame` 显示并停在末帧（`normalizedTime≈1`）；`PlayAnimations` 播放、`AnyAnimationPlaying` 在播完后为 false；`HideAnimationsOnComplete` 只隐藏 `hideOnComplete` 条目；目标对象隐藏/显示正确 |
| P-03 | 公共 API 与真实协程/协程停止：经 `StepManager.StartExecution`/`JumpToStep`（前向/后向/跨进程）/`PrevStep`/当前步重跑/连续请求/`NextStep` 三别名/`Finish`/`StopExecution`/`StartExecution`（T-14 三场景）驱动真实层级 | 与 T-01..T-14 语义一致；`StopCoroutine` 后旧协程不再推进、被中断步无 `StepCompleted`、无残留订阅/面板；连续请求用真实 `StartCoroutine` 验证后者覆盖；`NextStep` 在 `Prepare`/`Waiting` 生效、`Complete` 不截断动画等待；`AllStepsCompleted` 每轮恰一次 |
| P-04 | 真实对象下的交互条件：Click/Drag/Tool 用真实 `StepHandler`（真实 `targetObj`/`dragObj`）与替身 `IStepInteractionSource`/`IStepPointer`/`IStepToolPanelService` | `OnPrepare` 隐藏 `targetObj`；`Waiting` 激活 `targetObj`/`dragObj`；Drag 拿起隐藏 `dragObj`、未命中重新显示；完成/强制/降级隐藏目标、`SetPicked(null)`、面板关闭、订阅归零；取消拾取后 `targetObj` 保持激活（不误隐藏） |
| P-05 | 宿主扩展绑定（J-15）：`CreateDefault → Register(测试条件) → Bind(替身服务, registry) → StartExecution`；另一组 `autoStart=false` 且未 `Bind`；另一组 `autoStart=true` 且未 `Bind` | 宿主 `Bind` 后 `Start()` 不再默认绑定/自动启动，仅宿主 `StartExecution()` 启动且自定义条件运行；`autoStart=false` 未 `Bind` 时 `Start()` 默认绑定但不启动；`autoStart=true` 未 `Bind` 时 `Start()` 自动启动恰一次；`ConditionType` 追加值不破坏 8 个默认条件 |
| P-06 | 默认适配器（`StepServices.CreateDefault()`/`Stage1StepServices`）：阶段 1 服务可用时经 `IInputService.Interaction` 收到 Click/Down、经 `PointerSnapshot`+`TryPickInteractable` 完成 Drag 落点判定、经 `IEventBus` 发布步骤事件、经 `IFoundationLogger` 记录日志 | 适配器只订阅 `Interaction` 不重复计数；事件映射（`PointerDown→Down`、`Click→Click`）、载荷与日志转发符合 §4.2；阶段 1 未接入或 Unity 不可用时本条标“未验证”，不得用替身用例替代 |

### 5.4 未验证项与证据要求

- 当前文档阶段：未写任何 C#、未建测试程序集、未运行 Unity 编译与测试、未做 WebGL/PlayMode 运行期验证。任何“编译通过/测试通过”的表述必须在对应 PR 附实际输出后才可写入。
- PTC 模式下若 Unity MCP 不可用：C# 与测试可先落盘并通过静态门禁，但 Console 读取、`.meta` 生成、EditMode 与 PlayMode 测试执行如实标“未验证”，待编辑器/MCP 可用时补做（#19 风险段、根 [AGENTS.md](../../AGENTS.md) §5）；不以“静态门禁通过”或“EditMode 通过”替代 PlayMode/编译验证。
- 真实面板/题目/工具服务、Demo 场景与动画片段未定（U1–U3），对应运行期行为在首批以替身单测（E）与 PlayMode 替身服务集成（P）为准证；真实 Web UI 与阶段 1 默认适配器的集成验证（P-06 等）延后到 Demo/底座可用后另立验收。

## 6 风险、未决与应对

### 6.1 风险与应对

| 风险 | 依据 | 应对 |
| --- | --- | --- |
| VRF 耦合面广（`GlobalUIMgr`、`GlobalControllerMgr`、`GlobalCameraMgr`、`GlobalInteractiveMgr`、`GlobalDataMgr`、`EventBus`、Input System、`InteractiveBase`、内容 JSON），去耦不彻底会再次带入业务依赖 | F-1、F-2、§3.9 | 条件只依赖 `StepServices` 契约；`Stage1StepServices` 集中适配；静态检查禁止条件引用全局单例/`Mouse.current`；替身测试证明可脱离场景驱动 |
| VRF 的已知坑被照搬：`Mathf.Clamp`、前缀发事件/延迟、Finish 文档与代码矛盾、面板同步关闭丢回调、`displayName` 当文案、依赖子节点顺序生成的 id | F-2、1130 `steps.md` §5 | 按 §3.8/§3.9 修正并以 T-02/T-04/T-08/T-11 锁定；配置要求跨版本引用的步骤填显式 `id`；`id` 不随重排漂移 |
| “全员 Prepare 归位”语义被误读为缺陷或与 #19“前缀一致”冲突 | P-06、MCV `StepSystem_Manual.md` §4.1/§4.3/§8、§3.8.4 | 已在 §2.1 F-5 与 §3.8.4 写明：全员 Reset + Prepare 归位是所有跳转统一基线，对目标之后步骤执行 `Prepare` 属设计本身；#19 前缀一致限定为前缀步骤与目标步；T-03/S-01 按此断言；不引入快照/归位槽 |
| `Complete` 的动画等待不可被 `ForceComplete` 打断（J-07），若未来改为协作式跳转标志可能卡住 | VRF `ConditionBase.cs:74` | 首批跳转以停止当前协程打断；`Complete` 改为每帧 `yield return null` 轮询 `AnyAnimationPlaying()`（可泵送、仍不响应 `ForceComplete`）；`IStepAnimationDriver` 隔离动画 API；若后续改协作式跳转，须同时让该等待响应跳转标志并补测试 |
| `StopCoroutine` 硬停止留下半成品状态/订阅；归位/前缀期间 `NextStep` 误作用 | §3.3.2、§3.8.2 | 每次跳转前 `StopCoroutine` + `StepDriver.StopCurrentAdvance()`（`Lifecycle=Idle`、`CurrentStep=null`、保留下标）；随后对全部条件 `ResetCondition`（含 `OnReset`）+ `Prepare`；`ForceCompleteCurrent` 守卫 `CurrentStep != null`；S-02/S-03/C-09/T-12 覆盖 |
| 连续请求与拒绝路径引入竞态或错误覆盖 | P-06、J-06 | 校验在任何副作用之前；合法请求“停止旧→重启新”，非法请求不触碰当前协程；T-07/T-08/P-03 覆盖 |
| `JumpTo` 自然走到末步（未遇 Finish）漏发/重发 `AllStepsCompletedEvent` | §3.8.2 ⑤、§3.8.3、T-13 | `ExecuteAll` 与 `JumpTo` 共用收尾：末步后 `Lifecycle=Idle` 并发布，每轮恰一次；T-11/T-13 锁定 |
| Unity 侧异步口径漂移（步骤运行时引入 `Task`/`async-await`） | [总体方案](00-overall-plan.md) §3.7、[审查阶段方案](99-review-stage-plan.md) R-C32 | 驱动、条件、延迟全部协程 `IEnumerator`；S-06 静态检查；`StepServices` 契约不暴露任务式异步接口，内容/数据加载由服务实现方封装 |
| EditMode/PlayMode 分层不当（纯逻辑用例依赖真实 GameObject/`StartCoroutine`，或集成项混入 EditMode） | `01-foundation.md` §5.2、§5.3 分层 | 可测接缝为 `IStepProcess`/`IStepHost` + `internal StepDriver`；纯逻辑用例在 EditMode 用替身驱动（T/C/S 系列），MonoBehaviour/`GameObject`/`StartCoroutine`/Legacy Animation 放 PlayMode（P-01..P-06）；两层分别运行取证，EditMode 通过不替代 PlayMode |
| 阶段 1 服务契约为拟定且尚未实现（`IInputService`、`IEventBus`、`ICameraService`、`IFoundationLogger` 等命名可能微调；`InteractionEvent` 的 `Kind`/`Target`/`ScreenPosition` 与去重规则已固化） | F-4、§4.2、`01-foundation.md` §3.2–§3.6 | 阶段 5 只在 `Stage1StepServices` 适配层引用 01 类型；服务缺失按降级规则不挂链；若 01 按 §4.3 同批变更规则调整字段，同步适配层并同批更新本文；R0 复核 |
| 面板/题目/工具真实服务与内容数据未定（Web UI 归属、桥词表、schema） | #19、#13、#7/#12、`06-electrical-business.md` J5 | 阶段 5 只交付契约与替身验证；真实接入随 Demo 立项另立 issue（U1–U3）；缺服务降级跳过并告警且退订 |
| `com.unity.test-framework` 已声明但无测试程序集；新增两个子目录测试 asmdef 需确认；PTC 下无法运行 | F-4、`Assets/Scripts/AGENTS.md` 第 1/3 条、`01-foundation.md` §3.6、#19 风险段 | `Framework.Tests.Steps.EditMode.asmdef` / `Framework.Tests.Steps.PlayMode.asmdef` 随阶段 5 首个 PR 说明并由负责人确认；字段按 §3.2 模板与 07/08 一致；无法执行时标“未验证”并登记补验安排 |
| Legacy `Animation` 真实末帧/播放行为只能在 Unity PlayMode 宿主验证 | F-1、§3.4、§5.3 P-02 | 动画操作经 `IStepAnimationDriver`；EditMode 用替身；PlayMode P-02 用真实 `Animation`/`AnimationClip` 验证首帧/末帧/播放中/隐藏；Unity 不可用时标“未验证”，不写成通过 |
| 事件总线静态订阅残留导致重启后重复推进 | VRF `OnDestroy` 退订要求、1130 经验 | 入站事件（若接入）只在 `OnDestroy` 成对退订；出站经 `IStepEventSink`；测试断言链结束/跳转后无残留订阅 |
| 误把实现默认当已拍板（如连续请求后者覆盖、结果码取值、命名） | [docs/AGENTS.md](../AGENTS.md) 第 1 条、[design/AGENTS.md](AGENTS.md) 第 2 条 | 本文 §2.3 集中标注实现默认；实现与测试同批定稿；如需负责人裁决另立 decision issue |

### 6.2 未决项（不自行裁决，均指向 issue 流程）

| 编号 | 未决内容 | 现状/指向 |
| --- | --- | --- |
| U1 | 阶段 5 Demo 的主题、场景、展示内容与专项验收用例 | #19 明示“Demo 展示的主题与内容届时再定”；进入阶段 5 时另立 `type/task`（内容范围）或 `type/decision` issue，当前无编号，不预写内容 |
| U2 | 真实 Web UI 说明面板、题目面板、工具面板由谁提供（阶段 3 界面、阶段 4 Web 壳或阶段 5 Demo），以及对应桥消息词表 | #19、#7/#12 未定；阶段 5 只定义 `IStepUiPanelService` 等契约与降级；进入阶段时与阶段 4/6 协商另立 `type/decision`/`type/task` issue |
| U3 | 内容数据（面板内容、题目、工具表）的 schema、文件名与所在目录 | #13 授权技术侧后续拟定并加载校验；本文 §2.3 J-10 明确阶段 5 不定义；随后续数据 issue 落定，与本文 J-10 同步 |
| U4 | 步骤编辑器 / Inspector 工具（VRF `StepHandlerEditor` 之类）是否需要及归属 | #19 阶段 5 交付与验收未列；不在首批，需要时另立 issue |
| U5 | 入站推进/跳转请求的渠道（事件总线入站事件、CLI、热键）与消息词表 | #19 阶段 5 未列；本文只保留公开 API；如需入站事件，按阶段 1 事件机制接入且只调用同一批公开 API，另立 issue |
| U6 | `LineConnect` / `MeasurePair` / `GearAdjust` 是否及以何语义回归 | #14/#19 明确不在首批；阶段 6 方案 SG4/U5 已登记另立 `type/decision` issue；本文不预留枚举值与分支，仅约定新增条件由所属阶段在 `ConditionType` 尾部追加并走宿主扩展绑定流程（§3.6） |
| U7 | `NextStep` 在 `Prepare` 期间的生效时序、连续请求后者覆盖、结果码枚举取值 | #19 未逐字规定，本文按 VRF + 1130 口径列为实现默认（J-06/J-07）并用测试锁定；如负责人另有要求另立 `type/decision` issue 调整 |
| U8 | 阶段 5 的 WebGL 运行期端到端验收（真实 UI、资产、桥、CLI 开关）归属与时机 | 依赖 U1–U3 与阶段 4 交付；随 Demo 立项另立 task issue 补验收 |

以上未决项一律按根 [AGENTS.md](../../AGENTS.md) §3 第 11 条用 GitHub issue（模板 + `type/*` + `area/*` + milestone）跟踪，不在 `docs/` 另立台账。

### 6.3 边界声明

本方案不构成新的技术决策：凡 #8/#14/#19 未拍板之处均标为“实现默认/实现拟定”或“未决”；若 R0 审查或负责人对实现默认有异议，修订本文与实现同批交付。

## 7 流程与双仓库要求

### 7.1 本文交付

- 本次任务只新增 `docs/design/05-step-demo.md` 一份文件；不修改 `AGENTS.md`、`docs/AGENTS.md`、`docs/design/AGENTS.md`、[总体方案](00-overall-plan.md)、[审查阶段方案](99-review-stage-plan.md) 及他人阶段方案；不执行 git commit/push；不创建 issue。
- `docs/design/AGENTS.md` 的“当前状态”表需补入 `05-step-demo.md` 行，由负责人/总体方案 owner 在该目录索引维护时处理；本文作者不越权修改。
- 本文已通过 `node .github/scripts/check.mjs` 的本地检查（见交付报告）；因属未跟踪新文件，门禁中的链接与格式检查在纳入版本控制后仍以实际运行结果为准。

### 7.2 阶段 5 实施时的 GitHub 流程（先）

1. 在 GitHub 用 `.github/ISSUE_TEMPLATE/` 建阶段 5 实施 issue（`type/task`、`area/unity`、milestone；正文引用本方案与 #19）；Demo 内容/真实面板/未决项按 §6.2 另立 issue。
2. 分支 `<type>/<slug>`（如 `feat/stage5-step-demo`）；只按显式路径 `git add -- <路径...>`，禁止 `git add .`/`-A`/`git commit -a`。
3. 提交前运行 `node .github/scripts/check.mjs`；Conventional Commits 标题；PR 使用模板、正文写 `Closes #<issue>`、说明验证证据（编译/Console、EditMode 与 PlayMode 测试结果、未验证项）与契约影响；`static-gate` 通过后合并（rebase merge），本地回 `main` 并 `git pull --ff-only`。禁止直推 `main`、`--admin`、force push 或跳过门禁。
4. 涉及 Unity 资产：新增/移动/删除 C# 文件或目录后经唯一活动编辑器/MCP 刷新导入并由 Unity 生成/维护 `.meta`，不手写或伪造 `.meta`、GUID；同一时刻只允许一个 agent 独占 Unity MCP；不杀活动编辑器、不在活动编辑器未关闭时另起批处理实例。
5. 过程记录（待办、待拍板、进度、验证补验安排）只进 GitHub issue，不新建 `TODO.md`/`DECISION.md`/`ROADMAP.md` 等台账。

### 7.3 PlasticSCM 同步（后）

- GitHub PR 合并并同步 `main` 后，在同一工作副本按 [.agents/skills/dual-repo.md](../../.agents/skills/dual-repo.md) 执行：`cm status --all --xml=<文件> --encoding=utf-8` 或 `--header` 读取状态；修改已纳管文件前按需 `cm co <显式路径>`，新文件 `cm add <显式路径>`；禁止 `cm add .`、`cm co .`、`cm undo`、强制合并或历史改写。
- `cm checkin --commentsfile=<UTF-8 说明文件> <显式路径...>`，说明包含本次 PR/commit 线索；提交后回读新 changeset（`cm log` / `cm log cs:<N> --xml=...`），核对路径、`.meta` 配对与最终状态，并在 GitHub PR 下补评论记录 `cs:N`。
- 不得在 Plastic 绕过评审：GitHub 的 PR 与 diff 是评审记录，Plastic 只是最终同步的备份通道；只有明确说明的临时例外才可单独变更一端并补记。

### 7.4 文档与证据纪律

- 文档与 PR 末尾保留官方 dsh 徽章且不改色、文案、项目链接（根 [AGENTS.md](../../AGENTS.md) §3 第 12 条）。
- 未实机验证的编译、测试、运行期与可视化项一律标“未验证”并写明补验条件；不把建议写成已拍板结论，不把实现默认写成负责人裁决。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
