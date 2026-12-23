# 阶段 3 详细方案：除电相关的其余业务

- 读者：项目负责人、阶段 3 实施 agent、方案审查 agent，以及阶段 4/5/6/7/8 负责人
- 类型：实施方案（阶段 3 详细方案）；按 #19 已拍板的顺序与口径编排阶段 3 的目标、边界、依赖、模块原则与验收方式，不新增技术决策
- 权威范围：阶段顺序、范围与已拍板口径以 [GitHub #19 首轮实施方案（简版）](https://github.com/kuaizhongqiang/Framework_1222/issues/19) 正文及其 2026-12-22 Owner 评论为准；上游依据为已关闭决策 issue #4–#10、#12–#18；总体编排见 [总体方案](00-overall-plan.md)，审查关口见 [审查阶段方案](99-review-stage-plan.md)；事实基线见 [初步调研报告](../research/01-initial-research.md) 与 [参考项目复用调研](../research/02-reference-reuse.md)；原始需求见 [原始需求](../raw/requirement.md)；协作纪律见根 [AGENTS.md](../../AGENTS.md)、[docs/AGENTS.md](../AGENTS.md) 与 [docs/design/AGENTS.md](AGENTS.md)。
- 状态：2026-12-23，v1.4（阶段 3 立项固化 §3.9 与漫游实现口径 §3.5.1；依据 #19、#4–#10、#12–#18、#35、#41、#42、#84–#86 与负责人 2026-12-23 指示）；文中区分“已拍板”（来自上述 issue 结论）、“立项确认/实现默认”（§3.9 在阶段 3 立项时固化）、“建议”（非决定）与“未决”（须另开 issue 或由负责人拍板）。
- 适用平台：Windows / WebGL（现阶段不做 VR，见 #4/#19）；界面为 Web UI（HTML/CSS/JS），展示为浏览器内 Three.js 画中画渲染，桌面端由 Electron 壳承载同一份 Web / WebGL 内容（#18/#19）。
- 不适用范围：VR 与 Unity UI、步骤 Demo（阶段 5）、电业务与电路接线（阶段 6）、电路解算（阶段 7）、完整 Lit 套件（阶段 8）、`assistant/`（首版不实现）；也不在本文预先编造阶段 3 的 Demo 题材、场景内容、素材清单或业务模块最终拆分（#19 明示进入对应阶段再定）。
- 依赖：#19 与 #4–#10、#12–#18；阶段 1 底座（八项服务与公共小件）、阶段 2 UI Mockup（样式令牌与布局骨架）的交付；下游与阶段 4 Web 基线、阶段 5 步骤模块、阶段 8 Lit 材质契约的边界见 §4。

## 1. 目标与边界

### 1.1 目标

在阶段 2 UI Mockup 之后、阶段 4 Web 基线之前（#19 顺序），交付“除电相关的其余业务”的已立项实现与可复查验证证据。按 #19 的口径，阶段 3 是**按阶段立项**的业务阶段：本方案只固定业务范围下限、模块间的依赖边界、消费方式与验收方法；**具体模块拆分、Demo 题材、场景与资产内容、每项验收标准，在进入阶段 3 时按实际依赖另立 issue 确定**。

### 1.2 业务范围与边界

| 业务线 | 原始需求要点（只引用，不复制） | 阶段 3 口径 | 显式不含 / 延后 |
| --- | --- | --- | --- |
| 界面模块 | [原始需求](../raw/requirement.md)“界面模块”：Web UI（HTML+CSS+JS）、全局样式、适配、字体、明暗两色、状态（载入/欢迎/登录/目录/漫游/任务/展示） | 在阶段 2 样式令牌与布局骨架之上实现阶段 3 立项范围内的页面状态与界面壳；Windows / WebGL 统一 Web UI | VR 的 Unity UI（#4/#19）；任务/步骤驱动的界面逻辑延后阶段 5；电业务面板延后阶段 6/7；不在阶段 3 另立第二套视觉令牌 |
| 展示模块 | [原始需求](../raw/requirement.md)“展示模块”：画中画、Three.js 渲染、GLB 白模、HDRP 贴图标准（BaseMap/MaskMap/NormalMap/EmissiveMap）、预加载模型再加载贴图完成后显示、可旋转、控制相机 FOV 实现缩放 | 阶段 3 按原始需求“展示模块”与 #10（URP + HDRP 贴图标准、FOV 说明）、#16（贴图输入与调色/remap 语义）实现画中画展示（#19 将展示列入阶段 3 范围）；贴图与通道语义与阶段 8 保持单一来源（见 §3.3、§4） | 完整 Lit 套件、Skin 皮肤资产（阶段 8）；不预先指定展示的具体模型/题材/展厅内容；不把参考项目的 dolly 当作 FOV 缩放 |
| 漫游模块 | [原始需求](../raw/requirement.md)“漫游模块”：相机运动 + 相机碰撞体交互、大场景包加载、场景内展品与展板素材加载 | 基于阶段 1 相机/输入/资产/场景服务实现漫游流程、碰撞交互与按需加载 | 大场景题材、展品与展板清单、包分组规则不在本方案编造；AA/AB 路线未定（#5/#19）；不含电业务交互 |
| 机械装配模块 | [原始需求](../raw/requirement.md)“机械装配模块”：基于步骤模块的装配/拆解过程，可切换模式录制全套动画 | 属于阶段 3 的非电业务范围；**但依赖步骤模块的装配/拆解流程、步骤条件与动画录制模式在阶段 3 显式排除并延后**（§3.6） | 依赖步骤驱动的实现与 Demo；以阶段 5 步骤交付为前置另立项（依据[初步调研报告](../research/01-initial-research.md) §6.1 第 7 条与[总体方案](00-overall-plan.md) §4 依赖要点）；参考项目未发现可复用实现（[参考项目复用调研](../research/02-reference-reuse.md) §4），不得虚构参考底本 |
| 步骤 Demo | [原始需求](../raw/requirement.md)“步骤模块” | 不在阶段 3 | 阶段 5 交付（#19）；阶段 3 不实现 StepManager/条件/跳转语义 |
| 电业务 / 电路解算 | [原始需求](../raw/requirement.md)“电路接线模块”“电路解算模块” | 不在阶段 3 | 阶段 6 / 阶段 7 交付（#19） |
| 基础模块公共小件 | [原始需求](../raw/requirement.md)“基础模块”：事件分发中心、动态 Mono root、常量管理 | 事件分发、对象池、JSON/文本 IO 等通用小件由阶段 1 底座按 #19 承接，阶段 3 只消费阶段 1 已定实现；常量重映射/取值/路径管理与动态物体 root 管理不属于阶段 1 小件范围（[阶段 1 底座详细方案](01-foundation.md) §1.4），由阶段 3 立项自建或另行决策，不假设阶段 1 已提供 | 阶段 3 不另建第二套事件总线或对象池；常量与路径管理的归属在阶段 3 立项内明确，不把阶段 1 未提供的能力当成既有实现 |

### 1.3 阶段 3 与相邻阶段的顺序边界

1. 阶段 3 排在阶段 4 Web 基线之前（#19）。此时 `web/` 的 Vite + TypeScript 壳、`desktop/` Electron 壳、`Assets/StreamingAssets/Data/` 的站点 URL 映射均尚未作为阶段 4 交付物存在。**本方案拟定（实现默认，进入阶段 3 立项时确认）**：阶段 3 的 Web 侧模块按模块文件与静态预览自验交付，不新建第二套前端工程；源码落盘、导出入口、相对 URL 与阶段 4 迁入方式见 §3.8（与[阶段 4 Web 基线详细方案](04-web-baseline.md) §3.1/§3.2/§4.1 对齐）；与 Vite 壳、Electron 宿主、发布站点 URL 映射的集成闭环在阶段 4（R4）完成补验，并在阶段 3 立项时把“阶段 3 自验项 / 阶段 4 集成补验项”分开登记。
2. 阶段 3 排在阶段 5 之前（#19）。按 [初步调研报告](../research/01-initial-research.md) §6.1 第 7 条与 [总体方案](00-overall-plan.md) §4：步骤模块是展示、漫游、机械装配的共同依赖；阶段 3 中涉及步骤驱动的内容须显式排除或延后到阶段 5 之后，并在进入阶段 3 立项时以阶段 5 交付为前置另立依赖。本方案不调整 #19 的阶段顺序。
3. 阶段 3 不提前实现阶段 4/5/6/7/8 的交付物，也不借阶段 3 顺手搭 Web 壳或步骤模块。

## 2. 已拍板口径与来源

### 2.1 已拍板口径及来源（issue 结论、原始需求与根手册）

| 编号 | 口径 | 来源 |
| --- | --- | --- |
| D1 | 阶段顺序：底座 → UI Mockup → 除电相关的其余业务 → Web 基线 → 步骤 Demo → 电业务相关 → 电路解算 Demo → Lit 套件；Owner 评论覆盖“Lit 立即开工” | #19 正文与 2026-12-22 Owner 评论 |
| D2 | 阶段 3 在阶段 2 之后、阶段 4 之前；范围是非电业务：界面、展示、漫游、机械装配等；步骤 Demo 在阶段 5，电业务在阶段 6/7；阶段 3 不含电路与步骤 Demo | #19 分阶段范围与交付物第 3 项 |
| D3 | 阶段 3 的具体模块拆分、Demo 与验收在进入阶段时按实际依赖再定，不提前替业务做决定 | #19 正文与范围段 |
| D4 | 现阶段不做 VR；Windows 与 WebGL 按 WebGL 路线走；界面与运行目标以 WebGL 为准 | #4、#19 |
| D5 | Vite Web 远程部署 + Electron 壳打包 Windows EXE；两端共用同一份 Web / WebGL 内容，无第二套前端代码 | #18、#19 |
| D6 | 权威数据源为 `Assets/StreamingAssets/Data/`；UTF-8 JSON、英文小写文件名、顶层 `schemaVersion` 并在加载时校验；Web 与 Unity 共读同一发布源，Web 发布映射为站点 URL，不做第二份真源；运行期只读 StreamingAssets，用户数据写 `PlayerPrefs` / `IndexedDB` 等可写位置 | #6、#13、#19 |
| D7 | 第三方包版本由实现侧后续选定，以能编译通过为准；当前不安装、不定版；AA 与 AB 是否同时做未定 | #5、#19 |
| D8 | 展示模块要求（原始需求“展示模块” + 贴图口径）：画中画展示、Three.js 渲染、GLB 白模、贴图采用 URP 下的 HDRP 贴图标准（BaseMap / MaskMap / NormalMap / EmissiveMap）、预加载模型再加载贴图并在模型与贴图完成后显示、可旋转、通过控制相机 FOV 实现缩放；#19 将展示列入阶段 3 范围 | 原始需求“展示模块”（画中画、Three.js、GLB 白模、预加载顺序、可旋转、FOV 缩放）+ #10（URP 管线 + HDRP 贴图标准；FOV 缩放说明）+ #16（四类通用贴图输入与调色/remap 语义）+ #19（展示列入阶段 3 范围）；贴图通道最终定稿见 D9 |
| D9 | 通用 Lit 贴图输入为 BaseMap、MaskMap、NormalMap、EmissiveMap，Alpha 取 BaseMap.a；基础色输出前可做颜色混合、饱和度、明度调整（RGB→HSV→RGB）；金属度/光滑度/AO 按各自 min/max remap；法线强度可调；自发光颜色×贴图×强度；完整五变体与 Editor 属于阶段 8 | #16、#10、#19 阶段 8 |
| D10 | 步骤模块以 VRF `StepManager` 为底本，首批条件恰为 Click / Drag / Tool / UI / Question / Start / Finish / Default，属阶段 5；阶段 3 不实现 | #8、#14、#19 |
| D11 | CLI 走 Rehab 路线，默认不启动，单开关拟定 `WebConfig.cliEnabled = false`；纯浏览器不拉起本地进程，Electron 宿主在开关为 true 时负责生命周期；`assistant/` 首版不实现 | #7、#12、#19 |
| D12 | 双仓库：GitHub 主仓库先走 issue → 分支 → PR → `static-gate` → merge；随后 PlasticSCM `/main` checkin 同一基线并回读 `cs:N` | 根 [AGENTS.md](../../AGENTS.md) §4、#19 交付物末项、[.agents/skills/dual-repo.md](../../.agents/skills/dual-repo.md) |
| D13 | 文档与过程记录：过程台账只进 GitHub issue；dsh 徽章保留；文本 UTF-8 无 BOM、LF、中文、路径用 `/`、无 emoji | 根 [AGENTS.md](../../AGENTS.md) §3 第 7、11、12 条 |

### 2.2 调研事实（仅作线索，不是设计决定）

| 编号 | 事实 | 来源 |
| --- | --- | --- |
| R1 | 展示候选为 Museum 的 `web/src/viewer/stage.ts`、`viewer/sidecar.ts` 与 1130 的 `web/src/stage/threeStage.ts`、`stage/sidecar.ts`；现有实现包含 GLB 白模 + 按材质名后贴 baseColor/normal/ORM/emissive、等待贴图上屏、包围盒取景、自动旋转、按需渲染、dispose、sidecar；**两者都只有 OrbitControls 的 dolly，不是 FOV 缩放**；需要 three 及自己的 GLB/贴图约定；业务 UI/文案与环境图来源需处理 | [参考项目复用调研](../research/02-reference-reuse.md) §4“展示 / 画中画”行 |
| R2 | 仅 1130 根目录有 MIT LICENSE；Museum、Rehab 等其余 6 个参考项目根目录未发现 LICENSE / ThirdPartyNotices；未知许可不默认复制或再分发；Museum 的 Six Halls UI、字体、环境图业务专属，不可照搬 | [参考项目复用调研](../research/02-reference-reuse.md) §2、§3、§5 |
| R3 | 机械装配在 7 个参考项目中未发现可复用实现，仅可待步骤模块选定后复用其阶段/条件机制 | [参考项目复用调研](../research/02-reference-reuse.md) §4“机械装配”行 |
| R4 | 截至 2026-12-22 工程为初始化骨架：仅 URP 14.2.0-t1，无业务代码，Cinemachine、Addressables、Highlight 均未声明（Input System 已于 2026-12-23 按 #82 接入，见 [01-foundation.md](01-foundation.md) §2.3）；当前未验证任何展示/漫游实现 | [初步调研报告](../research/01-initial-research.md) §3 |
| R5 | 参考项目文档与代码存在不一致；A/B 级候选均未在 1222 编译验证；已点名参考实现隐患（如 `BundleBuilder.sweepStale` 删目标目录其它产物、VRF AA handle 疑泄漏、StreamingTextLoader 无缓存/并发策略） | [参考项目复用调研](../research/02-reference-reuse.md) §3、§4；[总体方案](00-overall-plan.md) §6.2 |

### 2.3 本方案的判断与实现默认（不是已拍板结论）

| 编号 | 判断 / 实现默认 | 性质 |
| --- | --- | --- |
| J1 | 阶段 3 的界面模块应把阶段 2 产出的样式令牌与布局骨架作为唯一视觉与布局来源，不另立第二套令牌；展示/漫游/机械装配涉及 Web 界面的部分同样复用该来源 | 判断（由 #19 阶段 2“供后续界面实现直接参照”与阶段 3 顺序推出），进入阶段 3 立项时确认 |
| J2 | 阶段 3 的 Web 侧模块（界面、Three.js 展示）在阶段 4 Vite 壳尚未交付前，源码落盘于 `web/src/{styles,ui,display,shared}`、静态预览入口在 `web/preview/`（§3.8），完成模块级自验；不建 Vite 工程文件，集成闭环留阶段 4 R4 补验 | 实现默认，立项确认；属“未决”项 U2 的默认处理，与阶段 4 方案对齐 |
| J3 | 展示侧只读取与阶段 8 同源的贴图通道与参数语义，不在展示侧定义另一套通道；阶段 8 定稿前的通道布局按 HDRP 打包约定作为实现默认，并在双方方案中同批收敛 | 实现默认；阶段 8 最终契约未定（U5）；展示侧最小可分阶段实现 |
| J4 | 展示的模型与贴图加载应作为一次“条目加载”事务：GLB 与所需贴图全部就绪前不显示模型；失败可重试且不白屏；关闭/切换条目释放 GPU 资源 | 实现默认，由原始需求“展示模块”“预加载模型，再加载贴图，完成模型 + 贴图后显示模型”展开 |
| J5 | 漫游的相机运动与碰撞交互只使用阶段 1 相机/输入服务，不另建相机管理器；大场景包与展品/展板素材加载使用阶段 1 资产/场景服务，不另建加载器或第二份资源索引 | 判断（依据根手册红线 6 与阶段 1 服务边界） |
| J6 | 机械装配在阶段 3 只做范围登记与依赖排除，不交付步骤驱动的装配/拆解与动画录制实现；进入阶段 3 立项时另立依赖阶段 5 的 issue | 判断/编排（依据 J8、[初步调研报告](../research/01-initial-research.md) §6.1 第 7 条、[总体方案](00-overall-plan.md) §4） |
| J7 | 阶段 3 复用的候选实现以 1130（MIT）优先做起点，Museum 代码/资产在许可确认前不复制；FOV 缩放按原始需求“展示模块”与 #10 的 FOV 说明、贴图按 #16/#19 口径自研补齐，不直接沿用参考的 dolly | 建议（依据 R1、R2、根手册 §3 第 8 条） |
| J8 | 步骤模块是多个业务模块的共同依赖；涉及步骤驱动的阶段 3 内容须显式排除或延后，以阶段 5 交付为前置另立依赖 | 编排判断（依据 [初步调研报告](../research/01-initial-research.md) §6.1 第 7 条与 [总体方案](00-overall-plan.md) §4 依赖要点；不是负责人新增拍板，不改变 #19 顺序） |

## 3. 详细方案

### 3.1 进入阶段 3 的立项动作（可执行步骤）

1. **前置确认（R2 通过后、阶段 3 编码前）**：核对阶段 1 八项服务契约与阶段 2 样式令牌/布局骨架已交付；核对根手册红线、门禁与双仓库流程可用；确认 PTC / Unity MCP 当前可用性（决定哪些验证会落为“未验证”，见 §5.3）。
2. **立项 issue**：按 #19 要求与 `.github/ISSUE_TEMPLATE/` 模板，在 GitHub 新立阶段 3 立项/任务 issue，至少写明：
   - 本阶段纳入的模块与拆分（下限为界面、展示、漫游；机械装配只登记依赖延后）；
   - 每个模块的 Demo 题材/场景/资产来源与许可核对结论（不提前编造，由立项所定）；
   - 每个模块的验收项与复现动作（按 §5 的方法展开为条目）；
   - 新增依赖（如 three.js 版本、字体、模型/贴图资产）及许可说明；包版本按 #5 以编译/加载通过为准并记录实际选定版本；
   - 明确哪些项“阶段 3 自验”、哪些项“延迟到阶段 4 集成补验”、哪些项“延后到阶段 5 之后”。
3. **按模块拆 issue/PR**：每个模块独立 PR，PR 正文写 `Closes #<issue>`、验证证据与未验证项补验安排；不把多个无关模块塞进一个 PR。
4. **变更同步**：新增/变更数据字段、接口名或资产约定时，设计文档、数据文件与实现同一批交付（[docs/design/AGENTS.md](AGENTS.md) 第 3 条）；涉及跨阶段契约时同步通知对应阶段负责人，不在阶段 3 单方面改口径。
5. **顺序约束**：阶段 3 未通过 R3 前不进入阶段 4；不因方便在阶段 3 提前搭 Vite 壳、Electron 壳或步骤模块。

### 3.2 跨模块通用约定

- **平台与 UI 技术栈**：Windows / WebGL 统一 Web UI（HTML + CSS + JS，原始需求“界面模块”）；VR 与 Unity UI 不在本期（#4/#19）。展示使用浏览器 Three.js 渲染，不依赖 Unity 画面（原始需求“展示模块”；#19 将展示列入阶段 3）。
- **底座单一入口**：只通过阶段 1 的八项服务契约访问数据、相机、输入、资产、音频、场景、CLI、JS-bridge，不另建第二套服务（根手册 §3 第 6 条；总体方案 §3.5）。基础模块中的事件分发（EventBus）、对象池、JSON/文本 IO 等通用小件优先使用阶段 1 已定实现；常量重映射/取值/路径管理与动态物体 root 管理不属于阶段 1 小件范围（[阶段 1 底座详细方案](01-foundation.md) §1.4），阶段 3 不假设阶段 1 已提供，由阶段 3 立项自建或另行决策。具体接口签名以阶段 1 方案/实现为准，本方案不复制其定义。
- **数据与资产分界**：JSON 业务数据（清单、文案、条目配置等，文件名 `.json`）走阶段 1 数据服务（[阶段 1 底座详细方案](01-foundation.md) §3.4.1，权威根 `Assets/StreamingAssets/Data/`，加载校验 `schemaVersion`）；非 JSON 资产（图片、视频、非 JSON 文本、GLB 模型、贴图、字体等）走阶段 1 资产服务（[阶段 1 底座详细方案](01-foundation.md) §3.4.4），按句柄/引用计数加载与释放，不建立第二份素材索引。
- **数据**：业务数据一律 UTF-8 JSON、英文小写文件名、顶层 `schemaVersion`，放 `Assets/StreamingAssets/Data/` 下；加载时校验版本；运行期只读，保存/缓存写 `PlayerPrefs` / `IndexedDB`；Web 与 Unity 共读同一发布源，不建第二份真源（#6/#13/#19）。阶段 3 不自定义 `schemaVersion` 的具体数值，与阶段 1 数据服务契约同批确定（#13 授权技术侧拟定，未决项见 §6）。
- **资产与路径**：模型（GLB）、贴图、非 JSON 文本、音视频、字体等非 JSON 资产统一由阶段 1 资产服务（Unity 侧）或 Web 同源资源 URL（Web 侧）取得；路径标识、目录与包分组在阶段 3 立项时确定；不在代码中写死本机绝对路径（参考项目路径不得进入产物）；不得用 `Build` / `build` / `Builds` / `builds` 命名项目目录（根手册 §3 第 9 条）。阶段 1 资产服务当前拟定资产类别尚未包含模型，须先按 U9 与阶段 1 对齐补充 GLB/GLTF 类别后再接入。
- **代码组织**：C# 业务代码默认落在现有 `Framework.Runtime` 程序集内，不擅自新增/重命名 asmdef（根手册 §3 第 6 条）；目录与文件名在立项时按 [Assets/Scripts/AGENTS.md](../../Assets/Scripts/AGENTS.md) 约定确定。Web 侧代码在阶段 4 建立 `web/` 后统一归入其下，阶段 3 不新建第二套前端工程；阶段 3 立项时为 Web 侧模块确定模块边界与静态预览入口。
- **Unity 资产**：新增/移动/重命名 `Assets/` 下文件与目录后，统一经 Unity 编辑器或 MCP 刷新导入并取回配对 `.meta`，不手写或伪造 `.meta`；同一工程仅保留一个编辑器实例，同一时刻仅一个 agent 独占 Unity MCP（根手册 §3 第 4、5 条）。
- **许可**：复制任何参考项目代码/资产前核对来源与许可；仅 1130 根目录有 MIT LICENSE 的事实不得泛化；未知许可资产不入库或再分发（根手册 §3 第 8 条；[参考项目复用调研](../research/02-reference-reuse.md) §2）。

### 3.3 展示模块方案

#### 3.3.1 目标与范围

- 实现 Web UI 中的画中画（PiP）展示：用 Three.js 渲染 GLB 白模；按材质挂接 HDRP 贴图标准的 BaseMap / MaskMap / NormalMap / EmissiveMap；先预加载模型，再加载贴图，模型与贴图全部完成后才显示模型；支持旋转；通过控制相机 FOV 实现缩放。依据：原始需求“展示模块”（上述展示形态与加载顺序）+ #10（URP 管线 + HDRP 贴图标准、FOV 缩放说明）+ #16（贴图输入与调色/remap 语义）+ #19（将展示列入阶段 3 范围）。
- 不含：展示的具体题材、模型与贴图内容、展厅文案（阶段 3 立项另定）；完整 Lit 套件、Skin 皮肤（阶段 8）；不做 Unity 画面内嵌展示，也不用 OrbitControls dolly 代替 FOV 缩放。
- **与步骤的边界**：阶段 3 展示模块不接步骤条件、不驱动任务推进；涉及步骤的交互（如按步骤切换展示条目、步骤完成判定）延后阶段 5。

#### 3.3.2 实现步骤

1. **立项确认（编码前）**：确定展示条目数据文件结构、GLB 与四类贴图的资源路径/命名约定、材质名映射方式（参考候选采用 sidecar 描述映射，可评估沿用但不得作为已定设计）；明确 three.js 版本（按 #5 实施侧选型，以加载/渲染通过为准并在 PR 记录）；核对采用的参考代码/资产许可（1130 MIT 优先；Museum 根目录未发现 LICENSE，未确认前不复制其代码与业务资产）。
2. **条目数据接入**：展示条目清单及每条目的资源引用从 `Assets/StreamingAssets/Data/` 读取（Web 与 Unity 同一源，发布映射由阶段 4 完成）；加载时校验顶层 `schemaVersion`，校验失败走错误态，不静默使用旧结构。数据字段命名在立项时与阶段 1 数据服务契约同批定义，本文不预先写死字段名。
3. **加载流程（关键流程）**：
   - 打开画中画 → 创建/复用渲染器与场景 → 加载 GLB 白模（显示加载态）→ 解析模型与材质槽 → 按材质映射逐个加载 BaseMap / MaskMap / NormalMap / EmissiveMap → 等模型与全部必需贴图就绪 → 挂接材质并一次性显示模型（贴图全部到位前不露出白模成品）。
   - 任一必需资源失败：停在错误态并给出可重试入口，不显示半成品；已加载资源按引用释放。
   - 关闭/切换条目：销毁 geometry/material/texture、移除监听并释放渲染上下文；释放后再次打开不重用脏状态。
   - 并发/重复请求：以“当前展示条目”令牌或取消机制丢弃过期回调，避免旧条目贴到新条目上（实现默认，测试覆盖）。
4. **贴图与材质语义**：按 #16 的通用贴图输入语义（#19 材质段同口径）读取四类贴图；Alpha 取 BaseMap.a；MaskMap 中金属度/光滑度/AO 按各自 min/max remap；法线强度可调；自发光为颜色×贴图×强度；基础色输出前支持颜色混合（tint blend）与饱和度/明度调整（RGB→HSV→RGB）。具体通道位打包与参数命名以阶段 8 最终契约为单一来源，阶段 3 展示侧只读同源约定；阶段 8 定稿前按 HDRP 打包约定（MaskMap：R 金属度、G AO、A 光滑度等）作为实现默认，如阶段 8 调整命名/通道，展示侧同批更新（J3）。
5. **交互**：
   - 旋转与重置：拖拽旋转模型/相机，设置仰角上下限避免翻转，保留包围盒取景的初始视角；提供重置视角：一键恢复初始视角与初始 FOV（列为验收项 A-02）。
   - 缩放：只通过修改相机 FOV 实现（滚轮或界面缩放控件映射到 FOV 并 clamp 到上下限），不得以改变相机距离的 dolly 冒充；参考实现现有 OrbitControls dolly 必须替换/禁用（[参考项目复用调研](../research/02-reference-reuse.md) §4；#10 决策问题说明“只做 FOV 缩放时需另加，不能把 OrbitControls dolly 当 FOV”）。
   - 输入接入：Web 画布交互事件在展示模块内处理；如需与 Unity 输入服务联动，只经阶段 1 输入/JS-bridge 契约。
6. **渲染与集成**：画中画按需渲染（交互、尺寸变化或加载完成后触发），尺寸随 Web UI 布局容器自适应；同一时间只保留当前条目的渲染资源；展示容器/标题/关闭按钮等布局与样式由界面模块使用阶段 2 令牌提供，展示模块不拥有页面样式。

#### 3.3.3 拟定接口与数据边界（非已定 API）

| 边界 | 拟定职责 | 约束 |
| --- | --- | --- |
| 输入：展示条目数据 | 条目标识、GLB 资源引用、贴图映射/材质名映射、缩放/旋转/重置初始参数（可选） | 来自 `Assets/StreamingAssets/Data/` 单一源，UTF-8 JSON、顶层 `schemaVersion`；字段与文件名立项时定 |
| 输入：容器与资源 | PiP DOM 容器（由界面模块布局提供）；GLB 与贴图资源句柄/同源 URL | 不写死绝对路径；资源 URL 映射由阶段 4 发布流程统一提供 |
| 输出：状态事件 | 加载开始、就绪（可显示）、失败、释放完成 | 供界面模块显示加载/错误态；事件名在立项时定，避免与阶段 1 事件分发重复定义 |
| 对外依赖 | Three.js（版本按 #5 选型）、阶段 1 数据/资产服务（Unity 侧数据由数据服务提供）、阶段 8 贴图语义 | 不在阶段 3 复制阶段 8 Shader 代码；不把 Three.js 材质实现当作 Lit 套件 |

### 3.4 界面模块方案

1. **消费阶段 2 的单一来源**：以阶段 2 交付的样式令牌（颜色、字号、间距、控件状态、明暗两色等）和布局骨架为唯一参照，在阶段 3 实现页面时直接引用/搬入同一套令牌，不新造平行令牌表；如阶段 3 期间确需新增令牌，须先在阶段 2 样张（`docs/design/mockups/styles/tokens.css` 及其来源标注）登记确认，再移植到 `web/src/styles/tokens.css`（变量名不改），对应 PR 说明用途与回写位置；不建立并行令牌源，避免阶段 2/3 两套样式漂移（J1）。
2. **状态与页面骨架**：覆盖 [原始需求](../raw/requirement.md)“界面模块”列出的状态（载入/欢迎/登录/目录/漫游/任务/展示）中经阶段 3 立项确认由本阶段实现的部分；阶段 2 样张已覆盖主要状态，阶段 3 负责把被立项的页面接上真实数据与模块（展示接展示模块、漫游接漫游模块）。具体哪些状态/页面在阶段 3 实现由立项定（未决 U7），不预先编造页面内容。
3. **与阶段 5/6 的边界**：任务状态中依赖步骤推进/步骤条件的界面逻辑延后阶段 5；电业务面板延后阶段 6/7；阶段 3 只提供这些状态可挂载的界面骨架与入口，不实现步骤条件判断或电业务字段。
4. **平台能力**：Web UI（HTML+CSS+JS）在 Windows / WebGL 同一套；明暗两色可切换；横竖屏与分辨率自适应；静态字体打包（自托管、离线可用，不依赖外网 CDN）；字体与图标许可在立项时核对（未知许可不引入）。
5. **数据驱动**：界面文案/目录/条目等可变内容按需从 `Assets/StreamingAssets/Data/` 的 JSON 读取并校验 `schemaVersion`，不把业务内容散写死在 HTML/JS 中；用户态数据（如偏好、进度占位）只写 `PlayerPrefs` / `IndexedDB` 等可写位置（#13）。
6. **与 Unity 通讯**：需要与 Unity 侧交互时只走阶段 1 JS-bridge 契约与服务；阶段 3 不自定义绕过桥的消息通道，不修改 `BridgeEmit.jslib` 导出名而不改 C# 协议。
7. **验证**：在阶段 3 自验中用静态预览页面核对令牌落地与状态切换；与 Vite 壳的集成在阶段 4 补验（J2）。

### 3.5 漫游模块方案

1. **相机运动 + 相机碰撞体交互**：通过阶段 1 相机服务获取唯一主相机与相机控制能力，通过阶段 1 输入服务接收移动/转向输入；相机碰撞体用于阻止穿墙/穿地与展品碰撞交互；控制器形态（如 fps / focus / third）由阶段 1 输入服务契约与阶段 3 立项确定，阶段 3 不另建相机管理器或输入层（J5）。碰撞实现与物理层方案在立项时定，本方案不预设具体组件。
2. **大场景包加载**：通过阶段 1 资产/场景服务加载大场景；按区域/区块/可见性做分块或分包加载与卸载，加载过程有状态反馈，卸载释放引用；包组织方式（AA/AB/资源目录）与 #5/#19 未定项对齐，立项前不得写死包格式假设；若 #5 尚未定路线，按阶段 1 资产服务已落的最小契约实现并在 PR 记录限制（未决 U3）。
3. **展品与展板素材加载**：漫游场景内的展品与展板素材按需加载（进入区域或接近时加载、离开后按引用卸载）；JSON 业务数据（素材清单、展板文字数据、资源引用等）走阶段 1 数据服务并校验 `schemaVersion`；非 JSON 文本资产、图片/视频、GLB 模型等走阶段 1 资产服务统一加载，不建立第二份素材索引；素材来源与许可在立项时逐项核对（未决 U6）。**衔接提示**：[阶段 1 底座详细方案](01-foundation.md) §3.4.4 资产服务的拟定资产类别（纹理/音频/视频/文本/Addressable/AssetBundle）未包含模型，进入阶段 3 前须与阶段 1 对齐在资产类别中补充模型（GLB/GLTF），由阶段 1 方案与实现同批更新（未决 U9）；阶段 3 不自行扩展资产服务契约。
4. **关键流程**：进入漫游 → 加载场景基础资源 → 初始化相机与输入 → 相机运动/碰撞循环 → 按需加载展品与展板 → 交互（展板展示等由立项定）→ 退出时按服务契约卸载场景与素材并释放事件监听。
5. **与步骤的边界**：阶段 3 漫游不接步骤条件、不驱动任务推进；涉及步骤的交互（如按步骤触发区域、步骤完成判定）延后阶段 5。
6. **验证动作**：在立项确认的场景中执行移动/转向，确认相机与碰撞体交互不穿透、不卡死；核对大场景包与展品/展板按需加载、离开卸载的日志或资源计数；WebGL 下内存/加载耗时的目标值在立项时确定（当前未决）。

#### 3.5.1 阶段 3 漫游实现口径（2026-12-23，#42）

负责人 2026-12-23 指示：漫游的 FPS 相关组件参考只读参考工程 `MCV_Module_0928` 的 `Assets/Scripts/InputController` 结构，经本项目阶段 1 底座适配后实现（不修改参考工程）。落地口径如下：

- **结构**：`Assets/Scripts/Roam/InputController/` 下分 `InputControllerBase`、`FirstPersonController/FirstPersonController`（含 `RoamFirstPersonSettings`）、`Common/InputSystem/StarterAssetsInputs` 与 `RoamInputFeeder`；命名空间 `Framework.Runtime.Roam.InputController`（子命名空间 `.FirstPersonController`、`.Common.InputSystem`），仍在 `Framework.Runtime` 程序集内，不新增 asmdef、包或单例/Manager。
- **InputControllerBase**：保留参考的 `isActive`、`TopClamp/BottomClamp`（默认 ±89°）、`mouseSensitive`、`defaultFov`、`zoomMin=20`、`zoomMax=120`、`zoomSpeed=5`、`startPos/startRot`、`IsActive`、`IsMoving`、`Transport(Transform)` 抽象与滚轮 FOV 缩放、移动时恢复默认 FOV、0.15 秒延迟插值/恢复并共用单个协程句柄的结构。适配：用 `Initialize(ICameraService, IFoundationLogger)` 显式注入替代参考的 `GlobalInputMgr/GlobalCameraMgr/DelayInit` 注册轮询；主相机只经 `ICameraService.MainCamera` 获取；项目未引入 Cinemachine，FOV 直接读写 `MainCamera.fieldOfView`；首次成功取得主相机时缓存 `defaultFov`（此后不再覆盖），`Shutdown`/销毁时停协程并恢复默认 FOV。
- **FirstPersonController**：`[RequireComponent(typeof(CharacterController))]` 且继承 `InputControllerBase`；保留 MoveSpeed/SprintSpeed/RotationSpeed/SpeedChangeRate/JumpHeight/Gravity/JumpTimeout/FallTimeout、Grounded/GroundedOffset/GroundedRadius/GroundLayers、ResetVerticalVelocityOnTeleport/ImmediateGroundedCheck 与 GroundedCheck 球体检测、Move 加减速、JumpAndGravity（离地禁跳、终端速度封顶）、CameraRotation/LateUpdate 俯仰钳制、Teleport/Transport/OnDrawGizmosSelected。适配：不使用 `PlayerInput`/Cinemachine；主相机即玩家根并位于视点高度，`EyeHeight` 用于脚底换算与 CharacterController 高度；`CameraRotation` 合成 `Euler(pitch, yaw, 0)`，移动基向量只取偏航水平前/右；鼠标拖拽视角不乘 deltaTime，pitch 夹到 `[BottomClamp, TopClamp]` 不翻转；运行时临时把玩家根放在内置 Ignore Raycast 层并让 `GroundLayers` 排除自身，退出恢复原 layer/姿态/FOV/输入控制方案/组件。
- **StarterAssetsInputs 与 RoamInputFeeder**：`StarterAssetsInputs` 保留 `move/look/jump/sprint`、`analogMovement`、`cursorLocked/cursorInputForLook`、`OnMove/OnLook/OnJump/OnSprint` 兼容回调及 `MoveInput/LookInput/JumpInput/SprintInput`，新增 `zoomDelta/ZoomInput/ClearAllInputs`，是控制器唯一输入状态出口。参考的 `StarterAssets.inputactions + PlayerInput` 不引入：本项目由 `RoamInputFeeder`（`DefaultExecutionOrder(-100)`）每帧从阶段 1 `IInputService.Keyboard/Pointer` 快照写入 `StarterAssetsInputs`，保持输入服务单一入口、不另建输入栈。键位：`W/S/A/D` 与方向键移动；按住鼠标左键拖拽视角（Y 反向，对齐参考 Look 处理）；`Space` 跳跃；`Shift` 冲刺；鼠标滚轮（120 原始单位 = 1 格、每格 5° FOV）或 `=`/`+`/`PageUp` 放大、`-`/`PageDown` 缩小。`IInputService` 当前没有滚轮字段，`RoamInputFeeder.ReadZoomDelta` 是唯一直接读取 `Mouse.current.scroll` 的适配处；后续输入服务增补滚轮通道后应迁入并删除该直接读取。
- **数据契约**（`Assets/StreamingAssets/Data/roam-scenes.json`，UTF-8 无 BOM、LF，`schemaVersion: 1`）：顶层 `scenes[]`；场景 `id/title/summary/spawn{x,y,z,yaw,pitch}/eyeHeight/moveSpeed/lookSensitivity/rotationSpeed/chunks[]`；分块 `id/sceneKey/scenePath/bounds{minX,minZ,maxX,maxZ}/activationMargin/deactivationMargin/exhibits[]/boards[]`；展品 `id/title/assetKey/category:"texture"/position/triggerRadius/releaseRadius`，展板同形但 `category:"text"`。可选数值默认 `eyeHeight=1.7`、`moveSpeed=3.2`、`lookSensitivity=0.15`、`rotationSpeed=1.0` 并做范围校验；id 全文档/场景内唯一、spawn 必须落在至少一个分块加载区内、`activationMargin>=0`、`deactivationMargin>=activationMargin`、`triggerRadius>0`、`releaseRadius>=triggerRadius`、`scenePath` 必须为 `Assets/` 下 `.unity`；同一 `assetKey` 同类别可共享单句柄，跨类别复用判数据非法。由 `IDataService.LoadAsync<RoamScenesDocument>("roam-scenes.json")` 加载校验，非法整份不生效、不返回部分数据。模型与校验见 `Assets/Scripts/Roam/RoamSceneModels.cs`；演示数据为 `roam-gallery` 双厅画廊（ChunkA/ChunkB）与 `roam-annex` 典藏侧厅（AnnexA）。业务错误码定义在 `Framework.Runtime.Roam.RoamErrors`（`ERR_ROAM_BUSY/NOT_ENTERED/SCENE_NOT_FOUND/DATA_VERSION_UNSUPPORTED/DATA_INVALID/DUPLICATE_ID/SCENE_KEY_CONFLICT/SERVICE_NOT_READY/CAMERA_UNAVAILABLE` 等），未改动阶段 1 的 `FoundationErrors`。
- **RoamSession**（显式注入 `IDataService/ISceneService/IAssetService/ICameraService/IInputService/logger`，普通类、无全局单例）：`EnterAsync(sceneId)` 读取并校验数据、注册并 Additive 加载激活分块、装配第一人称控制器并 `Transport` 到出生点；`MoveToAsync(position)` 按分块 `activationMargin/deactivationMargin` 迟滞加载/卸载与展品展板 `triggerRadius/releaseRadius` 触发/释放句柄；`SwitchAsync(sceneId)` 先卸载旧块/旧素材并注销旧场景键，再注册加载新场景，目标校验失败保留旧会话；`ExitAsync` 幂等释放全部句柄与分块并恢复相机/输入/组件。同一分块不重复加载；`ISceneService` 忙时串行或返回 `ERR_ROAM_BUSY`；素材失败回滚已加载场景块与素材。`State/ActiveSceneId/LoadedChunks/LoadedExhibits/LoadedBoards/LoadedAssetKeys/CameraController` 与 `StateChanged/ContentChanged` 事件供后续 UI（阶段 4）接线；不接步骤条件、任务推进或电业务逻辑。
- **真实场景与素材**：`Assets/Scenes/Roam/RoamDemo_ChunkA.unity`、`RoamDemo_ChunkB.unity`、`RoamDemo_AnnexA.unity` 为经 Unity 编辑器创建的最小演示分块（地面/墙体/门洞/展品展板占位 Cube，仅 BoxCollider，不修改 `0_Setup`/`1_MainContent`），已追加到 `ProjectSettings/EditorBuildSettings.asset`；3 张展品 PNG 与 3 个展板 TXT 为原创占位素材，索引仅在 `roam-scenes.json`；素材经 `IAssetService` 的 `Texture2D/TextAsset` 句柄加载与释放，离开触发区或退出后引用归零。
- **本阶段边界/未验证**：不引入 glTFast/新包，Unity 侧运行时 GLB 模型加载未实现（展品以 Texture2D 图片与场景内占位物表达），待阶段 4/资产路线确定后补验；真实物理键鼠/触屏人工走查、真实场景视觉漫游录屏/截图、WebGL 平台下的输入/StreamingAssets/Additive 加载未验证，列入阶段 4 补验；漫游 HUD/展板弹窗等 UI 交互不在本阶段（Web 侧为宿主占位）；`RoamSession` 的事件/控制器接线与阶段 4 Web/Unity 集成留阶段 4。

### 3.6 机械装配模块：阶段 3 的排除与延后口径

1. **范围归属**：机械装配属于阶段 3 的非电业务范围（#19），其原始需求形态为“基于步骤模块的装配/拆解，可切换模式录制全套动画”（[原始需求](../raw/requirement.md)“机械装配模块”）。
2. **依赖事实**：该能力依赖阶段 5 交付的步骤模块（StepManager、条件与跳转语义）；#19 明确步骤 Demo 排在第 5 位，且 [初步调研报告](../research/01-initial-research.md) §6.1 第 7 条指出步骤模块是展示、漫游、电路接线、机械装配的共同依赖。按 [总体方案](00-overall-plan.md) §4 依赖要点，阶段 3 中涉及步骤驱动的内容必须显式排除或延后至阶段 5 之后，并在进入阶段 3 立项时以阶段 5 交付为前置另立依赖。
3. **阶段 3 的处置**：
   - 阶段 3 **不实现、不交付**依赖步骤模块的装配/拆解流程、步骤条件绑定、模式切换与动画录制/回放；不将其列入 R3 阶段 3 退出验收项。
   - 阶段 3 不提前定义步骤绑定数据结构、装配步骤 schema 或录制动画格式；参考项目中 7 个项目均未发现可复用实现（[参考项目复用调研](../research/02-reference-reuse.md) §4），不得虚构底本。
   - 进入阶段 3 立项时，把“机械装配（步骤驱动 + 动画录制模式）”登记为以阶段 5 交付为前置的后续立项 issue（当前无编号，立项时按模板创建），并在阶段 3 立项 issue 中写明该排除边界，避免验收范围歧义。
   - 如阶段 3 立项认为存在不依赖步骤模块的机械装配基础件可先做，须先单独立 `type/decision` issue 确认其与阶段 5 的边界后再立项，本方案不预先展开、不将其计入阶段 3 默认交付。

### 3.7 建议的代码与资产组织（立项时确认，不预设立）

| 关注点 | 建议约定 | 性质 |
| --- | --- | --- |
| C# 侧 | 落入现有 `Framework.Runtime` 程序集，按展示/漫游等模块分目录；不新增 asmdef | 建议，遵循根手册 §3 第 6 条与 `Assets/Scripts/AGENTS.md` |
| Web 侧 | 源码在阶段 3 期间落盘于 `web/src/{styles,ui,display,shared}`，静态预览入口在 `web/preview/`；不建 `package.json`/Vite 工程，阶段 4 在原位接入 `web/src/main.ts`；详见 §3.8 | 实现默认（J2），与阶段 4 方案对齐 |
| 数据文件 | `Assets/StreamingAssets/Data/` 下按用途英文小写命名，UTF-8 JSON，顶层 `schemaVersion`；文件名与字段在立项时与阶段 1 数据契约同批确定 | 建议，遵循 #13/#19 |
| 资产目录 | 展示 GLB、贴图与漫游展品/展板素材放资产服务管理的 StreamingAssets 路径下，按资源类型分组；具体目录立项定；不手改 `.meta` | 建议，遵循阶段 1 资产服务与根手册 §3 第 4 条 |

### 3.8 Web 侧源码落盘、静态预览与阶段 4 迁入约定（拟定，与阶段 4 方案对齐）

本节落实 J2，并与 [阶段 4 Web 基线详细方案](04-web-baseline.md) §3.1（目录与产物）、§3.2（站点 URL 与单一数据源映射）、§4.1（上游输入）对齐；进入阶段 3 立项时确认，任一侧调整须双方同批更新。

1. **阶段 3 期间落盘位置**：唯一 Web 目录仍为 `web/`，阶段 3 只落模块源码、样式与静态预览，不建立 Vite 工程：

```text
web/
  AGENTS.md          # 实现落地时同步补充当前结构（保留并扩展占位规则）
  preview/           # 仅阶段 3 静态预览入口，不进入产品构建
    index.html       # 预览页：挂载界面/展示模块
    preview.js       # 预览装配脚本（原生 ES module）
    serve.mjs        # 仅本地预览用的零依赖静态服务（见第 3 条）
  src/
    styles/          # 自阶段 2 样张移植的令牌与样式（tokens.css 变量名不改；只有 tokens 允许字面量）
    ui/              # 界面模块：页面/状态骨架、与展示/漫游模块装配（入口 web/src/ui/index.js）
    display/         # 展示模块：Three.js 画中画、GLB+贴图加载、旋转/重置/FOV 缩放（入口 web/src/display/index.js）
    shared/          # 阶段 3 模块共享：相对 URL 解析、Data 读取与 schemaVersion 校验、错误/释放辅助
```

- 阶段 3 不创建 `web/package.json`、`web/vite.config.*`、`web/tsconfig.json`、`web/index.html`、`web/src/main.ts`、`web/src/unity/`、`web/src/cli/`、`web/src/config/`、`web/src/storage/` 与 `desktop/`，不产生 `node_modules/`、`dist/`；这些属阶段 4 交付物（#19 阶段 4）。阶段 3 不提交 `node_modules`；Three.js 版本按 #5 由实现侧选定并在 PR 记录，静态预览期间可采用本地 vendor 文件等方式加载，不得依赖外网 CDN（离线可预览）。
- `web/src/ui/` 与阶段 4 拟建的 `web/src/ui/status-overlay.ts` 同属 `ui/`，互不覆盖；`web/src/styles/tokens.css` 是阶段 2 `docs/design/mockups/styles/tokens.css` 的移植目标（变量名不改，见 [阶段 2 UI Mockup 详细方案](02-ui-mockup.md)），阶段 4 接管后为唯一令牌源，不出现第二套。阶段 3 期间如需新增令牌，须先在阶段 2 样张登记后再移植到此处，不建立并行令牌源。
2. **导出入口约定**：模块之间与阶段 4 只通过入口文件引用，不依赖对方内部路径：
   - 界面模块入口 `web/src/ui/index.js`（拟定）：导出页面/状态挂载与卸载函数；展示模块入口 `web/src/display/index.js`（拟定）：导出创建/挂载、重置/释放与状态事件订阅接口；共享辅助入口 `web/src/shared/index.js`（拟定）。具体导出符号名在阶段 3 立项时定并写入对应模块代码头与 PR；一旦被其他模块或阶段 4 `main.ts` 引用，改名须同批更新调用方。
   - 样式入口 `web/src/styles/index.css`（拟定，按阶段 2 分层顺序 `@import`）；预览页与后续产品入口引用同一份样式入口，不复制样式文件。
   - 阶段 3 模块为原生 ES module（`.js`）；阶段 4 接入 Vite + TypeScript 时可直接 `import` 这些入口，或在迁入 PR 内转换为 `.ts`（导出名与行为不变、同批更新调用方）；不要求阶段 3 提前引入 TypeScript 构建。
3. **相对 URL 约定与预览静态服务**：
   - 页面与展示模块读取内容一律使用相对站点基准的 URL：JSON 业务数据使用 `StreamingAssets/Data/<file>`（如 `new URL('StreamingAssets/Data/<file>', document.baseURI)` 或等价相对解析），非 JSON 资产使用同一前缀下的 `StreamingAssets/<资产相对路径>`（资产目录立项定）；不写前导 `/`、不写死 host 或绝对磁盘路径；与 [阶段 4 Web 基线详细方案](04-web-baseline.md) §3.2 的唯一 URL 前缀 `StreamingAssets/` 一致。
   - 阶段 3 静态预览由 `web/preview/serve.mjs`（仅预览工具、非产品代码）提供本地静态服务：将 URL 前缀 `StreamingAssets/` 只读映射到仓库 `Assets/StreamingAssets/`，规则与阶段 4 §3.2 的 dev 中间件相同——只允许 GET/HEAD，路径归一化后必须留在 `Assets/StreamingAssets/` 内（越界 403），不存在 404，数据响应 `Cache-Control: no-store`，不提供写方法。该服务不建立第二套 URL 约定或数据副本；阶段 4 Vite dev 中间件落地后由它接管开发期映射，`serve.mjs` 不进入产品构建或发布。
   - 预览不从 `web/` 下复制一份 `Data/`；不提交大体积产物；预览页是阶段 3 验收的临时入口，不进入 `web/dist`。
4. **阶段 4 建立 `web/` 后的迁入方式**：
   - 阶段 4 按 [阶段 4 Web 基线详细方案](04-web-baseline.md) §3.1 增加 `web/package.json`、`web/tsconfig.json`、`web/vite.config.ts`、`web/index.html`、`web/src/main.ts` 及 `config/`、`unity/`、`cli/`、`storage/`、`ui/status-overlay.ts` 等壳层文件；阶段 3 的 `web/src/{styles,ui,display,shared}` 留在原位，不搬迁、不复制成第二份。
   - 产品入口 `web/src/main.ts` 通过第 2 条的导出入口装配阶段 3 的界面/展示模块；`web/preview/` 不进入产品入口与 `web/dist`（是否保留作开发预览由阶段 4 决定）。
   - Vite 配置沿用阶段 4 §3.3.1：`base: './'`、dev 中间件映射 `StreamingAssets/`、发布站点只保留一份 `StreamingAssets/`；阶段 3 页面/展示代码不得写死绝对 URL，使迁入后无需改业务代码即可在 dev 与子路径部署下工作。
   - 迁入与集成验证在阶段 4 R4 补验：浏览器加载 `web/` 后，阶段 3 界面状态与展示 PiP 在 Vite 构建/子路径部署下按 §5.2 的 B/A 项回归；阶段 3 静态预览证据保留为 R3 证据，两阶段验收分别记录。

### 3.9 阶段 3 立项结果（2026-12-23，#35/#41）

本节记录阶段 3 进入实施时的立项结论，把 §2.3、§3.8 与 §6.2 的实现默认固化为本次执行口径。

- **立项依据**：负责人在 2026-12-23 指示完成 GitHub milestone「阶段 3 非电业务」；本阶段按该指示与 #19、#84–#86 的已拍板结论落地。阶段 3 退出审查（#40）的结论仍由负责人或非本阶段实现者给出，不在本文代签。
- **范围与模块拆分（U1）**：

| 工作项 | issue | 交付与位置 | 阶段 3 自验 | 留待后续 |
| --- | --- | --- | --- | --- |
| 立项与范围固化 | #35、#41 | 本节、[design/AGENTS.md](AGENTS.md) 索引；机械装配延后登记 | 文档评审、门禁 | — |
| Web 源码落盘与静态预览 | #43 | `web/src/{styles,ui,display,shared}/`、`web/preview/{index.html,preview.js,serve.mjs}`、`web/tools/display/`（离线素材生成工具） | 导出入口可用、`serve.mjs` 只读映射边界、无 Vite/package/dist | 阶段 4 原位迁入 Vite/TS 与 R4 集成补验 |
| 界面模块 | #37 | `web/src/ui/`、`web/src/styles/`、`Assets/StreamingAssets/Data/ui-content.json` | 七状态外壳可达可返回、明暗/响应式、数据驱动、字体离线自托管 | 阶段 5 步骤逻辑、阶段 6/7 电业务、后续登录业务形态 |
| 展示模块 | #36 | `web/src/display/`、`Assets/StreamingAssets/Data/display-items.json`、`Assets/StreamingAssets/Display/`、`web/tools/display/`、`web/src/display/vendor/three/` | GLB 与四类贴图事务加载、材质参数语义、旋转/重置/FOV 缩放、错误重试、释放与过期回调丢弃 | 阶段 8 贴图通道/参数最终定稿后同步复核；阶段 4 集成 |
| 漫游模块 | #42 | `Assets/Scripts/Roam/`、`Assets/StreamingAssets/Data/roam-scenes.json`、相关测试与（如已交付）原创演示场景分块 | 相机运动与碰撞 PlayMode 实测、分块与素材按需加载/卸载、`schemaVersion` 校验 | AA/AB 真实大场景包路线（#5 后续）与漫游 3D 模型运行时加载在路线确定后补验；阶段 4 Web/Unity 集成与性能实测 |
| 机械装配 | #41 | 不在本阶段实现；登记为以阶段 5 步骤 Demo 交付为前置的后续立项 | 范围评审确认未混入 | 步骤驱动的装配/拆解、模式切换与动画录制/回放归阶段 5 之后 |

- **界面范围（U7）**：阶段 3 把阶段 2 七个主状态（载入、欢迎、登录、目录、漫游、任务、展示）做成可交互的静态界面外壳；不接步骤条件/状态机/任务推进，不含电业务字段。登录保持中性占位与错误态视觉，不实现校验、认证、账号或跳转（#86）。漫游/任务状态在 Web 侧只提供 HUD 与宿主占位，Unity 漫游运行时由 #42 交付并在阶段 4 集成。
- **Demo 题材与素材（U1/U3/U6）**：非电业务演示采用公共科普展方向；展示条目使用本项目原创、生成脚本可复跑的「程序化占位资产」（GLB 与 BaseMap/MaskMap/NormalMap/EmissiveMap），随仓库 MIT 许可，不复制参考项目或网络素材；来源与生成脚本记录在 `web/src/display/README.md` 与 `web/tools/display/`。Three.js 选型 `three@0.188.0`（MIT），vendor 于 `web/src/display/vendor/three/` 并保留许可与来源说明，不依赖外网 CDN。
- **字体（#84 落地）**：选用 OFL 1.1 的 Noto Sans SC 中文黑体子集（`@fontsource/noto-sans-sc@5.3.2` 的 chinese-simplified woff2），自托管于 `web/src/styles/fonts/` 并保留许可全文；`web/src/styles/tokens.css` 中 `--font-sans` 首位为 `'Noto Sans SC'`、变量名不改。自阶段 3 起 `web/src/styles/tokens.css` 为产品样式唯一令牌源，阶段 2 样张目录转为评审存档。
- **第三方与许可清单**：three.js 0.188.0（MIT）、Noto Sans SC（OFL 1.1）、Lucide 图标 sprite（ISC，沿用阶段 2 的来源清单）、原创程序化展示资产（项目 MIT）。无新增 Unity 包或 asmdef；`AssetCategory.Model` 已存在于阶段 1 代码（[IAssetService.cs](../../Assets/Scripts/Foundation/Assets/IAssetService.cs)），本阶段不修改底座契约。
- **阶段 3 自验 / 阶段 4 补验分界**：自验 = 模块级静态预览、`serve.mjs` 映射边界、展示 PiP 的加载顺序/贴图/FOV/错误与释放、界面七状态与响应式、C# 漫游模块的 EditMode 与 PlayMode 测试；阶段 4 补验 = Vite 构建与子路径部署下的装配与回归、Electron/WebGL 集成、真实 AA/AB 包与 Unity 运行时联调、WebGL 性能与内存实测。
- **性能/内存目标（U8 立项口径）**：阶段 3 只给可测的模块级下限——静态预览首屏无外网请求；展示条目加载/切换完成后只保留当前条目的模型与贴图资源，关闭或切换后旧条目资源被释放、再次打开无残留脏状态；漫游模块只为当前激活分块与进入触发半径的展品/展板持有资产句柄，离开后释放。WebGL 真机包体、加载耗时与内存峰值在阶段 4/资产路线确定后以实测补齐，当前不写成已验证。
- **未决项回填**：U1 本节固化；U2 采用 §3.8 默认（原生 ESM + 静态预览，阶段 4 原位接管）；U3 three.js 版本已定，AA/AB 路线仍未定（按阶段 1 资产服务最小契约）；U4 见 #41 延后登记；U5 仍由阶段 8 定稿，阶段 3 用 HDRP 打包默认并在展示侧集中定义；U6 采用原创程序化资产 + Noto Sans SC OFL + three.js MIT + Lucide ISC；U7 见上；U8 见上（阶段 4 实测补齐）；U9 `AssetCategory.Model` 已在阶段 1 实现中存在，但阶段 3 展示/漫游均不依赖 Unity 侧运行时 GLB 加载，资产路线另定。

## 4. 依赖与接口契约

### 4.1 阶段间输入输出

| 方向 | 阶段/对象 | 输入（阶段 3 消费） | 输出（阶段 3 提供） | 单一真源与边界 |
| --- | --- | --- | --- | --- |
| 上游 | 阶段 1 底座 | 八项服务契约（数据/相机/输入/资产/音频/场景/CLI/JS-bridge）与通用小件（事件分发、对象池、JSON/文本 IO 等）；JSON 数据走数据服务（§3.4.1）、非 JSON 资产走资产服务（§3.4.4）；常量重映射/取值/路径管理不属阶段 1 小件（§1.4） | 无新增底座服务；阶段 3 不修改底座契约；资产类别补模型（GLB/GLTF，U9）与常量归属缺口先与阶段 1 对齐、按需立 issue | 服务契约定义归阶段 1；阶段 3 只调用，不自行扩展资产类别 |
| 上游 | 阶段 2 UI Mockup | 样式令牌、布局骨架、主要状态样张 | 阶段 3 界面实现按令牌落地；如需新增令牌先在阶段 2 样张登记后再移植，不建并行源 | 视觉/布局单一真源归阶段 2（阶段 4 后由 `web/src/styles/tokens.css` 接管） |
| 下游 | 阶段 4 Web 基线 | 阶段 3 不依赖阶段 4 交付物即可做模块级静态预览自验；交接按 §3.8：阶段 3 模块源码位于 `web/src/{styles,ui,display,shared}`，入口导出稳定，阶段 4 新增 Vite 工程文件并通过 `web/src/main.ts` 装配 | 阶段 3 Web 模块（界面页面、展示模块）与静态预览证据；`web/preview/` 非产品入口 | Vite 壳、Electron、站点 `StreamingAssets/` URL 映射归阶段 4（[阶段 4 Web 基线详细方案](04-web-baseline.md) §3.1/§3.2）；阶段 3 不建第二套前端或第二套 URL 映射 |
| 下游 | 阶段 5 步骤 Demo | 阶段 3 不消费步骤模块；仅登记机械装配依赖 | 无步骤驱动交付；机械装配延后 | 步骤模型、条件、跳转语义单一真源归阶段 5 |
| 下游 | 阶段 6 / 7 电业务与解算 | 不消费；不含电业务 | 无 | 电业务与解算归阶段 6/7；阶段 3 界面可留挂载骨架但不实现其逻辑 |
| 下游 | 阶段 8 Lit 套件 | 展示贴图读取口径与阶段 8 对齐；阶段 3 不复制 Shader/HLSL | 展示侧贴图接入结果作为阶段 8 的消费方样例 | 贴图通道/参数命名/Shader 单一真源归阶段 8（#16/#19） |
| 横向 | 数据与资产 | JSON 业务数据走阶段 1 数据服务（权威根 `Assets/StreamingAssets/Data/`，校验 `schemaVersion`）；非 JSON 文本、图片/视频/GLB 模型走阶段 1 资产服务（模型类别见 U9） | 阶段 3 业务数据文件（若立项新增）与展示/漫游资产引用 | 数据源单一真源为 `Assets/StreamingAssets/Data/`（#6/#13/#19）；资产不建第二份索引 |

### 4.2 阶段 3 不定义的契约（避免重复维护）

- 不定义阶段 1 八项服务的接口签名、事件总线 API、对象池 API、`schemaVersion` 具体数值与数据文件拆分（阶段 1 方案与 #13 授权范围）。
- 不定义 CLI 协议、端口、鉴权、CORS 与 `WebConfig.cliEnabled` 键名/路径的最终定稿（#7/#12/#19 未决）；阶段 3 不消费 CLI 即可完成非电业务，默认开关保持 `false`。
- 不定义步骤三阶段、条件扩展、跳转语义与条件矩阵（阶段 5，见 #14/#19）。
- 不定义 Lit 五变体、共享 HLSL、Editor Inspector 与最终贴图通道常量（阶段 8，见 #10/#16/#17/#19）；展示侧只消费。
- 不定义阶段 4 的 Vite/Electron 打包与部署细节（#18/#19 未决）；阶段 3 只与阶段 4 约定 §3.8 的源码落盘、导出入口、相对 URL 与迁入方式，Vite 配置细节与 `StreamingAssets/` 站点映射规则以 [阶段 4 Web 基线详细方案](04-web-baseline.md) §3.2/§3.3.1 为单一真源。

## 5. 验收标准与验证方法

### 5.1 验收原则

1. 阶段 3 按立项条目验收（#19 交付物第 3 项）：每个纳入模块在立项 issue 中先写清可复现动作与通过判据，再实施；不以“完成开发”代替验收。
2. 下列检查清单是本方案给出的**方法下限**；具体场景、资产与性能目标在立项时确定，不预先编造 Demo 内容。
3. 未在目标环境（浏览器 / Electron / Unity 编辑器）实际执行并留有输出证据的项，一律记为“未验证”，不得写成通过；PTC 下 Unity MCP 不可用时按 §5.3 处理。
4. 截止本文成稿（2026-12-22），阶段 3 尚未实施，全部验收项状态均为“未验证（待实施）”。

### 5.2 检查清单（可复现动作与通过判据）

| 编号 | 模块 | 可复现动作 | 通过判据 | 测试形式 | 当前状态 |
| --- | --- | --- | --- | --- | --- |
| A-01 | 展示 | 打开一个展示条目，观察加载过程与显示时机 | 模型与所需贴图全部就绪前不显示成品模型；全部就绪后一次性显示 | 手动/脚本（看状态事件与渲染） | 未验证（待实施） |
| A-02 | 展示 | 拖拽旋转模型，再重置 | 可旋转且仰角受限、不倒置不翻转；重置回到初始取景（初始视角与初始 FOV） | 手动 + 截图 | 未验证（待实施） |
| A-03 | 展示 | 在画面上缩放，检查相机参数 | 缩放由相机 FOV 数值变化实现且在上下限内；未使用相机 dolly 代替 | 手动/参数断言；代码评审确认未调用 dolly 缩放 | 未验证（待实施） |
| A-04 | 展示 | 四类贴图（BaseMap/MaskMap/NormalMap/EmissiveMap）接入检查 | 四类贴图均被读取并生效；法线强度、金属度/光滑度/AO 的 min/max remap、自发光颜色×贴图×强度、基础色颜色混合（tint blend）与调色（饱和度/明度，RGB→HSV→RGB）语义按 #16/#19 生效；通道命名与阶段 8 单一来源一致 | 对照样例贴图与视觉检查；阶段 8 定稿后复核 | 未验证（待实施） |
| A-05 | 展示 | 缺 GLB / 缺贴图 / 贴图路径错误 / 连续快速切换条目 / 关闭后重开 | 失败进入错误态且不显示半成品、可重试；过期回调不污染新条目；释放后重开无残留资源或监听 | 单元/集成测试或手动清单 | 未验证（待实施） |
| A-06 | 展示 | 检查数据读取与校验 | 条目数据来自 `Assets/StreamingAssets/Data/` 单一源、UTF-8 JSON、英文小写文件名；`schemaVersion` 校验失败有明确处理 | 数据契约检查 + 脚本/手动 | 未验证（待实施） |
| B-01 | 界面 | 对照阶段 2 样张检查页面令牌来源 | 实际页面使用阶段 2 同一套样式令牌与布局骨架，无第二套平行令牌；如有新增，已先在阶段 2 样张登记后再移植 | 代码/样式比对 + 评审 | 未验证（待实施） |
| B-02 | 界面 | 逐一切换立项范围内的界面状态 | 状态均可到达与返回，无空白页或控制台错误；展示/漫游状态能挂载对应模块 | 手动/截图；有测试设施时加自动化 | 未验证（待实施） |
| B-03 | 界面 | 切换明暗两色、横竖屏与不同分辨率；断网加载 | 明暗两色均可用；横竖屏与分辨率自适应不破版；静态字体自托管、断网可显示 | 手动 + 截图 | 未验证（待实施） |
| B-04 | 界面 | 检查数据来源与只读边界 | 可变业务内容来自数据文件并校验 `schemaVersion`；未写死业务内容；运行期不写 StreamingAssets，用户数据写 `PlayerPrefs`/`IndexedDB` | 代码评审 + 手动 | 未验证（待实施） |
| B-05 | 界面 | 检查不含步骤驱动与电业务逻辑；桥接调用 | 未实现步骤条件/步骤状态机与电业务面板；与 Unity 通讯只走阶段 1 JS-bridge 契约 | 代码评审 | 未验证（待实施） |
| B-06 | 界面 / 展示 | 检查 Web 侧源码落盘、导出入口与预览映射（§3.8） | 源码位于 `web/src/{styles,ui,display,shared}`，入口导出可供阶段 4 `main.ts` 装配；预览以相对 `StreamingAssets/...` 读取（JSON 数据在 `StreamingAssets/Data/...`，非 JSON 资产在同一前缀下）且由本地静态服务映射到 `Assets/StreamingAssets/`，无第二套 URL 映射或数据副本；阶段 3 未出现 `web/package.json`、`web/vite.config.*`、`desktop/`、`node_modules/`、`dist/` | 文件清单 + 网络请求日志 + 代码评审 | 未验证（待实施） |
| C-01 | 漫游 | 在立项场景中移动/转向并靠近墙体、展品 | 相机运动受输入服务驱动；相机碰撞体交互生效，不穿墙/穿地；无输入卡死 | 手动/录屏 | 未验证（待实施） |
| C-02 | 漫游 | 进入/离开场景区域，观察加载与卸载 | 大场景包按既定策略加载，展品与展板素材按需加载并在离开后卸载释放；有加载状态反馈 | 日志/资源计数 + 手动 | 未验证（待实施） |
| C-03 | 漫游 | 检查数据与资产来源、许可 | JSON 业务数据只经阶段 1 数据服务并校验 `schemaVersion`；非 JSON 文本、图片/视频、GLB 模型只经阶段 1 资产服务（模型类别见 U9）；不建立第二份素材索引；素材来源与许可已核对并在 PR 记录 | 代码/数据评审 | 未验证（待实施） |
| D-01 | 机械装配 | 检查阶段 3 交付范围与立项 issue | 阶段 3 未混入步骤驱动的装配/拆解与动画录制实现；已登记以阶段 5 为前置的后续立项 issue；阶段 3 退出验收未把机械装配步骤驱动内容计为已完成 | 范围/PR 评审 | 未验证（待实施） |
| G-01 | 门禁 | 运行 `node .github/scripts/check.mjs`；PR 检查 `static-gate` | 本地门禁与 PR `static-gate` 均通过；PR 关联模板 issue（`type/*`、`area/*`、milestone）并含 `Closes #<issue>` 与验证证据 | 命令输出 | 未验证（待实施） |
| G-02 | Unity 编译 | 涉及的 C# 在编辑器中刷新编译并经 MCP 读 Console | 无新增编译错误；`.meta` 由 Unity 生成且配对 | MCP Console 输出/PR 记录 | 未验证（待实施）；PTC 不可用时记未验证 |

### 5.3 验证执行与未验证处理

- **执行顺序**：阶段 3 自验（模块级静态预览/Unity 侧最小场景）→ 阶段 4 R4 对 Web/Electron/URL 映射相关项补验；两类证据分别记录，不混为一次通过。
- **失败即修复**：任一通过判据不满足则该项不通过，不得以“稍后补测”记为通过；补测项写成“未验证”并登记补验条件/归属 issue。
- **PTC / MCP 不可用**：先写可静态检查的代码与设计；Unity 编译、`.meta` 导入与可视化验证记为“未验证”，在 PR 与 issue 中登记补验安排；不因 MCP/包问题跳过验证或降低验收口径（#19 风险段、总体方案 §6.2）。
- **参考实现复用验证**：若采用参考项目代码/资产，采用前在 1222 目标版本做编译/运行小验证，并记录来源、许可与改动（[参考项目复用调研](../research/02-reference-reuse.md) §6、根手册 §3 第 8 条）。

## 6. 风险、未决与应对

### 6.1 风险与应对

| 风险 | 依据 | 应对 |
| --- | --- | --- |
| 阶段 3 排在阶段 4 Web 基线之前，Web UI 与 Three.js 展示缺少 Vite 壳、StreamingAssets 站点 URL 映射与 Electron 宿主，阶段 3 内无法做端到端闭环 | #19 顺序；#13/#18 | 按 J2 做模块级实现 + 静态预览自验，集成闭环列入阶段 4 R4 补验；立项时把自验/补验分开登记；如负责人要求阶段 3 内端到端，须调整阶段依赖，不在阶段 3 私自提前搭建 Web 壳（U2） |
| 阶段 3 排在阶段 5 之前，机械装配依赖步骤模块 | #19 顺序；[初步调研报告](../research/01-initial-research.md) §6.1 第 7 条；[参考项目复用调研](../research/02-reference-reuse.md) §4 未发现可复用实现 | 按 §3.6 显式排除并延后，立项时另立依赖阶段 5 的 issue；不在阶段 3 编造步骤绑定或录制格式 |
| PTC 模式下 Unity MCP 可能不可用，编译、`.meta` 导入、可视化验证无法即时完成 | #19 风险段、总体方案 §6.2 | 先写可静态检查代码与设计；未跑项标“未验证”并登记补验；不因 MCP/包问题跳过验证或写成通过 |
| 参考项目许可风险：仅 1130 有 MIT；Museum 三.js stage 无根许可；业务 UI/字体/环境图不可照搬 | [参考项目复用调研](../research/02-reference-reuse.md) §2、§3、§4、§5 | 1130 优先作起点；复制任何 Museum 或其它项目代码/资产前核对许可并记录；FOV 缩放与贴图语义自研补齐；版本按 #5 选型并记录 |
| 展示 HDRP 贴图口径与阶段 8 最终通道契约可能调整，展示侧与 Shader 侧漂移 | #10/#16/#19 未决项；J3 | 以阶段 8 为单一真源，展示侧只消费；变更时设计与两端实现同批更新（[docs/design/AGENTS.md](AGENTS.md) 第 3 条） |
| 包与资源路线未定：three.js 版本、AA/AB 路线、Cinemachine 是否采用、Highlight 产品与许可均未定（Input System 已按 #82 接入，见 [01-foundation.md](01-foundation.md) §2.3） | #5、#19 未决项；[初步调研报告](../research/01-initial-research.md) §3.2 | 立项时按 #5 由实现侧以编译/运行通过选定并记录；不为未定路线预设接口抽象；AA/AB 未定时按阶段 1 资产服务最小契约实现并记录限制 |
| 大场景与素材在 WebGL 下的加载耗时、内存与性能指标未定，参考实现有已知隐患（VRF AA handle 疑泄漏、`BundleBuilder.sweepStale` 删其它产物、StreamingTextLoader 无缓存/并发策略） | #19 风险段；[参考项目复用调研](../research/02-reference-reuse.md) §3、§4；总体方案 §6.2 | 立项时定义可测的性能/内存下限与包分组约束；复用候选前逐项裁剪加固；复用前不把参考实现的隐患带入 |
| 阶段 3 模块拆分与 Demo 题材未定，验收范围易漂移 | #19；D3 | 进入阶段 3 前必须以立项 issue 固化模块清单、Demo 范围与逐条验收动作，未固化不开工 |

### 6.2 未决项（不在本方案裁决，交由 issue 跟踪）

| 编号 | 未决项 | 影响 | 指向与下一步 |
| --- | --- | --- | --- |
| U1 | 阶段 3 的具体模块拆分、Demo 题材、场景与资产内容、逐条验收标准 | 阶段 3 交付范围与 R3 判据 | 已在阶段 3 立项固化，见 §3.9 与 #35；R3 验收以立项结果为输入 |
| U2 | 阶段 3 Web 侧交付的承载方式：用静态预览自验 + 阶段 4 集成补验，还是其他宿主安排 | 阶段 3 自验边界与阶段 4 接口衔接 | 已在 §3.9 采用 J2/§3.8 默认：原生 ESM 模块 + 静态预览自验，阶段 4 原位接管并补验集成 |
| U3 | AA / AB 路线、大场景包分组方式、three.js 及各第三方包版本与许可 | 漫游大场景包加载、展示依赖与打包 | three.js 已选 `0.188.0`（MIT）并 vendor；AA/AB 路线仍未定（#5 后续），阶段 3 按阶段 1 资产服务最小契约实现并记录限制，见 §3.9 |
| U4 | 机械装配步骤驱动部分与动画录制模式的立项归属、时点与前置 | 机械装配交付时序 | 已在 #41 登记：阶段 3 不实现，以阶段 5 步骤 Demo 交付为前置另行立项 |
| U5 | 展示贴图通道位打包、参数命名与参数语义最终值（如 MaskMap 各通道、Cubemap mip 等） | 展示端材质读取与阶段 8 对齐 | 仍由阶段 8 定稿；阶段 3 展示侧按 HDRP 打包默认集中定义并只消费，阶段 8 定稿后同批复核（J3、§3.9） |
| U6 | 展示/漫游/界面使用的模型、贴图、字体、图标、展品与展板素材来源与许可 | 素材能否入库与再分发 | 已在 §3.9 确立：原创程序化占位资产（项目 MIT）、Noto Sans SC（OFL 1.1）、three.js（MIT）、Lucide 图标（ISC）；未知许可不引入 |
| U7 | 界面模块在阶段 3 实现的状态与页面范围（与阶段 2 样张覆盖下限、阶段 5/6 关系） | 界面模块验收范围 | 已在 §3.9 确认：阶段 2 七个主状态均为静态外壳，不接步骤逻辑、电业务与登录认证 |
| U8 | 大场景/展品/展板的 WebGL 性能、内存与加载耗时验收指标 | 漫游验收判据 | 阶段 3 的可测模块级下限见 §3.9；WebGL 包体/耗时/内存峰值待阶段 4 与资产路线确定后实测补齐，当前记为未验证 |
| U9 | 阶段 1 资产服务拟定资产类别（纹理/音频/视频/文本/Addressable/AssetBundle）未包含模型（GLB/GLTF） | 展示 GLB 与漫游展品模型的资产服务加载契约 | 实现事实：[IAssetService.cs](../../Assets/Scripts/Foundation/Assets/IAssetService.cs) 已有 `AssetCategory.Model`；阶段 3 展示/漫游不依赖 Unity 侧运行时 GLB 加载，真实模型资产路线随 AA/AB 另定（§3.9） |

## 7. 流程与双仓库要求

1. **GitHub 先走**：阶段 3 的每个模块变更都先有 issue（`.github/ISSUE_TEMPLATE/` 模板，带 `type/*`、`area/*` 标签与 milestone），分支命名 `<type>/<slug>`，提交与 PR 标题使用 Conventional Commits 前缀；禁止直接向 `main` 提交或推送（根 [AGENTS.md](../../AGENTS.md) §4.1、[.github/README.md](../../.github/README.md)）。
2. **提交与门禁**：只按显式路径 `git add -- <路径...>`，禁止 `git add .` / `git add -A` / `git commit -a`；提交前运行 `node .github/scripts/check.mjs` 并通过；PR 正文写 `Closes #<issue>`、交付摘要、验证证据与“未验证”项及补验安排；PR 上 `static-gate` 为绿色后按 rebase merge 合并，本地切回 `main` 并 `git pull --ff-only`（根 [AGENTS.md](../../AGENTS.md) §4.1、§5）。
3. **PlasticSCM 后走**：GitHub PR 合并并同步 `main` 后，在同一工作副本对同一批最终文件执行 Plastic checkin；用 `cm status` 查看状态，修改前按需 `cm co <显式路径>`，新文件 `cm add <显式路径>`，禁止 `cm add .` / `cm co .` / `cm undo`；`cm checkin --commentsfile=<UTF-8 说明文件> <显式路径...>`；提交后回读新 changeset 核对路径、`.meta` 配对与最终状态，并在 PR 下补评论记录该 `cs:N`（根 [AGENTS.md](../../AGENTS.md) §4.2、[.agents/skills/dual-repo.md](../../.agents/skills/dual-repo.md)）。
4. **Unity 资产与编辑器**：新增/移动/重命名 `Assets/` 下文件或目录后经 Unity 编辑器或 MCP 刷新并取回 `.meta`，不手写 `.meta`；同一工程同时只保留一个编辑器实例、同一时刻仅一个 agent 独占 Unity MCP（含只读），活动编辑器未关闭时不启动第二个批处理实例（根 [AGENTS.md](../../AGENTS.md) §3 第 4、5 条）。
5. **过程记录与文档**：阶段 3 的待办、待拍板、进度与决策过程只记 GitHub issue，不新建 `TODO.md` / `DECISION.md` / `ROADMAP.md` 等台账；本文与阶段 2/阶段 4/阶段 5/阶段 8 等共享口径的变更须同步更新对应文档与实现（根 [AGENTS.md](../../AGENTS.md) §3 第 11 条、[docs/AGENTS.md](../AGENTS.md) 第 7 条）。
6. **格式与徽章**：新增或修改的文档、脚本、配置统一 UTF-8 无 BOM、LF，Markdown 中文，路径用 `/`，不使用 emoji；由 dsh 产出或提交的文档与 PR 正文末尾保留官方 dsh 徽章及其指向 `https://github.com/deepseek-ai/deepseek-harness` 的链接，代码、日志与 commit message 不塞徽章（根 [AGENTS.md](../../AGENTS.md) §3 第 7、12 条）。
7. **阶段 3 退出（R3）前检查**：阶段 3 立项范围内的交付物与验收证据齐全；门禁与 `static-gate` 通过；Unity 编译/可视化未验证项已如实标注并有补验安排；机械装配延后与阶段 4 集成补验已登记 issue；GitHub 与 PlasticSCM `/main` 同步完成并回读 `cs:N`；具体审查判据见 [审查阶段方案](99-review-stage-plan.md) §3、§4.2。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
