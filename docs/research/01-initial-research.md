# Framework_1222 初步调研报告

- 读者：项目负责人 / 后续 agent
- 类型：初步调研（事实 + 分析 + 建议）
- 权威：本文不是需求或已定设计，不替代 [原始需求](../raw/requirement.md) 与 `docs/design/` 的正式决策。
- 状态：2026-12-22，v0.1，初步扫描，待专题深挖。
- 范围：当前工程与原始需求、参考项目公开概览；未做逐文件代码审计、性能实测、完整构建验证或插件授权核查。

## 1. 结论摘要

1. **当前是一个刚初始化的 Unity 骨架。** 引擎是团结引擎 `2022.3.62t16`（Tuanjie `1.10.4`），使用 URP `14.2.0-t1`；`Assets/` 下没有任何 `.cs`，只有空的 `Framework.Runtime` asmdef 和默认 SampleScene。
2. **原始需求远大于当前基线。** 需求列出 8 个底座服务、8 个业务模块、双端 UI、资源包管线、编辑器扩展和电路解算等；目前均未有对应实现，连 Cinemachine、Input System、Addressables、Highlight 等候选包也尚未安装。
3. **最需要先定的是边界与顺序，而不是先写代码。** 特别是 Windows 的 Web UI 宿主形态、UI 与数据权威的关系、资源加载路线、CLI 的可用平台，以及首期是否包含 VR / 电路解算。
4. **存在一处明显口径张力。** 原始需求的展示模块写“HDRP 管线 Lit 材质标准”，但本工程当前只有 URP 资产与 URP 包，没有 HDRP；需要确认是要 URP Lit，还是仅借用同类 PBR 贴图通道命名。
5. **参考项目价值高但不能照搬。** Framework_1130 与数个同引擎参考项目的文档最成熟；它们分属不同代际、UI 方案与业务耦合，需要先做“取什么 / 不取什么”的对照，再形成本项目设计。

## 2. 调研方法与证据口径

### 2.1 已查

- 原始需求：[requirement.md](../raw/requirement.md)（全文）。
- 工程配置：`ProjectSettings/ProjectVersion.txt`、`ProjectSettings/ProjectSettings.asset`、`ProjectSettings/GraphicsSettings.asset`、`QualitySettings.asset`、`EditorSettings.asset`、`Packages/manifest.json`、`Packages/packages-lock.json`。
- 资产与场景：`Assets/Scenes/SampleScene.scene`、`Assets/Scripts/Framework.Runtime.asmdef`、`Assets/Settings/` 与 `.meta`；Unity MCP 的 editor state、project info、SampleScene hierarchy。
- 参考项目：7 个指定工程的存在性、顶层结构、编辑器版本、`Assets` 下 `.cs` / `.asmdef` 数量，以及各自的 README / overview / architecture 类文档开头；Framework_1130 的架构与改进建议阅读较多。
- 版本控制：GitHub `kuaizhongqiang/Framework_1222` 的初始分支、commit、issue/PR 状态，以及本机 PlasticSCM 工作区的仓库、分支、changeset 和待处理状态。

### 2.2 没做

- 未逐个审计参考项目实现，未验证其文档是否与代码一致；引用的参考结论只代表所读文档与目录快照。
- 未运行 Unity 测试、构建、WebGL 出包、性能基准或 VR 实机验证；初始化时也没有可执行的 C# 测试程序集。
- 未做第三方包版本兼容性、Highlight 具体产品与许可、参考项目代码复用许可的法律审查。

## 3. 当前工程基线（2026-12-22 实读）

### 3.1 引擎与工程设置

| 项目 | 当前值 | 依据 |
| --- | --- | --- |
| 编辑器 | 团结引擎 `2022.3.62t16`，Tuanjie `1.10.4` | `ProjectSettings/ProjectVersion.txt` |
| 渲染管线 | URP `14.2.0-t1`；已绑定 URP 资产 | `Packages/manifest.json`、`GraphicsSettings.asset` |
| 工程名 / 版本 | `Framework_1222` / `0.1.0`；公司名为默认 `DefaultCompany` | `ProjectSettings.asset` |
| 颜色空间 | Linear | `m_ActiveColorSpace: 1` |
| 质量档 | 已配置 Performant / Balanced / High Fidelity 三档；当前选 High Fidelity（索引 2） | `QualitySettings.asset` |
| 默认分辨率 | 独立端 1024 x 768；Web 960 x 600 | `ProjectSettings.asset` |
| 构建场景 | 只有 `Assets/Scenes/SampleScene.scene` | `EditorBuildSettings.asset` |

`SampleScene` 当前有 3 个根对象：`Main Camera`、`Directional Light`、`Global Volume`；没有业务对象或自定义组件。MCP 的 editor state 为 `ready_for_tools`、非编译中、非播放中；场景 hierarchy 与 YAML 一致。

### 3.2 已声明的包与缺口

关键直接依赖（`Packages/manifest.json`）：

- 渲染与 UI：`com.unity.render-pipelines.universal` `14.2.0-t1`、`com.unity.ugui` `1.0.0`、`com.unity.textmeshpro` `3.0.9`、`com.unity.timeline` `1.8.9-t1`。
- 工具与集成：`com.coplaydev.unity-mcp`（git 源，`#main`；锁文件记录解析哈希 `81542a7e86292b5c4c21b1782c5af23b567f45ce`）、`com.unity.collab-proxy` `2.12.4`、Rider / Visual Studio / VS Code 包、`com.unity.visualscripting` `1.9.4`。
- 测试：`com.unity.test-framework` `1.1.33` 已声明，但没有测试程序集，不能把它当作已有测试。

需求或参考文档提到但当前 `manifest.json` **未声明**的候选包包括：Cinemachine、Input System、Addressables、Highlight。它们是否需要、选用哪个具体包和版本，尚未决定。

### 3.3 代码、资产与文档现状

- `Assets/Scripts/` 只有 `Framework.Runtime.asmdef`（程序集名 `Framework.Runtime`），没有任何 C# 文件；`Assembly-CSharp*.csproj` 是 Unity 生成的工程文件，不代表有业务代码。
- `Assets/Settings/` 是模板自带的 URP 管线与渲染器资产；`docs/raw/requirement.md` 是唯一的原始文档。
- 初始化前 GitHub `main` 只有 README 与 LICENSE；Plastic `/main` 在 `cs:1`，本地还有待纳管的 Unity 初始资产和设置变更。本次初始化的目标和结果是把规范、报告与基线整理进同一次双仓库同步。

## 4. 原始需求拆解（摘要）

### 4.1 架构定位

- 目标产品类型：教学 / 展示 / 简单任务 / 漫游；以通用框架服务多种产品，而不是单一业务应用。
- 平台：Windows、WebGL、VR；原文说“目前主要考虑 Windows / WebGL”，VR 是范围但优先级和阶段未定。
- 渲染管线：URP。第三方插件：Highlight（具体产品、版本和用途待确认）。

### 4.2 底座服务（8 项）

| 服务 | 原始需求中的职责要点 | 初始缺口 / 需明确 |
| --- | --- | --- |
| 数据服务 | 读写 JSON、持有数据、对外获取、唯一权威来源 | 无实现；数据 schema、保存位置、Web 端是否读取同一数据未定 |
| 相机服务 | 保证相机与 CinemachineBrain 的唯一性/存在性；唯一主相机入口；背景与 BrainBlend | 无实现，Cinemachine 未装；与输入模块的相机控制套件边界未定 |
| 输入服务 | 注册交互物体；轮询输入并输出事件；鼠标键盘；管理 fps / focus / third 相机套件 | 无实现；Input System / 旧输入方案未选，跨平台映射未定 |
| 资产服务 | 管理 StreamingAssets 下图片、视频、AA / AB、音频；加载/卸载；唯一资产接口与事件 | 无实现，Addressables 未装；AA 与 AB 是否都要、分组规则和产物位置未定 |
| 音频服务 | 管理轨道、播放状态和混合 | 无实现，音源、混音规格、是否需第三方库未定 |
| 场景服务 | 唯一场景入口；场景状态/列表；资产加载后的同步/异步加载，增删切换及事件 | 无实现；当前只有默认 SampleScene；启动场景与常驻服务结构未定 |
| CLI 服务 | 鉴权、通讯事件、管理本地 cli.exe 生命周期 | 无实现；协议、宿主形态、WebGL 侧不可直接启动本地进程的边界未定 |
| JS-bridge 服务 | 桥接前端 JS 与 Unity 通讯 | 无实现；WebGL 下用何种桥、Windows Web UI 是否同栈、消息契约未定 |

### 4.3 业务模块（8 项）

| 模块 | 原始需求中的要点 | 初步观察 |
| --- | --- | --- |
| 基础模块 | 事件分发中心；动态物体 Mono 的 root 管理；常量重映射、取值、路径管理 | 要与底座的数据 / 资产 / 场景服务划清职责 |
| 界面模块 | Windows/WebGL 用 HTML/CSS/JS 的 Web UI；VR 用 Unity UI；权威样式、适配、字体、明暗；状态：载入/欢迎/登录/目录/漫游/任务/展示 | UI 双实现和状态机范围大；Windows 的 Web UI 宿主未写；各状态对应页面未列全 |
| 展示模块 | WebGL + Windows 的画中画展示，Three.js 渲染；GLB 白模 + 贴图；预加载；旋转、FOV 缩放 | 与 URP/HDRP 描述存在冲突；“HDRP 材质标准”需要澄清；预加载策略与资源服务关系未定 |
| 步骤模块 | 线性单步；管理-进程-步骤-阶段；StepManager 静态实例；prepare/waiting/complete；多种触发条件 | 被多个业务模块复用；数据结构、执行、条件扩展方式、取消/跳过规则尚无设计 |
| 漫游模块 | 相机运动 + 碰撞交互；大场景分包、展品与展板素材按需加载 | 与相机、输入、资产、场景服务强相关；规模和碰撞实现未定 |
| 电路接线 | 元器件自动摆放/自主接线；同平面移动与碰撞；线寻路减少穿插；规范命名；增删元件/线，自动与指定路径 | 几何、图数据和交互耦合；与步骤和电路解算的接口待设计 |
| 电路解算 | 三相电路、电源电压可调、按实际拓扑计算接点电压/电流/相位；覆盖电源、开关、继电器、RLC、电机、仪表等 | 专业度与工作量最高；交流稳态/瞬态、机械动作模型、故障态与数值方法均未定 |
| 机械装配 | 基于步骤模块的装配 / 拆解，可切换模式，录制全套动画 | 录制、回放、模式切换及编辑工具的具体边界未定 |

### 4.4 编辑器与工程化

- 编辑器扩展至少包含工具、初始化、构建三类；资源包要支持 AA / AB 的全量构建与分组构建，项目要执行默认构建管线。
- 需求强调 GitHub + Plastic 双仓库、PR / issue / milestone 模板、必须跑门禁、按路径维护 AGENTS.md。
- 原始需求只给了原则与目标，没有给出各服务的接口、数据字段、消息格式、验收用例与阶段计划；这些需要后续设计，不应从本次调研擅自补全。

## 5. 参考项目初扫

下面是 2026-12-22 的浅层快照。文件数来自各工程 `Assets/**/*.cs` 与 `*.asmdef`，只表示规模，不代表质量或可直接复用度。

| 参考项目 | 快照 | 定位与可借鉴线索 | 注意 |
| --- | --- | --- | --- |
| `Framework_1130` | 团结 `2022.3.62t16`；223 个 `.cs`，19 个 asmdef；文档体系成熟 | 同引擎、最接近的上一代框架；`Assets/Framework/Docs/` 有 overview、architecture、Research、design、acceptance。可借鉴其双通道纪律、调研方法和分层经验 | 已高度演进，部分机制属于其自身需求；不能照搬为 1222 设计，需核对当前代码 |
| `VRFInstallationCommissioningTrainingSimulation/trunk` | 团结 `2022.3.62t16`；310 个 `.cs`，7 个 asmdef | 多联机（VRF）空调安装调试仿真实训；文档含 architecture、structure、data、bundle 等；可对照步骤式任务流程、编辑器构建、数据组织 | 业务、模型和步骤条件与 VRF 产品耦合；UI 与业务不是本项目模板 |
| `MCV_Module_0928` | `2022.3.53f1c1`；188 个 `.cs`，4 个 asmdef | 较成熟的 MVC / MCV 框架底座，文档按 design / manuals / release 分类；可用于理解框架代际和宿主复用方式 | 引擎版本低于本工程；带特定宿主形态与同步流程，需先确认可迁移部分 |
| `HumanAnatomyVirtualTraining_2026_v1` | `2022.3.53f1c1`；171 个 `.cs`，8 个 asmdef | 人体展示实训，根目录有《Unity 代码风格框架-设计方法论》；对生命周期显式化、职责边界有讨论 | 顶层未见统一文档目录；方法论是通用建议，未逐条验证其落地 |
| `Low-voltageElectricalSimulationSoftware` | `2022.3.53f1c1`；293 个 `.cs`，7 个 asmdef | 低压电器仿真，Docs 含 Steps、Data、UI、BundlePipeline 等；是电路接线/解算与步骤、资源管线的重要参考 | 业务模型重；引擎旧版；具体电路模型与 UI 不能直接移用 |
| `MechanicalDesignManufacturingAutomationVirtualMuseum` | 顶层为混合工程；概览写 Tuanjie `2022.3.62t16`、URP | Web 端界面 + Vite / TypeScript + Three.js 简单展示 + Unity WebGL 复杂漫游；适合作为 Web / Unity 分工、桥与发布参考 | UI 全在 Web、Unity 不做 UI，与本项目 VR 的 Unity UI 方向不同 |
| `RehabilitationProject_TK_2027` | 团结 `2022.3.62t16`；113 个 `.cs`，3 个 asmdef | 康复训练改造；URP、web 前端、数据与步骤设计、CLI 等目录齐；文档列举了数据 schema、协议等经验 | 强依赖业务与重构前工程；参考体系不等于本项目设计 |

### 5.1 可以从参考体系学习的共同点

- **先文档与契约、再代码**：较成熟的参考项目都记录了架构、现状、设计边界、坑和验收，而不是只在代码注释里留线索。
- **机械门禁与单一真源**：多处文档提到 schema、sample selftest、契约测试、哈希对账或静态门禁，减少“文档与两端行为漂移”。本工程先建立最小文档 / 仓库门禁是合理起点。
- **代际连续性**：多个参考项目在文档中强调事件、步骤机、数据访问和宿主复用；但不同代际的命名、程序集、引擎版本、UI 路线不同，应采用前先做差异表。
- **只读参考、不要复制**：资料量很大且会继续变化；报告只给索引，后续调研要引用具体文件与日期。

## 6. 主要发现、风险与待澄清项

以下均为**分析或建议**，不是已定方案。

### 6.1 关键风险

1. **范围过大而基线近乎空白。** 8 个底座 + 8 个业务模块会跨资源、UI、跨端通讯、数值仿真和编辑器多个专业域。建议先选一条可验证的端到端纵切（例如启动、配置数据、一个简单场景和一个交互步骤），而不是同时铺开全部服务；纵切范围需负责人确认。
2. **平台与 UI 架构未闭合。** Windows 也要求用 Web UI，但宿主未说明是浏览器、桌面壳还是其他；WebGL 的 JS 桥与 Windows 的宿主桥是否相同未定；VR 又要使用 Unity UI。这直接影响输入、资源、场景、通讯和测试矩阵。
3. **包与需求不齐。** 原始需求提 CinemachineBrain、AA/AB、Highlight、输入套件；当前未安装对应包。先确定是否需要以及选型（含 Tuanjie 兼容版本）再设计接口，避免空写抽象或造成版本漂移；`unity-mcp` 是 Git `#main` 依赖，更新时应连同锁文件评审。
4. **展示材质的管线口径冲突。** `requirement.md` 展示模块说贴图采用“标准 Unity HDRP 管线 Lit 材质标准”，而工程只有 URP；需要负责人确认目标贴图约定及是否存在 HDRP 计划。不能把这个矛盾当成已定设计。
5. **电路解算缺少物理规格。** 三相交流的稳态/瞬态范围、开关与继电器动作序列、电机模型、数值精度与故障态未定；这比 UI 框架更依赖领域口径。应先单独做预研和样例矩阵，不宜在底座未清晰时直接编码。
6. **数据唯一权威与多端消费的关系待定。** 原始需求把数据服务定为唯一权威，但 Web UI 与 Three.js 展示也要使用数据；哪些数据由 Web 读取、哪些经 Unity 代理、如何校验版本，尚未明确。
7. **步骤模块是多个模块的共同依赖。** 展示、漫游、电路接线、机械装配都涉及步骤或交互条件；其数据模型和扩展方式会影响多个模块。建议优先做它的边界调研，而不是各业务各自定义一套。
8. **参考项目不是现成答案。** 它们来自不同代际和业务，文档中的“已做”与“计划”混杂，且有的文档存在历史一致性债。直接复制会带入旧假设。

### 6.2 需负责人确认的问题（按优先级的建议）

1. Windows / WebGL / VR 的首期交付顺序是什么？VR 是否在首期范围内？是否有目标硬件与 WebGL 性能约束？
2. Windows 上 Web UI 的宿主形态是什么（浏览器 / Electron / 其他）？Web 与 Unity 的部署关系与通讯方式有偏好吗？
3. 本期要用的第三方插件确切名称、版本、用途与许可？特别是 “Highlight”。
4. 相机与输入使用 Cinemachine / Input System 的哪一版本、哪套输入方案？相机服务与输入服务的控制套件边界如何划？
5. 资源服务是否同时支持 AA 与 AB？哪些资产走哪条链？资源分组、加载、卸载与远程/本地策略由谁定？
6. 数据服务的 JSON 快照边界、保存位置、schema 版本、读写权限和 Web 共读方式是什么？“唯一权威”在跨端的具体含义？
7. CLI 的进程由谁启动、协议与鉴权方式是什么？Windows / WebGL 各如何降级？`assistant/` 的定位又是什么？
8. 步骤模块是否应作为第一个要设计的基础业务？哪些交互条件必须先支持？
9. 电路解算要做到哪一层（稳态 / 暂态 / 动作逻辑、精度、元件模型），与接线几何的接口是什么？
10. “HDRP Lit 材质标准”是否应改为 URP Lit 约定？展示贴图通道（base / mask / normal / emission）是否有既定规范可给？
11. 原始需求未提 `assistant/` 的功能；这个顶层目录的职责、输入输出与依赖是什么？

## 7. 建议的下一步（待确认后执行）

1. 把上述待澄清问题整理成 GitHub `type/decision` issue（`status/待拍板`），一次只问一个可回答的问题；不要先写代码倒逼决定。
2. 做 3 个专题对照，而不是全量阅读：步骤与交互（VRF / 1130 / Rehab）、资源与 web 桥（Low-voltage / Museum / 1130）、数据与构建管线（1130 / Rehab）。每项产出“借什么 / 改什么 / 不借什么 / 证据”。
3. 选定一个最小纵切并写验收；先验证能在目标平台启动、得到数据、加载一个场景或步骤，再扩展 8 个服务与 8 个模块。
4. 后续补齐可执行门禁与 Unity 测试集；当前 `static-gate` 只检查文档 / 仓库结构，不代替编译、运行和性能验证。

## 8. 已查证据清单

- [原始需求](../raw/requirement.md)
- `ProjectSettings/ProjectVersion.txt`、`ProjectSettings/ProjectSettings.asset`、`ProjectSettings/GraphicsSettings.asset`、`ProjectSettings/QualitySettings.asset`、`ProjectSettings/EditorBuildSettings.asset`
- `Packages/manifest.json`、`Packages/packages-lock.json`
- `Assets/Scripts/Framework.Runtime.asmdef`、`Assets/Scenes/SampleScene.scene`、`Assets/Settings/`
- 参考项目概览：`Framework_1130/Assets/Framework/Docs/overview.md`、`architecture.md`、`Research/05-综合分析与改进建议.md`；`VRFInstallationCommissioningTrainingSimulation/trunk/docs/overview.md`；`MCV_Module_0928/Docs/README.md`；`Low-voltageElectricalSimulationSoftware/Docs/README.md`；`MechanicalDesignManufacturingAutomationVirtualMuseum/docs/overview.md`；`RehabilitationProject_TK_2027/docs/overview.md`；`HumanAnatomyVirtualTraining_2026_v1/Unity代码风格框架-设计方法论.md`。
- GitHub 仓库 `kuaizhongqiang/Framework_1222` 与 Plastic 工作区状态（2026-12-22 只读查询）。