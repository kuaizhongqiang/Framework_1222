# 审查阶段方案

- 读者：项目负责人、方案审查 agent、各阶段实施 agent 与 PR 评审者
- 类型：实施方案（审查阶段）；定义方案审查与阶段退出审查的判据、流程、分级与产出，不新增技术决策
- 权威范围：审查基准为 [GitHub #19 首轮实施方案（简版）](https://github.com/kuaizhongqiang/Framework_1222/issues/19) 正文及 2026-12-22 Owner 评论、已关闭决策 issue #4–#10、#12–#18（#11 为已合并 PR）、[总体方案](00-overall-plan.md)、[原始需求](../raw/requirement.md) 与根 [AGENTS.md](../../AGENTS.md)。本文件只规定“如何审”，不裁决 #19 尚未拍板的内容；R0/R1–R8 关口是依据 #19 交付验收与根手册流程形成的审查规程，对应 #19 的交付与验收，不构成新的技术决策。
- 状态：2026-12-22，v1.0；依据 #19 与 [docs/AGENTS.md](../AGENTS.md)、[design/AGENTS.md](AGENTS.md)、[.github/scripts/check.mjs](../../.github/scripts/check.mjs)、[.github/scripts/check-pr.mjs](../../.github/scripts/check-pr.mjs) 的现行门禁。
- 依赖：#19 与 #4–#10、#12–#18 决策；[总体方案](00-overall-plan.md) 及阶段 1–8 详细方案；根 [AGENTS.md](../../AGENTS.md) 与 [docs/AGENTS.md](../AGENTS.md) 的门禁与格式规则。
- 适用平台：Windows / WebGL（阶段 1–8 全部交付物）；静态门禁与 PR 审查覆盖全部文档与代码。
- 不适用范围：不代替负责人拍板、不直接改写被审文档、不绕开 GitHub PR 与 `static-gate`、不把审查意见写成已定设计。

## 1. 定位与目标

审查分两层，构成实施顺序的配套关口：

1. **R0 方案审查阶段**：在“总体方案 + 阶段 1–8 详细方案”全部产出之后、进入阶段 1 实施之前执行一次集中审查。目标是确认方案集与 #19/#4–#18 的决策一致、阶段边界与接口契约不冲突、每项交付都有可验证的验收口径、未拍板项均如实标注并指向 issue。
2. **R1–R8 阶段退出审查**：每个实施阶段结束、进入下一阶段之前执行。目标是确认该阶段交付物、验证证据、门禁与双仓库同步满足 #19 验收标准，防止缺口沿依赖链向后传递。

审查的三条原则：

- **以可复查事实为准**：决策以 #19 与 #4–#18 结论为准；工程事实以当前代码、配置、命令输出、PR diff 为准；调研报告只是线索，不是设计决定（根手册 §3 第 2 条）。
- **审查与实现分离**：审查方只输出审查结论与问题清单，不代修被审文档或代码；问题由对应 owner 修订，复审形成新记录，不覆盖历史结论。
- **未验证不写成通过**：PTC 模式下 Unity 编译、`.meta` 导入与可视化验证可能不可用；此类项目必须显式标注“未验证”及补验安排，不得据此判定通过（#19 风险段、根手册 §5）。

## 2. 审查对象与输入清单

| 场景 | 必审对象 | 必需输入 |
| --- | --- | --- |
| R0 方案审查 | [总体方案](00-overall-plan.md)、阶段 1–8 详细方案（按 `docs/design/` 中 `01`–`08` 实际文件名核对）、本审查方案 | #19 正文与 Owner 评论、#4–#18 结论、[原始需求](../raw/requirement.md)、[初步调研报告](../research/01-initial-research.md)、[参考项目复用调研](../research/02-reference-reuse.md)、当前工程事实（`ProjectSettings/ProjectVersion.txt`、`Packages/manifest.json`、`Assets/Scripts/Framework.Runtime.asmdef`） |
| R1–R8 阶段退出审查 | 对应阶段的代码/配置/资产/文档与 PR diff | 对应阶段详细方案与关联 issue、#19 交付与验收标准、`node .github/scripts/check.mjs` 输出、PR `static-gate` 结果、验证证据（Console/测试/运行截图/算例输出）、GitHub 合并提交与 PlasticSCM `cs:N` 回读记录 |

输入不全时审查结论只能为“不通过（输入缺失）”，不得凭印象放行。

## 3. 审查维度与检查清单

检查结果按“通过 / 不通过 / 不适用 / 未验证”逐项记录，并附证据定位（文档章节、文件路径:行、issue 编号或命令输出）。

### 3.1 A 类：决策一致性与覆盖关系

| 编号 | 检查项 | 判据与证据 | 依据 |
| --- | --- | --- | --- |
| R-C01 | 执行顺序 | 阶段 1 底座 → 2 UI Mockup → 3 非电业务 → 4 Web 基线 → 5 步骤 Demo → 6 电业务 → 7 电路解算 Demo → 8 Lit 套件，未被重排；Lit 套件未提前开工 | #19 Owner 评论 |
| R-C02 | 平台与交付 | 不做 VR；Windows 与 WebGL 共用 WebGL 内容；Vite Web 远程部署 + Electron Windows EXE 共用同一前端，无第二套前端代码 | #4/#18/#19 |
| R-C03 | 数据源 | 权威源唯一为 `Assets/StreamingAssets/Data/`；UTF-8 JSON、英文小写文件名、顶层 `schemaVersion` 加载时校验；发布映射为站点 URL；运行期只读，用户数据写 `PlayerPrefs` / `IndexedDB` | #6/#13/#19 |
| R-C04 | CLI 开关与进程边界 | Rehab Node HTTP CLI + Unity 轮询路线；默认不启动；单开关 `WebConfig.cliEnabled = false` 与位置 `Assets/StreamingAssets/Data/framework-config.json` 均须标注为拟定；纯浏览器不拉起本地进程；Electron 宿主负责生命周期 | #7/#12/#19 |
| R-C05 | 包与许可 | 包版本由实现侧按编译通过选定，未在安装前写死版本；参考项目复制前核对来源与许可；仅 1130 有 MIT LICENSE 的事实未被误写成全部可自由复制；Rehab 皮肤资产按 #19 授权的原样带入范围为例外，不扩带其他资产 | #5/#17/#19、`../research/02-reference-reuse.md` §2/§4 |
| R-C06 | 步骤底本与条件 | VRF `StepManager` 底本；首批条件恰为 Click / Drag / Tool / UI / Question / Start / Finish / Default；`LineConnect`/`MeasurePair`/`GearAdjust` 未列入首批 | #8/#14/#19 |
| R-C07 | 步骤跳转语义 | 五步语义完整：停止当前推进 → 全部条件 Reset + Prepare 归位 → 严格前缀按顺序 FastForward（不跑 Waiting、不发完成事件）→ 从目标步起正常 Prepare/Waiting/Complete 并继续推进；`NextStep`/`Skip`/`CompleteCurrentStep` 仅 `ForceComplete` 当前条件；`PrevStep` 等统一 `JumpToStep` | #14/#19 |
| R-C08 | 步骤防坑原则 | 越界拒绝而非静默 clamp；被前缀跳过的步骤不发完成事件；目标步为当前步时从头重跑；Waiting 阻塞点可打断；跳转后动画/显隐与正向前缀终态一致 | #14/#19、1130 `steps.md` |
| R-C09 | 电路首期范围 | 1130 `CircuitCore` 起点；首期三相稳态相量解 + 开关/接触器/继电器/时间继电器逻辑 + 基础 RLC/电机 + 节点读数与读数呈现；瞬态/示波器/万用表等列为后续；先在 1222 编译通过并建最小测试与算例 | #9/#15/#19 |
| R-C10 | Lit 材质口径 | URP 管线 + HDRP 贴图标准；BaseMap/MaskMap/NormalMap/EmissiveMap、Alpha 取 BaseMap.a、金属度/光滑度/AO 各 min/max remap、法线强度可调、自发光颜色×贴图×强度、基础色颜色混合与饱和度/明度调整（RGB→HSV→RGB）；五个变体定义与 #19 一致（含 `CubeMapMetallicLit` 的 Cubemap 采样 × 强度 × 颜色 multiplier） | #10/#16/#19 |
| R-C11 | Lit 实施顺序与皮肤迁移 | 共享基础 HLSL → 五个 Shader → Editor `ShaderGUI` 脚本 → Rehab 皮肤资产按 #17 A 原样带入（只带最小依赖、不先改名/重构、不扩带 `OldPatient` 等资产）并明确后续重构到共享 HLSL/Editor；保持 SRP Batcher 兼容 | #10/#17/#19 |
| R-C12 | 冲突覆盖关系 | 明确记录 #19 覆盖 #17 的“Lit 立即开工”（#10 仅定 Lit 内部实现顺序）；#18/#19 对 #4/#12 “WebGL-only”表述的细化；#13/#19 对 #6 数据路径的细化；#19 对 #14/#16 未答项的补全；无保留旧结论造成矛盾 | #4–#19 |

### 3.2 B 类：范围边界与“不做”清单

| 编号 | 检查项 | 判据与证据 | 依据 |
| --- | --- | --- | --- |
| R-C13 | Demo 内容不预设 | Demo 主题、场景、元件范围与业务模块拆分不在本轮方案中编造，明确留待对应阶段立项 | #19 |
| R-C14 | 底座纯净性 | 阶段 1 只落八项底座服务契约/核心实现与最小验证，不混入后续业务或未经设计的全局管理器 | #19、`Assets/Scripts/AGENTS.md` |
| R-C15 | UI Mockup 边界 | 静态样张，样式参考 `HumanAnatomyVirtualTraining_2026_v2_Js`、布局参考 `RehabilitationProject_TK_2027`；不绑定真实业务逻辑；明确标注 v2_Js 无既有调研、须先提炼，不套用 v1 评价 | #19；`../research/01-initial-research.md`、`../research/02-reference-reuse.md` 仅覆盖 v1 |
| R-C16 | 业务阶段边界 | 阶段 3 不含步骤 Demo 与电业务；阶段 4 无第二套 Web 前端；阶段 6 不含解算核心；`assistant/` 首版不实现 | #12/#19 |
| R-C17 | 数据与前端唯一性 | 无第二份权威数据真源、无第二套前端代码、无并行维护的重复契约定义 | #13/#18/#19、[docs/AGENTS.md](../AGENTS.md) 第 2 条 |

### 3.3 C 类：契约与接口一致性

| 编号 | 检查项 | 判据与证据 | 依据 |
| --- | --- | --- | --- |
| R-C18 | 数据契约 | 文件命名、编码、`schemaVersion` 位置与加载校验、只读边界、发布 URL 映射在各阶段方案中一致；字段/契约改动与实现同批交付 | #13/#19、[design/AGENTS.md](AGENTS.md) 第 3 条 |
| R-C19 | 桥与 CLI 契约 | `BridgeEmit.jslib` 导出函数名/window 键与 C# 协议同批改；CLI 协议、端口、鉴权未拍板项不写成既定值；纯浏览器不拉进程的边界清晰 | #7/#12、`../research/02-reference-reuse.md` §3、§4“CLI / 桥”行 |
| R-C20 | 步骤契约 | Prepare/Waiting/Complete 三阶段、`ForceComplete`、条件扩展与新服务接口保留；VRF `GlobalUIMgr`/业务字段耦合已剥离或给出明确隔离边界 | #19 |
| R-C21 | 材质契约 | 四张贴图通道、Alpha 来源、min/max remap、法线强度、自发光与颜色混合/HSV 调色参数名在各 Shader 与共享 HLSL 中一致；ClearCoat 遮罩通道、Cubemap mip 策略等未定项明确标注为“由实现首次设计给出默认并补测试”，不得写成已拍板默认 | #16/#19 |
| R-C22 | 资产与路径 | 文本 UTF-8 无 BOM、LF，路径用 `/`；文件与目录命名遵守平台约束；未用 `Build`/`build`/`Builds`/`builds` 命名项目目录（根手册 §3 第 9 条） | 根手册 §3 第 7、9 条 |

### 3.4 D 类：可实施性与验证证据

| 编号 | 检查项 | 判据与证据 | 依据 |
| --- | --- | --- | --- |
| R-C23 | 验收可判定 | 每阶段有明确的交付清单、可复现的验收动作与通过条件；不以“完成开发”代替验收 | #19 交付物与验收标准 |
| R-C24 | 门禁通过 | `node .github/scripts/check.mjs` 通过；PR 上 `static-gate` 为绿色；PR 正文含 `Closes #<issue>` 并说明验证证据；关联 issue 具备模板、`type/*`、`area/*` 与 milestone | [check-pr.mjs](../../.github/scripts/check-pr.mjs)（closing keyword、`type/*`、milestone）；根手册 §4/§5（模板、`area/*`、验证证据） |
| R-C25 | Unity 实证 | 涉及 Unity/C# 时已由编辑器刷新编译并通过 MCP 读取 Console 无新增编译错误；`.meta` 由 Unity 生成且无孤立/重复 GUID；未跑过的测试不写成通过 | 根手册 §3 第 4 条、§5 |
| R-C26 | 运行期实证 | 按阶段核对 WebGL 加载、Electron EXE、CLI 开关链路、步骤跳转六类单元测试、电路最小算例、Shader 预览场景等证据；无法执行时标注“未验证”及补验条件 | #19 各阶段验收与风险段 |
| R-C27 | 双仓库同步 | GitHub PR 合并且本地 `main` 已同步；PlasticSCM `/main` checkin 同一批基线并回读 `cs:N`；PR 下有 `cs:N` 记录 | 根手册 §4.2、[dual-repo.md](../../.agents/skills/dual-repo.md) |

### 3.5 E 类：红线、风险与文档质量

| 编号 | 检查项 | 判据与证据 | 依据 |
| --- | --- | --- | --- |
| R-C28 | 红线合规 | 未手改生成物或 `.meta`、未伪造 GUID；同一工程仅一个编辑器实例、MCP 单一独占；未绕过门禁或分支保护（无 `--admin`、force push、直推 `main`）；无密钥或凭证入库 | 根手册 §3 第 3、4、5、8、10 条 |
| R-C29 | 过程与徽章 | TODO/DECISION/ROADMAP/进度/待拍板只进 GitHub issue，仓库无过程台账文件；由 dsh 产出的文档与 PR 正文末尾保留官方徽章 | 根手册 §3 第 11、12 条、[check.mjs](../../.github/scripts/check.mjs) |
| R-C30 | 风险与未决披露 | 已披露 PTC/MCP 不可用、包与许可（含 #19 对 Rehab 皮肤资产的授权例外）、参考项目文档代码不一致、步骤跳转、电路精度、Shader 细节、v2_Js 未调研、已点名参考实现隐患等风险，且不因 MCP/包问题跳过验证；未拍板项标注“未决”并指向对应 issue，尚未建 issue 的须明确标为“待立 issue”并写明立项时机与归属，不把建议写成结论 | #19 风险段、`../research/02-reference-reuse.md` §4、[docs/AGENTS.md](../AGENTS.md) 第 1、3 条 |
| R-C31 | 文档结构与链接 | 头部写明读者/类型/权威范围/状态/日期/依赖；一关注点一文档、不复制大段原始需求；相对链接有效、无 emoji；不新建 `TODO.md`/`DECISION.md`/`ROADMAP.md` 等被门禁禁止的文件名 | [docs/AGENTS.md](../AGENTS.md) 第 3、5、7 条、[design/AGENTS.md](AGENTS.md) |
| R-C32 | Unity 侧异步实现 | Unity 内部调用的 C# 异步接口与实现均使用协程（`IEnumerator` + `StartCoroutine`/可泵送调度），不使用 `Task`/`async-await`；纯 .NET 核心（如 `CircuitCore`）、Editor-only、Node CLI 与 Web/Electron JS 按各自运行时约定 | [总体方案](00-overall-plan.md) §3.7；负责人 2026-12-22 补充口径 |
| R-C33 | Unity 场景结构与服务生命周期 | 底座须有 `0_Setup` / `1_MainContent` 场景分层；`0_Setup` 中空物体预制体挂全部服务组件，服务数据自持且便于调用，接口表达保留；`Awake`/`Start`/`Update`/`OnDestroy` 初始化顺序与逆序关闭、常驻与场景切换边界明确；场景/预制体/`.meta` 由 Unity 生成 | [总体方案](00-overall-plan.md) §5 阶段 1、[阶段 1 底座详细方案](01-foundation.md) §3.0；负责人 2026-12-22 口述补充 |

## 4. 审查流程

### 4.1 R0 方案审查阶段（实施前）

1. **输入冻结**：确认 [总体方案](00-overall-plan.md)、阶段 1–8 详细方案、本审查方案均已落盘且能通过 `node .github/scripts/check.mjs`；列出实际文件名与对应 issue。
2. **逐文档通读**：按阶段顺序阅读，记录每份文档的已拍板口径、实现默认、未决项与证据引用。
3. **矩阵交叉核对**：以 §3 的 A–E 类清单逐项对照 #19/#4–#18，填写“决策 × 阶段方案”一致性核对结果；重点核对 R-C01、R-C07、R-C12、R-C18、R-C21、R-C30。
4. **冲突与缺口登记**：对每一项不符合项给出编号、严重度、文档定位（文件:章节）、依据 issue 与修复建议；有实质歧义时登记 `type/decision` issue，交负责人拍板，审查方不自行裁决。
5. **结论与复核**：输出审查结论（通过 / 有条件通过 / 不通过）；owner 修订后复审，复审记录追加为新结论，不覆盖历史审查记录。
6. **放行**：R0 通过后，按 #19 顺序立项并进入阶段 1；未通过不得进入实施。

### 4.2 R1–R8 阶段退出审查（逐阶段）

1. **交付清单核对**：对照该阶段详细方案与 #19 交付物逐项确认存在性。
2. **门禁与 PR 核对**：本地 `node .github/scripts/check.mjs` 输出、PR `static-gate` 状态、关联 issue 与 `Closes #<issue>`、Conventional Commits 前缀与显式路径提交。
3. **验证证据核对**：按 §3.4 逐项核对实证输出；无法执行的项记为“未验证”并确认已有补验 issue/条件。
4. **双仓库核对**：GitHub 合并状态、`main` 已同步、PlasticSCM `cs:N` 回读与 PR 评论记录。
5. **结论与放行**：通过后允许进入下一阶段；不通过则返回该阶段 owner 修订后重审，不得把缺口带入下游阶段。

### 4.3 角色与独立性

- 审查由非该阶段实现者的 agent 或负责人执行；同一份文档的作者不自审并单方宣布通过。
- 审查只依据可复查证据；对“事实冲突”以当前代码、配置与可复现输出为准，并记录冲突来源（根手册 §3 第 2 条）。
- Unity MCP 在同一时刻只允许一个 agent 独占（含只读调用；根手册 §3 第 5 条），审查中的 MCP 读取须与实现侧错峰。

## 5. 问题分级与处置

| 级别 | 定义 | 处置 |
| --- | --- | --- |
| **S1 阻断** | 违反已拍板口径或根手册红线；阶段顺序/关键契约冲突；缺失关键验收标准；门禁或双仓库未通过；把未验证结果写成通过 | 必须修复并重审；不得合并 PR，不得进入下一阶段 |
| **S2 重要** | 验收证据不完整、未决项未标注或未指向 issue、风险未披露、交叉引用失效、实现默认被表述为已拍板 | 由 owner 限期修复并复核；确因客观条件无法当轮验证的，须在对应 issue 登记补验安排并经负责人认可 |
| **S3 建议** | 表述、排版、结构可读性优化，不影响口径与验收 | 记入对应 issue 或 PR 评论，不阻断 |

处置纪律：

- 审查方只写审查结论与问题清单，不直接修改被审方案或代码（与根手册 §3 第 1 条一致）。
- 修复涉及字段、契约、消息名或 schema 时，设计与实现须同批更新（[design/AGENTS.md](AGENTS.md) 第 3 条）。
- 禁止以 `--admin`、force push、直推 `main` 或跳过门禁的方式消解 S1/S2（根手册 §3 第 10 条）。

## 6. 审查产出与通过标准

**产出**（均以 PR/issue 评论或审查记录形式留痕，不新建过程台账文件）：

1. 审查结论：通过 / 有条件通过 / 不通过，附审查日期、范围与输入版本（commit / issue 状态）。
2. 问题清单：按 S1/S2/S3 分组，每条含 R-C 编号、文件:章节定位、依据与修复要求。
3. A–E 类检查清单核对结果与“决策 × 阶段方案”一致性矩阵结论。
4. R1–R8 附验证证据核对表（门禁输出、Unity Console、测试/算例结果、截图或运行日志）与 PlasticSCM `cs:N` 回读记录。

**通过标准**：

- S1 = 0；S2 = 0（或剩余 S2 已登记 owner、期限与补验条件并经负责人认可）。
- `node .github/scripts/check.mjs` 与 PR `static-gate` 均为绿色；关联 issue 及 milestone 合规。
- §3.1–§3.5 所有适用项核对完毕，已拍板口径与 #19/#4–#18 无冲突。
- 未实机验证项均明确标注“未验证”，未写成通过。
- GitHub 与 PlasticSCM `/main` 为同一最终基线，且 PR 下有 `cs:N` 记录（不适用时说明理由）。

**不通过处置**：按 S1/S2 退回对应阶段 owner 修订，重新提交审查；R0 不通过不得启动阶段 1，R(n) 不通过不得进入阶段 n+1。

## 7. 审查阶段与实施阶段映射

| 审查关口 | 触发条件 | 主要审查对象 | 放行目标 |
| --- | --- | --- | --- |
| R0 | 总体方案 + 阶段 1–8 方案齐备 | 全套方案文档与 #19/#4–#18 决策矩阵（§3 全项） | 进入阶段 1 底座 |
| R1 | 阶段 1 交付与 PR 就绪 | 八项底座服务契约/核心实现与最小验证 | 进入阶段 2 UI Mockup |
| R2 | 阶段 2 交付与 PR 就绪 | 静态样张、样式/布局提炼说明与状态覆盖 | 进入阶段 3 非电业务 |
| R3 | 阶段 3 交付与 PR 就绪 | 界面/展示/漫游/机械装配等当期立项范围 | 进入阶段 4 Web 基线 |
| R4 | 阶段 4 交付与 PR 就绪 | Vite Web、Electron EXE、WebGL 加载、同源数据与 CLI 开关闭环 | 进入阶段 5 步骤 Demo |
| R5 | 阶段 5 交付与 PR 就绪 | VRF 底本、8 条件、跳转专题与六类单元测试 | 进入阶段 6 电业务 |
| R6 | 阶段 6 交付与 PR 就绪 | 接线/元件/端子/导线交互、UI 与数据（不含解算） | 进入阶段 7 电路解算 Demo |
| R7 | 阶段 7 交付与 PR 就绪 | `CircuitCore` 1222 编译、最小测试与算例 | 进入阶段 8 Lit 套件 |
| R8 | 阶段 8 交付与 PR 就绪 | 共享 HLSL、五个 Shader、Editor 脚本、皮肤迁移与预览验证 | 完成 #19 首轮实施 |

## 8. 边界与未决

- 本审查方案不构成新的技术决策；#19 尚未拍板的包版本、CLI 协议/鉴权、数据 schema、`schemaVersion` 数值、电路精度、Shader 细节、Electron 打包方式、Demo 题材与业务拆分，均由对应 owner 在对应阶段通过 `type/decision` 或 `type/task` issue 拍板后再纳入审查基准。
- R0 仅评估已产出的方案文档；阶段 1–8 详细方案尚未齐备时不得宣称 R0 通过。
- 审查结论与阶段进度统一留痕于 GitHub issue / PR；仓库内不维护审查台账文件（根手册 §3 第 11 条）。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
