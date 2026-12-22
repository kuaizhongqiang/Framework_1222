# 首轮实施总体方案

- 读者：项目负责人、各阶段实施 agent 与维护者
- 类型：实施方案（总体方案）；只编排已拍板口径与阶段依赖，不新增技术决策
- 权威范围：执行顺序与技术口径以 [GitHub #19 首轮实施方案（简版）](https://github.com/kuaizhongqiang/Framework_1222/issues/19) 正文及其 2026-12-22 Owner 评论为准；已关闭决策 issue #4–#10、#12–#18 为上游依据（#11 为已合并 PR，非决策 issue）。事实基线见 [初步调研报告](../research/01-initial-research.md) 与 [参考项目复用调研](../research/02-reference-reuse.md)；原始需求见 [requirement.md](../raw/requirement.md)；协作纪律见根 [AGENTS.md](../../AGENTS.md) 与 [docs/AGENTS.md](../AGENTS.md)。
- 状态：2026-12-22，v1.0；依据 #19 与 #4–#10、#12–#18 的最终结论。文中“已拍板”表示来自上述 issue 结论，“拟定/实现默认”表示 #19 给出、键名或路径尚未在 decision issue 中定稿而由实现侧采用的工作口径，“未决”表示需另开 `type/decision` issue 拍板或由实现首次设计给出默认并补测试，不作为既定事实。
- 依赖：#19 与其引用的 #4–#18 决策；[原始需求](../raw/requirement.md)、[初步调研报告](../research/01-initial-research.md)、[参考项目复用调研](../research/02-reference-reuse.md)；配套文档 [审查阶段方案](99-review-stage-plan.md) 与阶段 1–8 详细方案。
- 适用平台：Windows / WebGL（现阶段不做 VR）；界面与运行目标以 WebGL 为准；交付形态含 Vite Web 与 Electron Windows EXE。
- 不适用范围：VR 专属实现、`assistant/` 首版实现、电路瞬态与示波器、Demo 具体题材与业务内容（均留待对应阶段立项）。

## 1. 总体目标与起点

按 #19 的拍板顺序完成 Framework_1222 首轮实施：**先打底座，再 UI Mockup 与非电业务、Web 基线、步骤 Demo、电业务与电路解算 Demo，最后做 Lit 套件**。本方案固定顺序、依赖、全局口径与各阶段验收边界；每个阶段的具体实现细节、Demo 主题与模块拆分由对应阶段方案文档在进入该阶段时细化，本文件不预先编造。

当前工程基线（2026-12-22 实读，见 `../research/01-initial-research.md` §3）：团结引擎 `2022.3.62t16`（Tuanjie `1.10.4`），仅 URP `14.2.0-t1`，场景只有 `Assets/Scenes/SampleScene.scene`；`Assets/Scripts/` 只有 `Framework.Runtime.asmdef`（程序集名 `Framework.Runtime`）与 `AGENTS.md`，无任何 `.cs`、无测试程序集；`web/`、`cli/`、`assistant/` 均为占位 `AGENTS.md`；`Packages/manifest.json` 未声明 Cinemachine、Input System、Addressables、Highlight。因此首轮实施是从骨架起步，不是对既有框架的改造。

**明确不做**（边界来自 #4、#12、#19 与根手册红线）：不做 VR；`assistant/` 首版不实现；不建立第二份权威数据源或第二套 Web 前端；不把后续业务写进阶段 1 底座；UI Mockup 本轮不绑定真实业务逻辑；阶段 3 不含步骤 Demo 与电业务；阶段 6 不含解算核心；电路瞬态、示波器、万用表等后续；不预先编造 Demo 内容与业务模块拆分；不跳过 PR、`static-gate` 与双仓库同步。

## 2. 决策来源与覆盖关系

| 来源 | 已拍板结论（摘） | 在本方案中的落点 |
| --- | --- | --- |
| #4 | 现阶段不考虑 VR；Windows 与 WebGL 基本同一件事，按 WebGL 路线走 | §3.1、§1 不适用 |
| #5 | 第三方包版本由实现侧后续选定，以编译通过为准；现不安装、不定版 | §3.4 |
| #6 / #13 | 权威数据源 `Assets/StreamingAssets/Data/`；Web 与 Unity 共读同一发布源，映射为站点 URL；运行期只读，用户数据写 `PlayerPrefs` / `IndexedDB`；`schemaVersion` 由技术侧拟定并加载时校验 | §3.2 |
| #7 / #12 | 走 Rehab 路线（Node HTTP CLI + Unity 轮询客户端）；默认不启动，靠配置单开关；`assistant/` 首版不实现 | §3.3 |
| #8 / #14 | 以 VRF `StepManager` 为底本；首批条件为现有全部有实现的 8 个；跳转语义专题 | §5 阶段 5 |
| #9 / #15 | 以 1130 `CircuitCore` 为起点；首期三相稳态相量解 + 开关/接触器/继电器/时间继电器逻辑 + 基础 RLC/电机 + 节点读数与读数呈现 | §5 阶段 7 |
| #10 / #16 / #17 | URP 管线 + HDRP 贴图标准；五个 Lit 变体；共享 HLSL → Shader → Editor Inspector → 皮肤资产按 #17 A 原样带入并后续重构到共享 HLSL/Editor | §5 阶段 8 |
| #18 | Vite Web 远程部署 + Electron 壳打包 Windows EXE，两端共用同一份 Web / WebGL 内容 | §3.1、§5 阶段 4 |
| #19 | 8 阶段执行顺序（Owner 评论覆盖“Lit 立即开工”）、各阶段范围与交付验收、全局口径与风险 | 全文 |

**冲突与覆盖规则（事实，按时间线与 Owner 结论）**：

1. #19 的 2026-12-22 Owner 评论明确覆盖 #17 中“Lit 套件下一项立即开工”的顺序安排（#10 只定 Lit 内部“基础 HLSL → Shader → Editor”实现顺序，未定开工时机），Lit 套件改为第 8 阶段、排在最后。以 #19 为准。
2. #18 引入 Electron 桌面壳打包 Windows EXE，细化了 #4/#12 中“WebGL-only / 无桌面壳”的表述；当前交付口径为 Vite 远程 Web 与 Electron Windows EXE 共用 WebGL 内容（#18/#19）。
3. #6 字面写“Web 从 `Assets/StreamingAssets/` 取数据”，#13/#19 明确浏览器需由发布流程把同一份 `Assets/StreamingAssets/Data/` 映射为站点 URL，不建立第二份真源；这是细化而非否定。
4. #16 结论答了通用贴图输入、BaseMap.a、`CubeMapMetallicLit` 的 Cubemap + 强度/颜色 multiplier、颜色混合/饱和度/明度调整（RGB→HSV→RGB）、min/max remap、法线强度与自发光，未逐项定义 `TransLit`/`ClearCoatedLit`/`AlphaCutLit`；#19 阶段 8 给出三者定义（Alpha Blend、标准层 + 清漆遮罩/光滑与清漆高光、Opaque + Alpha Clip）。三者定义以 #19 为准。
5. #14 结论只写“仅有枚举值的条件不算”，未逐字回答 `ForceComplete` 与 `PrevStep` 语义，也未点名残留条件；#19 阶段 5 补全为 `NextStep`/`Skip`/`CompleteCurrentStep` 仅对当前条件 `ForceComplete`，`PrevStep` 等统一走 `JumpToStep`，`LineConnect`/`MeasurePair`/`GearAdjust` 不在首批。以 #19 为准。
6. #19 中的 `WebConfig.cliEnabled = false` 与其拟定位置 `Assets/StreamingAssets/Data/framework-config.json` 均标为“拟定”，#12/#13 未定键名与路径；本方案将其作为实现默认执行，实现首改时须在设计与数据同批确认，协议/端口/鉴权等未定部分另起 decision issue。

## 3. 全局技术口径（横切所有阶段）

### 3.1 平台与交付拓扑

- **唯一运行技术栈**：WebGL；界面与运行目标以 WebGL 为准，现阶段不做 VR（#4/#19）。
- **唯一前端**：`web/` 下 Vite + TypeScript 壳加载 Unity WebGL 构建，支持相对路径部署（参考 Rehab/Museum 的 loader 思路，见 `../research/02-reference-reuse.md` §3）。
- **桌面交付**：`desktop/` 下 Electron 壳加载同一前端并打包 Windows EXE，不写第二套前端代码（#18/#19）。Electron 壳加载远程 URL 还是本地打包前端、打包与部署细节未决（#18）。
- **浏览器与桌面职责边界**：纯浏览器不拉起本地进程；Electron 宿主在 CLI 开关为 true 时负责本地服务生命周期（#12/#19）。

### 3.2 数据与单一真源

- 权威数据根：`Assets/StreamingAssets/Data/`（#6/#13）；UTF-8 JSON、英文小写文件名、顶层 `schemaVersion`（#19），加载时校验版本号（#13）。
- Unity 与 Web 共读同一相对路径/发布源；发布时把该目录映射为站点 URL，不做第二份真源（#13/#19）。
- 运行期对 StreamingAssets 只读；用户数据、保存与缓存写 `PlayerPrefs` / `IndexedDB` 等可写位置（#13）。
- `schemaVersion` 具体数值、文件拆分与业务 JSON schema 由技术侧后续拟定（#13 授权），不得在阶段 1 前写成已定字段。数据与配置契约的细化见 [阶段 1 底座详细方案](01-foundation.md) §3.4.1（其中拟定值不构成新决策）。

### 3.3 CLI 与 JS-bridge

- 路线：Rehab 的 Node HTTP CLI 服务 + Unity 轮询客户端（#7/#12），参考入口见 `../research/02-reference-reuse.md` §3、§4“CLI / 桥”行。
- 启用条件：默认不启动；拟定以单个开关值 `WebConfig.cliEnabled = false`（拟定位置 `Assets/StreamingAssets/Data/framework-config.json`）为唯一启用条件，打包前后改值即可开关（#12/#19；键名与路径均待实现首改确认）。
- 进程边界：纯浏览器不拉起本地进程；Electron 宿主在开关为 true 时负责本地服务生命周期；`assistant/` 首版不实现（#12/#19）。
- 未决：CLI 协议、端口、鉴权、浏览器连接方式与 CORS、开关键名与路径的最终定稿（#7/#12/#19）。`BridgeEmit.jslib` 导出函数名与 window 键须与 C# 协议同批改（见 `../research/02-reference-reuse.md` §3）；阶段 1 侧契约见 [阶段 1 底座详细方案](01-foundation.md) §3.4.7、§3.4.8，宿主侧见 [阶段 4 Web 基线详细方案](04-web-baseline.md)。

### 3.4 包与第三方资产

- 包版本由实现侧按 #5 选定，以在 `2022.3.62t16` 上编译通过为准；当前不安装、不定版。涉及 `manifest.json` 与 `packages-lock.json` 时须同批提交，`packages-lock.json` 只由 Unity 更新（根手册 §3 第 3 条）。
- 许可事实：7 个参考项目中仅 `Framework_1130` 根目录有 MIT LICENSE，其余 6 个根目录未发现 LICENSE / ThirdPartyNotices；部分第三方插件许可未知（见 `../research/02-reference-reuse.md` §2、§4）。技术上可复用不等于已获授权，复制前须核对来源与许可。
- Rehab 皮肤资产（`Skin.shader`、`SkinSSSLUT.png`、`SkinSpecLUT.png`、4 个 `Std_Skin_*_Pbr.mat` 及所引用贴图，约 39 MB）按 #17 A 原样带入，保留原实现、不先改名或重构、只带最小依赖，不扩带 `OldPatient` 模型等其他资产；后续再重构到共享 HLSL/Editor（#17/#19）。其许可与来源按 #19 明确授权的原样带入范围执行，不因参考项目根目录未发现 LICENSE 而阻断该既定交付。

### 3.5 共享口径的单一维护处

步骤跳转与条件矩阵在阶段 5 方案定义；电路元件与首期物理范围在阶段 7 方案定义；Lit 贴图通道、Shader 变体与 Editor 契约在阶段 8 方案定义。其余阶段只引用结论，不复制定义或另立平行版本（按 [docs/AGENTS.md](../AGENTS.md) 第 2 条与 [design/AGENTS.md](AGENTS.md) 第 1 条）。

### 3.6 工程纪律与门禁

- 文本与编码：UTF-8 无 BOM、LF；Markdown 中文叙述，路径用 `/`，内部引用用相对链接，不使用 emoji（根手册 §3 第 7 条）。
- 生成物与 Unity 资产：不手改 `Library/`、`Temp/`、`Logs/`、`obj/`、`UserSettings/`、生成的 `.csproj`/`.sln`、`packages-lock.json`、构建产物、`.plastic/`、`.git/`；不手写或伪造 `.meta`，不擅自改 GUID；`Assets/` 增删改后经编辑器或 MCP 刷新导入并取回 `.meta`（根手册 §3 第 3、4 条）。
- 编辑器与 MCP：同一工程同时只保留一个编辑器实例，不得为刷新杀死活动编辑器；同一时刻只让一个 agent 独占 Unity MCP（含只读调用）；活动编辑器未关闭时不对同一工程启动第二个批处理实例（根手册 §3 第 5 条）。
- 分支与提交：禁止直接向 `main` 提交或推送；issue（模板 + `type/*` + `area/*` + milestone）→ 分支 `<type>/<slug>` → 显式路径 `git add -- <路径...>` → 提交前 `node .github/scripts/check.mjs` → 推送分支 → PR 正文写 `Closes #<issue>` → `static-gate` 通过 → merge → 本地回 `main` 拉取 → PlasticSCM `/main` checkin 同一基线并回读 `cs:N`，在 PR 下补评论记录（根手册 §4、[.agents/skills/dual-repo.md](../../.agents/skills/dual-repo.md)）。
- 过程记录只进 GitHub issue：TODO、待拍板、进度、决策过程不在 `docs/` 建台账（根手册 §3 第 11 条）。
- dsh 徽章：由 dsh 产出或提交的文档与 PR 正文末尾保留官方徽章及其指向 `https://github.com/deepseek-ai/deepseek-harness` 的链接（根手册 §3 第 12 条）。

### 3.7 Unity 侧异步实现口径（负责人 2026-12-22 补充）

- **Unity 内部调用的 C# 异步明确使用协程**（`IEnumerator` + `StartCoroutine` / 可泵送的协程调度），不使用 `Task` / `async-await` 作为 Unity 运行时内部异步实现；阶段性接口、回调与状态机均按协程口径设计。
- 该约束适用于阶段 1 八项底座服务的数据/资产/场景/音频/CLI/桥加载与轮询、阶段 5 步骤机与条件驱动、以及阶段 3/6/8 中由 Unity 运行时调用的 C# 异步逻辑。
- 不适用边界：纯 .NET / 非 Unity 宿主的 C#（如阶段 7 `CircuitCore` 纯 C# 解算核心、`noEngineReferences=true` 的测试程序集）、Editor-only 工具脚本、Node CLI 服务与 Web/Electron 前端 JS 异步，按各自运行时约定处理。
- 各阶段方案中的 C# 接口与实现须遵循本口径；审查判据见 [审查阶段方案](99-review-stage-plan.md) R-C32。

## 4. 阶段总览与依赖

**顺序为负责人 2026-12-22 拍板，严格按 1→8 串行推进**（#19 Owner 评论）；允许在阶段内并行只读调研，但不得提前实现后续阶段内容。

| 阶段 | 名称 | 前置 | 核心交付（#19 口径） | 主要底本/对照 | 验收要点（详见对应阶段方案） |
| --- | --- | --- | --- | --- | --- |
| 1 | 底座 | 无 | 八项底座服务的契约/核心实现与最小验证；先接口与小件，再服务实现 | A 级小件与 B 级管理器线索见 `../research/02-reference-reuse.md` §3、§4 | 底座接口/数据结构/最小验证可跑；不混入后续业务 |
| 2 | UI Mockup | 1 | 静态 HTML/CSS 样张与截图/说明 | 样式：`HumanAnatomyVirtualTraining_2026_v2_Js`；布局：`RehabilitationProject_TK_2027` | 明确抄取/改造的样式与布局来源，覆盖主要状态，不绑真实业务 |
| 3 | 除电相关的其余业务 | 2 | 界面、展示、漫游、机械装配等非电业务 | 展示参考 1130/Museum Three.js stage；具体模块拆分进阶段再定 | 按阶段立项验收；不含步骤 Demo 与电业务 |
| 4 | Web 基线 | 3 | `web/` Vite + TS 壳、`desktop/` Electron 壳、WebGL 加载、StreamingAssets 同源数据与 CLI 开关最小闭环 | Rehab/Museum loader、`desktop/server.mjs` | 浏览器加载 WebGL；Electron EXE 打开同一页面；默认不启动 CLI；改一个开关值后 CLI 链路跑通 |
| 5 | 步骤 Demo | 4 | VRF `StepManager` 底本、8 个有实现条件、跳转专题与单元测试 | VRF 4 份文档、1130 `Assets/Framework/Docs/design/steps.md` | 跳转/回退/跨进程/当前步重跑/连续请求/Finish 单元测试通过；Demo 内容届时定 |
| 6 | 电业务相关 | 5 | 电路接线、元件/端子/导线交互、相关 UI 与数据 | Low-voltage 接线交互/端子配对仅作对照 | 不含解算核心；具体内容与验收届时定 |
| 7 | 电路解算 Demo | 6 | 1130 `CircuitCore` 在 1222 编译通过、最小测试与算例 | 1130 `Assets/Experiment/CircuitMin2D/CircuitCore` | 首期三相稳态相量 + 逻辑 + 基础 RLC/电机 + 节点读数；Demo 场景届时定 |
| 8 | Lit 套件 | 7 | 共享基础 HLSL、五个 Shader、Editor Inspector 脚本、Rehab 皮肤资产 | #10/#16/#17/#19 口径；Rehab 皮肤资产按 #17 A | 静态检查 + Unity 可用后 Console 0 compile error、参数/开关无异常、至少一个预览场景 |

依赖要点：

- **阶段 1 是全局前置**：数据、CLI、JS-bridge 三条契约贯穿底座、Web 基线与各业务阶段；相机/输入/资产/音频/场景服务为阶段 3、5、6 提供运行基础。
- **阶段 2 是界面前置**：UI Mockup 的样式令牌与布局骨架供阶段 3 界面实现与阶段 4 Web 壳参照；先静态样张，不直接绑定真实业务。
- **阶段 5 与步骤复用关系**：#19 拍板步骤 Demo 排在第 5 位；按 `../research/01-initial-research.md` §6.1 第 7 条，步骤模块是后续业务的共同依赖，因此阶段 3 中若涉及步骤驱动的内容须显式排除或延后至阶段 5 之后，并在进入阶段 3 立项时以阶段 5 交付为前置另立依赖，不提前编造其模块拆分；阶段 6/7 以阶段 5 交付为前置。
- **阶段 8 排在最后**：覆盖 #17 的“Lit 立即开工”，材质口径在阶段 3 展示与阶段 6/7 Demo 中先按已拍板贴图约定预留接口，完整套件最后落地。

**进入/退出通用准则**：全套方案（总体方案 + 阶段 1–8 详细方案 + 审查阶段方案）齐备并通过 R0 方案审查后，按 #19 顺序进入阶段 1；进入某阶段前，前置阶段交付与验收已通过、该阶段需另定的 Demo/模块细节已立 issue；退出时，本阶段交付物与验收证据齐全、`node .github/scripts/check.mjs` 与 PR `static-gate` 通过、PR 正文说明验证证据、GitHub 与 PlasticSCM 同步完成、未决项登记为 issue。具体审查判据见 [审查阶段方案](99-review-stage-plan.md)。

## 5. 各阶段方案摘要

详细实现方案由各阶段方案文档承载；本节只给 #19 已拍板的最小骨架，防止与阶段方案重复维护。阶段方案依次为：[1 底座](01-foundation.md)、[2 UI Mockup](02-ui-mockup.md)、[3 非电业务](03-non-electrical-business.md)、[4 Web 基线](04-web-baseline.md)、[5 步骤 Demo](05-step-demo.md)、[6 电业务](06-electrical-business.md)、[7 电路解算 Demo](07-circuit-solver-demo.md)、[8 Lit 套件](08-lit-suite.md)。

### 阶段 1 底座

先落公共基础与原始需求的八项全局服务：数据、相机、输入、资产、音频、场景、CLI、JS-bridge；先接口/契约与小件（优先评估 EventBus、对象池、JSON/文本 IO 等），再服务实现。按负责人 2026-12-22 补充：先定场景结构 `0_Setup` / `1_MainContent`，在 `0_Setup` 中放一个空物体预制体挂全部服务组件，服务自身持有数据以便调用与跨场景保持；接口表达保留，但 Unity 组件挂载与生命周期是底座的主要形态（详见 [阶段 1 底座详细方案](01-foundation.md) §3.0）。数据沿用 §3.2 单一源与 `schemaVersion`；CLI 沿用 §3.3 默认关闭单开关；包版本按 §3.4 后续确定。验收：底座接口/数据结构/最小验证可跑，场景与服务挂载/生命周期可验证，不先把后续业务写进底座。

### 阶段 2 UI Mockup

在底座之后先做静态 HTML/CSS 样张（可按调研决定是否截图）。**视觉样式参考 `HumanAnatomyVirtualTraining_2026_v2_Js`（人体解剖）；布局参考 `RehabilitationProject_TK_2027`（康复）**。注意：现有两份调研文档记录的是 `HumanAnatomyVirtualTraining_2026_v1`，`v2_Js` 尚无文档化调研结论，进入本阶段须先对 `v2_Js` 做只读提炼，不得套用 v1 评价。先提炼两项目的样式令牌、典型页面骨架与布局规则，再产出覆盖载入/欢迎/登录/目录/漫游/任务/展示主要状态的静态 mockup；本轮不绑定真实业务逻辑。验收：样张明确标注抄取/改造了哪些样式与布局、包含主要状态，可供后续界面实现直接参照。

### 阶段 3 除电相关的其余业务

在底座与 UI Mockup 之后、Web 基线之前，做非电业务：界面、展示、漫游、机械装配等。展示按原始需求采用画中画、Three.js 渲染、GLB 白模与 HDRP 贴图标准（BaseMap/MaskMap/NormalMap/EmissiveMap）、预加载模型再加载贴图、可旋转并控制相机 FOV 实现缩放；漫游需考虑大场景包加载与展品/展板素材加载。具体模块拆分、Demo 与验收须在进入阶段时按实际依赖立项，不提前替业务做决定；不含步骤 Demo（阶段 5）与电业务（阶段 6/7）。

### 阶段 4 Web 基线

`web/` 为 Vite + TypeScript 壳加载 Unity WebGL 构建，支持相对路径部署；`desktop/` 为 Electron 壳加载同一前端并打包 Windows EXE，无第二套前端代码。开发/构建时把 `Assets/StreamingAssets/Data/` 映射为同一只读 URL；默认按拟定的 `WebConfig.cliEnabled = false` 不启动 CLI，开启时才按 Rehab Node CLI 协议启动/连接本地服务（仅 Electron 宿主可拉起进程）；页面侧显示状态。验收：浏览器可加载 WebGL；Electron EXE 可打开同一页面；默认不启动 CLI；改配置一个值后 CLI 链路跑通。

### 阶段 5 步骤 Demo

以 VRF `StepManager` 为底本。先核对 VRF `Assets/Scripts/Managers/Steps/StepManager.md`、`Assets/Scripts/Steps/StepHandler.md`、`Assets/Scripts/Steps/Conditions/ConditionBase.md`、`README.md`，以及 1130 `Assets/Framework/Docs/design/steps.md` 的坑位记录。首批条件为 VRF 现有全部有实现的 Click / Drag / Tool / UI / Question / Start / Finish / Default；`LineConnect`、`MeasurePair`、`GearAdjust` 仅有枚举残留，不在首批。

**跳转语义（已拍板，单列专题）**：停止当前推进 → 全部条件 Reset + Prepare 归位 → 严格前缀按顺序 FastForward 到终态（不跑 Waiting、不发完成事件）→ 从目标步起正常 Prepare/Waiting/Complete 并继续推进。`NextStep`/`Skip`/`CompleteCurrentStep` 只对当前条件 `ForceComplete`；`PrevStep` 等统一走 `JumpToStep`。防坑原则：越界拒绝而非静默 clamp；被前缀跳过的步骤不发完成事件；目标步为当前步时从头重跑；所有 Waiting 阻塞点走可打断原语；跳转后动画/显隐状态与正向执行完前缀一致。拆掉 VRF 的 `GlobalUIMgr`/业务字段耦合，保留 Prepare/Waiting/Complete、ForceComplete、条件扩展与新服务接口；每加条件补测试。验收：跳转/回退/跨进程/当前步重跑/连续请求/Finish 单元测试通过。Demo 主题与内容届时另定。

### 阶段 6 电业务相关

在步骤 Demo 之后做电相关业务：电路接线、元件/端子/导线交互、相关 UI 与数据；不含解算核心（阶段 7 单列）。可用 Low-voltage 的接线交互/端子配对作对照，但不把它当解算实现（已核实该项目无解算与自动寻路实现，见 `../research/02-reference-reuse.md` §1）。具体 Demo 内容、元件范围和验收届时再定。

### 阶段 7 电路解算 Demo

以 1130 `CircuitCore` 为起点（纯 C# 复数 MNA 实验原型，位于 `Assets/Experiment/CircuitMin2D/CircuitCore`，`noEngineReferences=true`，见 `../research/02-reference-reuse.md` §4“电路解算”行）。首期范围：三相稳态相量解 + 开关/接触器/继电器/时间继电器逻辑 + 基础 RLC / 电机 + 节点读数与读数呈现；瞬态波形、示波器等后续。先让 `CircuitCore` 在 1222 编译通过、建立最小测试与算例。Demo 具体场景、元件与数据到本阶段再定；精度指标、故障态与电机动态模型未定（#15）。

### 阶段 8 Lit 套件

1. 先写共享基础 HLSL：CBUFFER/顶点与片元公共结构、贴图采样、HDRP MaskMap 解码与各向 min/max remap、法线解包与强度、自发光、基础色颜色混合与饱和度/明度调整（RGB→HSV→RGB）、Alpha 处理；保持 SRP Batcher 兼容。
2. 再逐个写五个 Shader：`StandardLit`（不透明 PBR）、`ClearCoatedLit`（标准层上增加清漆遮罩/光滑与清漆高光）、`CubeMapMetallicLit`（Cubemap 采样 × 强度 × 颜色 multiplier）、`TransLit`（Alpha Blend，使用 BaseMap.a）、`AlphaCutLit`（Opaque + Alpha Clip）。均含 ForwardLit 及必要的阴影/深度 Pass，具体通道契约在实现中以 HLSL 常量和测试固定。
3. 然后写 Editor 脚本：共享 `ShaderGUI` 基类 + 各 Shader 专属装饰，按 BaseMap / MaskMap / Normal / Emissive / 变体专属项分组，带 min/max、开关与提示。
4. 最后从 Rehab 引入 `Assets/Shader/Rehab/Skin.shader`、`SkinSSSLUT.png`、`SkinSpecLUT.png`、4 个 `Std_Skin_*_Pbr.mat` 及所引用贴图（约 39 MB），保留原实现，不先改名或重构；只带最小依赖，后续再重构到共享 HLSL/Editor。其许可与来源按 #19 拍板授权原样带入，不扩带其他资产。
5. 验证：静态检查 HLSL/Shader 结构；Unity 可用后确认 Console 0 compile error、材质参数与开关无异常、至少一个预览场景检查贴图与颜色；未跑过的不写成通过。

## 6. 全局验收、风险与未决项

### 6.1 验收分层

1. **静态门禁**：每次改动运行 `node .github/scripts/check.mjs`，PR 上 `static-gate` 为绿色；PR 关联至少一个模板 issue（含 `type/*`、`area/*`、milestone），正文含 `Closes #<issue>` 并说明验证证据。
2. **Unity 编译与导入**：涉及 Unity/C# 时，编辑器刷新并编译后通过 MCP 读取 Console，无新增编译错误；`.meta` 由 Unity 生成并配对；未实际运行的测试不写成通过。
3. **运行期与可视化**：按各阶段验收项做最小验证（WebGL 加载、Electron EXE、CLI 开关链路、步骤跳转单元测试、电路算例、Shader 预览场景）；PTC 模式下无法执行时明确记录为“未验证”，待编辑器/MCP 可用时补做。
4. **双仓库一致**：GitHub PR 合并并同步 `main` 后，PlasticSCM `/main` checkin 同一批基线并回读 `cs:N`，在 PR 下补评论记录。

### 6.2 关键风险与应对

| 风险 | 依据 | 应对口径 |
| --- | --- | --- |
| PTC 模式下 Unity MCP 可能不可用，编译、`.meta` 导入与可视化验证无法即时完成 | #19 风险段 | 先写可静态检查的代码/设计；未跑项明确标注“未验证”，不写成通过，待编辑器/MCP 可用时补验；不因后续 MCP/包问题跳过验证 |
| 包版本、Highlight 具体产品与许可未定；7 个参考项目仅 1130 有 MIT LICENSE | #5、`../research/02-reference-reuse.md` §2/§4 | 版本以编译通过为准；复制参考代码或资产前核对来源与许可；未知许可不默认复制或再分发；Rehab 皮肤资产按 #19 明确授权的原样带入范围为例外，不扩带其他资产 |
| 参考项目文档与代码不一致，A 级件未在 1222 编译验证 | `../research/02-reference-reuse.md` §4 | 只作起点，采用前按目标版本实测；以当前代码与可复现输出为准 |
| 步骤跳转语义复杂，跨条件复位/快进易出错 | #14/#19、1130 `steps.md` | 跳转专题单列，按 §5 阶段 5 五步语义与防坑原则实现，单元测试覆盖六类场景 |
| 电路精度、故障态、电机动态与仪表范围未定 | #15 | 首期只做已拍板范围，先编译通过并建最小算例；扩展项另登记 decision issue |
| ClearCoat 遮罩通道、Cubemap 是否按粗糙度选 mip 等 Shader 细节未定 | #16/#19 风险段 | 由实现首次设计给出明确默认并补测试，不把猜测写成已拍板 |
| `HumanAnatomyVirtualTraining_2026_v2_Js` 无既有调研结论，与文档中的 v1 不同 | #19、`../research/01-initial-research.md` | 阶段 2 先只读提炼 v2_Js 的样式令牌与骨架，不套用 v1 评价 |
| 已点名的参考实现隐患：VRF AA handle 疑泄漏、`BundleBuilder.sweepStale` 删目标目录其它产物、Rehab 本地服务数组无上限、StreamingTextLoader 无缓存/并发策略 | `../research/02-reference-reuse.md` §3/§4 | 复用前逐项裁剪与加固，作为阶段实现与审查检查项 |

### 6.3 未决项（不在本方案裁决）

- 第三方包产品/版本/许可、AA 与传统 AB 是否同时做（#5/#19）。
- CLI 协议、端口、鉴权、浏览器连接方式与 CORS；`WebConfig.cliEnabled` 键名与路径定稿（#7/#12/#19）。
- `assistant/` 定位与后续实现（#12/#19，首版不实现）。
- `schemaVersion` 具体数值、数据文件拆分与业务 JSON schema（#13）。
- 电路精度指标、故障态、电机动态模型与后续仪表范围（#15）。
- ClearCoat 遮罩通道、Cubemap mip 策略与各 Shader Pass/通道契约（#16/#19）。
- Electron 壳加载远程 URL 或本地打包前端、打包与静态部署细节（#18）。
- UI Mockup 细分页面范围（§5 阶段 2 的载入/欢迎/登录/目录/漫游/任务/展示七状态为覆盖下限）、各阶段 Demo 内容与业务模块拆分（#19 明确进对应阶段再定）。

以上未决项均按根手册 §3 第 11 条用 GitHub issue 跟踪，不在本文件给出结论。

## 7. 文档集与维护约定

本总体方案配套下列文档；`01`–`08` 由各阶段方案负责人在 R0 审查前编写完成，本文件与 `99` 由总体/审查侧编写：

- `00-overall-plan.md`：本文件，总体方案（顺序、全局口径、依赖、风险与未决）。
- `01`–`08`：按 #19 顺序编号的各阶段详细方案，落在 `docs/design/` 下并采用 `NN-<ascii-slug>.md` 命名；各方案对已拍板口径与依赖给出可执行计划，#19 明示“进对应阶段再定”的 Demo 题材、模块拆分等细节在进入该阶段时另立 issue 细化，并作为该阶段退出审查的输入。
- [99-review-stage-plan.md](99-review-stage-plan.md)：审查阶段方案（R0 方案审查与 R1–R8 阶段退出审查的判据、流程、分级与产出）。

维护规则：一个关注点只在一处定义，其他文档用相对链接引用；口径变更须与对应实现同批更新，并回溯来源 issue；已拍板结论与未决/建议分开表述；过程性台账（TODO/DECISION/ROADMAP/进度）只进 GitHub issue；新增或修改后运行 `node .github/scripts/check.mjs`。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
