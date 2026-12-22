# 参考项目可直接复用调研（简版）

- 读者：项目负责人 / 后续 agent
- 类型：调研（只读扫描 + 初步复用判断，不是设计决定）
- 权威：只作为选型线索；采用前需确认模块范围、依赖与许可，并按 GitHub issue 记录。需求依据：[原始需求](../raw/requirement.md)；初始化基线见 [01-initial-research.md](01-initial-research.md)。
- 状态：2026-12-22，v0.1；7 个参考项目并行只读扫描，随后抽查关键路径是否存在。全部为静态阅读，未编译、未运行、未导入资产，也未做完整许可审查。
- 路径口径：候选路径相对于所属参考项目根；简称：`1130` = Framework_1130，`VRF` = VRFInstallationCommissioningTrainingSimulation/trunk，`MCV` = MCV_Module_0928，`Low-voltage` = Low-voltageElectricalSimulationSoftware，`Museum` = MechanicalDesignManufacturingAutomationVirtualMuseum，`Rehab` = RehabilitationProject_TK_2027，`Human` = HumanAnatomyVirtualTraining_2026_v1。

## 1. 先看结论

1. **没有一个参考项目可以整包直接搬。** 可复用的底座通常是空壳或与业务、旧包版本、特定 UI 路线强耦合；确认能“直接拿来”的只有独立小件和工具。
2. **技术上达到 A 档（可直接复制或只改 namespace / 日志 / 路径）的主要有：** 三处同源的 EventBus、MCV/VRF 的对象池、JSON 读写小工具、Rehab 的文本加载器与零依赖 CLI 服务、VRF/Low-voltage 的 `BundleBuilder`、Rehab/Museum 的 WebGL 加载器、`BridgeEmit.jslib`、Rehab 的零依赖静态服务器。它们只是起点，不是成品框架。
3. **真正值钱的重型模块基本是 B 档，先记首选入口：** 步骤先看 1130 `StepRunner`（次级 VRF/MCV/Rehab/Low-voltage 的 StepManager）；电路解算看 1130 `Experiment/CircuitMin2D/CircuitCore`，接线寻路看同目录 `WireGeometry`；展示看 Museum/1130 的 Three.js stage；CLI/桥协议看 Rehab/1130。采用前都要按目标版本实测。
4. **两个重要纠偏。** `Low-voltage` 主要是器件认知、测量与考核，**没有电路解算或自动接线寻路实现**；1130 的电路与接线代码在 `Assets/Experiment/`，是实验原型，不是生产管线。
5. **许可风险必须先说清。** 本次仅在 `1130` 根目录发现 MIT LICENSE；其余 6 个参考项目根目录未发现 LICENSE / ThirdPartyNotices（部分目录有第三方插件许可），未知即不能默认复制或再分发。技术上能拿不等于已获授权。

## 2. 项目速览与技术分级

分级口径：**A** = 独立、小、通用，可复制后只改 namespace / 日志 / 路径就尝试使用；**B** = 有真实实现或完整思路，但需裁剪、补包、替换业务依赖后才能用；**C** = 只借概念或文档。A 是静态结构判断，不代表已编译或在 Tuanjie 2022.3.62t16 验证。

| 项目 | 本次复用结论 | 许可 |
| --- | --- | --- |
| `1130` | 同引擎最成熟；步骤系统、Three.js 展示、Web UI 数据驱动渲染、CLI/桥、WebGL 发布验证均有可用线索；另有 CircuitCore / WireGeometry 实验。数据、场景、音频等底座仍为空壳。 | MIT（根目录） |
| `VRF` | 步骤、相机/输入、AA/AB 管理与编辑构建是主要 B 级来源；有几个可独立拿走的小件。大多数管理器与 VRF 业务数据、UI、动画绑定。 | 根目录未发现 |
| `MCV` | 通用小件较多（EventBus、对象池、JSON 读写、编辑器小工具）；相机/输入/交互/步骤是较老的实现，需改依赖与业务层。 | 根目录未发现 |
| `Low-voltage` | 名称像电路产品，实际没有解算/自动接线；可拿 `BundleBuilder`/`EventBus`，其余是接线绘制、端子配对、步骤和测量教学交互的 B 级素材。 | 根目录未发现 |
| `Museum` | WebGL 加载器是唯一 A 级小件；Three.js 检视、桥、GLB 校验、单源分发、发布工具多为 B 级。Web UI 与六厅内容是业务专属。 | 根目录未发现 |
| `Rehab` | CLI 协议/客户端、loader、BridgeEmit、静态服务器、文本加载器等 A 级小件较多；桥业务层、数据生成与构建发布需大改。 | 根目录未发现 |
| `Human` | 未发现 A 级；相机、交互注册、UGUI/TMP 工具、TMP 字体工具与 ProjectInitializer 可作 B 级原型。 | 根目录未发现 |

## 3. A 级：可直接拿取的小件

| 用途 | 首选候选（项目：相对路径） | 能直接用的是什么 | 复制前注意 |
| --- | --- | --- | --- |
| 事件分发 | 1130：`Assets/Framework/Commen/Events/EventBus.cs`；MCV/VRF：`Assets/Scripts/Event/EventBus.cs` | 约 90 行泛型静态发布/订阅；锁、快照派发、订阅去重、异常隔离 | 三处同源，选一份；改 namespace 与日志；静态订阅需 `OnDestroy` 退订 / `Clear` |
| 对象池 | MCV/VRF：`Assets/Scripts/Utils/Pool/{GameObjectPool,ObjectPoolMgr,PooledObject,IPoolable}.cs` | 预热、上限、`Spawn/Despawn`、归属防误还、`OnSpawn/OnDespawn` | 依赖日志小门面；只处理 GameObject。MCV 与 VRF 选一份 |
| JSON IO | MCV：`Assets/Scripts/Models/JsonReaderWriter.cs`；VRF/1130/Low-voltage 有同类文件 | 泛型异步读、`UnityWebRequest` WebGL 路线、运行时写保护 | 需 Newtonsoft.Json；路径写死 `StreamingAssets/Data/`；WebGL 写入不落盘；它只是 IO，不是数据服务 |
| StreamingAssets 文本读取 | Rehab：`Assets/Scripts/Managers/StreamingTextLoader.cs` | 桌面 `File` / WebGL `UnityWebRequest` 自动分派，错误可回传 | 只读文本，无缓存/并发策略；需补数据 schema 与持有 |
| 编辑器 AB 构建 | VRF / Low-voltage：`Assets/Editor/Common/BundleBuilder.cs` | 仅依赖 UnityEditor；Temp 构建后只拷 bundle、可多目录一次构建并返回结果 | 改 namespace；固定 Chunk 压缩；`sweepStale` 会删除目标目录其它产物；未验证 WebGL 实包 |
| CLI 本地服务协议 | Rehab：`cli/src/service.ts` + `cli/src/client.ts` | 仅 `node:http` + fetch：command/result/event 队列、cursor/state、X-Auth 头，约 200 行 | 端口、环境变量、默认口令需重命名/更换；只宜 loopback；数组无上限，未压测 |
| WebGL 加载器 | Rehab：`web/src/unity/loader.ts`；Museum 同名路径有同源实现 | 先探 `createTuanjieInstance` 再退 Unity；build-info、缓存戳、超时、Abort、dispose | 依赖 `unity/<key>/build-info.json` 约定；需浏览器实测；加载器不等于展示器 |
| JS→Unity 上行 | Rehab：`Assets/Plugins/WebGL/BridgeEmit.jslib`；1130 有同类文件 | 20 多行：`UTF8ToString` 后调用 window 回调，无接收者只告警 | 导出函数名/window 键须与 C# 协议同批改；仅 WebGL；消息表要自己定 |
| 本机静态服务器 | Rehab：`desktop/server.mjs` | 零第三方依赖；MIME、Range、缓存头、路径穿越防护、端口重试 | 去掉项目目录/端口假设；Electron 层可不要；未运行验证 |

还有少量同样简单的工具未单列（如 1130 `cli/src/core/ring.mjs`、`ndjson.mjs`，MCV/VRF 的 `UILayoutRebuilder.cs`）；按模块需要再取用，不必现在复制。

## 4. B 级：按需求模块看首选入口

| 需求域 | 首选参考与路径 | 可复用价值 | 不能直接用的原因 |
| --- | --- | --- | --- |
| 相机 / 输入 | 1130：`Assets/Framework/Commen/Managers/CameraManager.cs`、`Assets/Framework/Components/Input/{InputControllerBase,FpsInputController}.cs`、`Assets/Framework/Components/Camera/FocusRotationControl.cs`；MCV/VRF：`Assets/Scripts/Managers/GlobalCameraMgr.cs`、`Assets/Scripts/InputController/` | 主相机唯一化、CinemachineBrain 切换/Blend、聚焦环绕、FPS、滚轮 FOV、背景板等已有实现或完整思路 | 1222 未装 Cinemachine/Input System，各参考版本还不一致；耦合 `StepCameraMode`/RuntimeServices/业务；FPS 有 Starter Assets 来源，许可待核；`third` 控制器不全 |
| 数据 / 资产 / 场景 / 音频 | 数据：Rehab `tools/data/build-data.mjs`、1130 `GlobalDataMgr`（仅看思路）；资产：VRF/MCV `Assets/Scripts/Managers/GlobalAddressableMgr.cs`；场景：VRF `Assets/Scripts/Managers/GlobalSceneMgr.cs`；音频：MCV/VRF `Assets/Scripts/Managers/GlobalAudioMgr.cs` | 可看 AA/AB/Default 三链、schema 校验、场景增删切换、包分组和懒加载的已有设计 | 这些管理器普遍写死业务数据类型/clip 事件/UI/固定目录；VRF AA handle 疑泄漏；没有完整通用数据服务、音频 Mixer 服务；Low-voltage/Rehab 的 JSON/文本小件只是 IO，需自建持有与验证 |
| CLI / 桥 | A 级件见 §3；协议参考 Rehab：`Assets/Scripts/Bridge/{BridgeProtocol,BridgeBehaviour}.cs`、`csharp/Rehab.CliClient/CliServerClient.cs`、`web/src/unity/bridge.ts`、`web/src/contracts/index.ts`；1130：`Assets/Framework/Commen/Managers/ConnectionManager.cs`、`Assets/Framework/Commen/Bridge/BridgeProtocol.cs` | 信封、handler 注册、幂等回执、节流/统计、Unity 轮询、Electron 代理均有闭环样本 | 消息词表都是各自业务；需重写契约与命名；C# 客户端需重编 DLL；Electron 代理仅桌面宿主可用 |
| 界面 | Web UI：1130 `web/src/ui-schema/{loader,render,types}.ts`、`ui-mockups/tokens.css`；Unity UI：Human `Assets/Script/UI/{UICanvasBase,UIPanelBase}.cs`、`Assets/Editor/TmpTool.cs` | 1130 有设计令牌 + 数据驱动 schema 校验/渲染；Human 有 UGUI 面板注册、懒加载、CanvasGroup 淡入与 TMP 静态字体字符收集 | 1130 Web 仅深色实走、未见字体打包；不能覆盖 VR 的 Unity UI。Human 工具依赖业务路径、Highlight、旧式全局单例；没有现成的 Unity UI 通用组件库 |
| 展示 / 画中画 | Museum：`web/src/viewer/stage.ts`、`viewer/sidecar.ts`；1130：`web/src/stage/threeStage.ts`、`stage/sidecar.ts` | GLB 白模 + 按材质名后贴 baseColor/normal/ORM/emissive、等待贴图上屏、包围盒取景、自动旋转、按需渲染、dispose、sidecar | 需要 three 0.169 及自己的 GLB/贴图约定；两者都只有 OrbitControls 的 dolly，不是 FOV 缩放；业务 UI/文案与环境图来源需处理；HDRP 材质口径未确认 |
| 步骤 | 1130：`Assets/Framework/Commen/Steps/{StepRunner,StepValidator,StepConditionRegistry}.cs`、`Assets/Framework/Commen/Steps/Binding/StepBinder.cs`、`Assets/Editor/StepSystem/StepSpecImporter.cs`；对照 VRF/MCV/Rehab/Low-voltage 的 `StepManager` | 1130 是较完整的纯 C# 状态机 + 验证/条件注册/绑定 + 编辑器生成器/测试；其他项目有可对照的三阶段、打断、跳转/回退样例 | 1130 仍耦合 EventBus、Bridge、Cinemachine/InputSystem；条件数有限；测试没有在 1222 跑过；低电压文档残留了不存在的条件；只能抽最小集适配 |
| 电路接线 | 1130：`Assets/Experiment/CircuitMin2D/WireGeometry/`；Low-voltage：`Assets/Scripts/Objects/Tools/LineDraw.cs`、`Assets/Scripts/Managers/ElementManagerBase.cs`、`Assets/Scripts/Steps/Conditions/ConditionLineConnect.cs`、端子配对类 | 1130 有零 Unity 依赖的网格 A* 正交折线、障碍和已有路径；Low-voltage 有控制点样条画线 Mesh、点对点接线判定、端子命名 | 1130 是实验目录，3D 只是把路径抬到某一层，不是真 3D 避让；Low-voltage 无自动摆位、寻路、完整增删；带 UI/交互/高光依赖 |
| 电路解算 | 1130：`Assets/Experiment/CircuitMin2D/CircuitCore/`（`CircuitCore.asmdef` 的 `noEngineReferences` 为 true；含 `Solver/CircuitSession.cs`、`Elements/ElementRegistry.cs`、`Solver/MnaBuilder.cs`） | 纯 C# 的复数 MNA 原型；有拓扑/事件/诊断/故障注入/netlist 与多种元件登记，包含三相电源、开关/接触器/继电器、RLC、三相电机等 | 在 `Experiment/` 未定稿；缺万用表/示波器/功耗表等独立元件；精度、稳态/暂态边界、动作语义未验证；Low-voltage 完全无解算实现 |
| 机械装配 | 未发现可复用实现 | 仅可待步骤模块选定后复用其阶段/条件机制 | 7 个项目均未发现装配/拆装、动画录制回放模块 |
| 发布 / 工程工具 | 1130：`web/scripts/{publish-unity,verify-webgl}.mjs`；Rehab：`tools/unity/publish-webgl.mjs`；Museum：`tools/check-events.mjs`、`tools/unity/publish.mjs`；Human：`Assets/Editor/ProjectInitializer/` | WebGL 产物校验、哈希/缓存戳、桥两侧词表静态比较、GLB/sidecar 校验、发布落位、目录/孤立 .meta 统计 | 路径、业务 schema、包名、端口均写死；`ProjectInitializer` 的清理入口可能删除真实文件，只能先借只读分析；未跑测试 |

## 5. 容易被“可复用”误伤的项

- **不要把 `GlobalDataMgr` / `GlobalAddressableMgr` / `GlobalAssetsMgr` 当通用底座复制。** 它们绑定业务数据、UI、场景事件或固定目录，且部分有已知生命周期/泄漏隐患；它们是“需求参考”，不是可插拔组件。
- **以代码为准，不要信过期文档。** VRF 文档列出的部分条件没有实现；MCV 的架构文档提到代码中不存在的适配层；参考项目的计划/已完成状态混杂。
- **UI 与展示要按平台拆开。** 1130/Museum/Rehab 的 Web UI 是业务专属且只覆盖 Web；不能代替 VR 的 Unity UI/TMP。Museum 的 Three.js 检视器可作展示模块基础，但缺 FOV 缩放；不能照搬其六厅 UI、字体或环境图授权。
- **许可不是代码问题。** 仅 1130 有 MIT；其余 6 个未发现根许可。HighlightPlus、AVProVideo、Starter Assets 等第三方插件的许可需要单独核对；未知许可的模型/字体/视频不随代码一起复制。
- **不要整文件复制含凭据的参考文件。** 部分参考工程有硬编码凭据字段；本报告不复述其值或路径，请勿复制，并把相关轮换交由负责人单独处理。
- **没有现成可用的音频服务、机械装配模块或完整通用数据/场景服务。** 这些应设计自研，最多借接口分类与经验。

## 6. 怎么用这份报告

- 当任务真正进入某模块时，再按 §3/§4 找到 1–2 个候选做小验证（先编译/测试，再决定是否采用）；不要一次性移植整个参考项目。首要切入点：步骤 → 1130 `StepRunner`；CLI/WebGL → Rehab A 级件；展示 → Museum stage；电路 → 1130 实验目录。
- 任何采用决定、依赖版本、后续深挖任务都记录到 GitHub Issues / Milestone；本报告只做“去哪里找、能不能直接拿”的基础素材，不维护 TODO 或决策台账。
