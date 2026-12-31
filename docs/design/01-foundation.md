# 阶段 1 底座详细方案

- 读者：项目负责人、阶段 1 实施 agent、后续阶段（2–8）实施 agent、方案审查 agent 与 PR 评审者
- 类型：实施方案（阶段 1 详细方案）；把 #19 与已关闭决策 issue 的已拍板口径细化为可执行步骤、接口契约与验收方法，不新增已拍板技术决策
- 权威范围：已拍板口径以 [GitHub #19 首轮实施方案（简版）](https://github.com/kuaizhongqiang/Framework_1222/issues/19) 正文及 2026-12-22 Owner 评论、已关闭决策 issue #4–#10、#12–#18、负责人 2026-12-22 口述补充（F-12，见 §2.1）为准；总体编排见 [总体方案](00-overall-plan.md)，审查判据见 [审查阶段方案](99-review-stage-plan.md)，原始职责见 [requirement.md](../raw/requirement.md) §底座。文中标注“已拍板”的内容来自上述 issue 与负责人口述补充；标注“拟定”的接口签名、数据结构、目录约定、场景/预制体路径与命名、组件字段、默认值与键名均为本方案提出的实现默认，须经 R0 方案审查并在实现首次改动时确认，不代表负责人已拍板
- 状态：2026-12-23，v1.3；阶段 1 底座已实施（首轮、#78 服务基类/生命周期/静态门面返工、#80 场景切换与常驻结构修正、#82 输入服务接入新 Input System）；验证结果与未验证项见 §5
- 适用平台：Windows / WebGL（现阶段不做 VR，唯一运行技术栈按 WebGL 路线；Electron Windows EXE 壳由阶段 4 交付，与远程 Web 共用同一份 Web/WebGL 内容）
- 不适用范围：VR 的 Unity UI（WebGL/Windows 走 Web UI）；`assistant/` 首版实现；UI Mockup 与界面模块；展示、步骤、漫游、电路接线、电路解算、机械装配等业务模块；`web/` Vite 壳、`desktop/` Electron 壳与 WebGL 构建发布（阶段 4）；电路瞬态与示波器；Demo 题材、场景内容与业务数据 schema（#19 明示进入对应阶段再定）
- 依赖：#19 与 #4–#10、#12–#18；[总体方案](00-overall-plan.md)、[审查阶段方案](99-review-stage-plan.md)；[原始需求](../raw/requirement.md) §底座；[初步调研报告](../research/01-initial-research.md)、[参考项目复用调研](../research/02-reference-reuse.md)；根 [AGENTS.md](../../AGENTS.md)、[docs/AGENTS.md](../AGENTS.md)、[docs/design/AGENTS.md](AGENTS.md)、[Assets/Scripts/AGENTS.md](../../Assets/Scripts/AGENTS.md)；当前 `Assets/Scripts/Framework.Runtime.asmdef` 与 `Packages/manifest.json`、`Packages/packages-lock.json`

## 1. 目标与边界

### 1.1 目标

按 #19 第 1 阶段口径，交付 Framework_1222 的底座：原始需求列出的八项全局服务（数据、相机、输入、资产、音频、场景、CLI、JS-bridge）的接口契约、核心实现与最小验证；先接口/契约与小件评估，再服务实现。底座是阶段 3–7 的共同运行基础，也是阶段 4 Web 基线对接数据、CLI 开关与 JS 桥的 Unity 侧契约来源。

阶段 1 完成的判据（#19）：底座接口/数据结构/最小验证可跑；不把后续业务写进底座；沿用 #6/#13 的单一数据源与 `schemaVersion` 口径、#5 的包版本口径、#12 的 CLI 默认关闭配置开关。

### 1.2 当前基线（事实，2026-12-22 实读）

- `Assets/Scripts/` 只有 `Framework.Runtime.asmdef`（程序集名 `Framework.Runtime`）与 `AGENTS.md`，没有任何 `.cs`、没有测试程序集、没有已定目录分层（`../research/01-initial-research.md` §3.3）。
- 场景只有 `Assets/Scenes/SampleScene.scene`；`Assets/StreamingAssets/` 目前不存在，`Assets/StreamingAssets/Data/framework-config.json` 也不存在。
- `Packages/manifest.json` 已声明 `com.unity.test-framework` `1.1.33`，但没有测试 asmdef；2026-12-23 按 #5 与负责人确认接入 Input System（`com.unity.inputsystem` `1.14.4-t1`，见 #82）；未声明 Cinemachine、Addressables、Highlight。`Packages/packages-lock.json` 中 `com.unity.nuget.newtonsoft-json` 只是 `com.coplaydev.unity-mcp` 的传递依赖（depth 1），未在 `manifest.json` 直接声明。
- `web/`、`cli/`、`assistant/` 只有占位 `AGENTS.md`；`desktop/` 尚不存在（阶段 4 建立）。
- 本文件是方案，不是实现；上述缺口均需在通过 R0 后，由阶段 1 实现任务按流程补齐。

### 1.3 范围内

1. 通用小件评估与最小落位：按 #19 优先评估 EventBus、对象池、JSON/文本 IO 等（§3.2）。
2. 八项服务的接口契约、核心实现、Unity 场景结构与生命周期管理及最小验证（§3.0、§3.3–§3.4）。
3. 数据契约与 `framework-config.json`（拟定路径）及其中 `WebConfig.cliEnabled = false`（拟定）的唯一启用条件（§3.4.1、§3.4.7）。
4. 测试程序集与单元测试/最小集成验证（§5）。
5. 必要的目录、配置、测试与文档同批更新。

### 1.4 明确不做

- 不实现 UI Mockup、界面、展示、步骤、漫游、电路接线、电路解算、机械装配等业务模块，不提前实现“基础模块”的业务职责（常量重映射/取值/路径管理、动态物体 root 管理等不属于阶段 1 小件评估范围，见 `../raw/requirement.md` §业务模块）。
- 不编造 #19 明示“进对应阶段再定”的 Demo 内容、业务数据 schema 与业务模块拆分。
- 不实现 `web/` Vite 壳、`desktop/` Electron 壳、WebGL 构建发布与站点 URL 映射（阶段 4 负责，阶段 1 只给数据根、相对路径与开关契约）。
- 不实现 `assistant/`（#12/#19 首版不实现）。
- 除负责人确认接入的 Input System 外，不安装或定版其他第三方包（#5）；不引入未经确认的新程序集名称，不改 `Framework.Runtime` asmdef 名称。
- 不创建 `TODO`/`DECISION`/`ROADMAP` 类过程台账，不新增业务数据文件。

## 2. 已拍板口径与来源

### 2.1 事实：已拍板口径（逐条来自 issue 与负责人补充口径）

| 编号 | 来源 | 已拍板内容 | 对阶段 1 的约束 |
| --- | --- | --- | --- |
| F-01 | #4、#19 | 现阶段不做 VR；Windows 与 WebGL 基本同一件事，按 WebGL 路线走；界面与运行目标以 WebGL 为准 | 底座服务只面向 Windows / WebGL，不实现 VR 的 Unity UI 分支（WebGL/Windows 走 Web UI）；JS-bridge 只走 WebGL/Chromium 路线 |
| F-02 | #5、#19、#82 | 第三方包版本由实现侧后续选定，以能编译通过为准；当前不安装、不定版（2026-12-23 负责人确认新 Input System，按本授权接入 `com.unity.inputsystem` `1.14.4-t1`，见 #82） | 本方案不写死 Cinemachine、Addressables、JSON 库版本；实施时若需装包，按 #5 选型并同批更新 `manifest.json` 与由 Unity 生成的 `packages-lock.json` |
| F-03 | #6、#13、#19 | 权威数据源唯一为 `Assets/StreamingAssets/Data/`；文件名英文小写；UTF-8 JSON；顶层 `schemaVersion`；`schemaVersion` 由技术侧拟定并在加载时校验 | 阶段 1 按此建立数据文件规范、校验与加载接口；具体数值与文件拆分由技术侧拟定，不在本方案宣称已由负责人定值 |
| F-04 | #13、#19 | Unity 与 Web 共读同一相对路径/发布源；Web 发布时把同一份 StreamingAssets 映射为站点 URL，不做第二份真源；运行期对 StreamingAssets 只读，用户数据/保存/缓存写 `PlayerPrefs` / `IndexedDB` 等可写位置 | 数据服务不提供对 StreamingAssets 的写接口；发布映射由阶段 4 实现；阶段 1 保证相对路径与只读契约可被两端共用 |
| F-05 | #7、#12、#19 | CLI 走 Rehab 路线：Node HTTP CLI 服务 + Unity 轮询客户端；默认不启动；拟定的单个配置开关值 `WebConfig.cliEnabled = false`（拟定位置 `Assets/StreamingAssets/Data/framework-config.json`）是唯一启用条件，打包前后改值即可开关 | 阶段 1 定义配置开关与 Unity 侧服务契约；`cliEnabled` 的键名/路径/嵌套结构均为拟定，#7/#12/#13 未定稿；不得写入其他并行开关 |
| F-06 | #12、#18、#19 | 纯浏览器不拉起本地进程；Electron 宿主在开关为 true 时负责本地服务生命周期；`assistant/` 首版不实现 | Unity 运行时代码不得启动本地进程；CLI 服务的启动/停止由阶段 4 的 Electron 宿主实现；阶段 1 只定边界与开关读取 |
| F-07 | #18、#19 | Vite Web 远程部署 + Electron 壳打包 Windows EXE，两端共用同一份 Web/WebGL 内容 | 底座为同一份 WebGL 运行时设计，不做桌面专用分支 |
| F-08 | #19、[Assets/Scripts/AGENTS.md](../../Assets/Scripts/AGENTS.md)、根 [AGENTS.md](../../AGENTS.md) §3 第 6 条 | 阶段 1 顺序与内容：先落公共基础与八项底座服务；先接口/契约与小件（优先评估 EventBus、对象池、JSON/文本 IO 等），再服务实现；保留程序集名 `Framework.Runtime`；不预设运行时架构；不把后续业务写进底座 | 实施顺序按 §3.1；小件仅作通用最小件评估，不扩成业务基础模块；服务接口保持最小、可替换，不引入业务耦合 |
| F-09 | #19 风险段 | 当前 PTC 模式可能无法调用 Unity MCP；先写可静态检查的代码/设计，Unity 编译、`.meta` 导入与可视化验证待编辑器/MCP 可用时补做；不因后续 MCP/包问题跳过验证 | 未执行的验证一律标注“未验证”，不得写成通过；补验安排见 §5 |
| F-10 | 根 [AGENTS.md](../../AGENTS.md) §3、[Assets/Scripts/AGENTS.md](../../Assets/Scripts/AGENTS.md) | 不手改/伪造 `.meta`，Unity 资产由编辑器/MCP 刷新生成；同一工程一个编辑器实例、MCP 单一独占；新增 asmdef/公共契约先有设计或任务；文本 UTF-8 无 BOM、LF，路径用 `/`，不用 emoji；不新建过程台账；复制参考代码前核对来源与许可 | 阶段 1 的实现与 PR 必须遵守；本方案的接口与测试 asmdef 属于“先有设计”的输入，实际创建在实现任务中执行 |
| F-11 | [总体方案](00-overall-plan.md) §3.7、[审查阶段方案](99-review-stage-plan.md) R-C32（负责人 2026-12-22 补充） | Unity 内部调用的 C# 异步明确使用协程（`IEnumerator` + `StartCoroutine` / 可泵送协程调度），不使用 `Task` / `async-await` 作为 Unity 运行时内部异步实现；纯 .NET 核心（如阶段 7 `CircuitCore`）、Editor-only 工具、Node CLI 服务与 Web/Electron JS 按各自运行时约定，不受此限 | 阶段 1 八项底座服务的数据/资产/场景/音频/CLI/桥加载与轮询、协程处理器与取消均按协程口径设计，接口不出现 `Task` / `CancellationToken` Task 风格；审查按 R-C32 检查 |
| F-12 | 负责人 2026-12-22 口述补充（不是 GitHub issue；记录于本文件 §3.0） | 底座方案只写 interface 不够，必须落到 Unity 场景结构与生命周期：先按 `0_Setup`/`1_MainContent` 分层规划场景结构；在 `0_Setup` 中放一个预制体空物体挂所有服务，使服务能够实现数据自持并便于调用；接口表达可以保留，但不是负责人希望看到的主要形态 | 阶段 1 以 `0_Setup`（常驻启动场景，根对象挂 `FoundationServices` 预制体实例）/`1_MainContent`（业务内容场景，由场景服务加载/切换，不挂服务组件）为场景骨架；八项服务以 MonoBehaviour 组件挂在预制体上并与 `FoundationRoot` 组合根协作，各自持有数据/缓存/订阅/协程（数据自持），调用方经受控入口或接口注入获取；既有 interface 契约、协程口径（F-11）与 §3.4 接口细节不删除、不改变；具体资产路径、预制体命名、组件字段与常驻实现为拟定（§2.3、§3.0、§6.2） |

### 2.2 判断（分析，不是负责人新拍板）

1. #19 只给了八项服务的名称、职责方向与验收要求；原始需求 §底座列出每项服务的职责要点，但没有给出接口、字段、消息名或错误处理约定（`../research/01-initial-research.md` §4.2、§4.4）。因此 §3 的接口签名、数据结构、目录与测试是技术侧拟定，不是已拍板结论，须经 R0 审查确认。
2. 原始需求 §底座要求“若干全局单例服务”；`Assets/Scripts/AGENTS.md` 要求不预设管理器/单例/事件系统/公共接口。按 F-12 的已拍板口径，二者在本方案中收敛为：`0_Setup` 中的 `FoundationServices` 预制体空物体挂载八项服务组件与最小组合根，服务自身持有数据/缓存/订阅/协程；只约定不超过生命周期所需的最小组合根与服务接口，不引入通用 DI 容器、消息驱动框架、ECS 或业务管理器层次。具体实现细节（`DontDestroyOnLoad` 常驻策略、受控静态访问入口形态、组件字段命名）已在实现首改与 #78/#80 修正中固化到 §2.3。
3. 参考项目中的 A 级小件与 B 级管理器只是线索：7 个参考项目中仅 `Framework_1130` 根目录有 MIT LICENSE，其余 6 个根目录未发现许可文件；本次参考扫描为静态阅读，未编译、未在 `2022.3.62t16` 验证（`../research/02-reference-reuse.md` §2、§4）。未知许可不得默认复制或再分发。
4. CLI 的协议、端口、鉴权、浏览器连接方式与 CORS 在 #7/#12/#19 中均未拍板（[总体方案](00-overall-plan.md) §6.3），因此阶段 1 的 CLI 方案只固定路线、默认关闭、单开关与进程边界；线级协议不得由本方案自行定死。
5. `com.unity.nuget.newtonsoft-json` 目前只是 `unity-mcp` 的传递依赖，不宜作为底座直接依赖；阶段 1 的 JSON 实现默认用 Unity 自带能力，是否需要显式引入 JSON 包按 #5 在实现时决定。

### 2.3 建议（本方案拟定，待 R0/实现确认，不是已拍板）

- 命名空间统一为 `Framework.Runtime.Foundation`，服务接口与核心实现按域放在 `Assets/Scripts/Foundation/<域>/`；详见 §3.6。
- 拟定 `schemaVersion` 首期值为整数 `1`（#13 授权技术侧拟定），所有数据文件顶层携带；不支持的值加载即失败，不做静默兼容。
- 拟定 `framework-config.json` 中开关的 JSON 键路径为 `webConfig.cliEnabled`（C# 类型 `WebConfig`、字段 `cliEnabled`，默认 `false`）；缺失或校验失败时按 `false` 处理并记录诊断。键名、路径与结构仍为拟定，最终以实现首改确认并同批更新本文。
- 拟定最小组合根 `FoundationRoot` 挂载于服务预制体上，仅负责创建/绑定、按序初始化、提供读取入口和逆序释放八项服务，不承担业务编排。
- 场景结构与预制体挂载形态按 F-12 已拍板方向（`0_Setup`/`1_MainContent` 分层、`0_Setup` 中一个空预制体挂所有服务、服务数据自持）；具体资产路径、命名与字段在实现首改中确认：`Assets/Scenes/0_Setup.unity`（根对象 `0_Setup` 挂服务预制体实例）、`Assets/Scenes/1_MainContent.unity`（根对象 `1_MainContent` 只放业务对象）、`Assets/Prefabs/Foundation/FoundationServices.prefab`（挂八项服务组件与 `FoundationRoot`，子物体含 `MainCamera` 与 `EventSystem`）；启动完成后卸载 `0_Setup` 并加载 `1_MainContent`；详见 §3.0、§6.2。

**实现首改确认（2026-12-23，阶段 1 落地同批回填）**：以上拟定项在实现时按原值确认，未新增并行定义：
- 命名空间与目录按 §3.6；`schemaVersion = 1`；配置路径 `Assets/StreamingAssets/Data/framework-config.json`、键路径 `webConfig.cliEnabled = false`；桥名称 `FrameworkBridgeEmit` / `FrameworkBridge.onMessage` / `FrameworkBridge.OnBridgeMessage` 见 `FrameworkBridgeProtocol` 与 `Assets/Plugins/WebGL/FrameworkBridge.jslib`。
- 场景与预制体（#80 修正后终态）：`Assets/Scenes/0_Setup.unity`（根 `0_Setup` 下含 `FoundationServices` 预制体实例）；`Assets/Scenes/1_MainContent.unity`（根 `1_MainContent` 仅业务对象）；`Assets/Prefabs/Foundation/FoundationServices.prefab`（根物体挂齐八项服务组件与 `FoundationRoot`，子物体 `MainCamera` 与 `EventSystem`）；均由 Unity 编辑器 API 创建/修改并生成配对 `.meta`。原 `Assets/Scenes/SampleScene.scene` 已按负责人要求移除并在同批清理全部引用。
- 常驻与启动切换（#80 修正后终态）：`FoundationRoot` 在 `Awake` 脱离启动场景根并对 `FoundationServices` 物体调用 `DontDestroyOnLoad`，不再保留 `keepAliveAcrossScenes` 开关；启动协程按序初始化八项服务并应用配置后，Additive 加载 `1_MainContent` → `ISceneService.SetActiveScene("1_MainContent")` → `ISceneService.UnloadAsync("0_Setup")`，最后进入 `Running`。Build Settings 仅登记 `0_Setup`、`1_MainContent`。
- 受控入口：`FoundationServices.Get<T>()` / `TryGet<T>()` / `Require<T>()` / `IsReady<T>()`，兼容 `FoundationRoot.Current`、`FoundationRoot.Services`、`FoundationRoot.GetService<T>()`；初始化顺序由各服务的 `InitializationOrder`（10/20/30/40/50/60/70/80）决定，退出时逆序 `Shutdown`（#78 返工后已删除 `FoundationRoot.ServiceOrder` 与 `BindDependencies()`）；所有成员按「序列化参数 → 公开参数 → 私有参数 → 常量 → 事件 → 生命周期 → 静态方法 → 私有方法 → 公开方法 → 工具方法」的 Unity 写作顺序排布。
- 测试程序集 `Framework.Tests.EditMode`、`Framework.Tests.PlayMode` 与手动协程泵 `CoroutinePump` 已落盘；CLI 线协议/端口/鉴权及其余第三方包接入仍按 §6.2 保持未决，未写死（2026-12-23 Input System 已按 #82 接入，见下）。

**输入后端接入（2026-12-23，[issue #82](https://github.com/kuaizhongqiang/Framework_1222/issues/82)）**：负责人确认采用新 Input System。`Packages/manifest.json` / `packages-lock.json` 声明 `com.unity.inputsystem` `1.14.4-t1`；`ProjectSettings.asset` 的 `activeInputHandler` 切到 `2`（Both，启用新输入后端）；`FoundationServices.prefab` 的 `EventSystem` 由 `StandaloneInputModule` 切换为 `InputSystemUIInputModule`；`Framework.Runtime.asmdef` 增加 `Unity.InputSystem` 引用；`FoundationInputService` 默认适配器改为 `InputSystemPollSource`（读取 `Mouse.current` / `Keyboard.current` 并映射到既有 `PointerSnapshot` / `KeyboardSnapshot` 与 `KeyCode` 契约，不再调用旧 `UnityEngine.Input`）；其余 Cinemachine、Addressables、Highlight、JSON 库仍未安装、未定版。

**阶段 1 返工确认（2026-12-23，[issue #78](https://github.com/kuaizhongqiang/Framework_1222/issues/78)）**：针对首轮实现中「服务无抽象/泛型基类、生命周期管理不完整、调用方缺少零场景搜索的服务获取入口」三项问题，按负责人确认的同批返工调整以下实现形态（§2.2 第 2 条与 §3.0、§3.3 随之更新，既有八项服务接口语义、协程口径与 F-12 场景分层不变）：
- 新增 `FoundationServiceBase<TContract> : MonoBehaviour, IFoundationService`（`TContract : class, IFoundationService`），统一实现状态机、`Initialize`/`Shutdown` 幂等模板方法、受跟踪服务协程与清理动作、日志门面与 Unity 生命周期；八项服务改为 `FoundationServiceBase<I*Service>, I*Service` 的非泛型具体子类（C# 不允许直接从类型参数继承，故具体子类保留接口声明），删除各服务重复的 `_initialized`、`OnDestroy`、状态标记与事件解绑样板。
- 新增静态服务门面 `FoundationServices`（`Get<T>`/`TryGet<T>`/`Require<T>`/`IsReady<T>`/`All`），以按接口类型与具体类型建索引的注册表支撑 O(1) 定位；服务 `Awake` 自注册、`OnDestroy` 自注销；保留 `FoundationRoot.Current.GetService<T>()` 转调该门面以兼容既有调用。
- `FoundationRoot` 删除字符串顺序表 `ServiceOrder` 与硬编码具体实现的 `BindDependencies()`，改为按服务的 `InitializationOrder` 排序、逐服务 try/catch 异常隔离、按 `stopOnServiceFailure` 进入 `FoundationStartupState.Failed` 并写 `StartupError`，`OnApplicationQuit`/`OnDestroy` 逆序单次 `Shutdown`；依赖改由各服务在 `OnBind()` 中经 `FoundationServices` 自取（如输入服务获取 `ICameraService`）。

**场景加载与常驻结构修正（2026-12-23，[issue #80](https://github.com/kuaizhongqiang/Framework_1222/issues/80)）**：负责人指出 `0_Setup` 初始化后应卸载、`MainCamera` 应为常驻物体子物体且需有 `EventSystem`，并已手动移除 `SampleScene`：
- `FoundationRoot` 在 `Awake` 中先解除与 `0_Setup` 根物体的父子关系，再对 `FoundationServices` 物体调用 `DontDestroyOnLoad`（同时带上其子物体 `MainCamera` 与 `EventSystem`）；删除 `keepAliveAcrossScenes` 字段。启动成功应用配置后 Additive 加载 `1_MainContent`，将其设为活动场景后卸载 `0_Setup`；内容场景加载失败时不卸载 `0_Setup` 并记录 `StartupError`。
- `ISceneService` 新增 `SetActiveScene(string sceneKey)`（已为活动场景时幂等返回成功；未知键/未加载/切换失败返回类型化错误）；`UnloadAsync` 成功后场景状态回到 `Idle`；默认登记移除 `SampleScene`，仅登记 `0_Setup` 与 `1_MainContent`。
- `FoundationCameraService` 初始化时优先扫描自身常驻根（`transform.root`）再扫描已加载场景，并按实例去重，确保 `MainCamera` 作为常驻子物体时被正确识别且不重复创建相机/AudioListener。
- 预制体新增子物体 `MainCamera`（`Camera` + `AudioListener` + `UniversalAdditionalCameraData`，tag `MainCamera`）与 `EventSystem`（`EventSystem` + `InputSystemUIInputModule`，2026-12-23 #82 由 `StandaloneInputModule` 切换）；`0_Setup` 场景移除独立 `Main Camera`；`EditorBuildSettings` 仅保留 `0_Setup` 与 `1_MainContent`；`Assets/Scenes/SampleScene.scene` 及 `.meta` 删除。

## 3. 详细方案

### 3.0 Unity 场景结构、服务挂载与生命周期（负责人 2026-12-22 要求）

本节落实 F-12 的已拍板口径：底座不能只停留在 interface，必须落到 Unity 场景结构与生命周期；既有接口契约、§3.4 接口细节与协程异步口径（F-11）保持不变。本节给出的资产路径、根对象名、预制体名与组件字段具体取值为拟定，待 R0 审查与实现首改确认（§2.3、§6.2）。

**参考工程实证（2026-12-22 只读核对，是事实与线索，不是本方案的设计决定）**：

- MCV（`F:/Project/MCV_Module_0802`，同引擎）已有 `Assets/Scenes/0_Setup.unity`（根对象 `Setup`）与 `Assets/Scenes/1_Content.unity`；`docs/running-flow.md:16,63-76` 明确：`1_Content` 为基础功能场景（Additive 常驻），`Setup` 为启动场景，逐个等待全局管理器就绪、注册宿主适配器、Additive 加载 `1_Content` 后卸载启动场景。
- MCV `Assets/Resources/Manager.prefab` 根节点 `Manager` 挂 11 个全局管理器 MonoBehaviour（按 `.meta` GUID 核对为 `GlobalAddressableMgr`、`GlobalAssetsMgr`、`GlobalAudioMgr`、`GlobalCameraMgr`、`GlobalControllerMgr`、`GlobalDataMgr`、`GlobalInteractiveMgr`、`GlobalSceneMgr`、`GlobalUIMgr`、`GlobalAiMgr`、`GlobalInputMgr`），另有 `MainCamera.prefab` 由相机服务管理；这正是“一个空物体预制体挂全部服务、便于调用”的现成形态。
- MCV `Assets/Scripts/Singleton/SingletonBase.cs` 在 `Start` 以协程触发子类 `DelayInit`；`SingletonGlobalMgr.cs` 在 `Awake` 注册单例并 `DontDestroyOnLoad`，`Instance` 找不到时自动建 GameObject+组件，`OnDestroy`/`OnApplicationQuit` 有退出保护。VRF 同构（`Assets/Scripts/Singleton/SingletonBase.cs`、`SingletonGlobalMgr.cs`）。这说明“服务组件自持数据 + 受控单例入口 + 协程初始化”在参考工程已验证过形态，但两者都与各自业务强耦合，不能整文件复制（许可与耦合风险见 `../research/02-reference-reuse.md` §2、§4）。
- VRF（`F:/Project/VRFInstallationCommissioningTrainingSimulation/trunk`）`Assets/Scenes/README.md:9-12` 写明 Build Settings 只登记 `0_Setup.scene` 与 `1_Content.scene`：`0_Setup` 含 `Manager` 预制体实例与挂 `Setup` 的物体，等待管理器就绪后 Additive 加载 `1_Content`，随后卸载启动场景；`1_Content` 根下 `CanvasRoot` 挂 5 个状态画布。VRF `Assets/Scripts/Setup.cs` 的 `WaitForInit<T>()` 逐个等待管理器 `IsInit`（每个独立超时、超时告警继续），`JumpAsync()` 加载基础场景与目标场景后卸载启动场景。
- VRF `Assets/Scripts/Managers/GlobalControllerMgr.cs:11-14` 记录控制器改为非 MonoBehaviour 后“协程统一挂在本管理器（DontDestroyOnLoad、跨场景存活）”，与本节“服务自持协程/数据、调用方不自建宿主”的口径一致。
- 1130 只有 `CircuitDemo`/`Circuit3DDemo` 等实验场景，没有上述 Setup/Content 分层；本方案以 MCV/VRF 为场景结构参照，不把 1130 的实验目录当通用底座证据。

**场景分层（路径与根对象命名为拟定）**：

- `Assets/Scenes/0_Setup.unity`：启动场景，应用启动即进入；初始化完成后由组合根加载 `1_MainContent` 并卸载本场景。场景根对象 `0_Setup` 下挂 `FoundationServices` 预制体实例；该场景只承载启动装配，不承载业务内容。
- `Assets/Scenes/1_MainContent.unity`：业务内容场景，底座初始化完成后由场景服务（`ISceneService`）加载为活动场景，运行期可切换、重载或卸载。场景根对象 `1_MainContent` 只放业务对象，不挂任何底座服务组件。
- `FoundationServices` 预制体实例在进入运行后脱离 `0_Setup` 场景根并 `DontDestroyOnLoad`，其子物体 `MainCamera` 与 `EventSystem` 随之一并常驻；服务组件与服务持有的数据/缓存/订阅不因 `0_Setup` 卸载或 `1_MainContent` 加载、切换、重载而丢失。

**服务预制体（拟定路径 `Assets/Prefabs/Foundation/FoundationServices.prefab`）**：

- 预制体根物体 `FoundationServices` 为空 GameObject（Transform 与挂载组件，不含业务模型或渲染内容），挂八项服务的 MonoBehaviour 实现（数据、相机、输入、资产、音频、场景、CLI、JS-bridge）与 `FoundationRoot` 组合根；其子物体包含唯一的主相机 `MainCamera`（`Camera` + `AudioListener` + `UniversalAdditionalCameraData`，tag `MainCamera`）与 UI 输入所需的 `EventSystem`（`EventSystem` + `InputSystemUIInputModule`，见 #82）。
- 每项服务实现既有 `I*Service` 接口与 `IFoundationService`，对应组件实例自身持有本服务的数据、缓存、订阅与协程（数据自持）；服务之间通过接口注入协作，不通过 `FindObjectOfType` 相互发现，不 `new` 出第二份服务实例。
- 调用方经静态服务门面 `FoundationServices.Get<T>()` / `TryGet<T>()` / `Require<T>()` / `IsReady<T>()` 按接口类型或具体类型 O(1) 获取服务（服务在 `Awake` 自注册、`OnDestroy` 自注销，无需 `FindObjectOfType` / `FindGameObject`），亦可经 `FoundationRoot.Current.GetService<T>()`（转调同一门面）或初始化时的接口注入获取；`FoundationRoot.Services` 仍提供按初始化顺序排列的只读服务列表。
- Inspector 只暴露最小必需引用（如可注入日志门面、数据根/资产根或配置引用），不摆放业务对象引用；具体字段名、类型与可见性为拟定。
- 接口继续用于表达公共契约与测试替身边界；组件挂载是 Unity 实现形态，不删除现有 interface 设计，也不改变 §3.4 的接口契约。

**Unity 生命周期**：

- `Awake`：基类 `FoundationServiceBase<TContract>` 统一将服务自注册到 `FoundationServices` 并调用 `OnServiceAwake()`；各服务只绑定/读取自身 Inspector 配置引用，不跨服务调用或解析其他服务。`FoundationRoot.Awake` 检查单例、将 `FoundationServices` 物体解除父级后调用 `DontDestroyOnLoad`（使自身及 `MainCamera`/`EventSystem` 子物体常驻），收集本对象上的服务、按 `InitializationOrder` 排序并登记到同一门面。
- `OnEnable`：基类调用 `OnServiceEnabled()`；各服务订阅自身内部事件/回调；不在此阶段启动需要其他服务的流程。
- `Start`：`FoundationRoot` 启动启动协程，按 `InitializationOrder` 顺序初始化：数据（10）→ CLI（20）→ JS-bridge（30）→ 相机（40）→ 输入（50）→ 资产（60）→ 音频（70）→ 场景（80）；各服务在 `Initialize()` 中先经 `OnBind()` 从 `FoundationServices` 解析依赖，再执行 `OnInitialize()`，基类将状态由 `Created → Initializing → Ready`，异常则置 `Failed` 并上抛。全部服务 `Ready` 后由组合根读取配置并调用 `ICliService.ApplyConfig`；随后 Additive 加载 `1_MainContent`，调用 `ISceneService.SetActiveScene("1_MainContent")` 将其设为活动场景，再调用 `ISceneService.UnloadAsync("0_Setup")` 卸载启动场景，最后进入 `Running`；内容场景加载失败时保留 `0_Setup` 并记录 `StartupError`（`stopOnServiceFailure` 为 true 时进入 `Failed`）。所有步骤以协程（`IEnumerator`、`CoroutineOperation<T>`、`StartCoroutine` 或可泵送调度）驱动，不使用 `Task`/`async-await`/`CancellationToken`（F-11）。
- `Update`：只保留输入轮询与 CLI 轮询等逐帧职责，不在 `Update` 中执行初始化、场景加载或业务编排。
- `OnDisable`：基类调用 `OnServiceDisabled()`；各服务退订本组件在 `OnEnable` 注册的事件/回调。
- `OnDestroy`：`FoundationRoot` 在 `OnDestroy`/`OnApplicationQuit` 中按与初始化相反的顺序调用八项服务的 `Shutdown` 并自注销；基类 `Shutdown()` 幂等且停止本服务通过 `StartServiceCoroutine` 启动的全部协程、执行 `TrackCleanup` 清理动作，再由子类 `OnShutdown()` 清空缓存与订阅，状态进入 `Disposed`；不向 StreamingAssets 写回数据。组件销毁顺序不确定的问题由幂等基类消除，不会发生双重 `Shutdown`。
- 常驻策略（#80 固化）：由 `FoundationRoot` 对 `FoundationServices` 物体调用 `DontDestroyOnLoad` 实现常驻，`MainCamera` 与 `EventSystem` 为其子物体随之一并常驻；`0_Setup` 场景在初始化完成后卸载，仅 `1_MainContent` 留在运行期场景集合中。`1_MainContent` 可切换、重载且不丢服务数据。
- 数据自持的可观察后果：切换或重载 `1_MainContent` 后，数据缓存、已加载资产句柄、音频状态、相机/输入注册等仍由常驻服务持有；`1_MainContent` 中的业务对象在场景卸载时自行清理对服务的引用与订阅，不要求服务重新初始化。

**资产纪律**：

- `.scene`、`.prefab` 与配对 `.meta` 一律由 Unity 编辑器/MCP 创建并生成，不手写、不伪造 GUID 或序列化内容（根 [AGENTS.md](../../AGENTS.md) §3 第 4 条、§7.2）。
- 原 `Assets/Scenes/SampleScene.scene`（及 `.meta`）已按负责人要求移除；`FoundationSceneService` 默认登记、Build Settings、测试与文档中的引用同批清理，不再保留该场景。

### 3.1 实施顺序与工作包

严格先契约/小件、再服务实现，避免空写抽象或先铺业务；每一步产出可静态检查的代码/配置与对应测试，Unity 相关验证按 §5 在编辑器/MCP 可用时执行。

| 工作包 | 内容 | 交付要点 | 依赖 |
| --- | --- | --- | --- |
| W0 | 前置确认 | R0 通过；为阶段 1 建立实现任务 issue；确认未决项中哪些阻碍本次实现（CLI 线协议、第三方包选型） | `99-review-stage-plan.md` §4.1 |
| W1 | 公共约定与接口契约 | `Framework.Runtime.Foundation` 下八项服务接口、错误模型、生命周期接口、事件参数类型；`IFoundationService`；本文件同步为最终契约 | F-08 |
| W2 | 小件评估与最小落位 | 评估 EventBus、对象池、JSON/文本 IO；确定采用/自写与许可结论；落位通用最小实现与测试 | W1、§3.2 |
| W3 | 数据服务与配置 | 文本数据源、JSON 解析与 `schemaVersion` 校验、缓存/并发策略、`IUserDataStore`、`framework-config.json`（含 `schemaVersion` 与 `webConfig.cliEnabled=false`） | W2 |
| W4 | JS-bridge 服务 | 桥消息信封、处理器注册、传输抽象与内存传输测试；纳入并交付 WebGL 传输 `.jslib`（拟定 `Assets/Plugins/WebGL/FrameworkBridge.jslib`，拟定导出函数名/window 键/对象名/方法名与 C# 常量同批定义并加对照检查）；WebGL 浏览器真实联调留给阶段 4 | W1 |
| W5 | CLI 服务 | 单开关读取、`Disabled` 默认态、命令/事件处理器注册、状态事件、禁止拉起进程；阶段 1 负责 Unity 侧 `ICliService` 轮询客户端契约/核心实现（线协议/鉴权/端口/CORS 拍板后写入 §3.4.7 并接入，未拍板前完成开关、边界与假传输测试）；`cli/` Node HTTP CLI 服务端由阶段 4 按本节契约实现 | W3、W4 |
| W6 | 相机与输入服务 | 主相机/Brain 唯一性、背景、Blend；交互物注册、输入轮询与事件、鼠标键盘状态、fps/focus/third 相机控制套件；第三方包接入按 #5 | W1、W3 |
| W7 | 资产、音频、场景服务 | 资产加载/卸载与事件；音频轨道/播放状态/混合；场景唯一入口、列表/状态、同步异步加载与增删切换；事件分发 | W1、W3 |
| W8 | 场景挂载、组合根与生命周期装配 | 按 §3.0 由 Unity 编辑器/MCP 创建 `Assets/Scenes/0_Setup.unity`、`Assets/Scenes/1_MainContent.unity` 与 `Assets/Prefabs/Foundation/FoundationServices.prefab`（拟定路径，空 GameObject 挂八项服务组件与 `FoundationRoot`）；`FoundationRoot` 初始化顺序、状态与逆序释放；`0_Setup` 常驻与 `1_MainContent` 按需加载的最小启动验证 | W3–W7 |
| W9 | 验证与交付 | 运行 `node .github/scripts/check.mjs`；Unity 刷新/编译/Console/测试；补齐测试与证据；PR 与双仓库同步 | §5、§7 |

### 3.2 通用小件评估（先于服务实现）

小件评估用于底座内部通用能力，不提前实现业务“基础模块”。候选来自 `../research/02-reference-reuse.md` §3；全部只是线索，未在 1222 编译验证，采用前须确认来源与许可并把结论记录在阶段 1 实现 issue/PR（不新建台账文档）。

| 小件 | 参考线索（只读） | 评估要点 | 阶段 1 处理建议（拟定） |
| --- | --- | --- | --- |
| EventBus | 1130 `Assets/Framework/Commen/Events/EventBus.cs`（MIT）；MCV/VRF `Assets/Scripts/Event/EventBus.cs`（根目录未发现许可） | 泛型发布/订阅、快照派发、订阅去重、异常隔离；静态订阅需在 owner 销毁时退订/`Clear` | 三处同源，若复用优先核实许可并记录来源（1130 是唯一有根 MIT 的候选）；接口与行为按下方契约；先落最小实现与测试，不扩散为全局业务消息总线 |
| 对象池 | MCV/VRF `Assets/Scripts/Utils/Pool/{GameObjectPool,ObjectPoolMgr,PooledObject,IPoolable}.cs`（许可未知） | 预热、上限、Spawn/Despawn、归属防误还、OnSpawn/OnDespawn；只处理 GameObject，依赖日志门面 | 先评估并按许可决定采用或自写最小池；契约包含归属校验与满额返回失败，不做静默扩容或销毁 |
| JSON/文本 IO | Rehab `Assets/Scripts/Managers/StreamingTextLoader.cs`（许可未知）；MCV `Assets/Scripts/Models/JsonReaderWriter.cs`（许可未知，依赖 Newtonsoft） | 桌面 `File` 与 WebGL `UnityWebRequest` 自动分派、错误回传；参考实现无缓存/并发策略，且只是 IO 不是数据服务 | 文本读取走数据服务内部 `ITextDataSource`；自补缓存与并发策略；JSON 解析默认用 Unity 自带能力，引入 Newtonsoft 需走 #5 并在 manifest 显式声明，不依赖 `unity-mcp` 传递依赖 |
| WebGL 桥传输（`.jslib`） | Rehab `Assets/Plugins/WebGL/BridgeEmit.jslib`（许可未知）；1130 有同类文件 | 约 20 余行：解码 UTF-8 后调用 window 回调；导出函数名、window 键、对象名与方法名必须与 C# 协议同批改 | W4 明确纳入：按 §3.4.8 契约定名与行为，自写最小 `.jslib`（不默认复制许可未知文件），路径拟定 `Assets/Plugins/WebGL/FrameworkBridge.jslib`，与 C# 常量同批定稿并加对照检查 |
| 其他工具 | 1130 `cli/src/core/ring.mjs`、`ndjson.mjs`；MCV/VRF `UILayoutRebuilder.cs` | 按模块需要再取用 | 阶段 1 不主动引入 |

EventBus 行为约定（拟定，不绑定静态或实例形态；采用哪份候选在实现时记录）：

```csharp
namespace Framework.Runtime.Foundation
{
    public interface IEventBus
    {
        IDisposable Subscribe<T>(Action<T> handler);
        void Publish<T>(T evt);
        void Clear();
    }
}
```

- 派发基于订阅者快照：派发中退订/新增不影响本次派发；同一订阅重复注册去重；单个订阅者异常不得中断其他订阅者，需通过统一诊断记录。
- 订阅返回的 `IDisposable` 退订幂等；使用静态形态时，所有 owner 必须在 `OnDestroy`/`Shutdown` 中退订或 `Clear`。
- 阶段 5 等后续业务可把事件总线作为发布/订阅出口（业务侧可定义自己的事件 sink 并转发到 `IEventBus`），但底座不定义业务事件类型；业务事件负载只携带索引、标识与字符串等值类型，不携带对象引用。

对象池行为约定（拟定）：`Spawn` 超上限返回失败（`ERR_POOL_EXHAUSTED`）而非静默扩容；`Despawn` 不属于本池的对象或重复归还返回错误；`OnSpawn`/`OnDespawn` 按序调用；预热可配置。

文本/JSON IO 约定（拟定）：`ITextDataSource.ReadAllText(string relativePath)` 返回 `CoroutineOperation<TextLoadResult>`；在桌面走 `File`、在 WebGL 走 `UnityWebRequest`（相对路径由数据根/阶段 4 URL 映射解析），统一 UTF-8 读取并返回类型化错误；同路径并发读取做单飞去重，只读缓存由数据服务持有，不提供写接口。读取协程由调用方/数据服务通过 `StartCoroutine` 或手动协程泵驱动，不使用 `Task`/`async-await`。

### 3.3 公共约定：生命周期、组合根与错误模型

**生命周期接口与阶段（已按 #78 定稿）**：每个服务实现 `IFoundationService`，并继承 `FoundationServiceBase<TContract>`（具体子类为非泛型 `MonoBehaviour`，Unity 可正常挂载序列化）。状态为 `Created → Initializing → Ready → ShuttingDown → Disposed`，初始化异常进入 `Failed`。`Initialize()` 幂等（重复调用不产生第二份资源），`Shutdown()` 幂等并停止本服务受跟踪协程、执行清理动作、释放订阅/句柄/对象，之后调用业务方法返回错误或按接口约定拒绝；`Disposed` 后不得再次 `Initialize`。服务间依赖通过 `OnBind()` 从 `FoundationServices` 按接口解析或通过 `SetDependencies` 注入，不允许服务内部 `FindObjectOfType` 互相发现或自行创建第二实例。

```csharp
namespace Framework.Runtime.Foundation
{
    public enum FoundationServiceState
    {
        Created, Initializing, Ready, Failed, ShuttingDown, Disposed
    }

    public interface IFoundationService
    {
        string ServiceName { get; }
        int InitializationOrder { get; }
        FoundationServiceState LifecycleState { get; }
        void Initialize();
        void Shutdown();
    }

    public abstract class FoundationServiceBase<TContract> : MonoBehaviour, IFoundationService
        where TContract : class, IFoundationService
    {
        // 统一实现状态机与幂等 Initialize()/Shutdown() 模板方法
        // 子类重写 OnBind()/OnInitialize()/OnShutdown()/OnServiceAwake()/OnServiceEnabled()/OnServiceDisabled()
        // 受保护能力：StartServiceCoroutine(IEnumerator)、TrackCleanup(Action)、SetLogger、EnsureReady、Logger
    }

    public static class FoundationServices
    {
        public static T Get<T>() where T : class, IFoundationService;
        public static bool TryGet<T>(out T service) where T : class, IFoundationService;
        public static T Require<T>() where T : class, IFoundationService;
        public static bool IsReady<T>() where T : class, IFoundationService;
        public static IReadOnlyList<IFoundationService> All { get; }
    }

    public readonly struct FoundationError
    {
        public FoundationError(string code, string message);
        public string Code { get; }
        public string Message { get; }
    }

    public interface IFoundationLogger
    {
        void Info(string tag, string message);
        void Warn(string tag, string message);
        void Error(string tag, string message);
    }

    public sealed class CoroutineOperation<T>
    {
        public IEnumerator Routine { get; }   // 交给 StartCoroutine，或在调用方协程中 yield return
        public bool IsDone { get; }
        public T Result { get; }              // IsDone 为 true 后读取；失败/取消以类型化结果承载
        public void Cancel();                 // 幂等；请求取消未完成操作，已完成时无操作
    }
}
```

**Unity 侧异步口径（已拍板，F-11；总体方案 §3.7、审查 R-C32）**：Unity 内部调用的 C# 异步一律使用协程（`IEnumerator` + `StartCoroutine` 或可泵送协程调度），不使用 `Task` / `async-await`，接口中不出现 Task 风格的 `CancellationToken`；各服务的异步操作统一返回 `CoroutineOperation<T>`，协程处理器返回 `IEnumerator` 并以完成回调回传结果。调用方在协程中写 `var op = service.LoadAsync(...); yield return op.Routine;` 后读取 `op.Result`，或 `StartCoroutine(op.Routine)` 后按 `IsDone`/事件驱动；取消通过 `op.Cancel()` 或停止调用方协程发起，不直接杀死服务内其它协程。操作完成时 `Result` 必为类型化结果（如 `DataResult<T>`/`AssetResult<T>`/`SceneOperationResult`/`BridgeResponse`），取消或失败以对应结果类型的错误码承载（如 `ERR_OPERATION_CANCELLED`），不做阻塞等待、不用 `Task.Wait`/`GetAwaiter()`。纯 .NET 核心（阶段 7 `CircuitCore` 及 `noEngineReferences=true` 测试）、Editor-only 工具、Node CLI 服务与 Web/Electron JS 不在此限，按各自运行时约定处理。

**组合根（已按 #78 定稿）**：按 F-12，`FoundationRoot` 挂载于 `0_Setup` 的 `FoundationServices` 预制体实例上，是唯一组合根：按服务的 `InitializationOrder` 排序（§3.0），逐服务 `try/catch` 隔离初始化异常，失败时写 `FoundationStartupState.Failed` 与 `StartupError`（错误码 `ERR_SERVICE_INIT_FAILED`），按 `stopOnServiceFailure` 决定是否中止启动；启动流程以协程驱动（`StartCoroutine` 或可泵送调度），通过 `FoundationServices` 静态门面与 `FoundationRoot.Services` / `GetService<T>()` 暴露只读访问，`OnApplicationQuit`/`OnDestroy` 逆序 `Shutdown` 并自注销。组合根不再硬编码任何具体服务实现类型，也不含通用 DI 容器，只做生命周期装配，不持有业务数据、不含业务逻辑、不定义后续阶段的场景/步骤架构。全局单例语义仅体现为“应用生命周期内唯一实例”，`FoundationServices` 物体 `DontDestroyOnLoad` 常驻与启动场景切换流程见 §2.3、§3.0。

**错误与诊断（拟定）**：可预期的失败（缺文件、schema 不符、加载失败、越界/忙、取消等）返回类型化结果（如 `DataResult<T>`/`AssetResult<T>`/`SceneOperationResult`，含 `Ok` 与 `Errors`）；协程操作的最终结果经 `CoroutineOperation<T>.Result` 读取，不通过 `Task`/异常传播正常失败；参数错误等契约违规抛出异常。统一日志门面拟定类型为 `IFoundationLogger`（见上），服务与后续业务不直接散布 `Debug.Log`；具体实现可注入到服务/业务，测试通过注入的日志接收器断言诊断与错误码。错误码使用 `ERR_<域>_<原因>` 形式，例如 `ERR_DATA_SCHEMA_UNSUPPORTED`、`ERR_DATA_PATH_INVALID`、`ERR_SCENE_BUSY`、`ERR_POOL_EXHAUSTED`、`ERR_OPERATION_CANCELLED`。

### 3.4 八项底座服务

以下接口签名、字段与默认值均为拟定契约；类型位于 `Framework.Runtime.Foundation`，实现文件位于 `Assets/Scripts/Foundation/<域>/`。引用原始需求职责时只指向 `../raw/requirement.md` §底座各小节，不复制原文。

#### 3.4.1 数据服务（Data）

- 职责（`../raw/requirement.md` §底座“数据服务”）：JSON 读取、数据持有、数据获取接口、唯一权威数据来源；与 F-03/F-04 对齐，运行期只读 StreamingAssets，用户数据另外写可写存储。
- 拟定接口：

```csharp
public interface IDataService : IFoundationService
{
    CoroutineOperation<DataResult<T>> LoadAsync<T>(string relativePath) where T : class;
    void Invalidate(string relativePath);
    CoroutineOperation<DataResult<WebConfig>> GetWebConfigAsync();
    IUserDataStore UserData { get; }
}

public interface IUserDataStore
{
    bool TryGet(string key, out string value);
    void Set(string key, string value);
    bool Remove(string key);
}

public sealed class WebConfig
{
    public bool cliEnabled; // 拟定，默认 false
}
```

- 数据契约（拟定，落实 F-03/F-04）：
  - 数据根固定为 `Assets/StreamingAssets/Data/`；接口路径一律相对于该根，只接受相对路径；可含子目录（如 `circuit/params.json`），每一级目录段与最终文件名均须为英文小写，拟定规则：目录段 `^[a-z0-9][a-z0-9._-]*$`，JSON 文件名 `^[a-z0-9][a-z0-9._-]*\.json$`；拒绝大写、空格、反斜杠、绝对路径、`..`、空段与非法扩展名（`ERR_DATA_PATH_INVALID`）。文件为 UTF-8 无 BOM JSON。
  - 每个数据文件顶层必须含整数字段 `schemaVersion`；加载时先校验其存在、类型与受支持值，再绑定强类型文档；首期支持值拟定 `1`（#13 授权技术侧拟定，最终值变更须同批更新本文、实现与全部数据文件）。缺失、非整数或不支持值一律失败返回 `ERR_DATA_SCHEMA_UNSUPPORTED`，不静默回退、不返回部分数据。
  - `schemaVersion` 与业务原生判别字段共存规则（拟定）：`schemaVersion` 是 1222 数据文件的信封版本，位于顶层，由数据服务统一校验；业务自有判别字段（如 `schema: "circuit.netlist.v1"`）可与 `schemaVersion` 同级共存，由业务阶段定义取值并在业务适配层校验，数据服务不解释、不重命名、不禁止额外顶层字段（业务文档类型是否接受额外字段由业务绑定器决定）。
  - 业务原生 JSON 不满足顶层 `schemaVersion` 时，合规落位只有两种（由业务阶段在实施首改确认，并与本文、实现、测试同批更新）：(a) 原生读取器扩展接受同级 `schemaVersion` 并同时校验 `schemaVersion` 与原生 `schema`；(b) 信封包装 `{ "schemaVersion": 1, "schema": "<原生判别>", "payload": <原生文档> }`，由业务适配层解包后再交原生解析器。两种方式都不得绕过 `IDataService` 另写第二套权威目录加载器。
  - 1130 `CircuitCore` 原生格式（`circuit.netlist.v1`、`circuit.ops.v1`、`circuit.params.v1` 等根对象仅含自身 `schema` 字段者）在阶段 7 确认映射前只作为其测试夹具供内核验证，不放入 `Assets/StreamingAssets/Data/`、不经 `IDataService` 加载；阶段 7 落盘前须按上一条规则归一（具体字段归属与阶段 7 实施首改同批确认）。
  - 缓存与持有：按相对路径持有只读解析结果；同路径并发加载单飞去重；`Invalidate(path)` 显式失效。服务不暴露 StreamingAssets 写接口；调用方不得修改共享缓存对象。
  - 用户数据：`IUserDataStore` 为独立可写存储。Unity 侧实现写 `PlayerPrefs`（WebGL 下由引擎落到浏览器存储）；Web 壳侧用户数据由阶段 4 按同一契约写 `IndexedDB`，不写入 StreamingAssets。键名拟定命名空间 `framework.user.<domain>.<key>`；不存密钥/凭据。
  - 配置：拟定文件 `Assets/StreamingAssets/Data/framework-config.json`，拟定内容结构（键名、路径与结构均为拟定，待实现首改确认）：

```json
{
  "schemaVersion": 1,
  "webConfig": {
    "cliEnabled": false
  }
}
```

  - `GetWebConfigAsync` 经同一路径/schema 校验加载配置；其 `CoroutineOperation<DataResult<WebConfig>>` 完成后 `Result` 为：正常时 `Ok=true`、`Value.cliEnabled` 为配置值；文件缺失、解析失败或 schema 不符时 `Ok=false`、`Value` 为默认 `WebConfig { cliEnabled = false }`、`Errors` 携带诊断（明确的 fail-safe 例外：失败仍返回默认值且恒为关闭）。调用方必须同时检查 `Ok` 与 `Value.cliEnabled`，保证“默认不启动 CLI”的失败安全方向。
  - 协程约定（落实 F-11）：`LoadAsync`/`GetWebConfigAsync` 均返回 `CoroutineOperation<T>`，内部以协程执行文件/`UnityWebRequest` 读取与解析；调用方用 `yield return op.Routine` 或在服务调度器中启动并读取 `op.Result`；取消通过 `op.Cancel()` 请求，结果按 `ERR_OPERATION_CANCELLED` 类型化返回，不使用 `Task`/`async-await`/`CancellationToken`。
- 生命周期：`Initialize` 校验数据根配置并创建文本源与用户存储；按需加载并持有缓存；`Shutdown` 停止服务内未完成协程、清空缓存与订阅，不写回任何数据文件。
- 最小验证：合法 JSON 与匹配 `schemaVersion` 可加载（手动协程泵驱动 `LoadAsync` 的 `Routine` 至 `IsDone` 后读 `Result`）；缺失/不支持/非整数 `schemaVersion` 被拒绝；非法 JSON、缺文件、大写或非法文件名/子目录段、路径穿越被拒绝；`schemaVersion` 与业务原生 `schema` 同级共存及信封包装两种落位可通过校验并交业务适配层，无 `schemaVersion` 的原生格式（如 1130 网表夹具）被拒绝且不作权威数据加载；`IUserDataStore` 读写删往返（测试用内存实现与 `PlayerPrefs` 实现）；`GetWebConfigAsync` 正常读得 `cliEnabled=false`，配置损坏时返回 `Ok=false`、`Value.cliEnabled=false` 且有诊断；取消返回 `ERR_OPERATION_CANCELLED`；桌面文件读取路径。WebGL URL 读取依赖阶段 4 映射与 WebGL 运行，阶段 1 仅保留单测替身，标“未验证”。

#### 3.4.2 相机服务（Camera）

- 职责（`../raw/requirement.md` §底座“相机服务”）：保证相机与 CinemachineBrain 的唯一性和存在性；唯一获取主相机的途径；管理相机背景；管理 BrainBlend。输入服务的 fps/focus/third 相机控制套件只调用本服务接口，不直接另找相机；漫游/展示等移动逻辑属业务阶段。
- 拟定接口：

```csharp
public interface ICameraService : IFoundationService
{
    Camera MainCamera { get; }
    string ActiveCameraKey { get; }
    void RegisterCamera(string cameraKey, Camera camera);
    void SetActiveCamera(string cameraKey, CameraBlend blend = default);
    void SetBackground(CameraBackground background);
    CameraBackground GetBackground();
    event Action<CameraChangedEventArgs> ActiveCameraChanged;
}

public readonly struct CameraBlend
{
    public float DurationSeconds; // 有 Cinemachine 时映射到 Brain blend；缺失包时仅支持默认切镜
    public int Easing;
}
```

- 实现分层（拟定）：不依赖第三方包的核心部分先实现——主相机唯一化与存在性（初始化时接纳一个主相机为 `MainCamera`，多余相机/主相机标记与 AudioListener 按规则停用并记录诊断，不静默删除场景对象）、唯一主相机访问、背景设置/读取、相机注册与切换事件。Cinemachine 相关部分（在唯一主相机上保证唯一 `CinemachineBrain`、驱动虚拟相机与 `BrainBlend`）作为适配层，按 #5 在实现时选择兼容版本并接入；版本线索可看 `../research/02-reference-reuse.md` §4“相机 / 输入”行（1130 与 VRF/MCV 版本不同，仅作线索，不能照搬其业务耦合）。若包未接入或未编译，Cinemachine 部分不得写成已完成。
- 生命周期：`Initialize` 发现并唯一化主相机与监听器、建立注册表；运行期切换只改主相机/虚拟相机状态并触发事件；运行期监听 `sceneLoaded`/`sceneUnloaded`：主相机失效（随场景卸载或被销毁）时全量重新发现并按需重建兜底，主相机为自建兜底时由新加载场景的第一个相机接管并销毁兜底宿主，其余新出现相机按重复相机停用并告警；自建兜底相机一律创建为组合根子物体，避免随启动场景卸载被销毁；`Shutdown` 退订场景事件、停用/释放服务自建对象、清空注册与订阅。
- 最小验证：重复主相机/AudioListener 场景初始化后恰有一个有效主相机；`MainCamera` 非空；背景设置与读取往返；注册相机并切换的 cut 行为与事件次数；Cinemachine 的 Brain 唯一性、Blend 行为在包接入后验证，当前未安装、未验证。

#### 3.4.3 输入服务（Input）

- 职责（`../raw/requirement.md` §底座“输入服务”）：注册所有交互物体；轮询交互输入并输出事件；处理鼠标与键盘状态；管理相机控制套件 fps/focus/third。边界：交互业务含义（点击后触发什么步骤或业务）属阶段 5/6/3；不携带业务字段；`third` 套件在各参考项目中均不完整，只做契约占位或最小实现并注明。
- 拟定接口：

```csharp
public interface IInputService : IFoundationService
{
    PointerSnapshot Pointer { get; }    // 屏幕坐标与本帧按下/松开查询
    KeyboardSnapshot Keyboard { get; }
    CameraControlSuite ActiveCameraControlSuite { get; }
    void RegisterInteractable(IInteractable target);
    void UnregisterInteractable(IInteractable target);
    void SetCameraControlSuite(CameraControlSuite suite);
    bool TryPickInteractable(Vector2 screenPosition, out IInteractable target); // 共享主相机射线拾取
    event Action<InteractionEvent> Interaction;
}

public interface IInteractable
{
    string InteractableId { get; }
    void OnInteraction(in InteractionEvent evt);
}

public enum InteractionKind
{
    PointerDown,
    PointerUp,
    Click
}

public readonly struct InteractionEvent
{
    public InteractionKind Kind { get; }
    public IInteractable Target { get; }      // 命中的已注册交互物；无命中为 null
    public Vector2 ScreenPosition { get; }
}
```

- 行为约定（拟定）：`CameraControlSuite` 取值为 `None`/`Fps`/`Focus`/`Third`，同一时刻仅一个套件生效，切换时旧套件先释放；输入后端经内部适配器隔离；负责人 2026-12-23 确认采用新 Input System（`com.unity.inputsystem` `1.14.4-t1`，见 #82），默认适配器 `InputSystemPollSource` 读取 `Mouse.current` / `Keyboard.current` 并映射为既有 `PointerSnapshot` / `KeyboardSnapshot`（`KeyCode`），不向业务暴露 Input System 类型；`IInteractable` 注册按 ID 去重，未注册对象不收到事件；轮询在 Unity `Update` 驱动。`InteractionEvent` 成员固定为 `Kind`、`Target`（`IInteractable`，无命中为 `null`；目标 ID 经 `Target?.InteractableId` 获取，不另设独立 ID 字段）与 `ScreenPosition`；`InteractionKind` 为 `PointerDown`/`PointerUp`/`Click`/`PointerEnter`/`PointerExit`（拟定，覆盖后续步骤条件与接线对“按下/点击”的消费需求）。去重规则：每个交互只构造一个 `InteractionEvent`；命中已注册目标时，先同步调用 `Target.OnInteraction(evt)` 一次，再向 `Interaction` 订阅者广播同一事件一次（两个出口各一次、同一事件，无第二轮补发）；未命中时不调用 `OnInteraction`，仅向 `Interaction` 订阅者广播一次 `Target = null` 的事件；约定目标组件只处理 `OnInteraction`、全局观察者只订阅 `Interaction`，不得对同一交互在两个出口重复计数。悬停跟踪：输入服务以每帧拾取命中作为当前悬停目标，目标变化时先向旧目标派发一次 `PointerExit`、再向新目标派发一次 `PointerEnter`（两个出口各一次、同帧顺序为 进入→按下→抬起→点击）；悬停目标注销或销毁时静默清空，不派发离开事件；同帧命中变化即产生进入/离开事件，未命中帧不额外广播。不提供独立 Drag 事件：拖拽（按下起点、移动位置、释放落点）由业务层用 `PointerSnapshot` 的屏幕坐标与本帧按下/松开查询 + `TryPickInteractable` 组合实现（阶段 6 接线拖拽、阶段 5 拖拽条件同此口径）；若后续确需独立 Drag 事件，按 §4.3 契约变更规则同批增补。`PointerSnapshot` 提供屏幕坐标与本帧按下/松开查询；主相机射线拾取由输入服务统一实现并内部使用 `ICameraService.MainCamera`，后续业务（如步骤条件的 Drag 落点、工具二次点击）只调用 `TryPickInteractable`，不自写第二份射线。FPS/Focus 参考 1130/VRF/MCV 线索但需剥离 Starter Assets 等许可未知内容与业务耦合，不默认复制。
- 生命周期：`Initialize` 创建后端适配与输入状态；运行期维护注册表与套件；`Shutdown` 取消所有交互物注册、停用套件与订阅。
- 最小验证：注入假输入源后，注册/注销；一次命中交互产生同一 `InteractionEvent`，`OnInteraction` 与 `Interaction` 各一次且 `Target`/`Kind`/`ScreenPosition` 正确，未命中仅广播 `Target=null` 一次；悬停进入/离开/切换按行为约定派发，注销悬停目标不再派发离开；射线拾取命中 Collider 挂在子物体或嵌套交互物上时按最近已注册祖先返回；鼠标/键盘状态快照映射；套件互斥切换；真实 Input System 包适配已按 #82 接入，由 `InputSystemPollSource` 的 EditMode 设备测试与 PlayMode 启动验证覆盖；真实物理设备输入未单独验证。

#### 3.4.4 资产服务（Asset）

- 职责（`../raw/requirement.md` §底座“资产服务”）：管理 StreamingAssets 路径下图片/视频/模型/AA 包/AB 包/音频等资产的调用；处理加载与卸载；唯一资产加载接口；资产事件分发。边界：JSON 业务数据一律走数据服务（`IDataService`），非 JSON 文本资产（txt/csv/xml 等）走资产服务；资产分组、构建与 AA/AB 是否都做属未决（#5/#19）。
- 拟定接口：

```csharp
public interface IAssetService : IFoundationService
{
    CoroutineOperation<AssetResult<TObject>> LoadAsync<TObject>(AssetRequest request)
        where TObject : UnityEngine.Object;
    void Release(AssetHandle handle);
    bool IsLoaded(string assetKey);
    event Action<AssetEventArgs> AssetChanged;
}
```

- 行为约定（拟定）：`AssetRequest` 含 `AssetKey`（StreamingAssets 相对路径或地址键）与类别；类别拟定集合为纹理/音频/视频/文本（非 JSON）/模型（GLB/GLTF 或二进制模型）/Addressable/AssetBundle。JSON 业务数据只走 `IDataService`，不作为资产类别；非 JSON 文本资产（txt/csv/xml 等）走资产服务文本类别；模型类别支持 `.glb`/`.gltf` 等静态模型文件或经导入的模型/二进制 AB，具体 GLB/GLTF 解析、导入器与时机由阶段 3/4 及 #5 包选型决定，阶段 1 只提供统一加载/卸载与事件接口，不内置 glTF 解析器。`LoadAsync` 返回 `CoroutineOperation<AssetResult<TObject>>`，完成后 `Result` 携带带引用计数的 `AssetHandle` 与类型化错误；同键共享加载结果；每次加载必须配对 `Release`，引用计数归零才真正卸载；重复释放、释放非本服务句柄返回错误；事件顺序固定为 `LoadStarted → Loaded/Failed`、`UnloadStarted → Unloaded`。取消通过 `op.Cancel()` 发起（结果按 `ERR_OPERATION_CANCELLED` 承载，不携带 `CancellationToken`），加载协程不使用 `Task`/`async-await`。提供者按类别拆分：内置 StreamingAssets 提供者（`File`/`UnityWebRequest` 协程）先实现；Addressables/AB 提供者在包选型与 AA/AB 决策后接入。参考 `GlobalAddressableMgr` 的 AA handle 泄漏隐患必须在实现中规避（引用计数、句柄登记、`Shutdown` 泄漏告警）；`BundleBuilder` 的 `sweepStale` 删除目标目录其它产物的问题属后续构建工具，阶段 1 不引入该脚本。
- 生命周期：`Initialize` 注册提供者与事件；运行期加载/释放并持有句柄；`Shutdown` 停止本服务未完成协程、释放全部未归还句柄并给出诊断，释放提供者。
- 最小验证：注入测试提供者后手动泵驱动 `LoadAsync` 协程至 `IsDone`，断言加载成功/失败事件、同键引用计数共享、归零卸载、重复释放错误与取消结果；真实 StreamingAssets 图片/音频加载在 Unity 可用时验证（当前未验证）；模型（GLB/GLTF）解析/导入、AA/AB 与视频跨端加载依赖包与平台，阶段 1 不内置，当前未验证。

#### 3.4.5 音频服务（Audio）

- 职责（`../raw/requirement.md` §底座“音频服务”）：管理不同音频轨道、播放状态与音频混合。无已选第三方音频库；首期基于 Unity 内置 `AudioSource`/`AudioMixer` 能力实现（拟定）。
- 拟定接口：

```csharp
public interface IAudioService : IFoundationService
{
    AudioHandle Play(string clipKey, AudioPlayRequest request);
    void Pause(AudioHandle handle);
    void Resume(AudioHandle handle);
    void Stop(AudioHandle handle);
    AudioPlaybackState GetState(AudioHandle handle);
    void SetBusVolume(string busName, float volume01);
    float GetBusVolume(string busName);
    event Action<AudioTrackEvent> TrackStateChanged;
}
```

- 行为约定（拟定）：逻辑总线（轨道）拟定初始集合 `Master`/`Bgm`/`Sfx`/`Voice`，可由配置扩展；`AudioPlayRequest` 含总线、循环、音量（0–1 线性，内部按实现换算 dB）、可选空间位置；播放状态 `Stopped/Playing/Paused` 的每次转换发事件；混合 = 总线音量/静音作用于其下所有播放句柄并叠加句柄自身音量；具体 `AudioMixer` 资产若创建须由 Unity 编辑器/MCP 生成并保留 `.meta`，不手写。播放实现通过内部后端隔离，便于无音频设备环境测试。
- 生命周期：`Initialize` 建立总线混合状态与播放后端；运行期管理句柄；`Shutdown` 停止并释放所有句柄、释放后端。
- 最小验证：假后端下的播放/暂停/恢复/停止状态机与事件；总线音量/静音与句柄音量混合计算；真实 `AudioSource`/`AudioMixer` 播放与混音在 Unity 可用且存在音频资产时验证，当前未验证。

#### 3.4.6 场景服务（Scene）

- 职责（`../raw/requirement.md` §底座“场景服务”）：唯一场景管理入口；唯一场景状态与列表获取接口；执行资产管理后的场景加载；同步与异步加载；场景增加/移除/切换；场景状态事件分发。边界：具体业务场景内容与场景目录业务 schema 属后续阶段。
- 拟定接口：

```csharp
public interface ISceneService : IFoundationService
{
    SceneState State { get; }
    IReadOnlyList<string> GetSceneList();
    SceneOperationResult RegisterScene(string sceneKey, string sceneNameOrPath);
    SceneOperationResult UnregisterScene(string sceneKey);
    SceneOperationResult Load(string sceneKey, SceneLoadMode mode);
    CoroutineOperation<SceneOperationResult> LoadAsync(string sceneKey, SceneLoadMode mode);
    CoroutineOperation<SceneOperationResult> UnloadAsync(string sceneKey);
    CoroutineOperation<SceneOperationResult> SwitchAsync(string sceneKey);
    SceneOperationResult SetActiveScene(string sceneKey);
    event Action<SceneStateChangedEventArgs> StateChanged;
}
```

- 行为约定（#80 更新）：`SceneLoadMode` 为 `Single`/`Additive`；状态 `Idle/Loading/Loaded/Unloading/Failed`；同一时刻只允许一个进行中的加载/卸载/切换操作，并发请求以 `ERR_SCENE_BUSY` 拒绝而非排队或静默丢弃；`LoadAsync`/`UnloadAsync`/`SwitchAsync` 均返回 `CoroutineOperation<SceneOperationResult>`，由 Unity 场景异步加载（`SceneManager.LoadSceneAsync` 等）协程驱动，调用方 `yield return op.Routine` 后读 `op.Result`，取消用 `op.Cancel()`（释放占用并按 `ERR_OPERATION_CANCELLED` 返回），不使用 `Task`/`async-await`/`CancellationToken`；同步 `Load` 仅用于本地小场景且不占用异步操作槽位。`UnloadAsync` 成功后场景状态回到 `Idle`；`SwitchAsync` 语义为按 `Single` 加载目标场景（Unity 自动卸载其余普通场景，常驻物体保留）。`SetActiveScene(sceneKey)` 将已加载场景设为活动场景（已为活动场景时幂等成功；未知键、未加载或切换失败返回类型化 `SceneOperationResult` 错误）。场景键到实际场景名/路径的注册表由 `RegisterScene`/`UnregisterScene` 显式维护，`Initialize` 时默认登记 `0_Setup`（`Assets/Scenes/0_Setup.unity`）与 `1_MainContent`（`Assets/Scenes/1_MainContent.unity`）；`SampleScene` 已移除且不再默认登记。启动时由 `FoundationRoot` 加载 `1_MainContent`、设为活动场景并卸载 `0_Setup`（见 §3.0、§3.5）。空键或重复登记按错误拒绝，未知场景键拒绝加载，注销不存在的键返回错误。场景目录数据文件与 schema 留待内容阶段按 #13 定义，不在底座编造业务场景；“资产管理后的场景加载”保留资产依赖钩子（加载场景前通过 `IAssetService` 确保所需资产），具体资产清单格式待业务阶段定义。
- 生命周期：`Initialize` 建立注册表（最小内部配置默认登记 `0_Setup`、`1_MainContent`）与状态机；运行期执行加载/卸载/切换/设为活动场景并维护当前场景集合；`Shutdown` 停止进行中协程/操作、清理事件与自身状态。
- 最小验证：注入假加载器的状态机与事件、注册/注销/未知场景键错误、并发拒绝、`SetActiveScene` 错误路径（用 EditMode 手动协程泵驱动 `CoroutineOperation.Routine`）；PlayMode 验证默认登记不含 `SampleScene`、启动后 `1_MainContent` 为活动场景、`SwitchAsync` 重载与 `SetActiveScene` 幂等。

#### 3.4.7 CLI 服务（CLI）

- 职责与口径映射（`../raw/requirement.md` §底座“CLI服务”；F-05/F-06）：原始需求写“鉴权、通讯事件处理、管理本地 cli.exe 进程生命周期”；#7/#12 拍板改为 Rehab 路线的 Node HTTP CLI 服务 + Unity 轮询客户端；#12/#18/#19 明确默认不启动、纯浏览器不拉起本地进程、Electron 宿主在开关为 true 时负责本地服务生命周期。因此阶段 1 的 Unity 侧不实现任何本地进程拉起，`cli.exe` 不再作为交付形态。**实现归属（单一答案）**：阶段 1 W5 负责 Unity 侧 `ICliService` 轮询客户端、开关/边界与 CLI 契约（线协议/端口/鉴权等拍板后写入本节）；`cli/` 下的 Node HTTP CLI 服务端由阶段 4 按本节契约实现（Node.js，拟定仅用内置 `node:http` 与 `fetch`、零第三方依赖）；阶段 4 不裁决协议，只按写入本节的阶段 1 契约实现/适配服务端、Electron 宿主拉起/停止、代理与页面状态。
- 拟定接口：

```csharp
public delegate IEnumerator CliCommandHandler(CliCommandRequest request, Action<CliCommandResult> complete);

public interface ICliService : IFoundationService
{
    bool IsEnabled { get; }                 // 唯一来源于 WebConfig.cliEnabled
    CliConnectionState State { get; }       // Disabled/Connecting/Connected/AuthFailed/Error
    void ApplyConfig(DataResult<WebConfig> config); // FoundationRoot 启动协程注入；幂等
    void RegisterCommandHandler(string command, CliCommandHandler handler);
    void RegisterEventHandler(string eventName, Action<CliEvent> handler);
    CoroutineOperation<CliEventSendResult> SendEventAsync(string eventName, string payloadJson);
    event Action<CliStateChangedEventArgs> StateChanged;
}
```

- 启用与边界（已拍板 + 拟定实现）：
  - `IsEnabled` 仅由 `WebConfig.cliEnabled` 决定（F-05，键名/路径拟定），不存在其他并行开关；默认 `false`。`FoundationRoot` 的启动协程以 `yield return data.GetWebConfigAsync().Routine` 取得 `DataResult<WebConfig>` 后调用 `ICliService.ApplyConfig(config)`：仅当 `config.Ok=true` 且 `config.Value.cliEnabled=true` 时才 `IsEnabled=true`；为 `false`、`Ok=false`（文件缺失/解析失败/schema 不符）或非法值时一律 `IsEnabled=false`、`State = Disabled`，不建立连接、不轮询、不启动任何进程，并记录诊断；`Initialize` 时若尚未注入配置则按关闭处理（fail-safe）。
  - 为 `true` 时 Unity 客户端才按已定协议连接并轮询；协议、端口、鉴权头/口令、浏览器连接与 CORS 均未决（§6.2），不得在本方案写死，也不得沿用参考项目的默认端口/口令/业务命令表。实施前/实施中须先由 `type/decision` issue 拍板，结论先写入本文件 §3.4.7；拍板后阶段 1 同批接入 Unity 轮询客户端，阶段 4 按同一契约实现 `cli/` Node 服务端与宿主；拍板前阶段 1 只完成开关、边界、契约与假传输测试，真实服务端/轮询不写成已实现或已验证。
  - 协程约定（落实 F-11）：`RegisterCommandHandler` 接收协程处理器 `CliCommandHandler`（返回 `IEnumerator`，完成时调用 `complete(result)` 恰好一次；重复/遗漏完成由服务记录诊断并按错误结果处理）；`SendEventAsync` 返回 `CoroutineOperation<CliEventSendResult>`，轮询与收发由 Unity 侧协程驱动，调用方 `yield return op.Routine` 或经服务调度并读 `op.Result`；取消用 `op.Cancel()`，不使用 `Task`/`async-await`/`CancellationToken`。
  - `cli/` Node 服务端参考线索：Rehab `cli/src/service.ts` + `cli/src/client.ts`（仅 `node:http` + fetch，command/result/event 队列、cursor/state、X-Auth 头；许可未知，复制前核对；数组无上限需加界）、`Assets/Scripts/Bridge/{BridgeProtocol,BridgeBehaviour}.cs`、`csharp/Rehab.CliClient/CliServerClient.cs`、`web/src/unity/bridge.ts`（业务消息词表需重写）。C# 轮询与桥接参考 1130 `ConnectionManager.cs` 的 B 级思路，但不照搬业务协议。
  - 进程边界：`Assets/Scripts/` 运行时代码禁止调用 `Process.Start` 或等价进程启动；`cli/` Node 服务端代码由阶段 4 按本契约实现与交付（不在 `Assets/` 内，不需 `.meta`），其进程生命周期不归 Unity 服务管理，由阶段 4 Electron 宿主在开关为 `true` 时拉起/停止；纯浏览器下即使开关为 `true` 也不能拉起本地进程，应按未决的浏览器连接方案降级并在状态/诊断中可见，不隐藏失败。
- 生命周期：`Initialize` 依据已注入配置决定是否进入连接流程（未注入则关闭）；`Shutdown` 停止轮询协程、注销处理器与事件并释放传输；宿主进程生命周期由阶段 4 宿主管理，不在本服务内。
- 最小验证：开关默认 `false` 时 `IsEnabled=false`、`State=Disabled`、无传输创建、无进程；`ApplyConfig` 注入 `Ok=false`/`cliEnabled=false` 时回落关闭且有诊断；开关为 `true` 时用假传输与手动协程泵验证状态转换、命令/事件注册分发及 `SendEventAsync` 协程操作结果；静态检查 `Assets/Scripts/` 不含进程启动调用与 `Task`/`async-await`；`cli/` Node 服务端契约、鉴权与队列上限的 Node 级测试及 Unity 轮询端到端闭环由阶段 4 在协议拍板后联调补验；阶段 1 仅验证开关、契约与假传输，真实服务端/宿主联动、CORS、浏览器连接当前均未验证。

#### 3.4.8 JS-bridge 服务（JS-bridge）

- 职责（`../raw/requirement.md` §底座“JS-bridge服务”；F-01/F-07）：桥接前端 JS 与 Unity 的通讯。WebGL 与 Electron Windows 壳共用同一份 Web/WebGL 内容，因此只面向 WebGL/Chromium 路线；不携带业务消息词表，业务消息由使用方在自身阶段注册（阶段 4 起按需定义，不在底座编造）。
- 拟定接口：

```csharp
public interface IBridgeService : IFoundationService
{
    void RegisterHandler(string messageType, Func<BridgeMessage, BridgeResponse> handler);
    void UnregisterHandler(string messageType);
    CoroutineOperation<BridgeResponse> SendToJsAsync(string messageType, string payloadJson);
    event Action<BridgeMessage> MessageReceivedFromJs;
}

public readonly struct BridgeMessage
{
    public string Type { get; }        // 拟定信封字段
    public string PayloadJson { get; }
    public string RequestId { get; }
}
```

- 行为约定（拟定）：内部 `IBridgeTransport` 抽象负责物理传输——WebGL/Electron 构建用 `.jslib` 实现（阶段 1 W4 明确纳入并交付，拟定文件路径 `Assets/Plugins/WebGL/FrameworkBridge.jslib`，按本契约自写最小实现，不默认复制许可未知的参考文件），编辑器/单元测试用内存替身。拟定跨端名称（均为拟定，须与 C# 常量同批定稿并更新本文与阶段 4 §3.3.5）：Unity→JS 下行由 C# `[DllImport("__Internal")] FrameworkBridgeEmit(string utf8Json)` 调用 `.jslib` 导出函数 `FrameworkBridgeEmit`，再调用 `window.FrameworkBridge.onMessage(jsonString)`（window 键 `FrameworkBridge`、回调方法 `onMessage`）；JS→Unity 上行由 JS 通过 Unity `SendMessage('FrameworkBridge', 'OnBridgeMessage', jsonString)` 调用常驻桥对象（对象名 `FrameworkBridge`、方法名 `OnBridgeMessage`）。`.jslib` 导出函数名、window 键、对象名与方法名属于跨端契约，必须与 C# 协议常量同批修改并加对照检查（R-C19）。同一 `messageType` 重复注册按错误拒绝，`UnregisterHandler` 幂等；未知 `messageType` 记录诊断，带 `RequestId` 的返回错误响应；消息信封字段（`Type`/`PayloadJson`/`RequestId`）与上述传输名称为拟定，最终名称在阶段 1 实现与阶段 4 JS 壳联调时同批定稿并更新本文。`SendToJsAsync` 返回 `CoroutineOperation<BridgeResponse>`，出站消息在协程中经传输发出并等待 JS 侧响应，调用方 `yield return op.Routine` 后读 `op.Result`；在 WebGL 下可在同一帧或下一泵完成，编辑器/测试走内存替身，不使用 `Task`/`async-await`/`CancellationToken`，取消用 `op.Cancel()`。
- 生命周期：`Initialize` 绑定传输接收端（WebGL 下确保常驻对象名 `FrameworkBridge` 存在并可接收 `OnBridgeMessage`，拟定），运行期注册/派发，`Shutdown` 停止本服务未完成协程、解绑并清空处理器；不持有业务状态。
- 最小验证：内存传输下经手动协程泵驱动 `SendToJsAsync` 的 `Routine`，验证注册/重复注册/注销、入站派发、出站调用传输与完成结果、取消结果、未知类型诊断与错误响应；`Assets/Plugins/WebGL/FrameworkBridge.jslib` 的导出函数名 `FrameworkBridgeEmit`、window 键 `FrameworkBridge.onMessage`、对象名 `FrameworkBridge`、方法名 `OnBridgeMessage` 与 C# 常量一致性静态检查；WebGL 浏览器真实调用需构建并运行 WebGL，阶段 1 不做，标“未验证”，由阶段 4 联调补验。

### 3.5 关键流程

1. **启动**：应用从 `Assets/Scenes/0_Setup.unity`（见 §3.0）启动，入口为 `FoundationServices` 预制体实例所挂的 `FoundationRoot`。`FoundationRoot.Awake` 脱离 `0_Setup` 场景根并对自身物体 `DontDestroyOnLoad`；各服务组件经 `Awake` 自注册到 `FoundationServices` 并绑定/读取自身 Inspector 引用、经 `OnEnable` 订阅内部事件（不跨服务依赖）；`FoundationRoot` 在 `Start` 启动启动协程（`StartCoroutine` 或可泵送调度）→ 按 `InitializationOrder` 依次初始化八项服务（数据 10 → CLI 20 → JS-bridge 30 → 相机 40 → 输入 50 → 资产 60 → 音频 70 → 场景 80，各自在 `OnBind()` 中自取依赖；相机服务优先扫描自身常驻根识别 `MainCamera`）→ 全部服务 `Ready` 后读取配置 `var cfgOp = data.GetWebConfigAsync(); yield return cfgOp.Routine;` → 以 `cfgOp.Result` 调用 `cli.ApplyConfig(...)`（仅当 `Result.Ok && Result.Value.cliEnabled` 才允许后续进入连接流程，否则 `Disabled`）→ Additive 加载业务内容场景 `Assets/Scenes/1_MainContent.unity` → `ISceneService.SetActiveScene("1_MainContent")` 设为活动场景 → `ISceneService.UnloadAsync("0_Setup")` 卸载启动场景 → 进入运行态。内容场景加载失败时保留 `0_Setup` 并记录 `StartupError`；任一服务初始化失败由组合根记录诊断并置 `FoundationStartupState.Failed` 与 `StartupError`，不静默忽略；CLI 配置问题不阻塞其他服务启动（回退关闭）。启动与所有 Unity 侧异步步骤均以 `IEnumerator` 协程驱动，不使用 `Task`/`async-await`（F-11）。
2. **数据读取**：调用 `var op = IDataService.LoadAsync<T>(relativePath)`，在协程中 `yield return op.Routine`（或由数据服务调度）→ 校验相对路径与文件名 → 查缓存或单飞加载 → 按平台选择 `File` / `UnityWebRequest` 协程读取 UTF-8 → 解析并先校验顶层 `schemaVersion` → 绑定 `T` → 持有只读结果，操作 `IsDone` 后经 `op.Result` 返回 `DataResult<T>`；任一步失败返回类型化错误且不返回部分数据，取消用 `op.Cancel()`。运行期不写回 StreamingAssets。
3. **用户数据写入**：调用方通过 `IUserDataStore` 写键值；Unity 侧落 `PlayerPrefs`；Web 壳侧由阶段 4 写 `IndexedDB`；不写入数据根。
4. **CLI 开关**：配置 `webConfig.cliEnabled = false`（拟定）→ `ICliService` 处于 `Disabled`，无连接；`true` 时由协议拍板结果驱动 Unity 轮询（阶段 1 的 Unity 客户端；`cli/` Node 服务端由阶段 4 按阶段 1 契约实现），轮询与命令处理以协程/协程处理器驱动；纯浏览器不拉起本地服务；Electron 宿主（阶段 4）在打包前后读取该值并管理 Node CLI 服务的启动/停止与状态展示，不裁决协议。
5. **JS ↔ Unity**：JS 经 `SendMessage('FrameworkBridge', 'OnBridgeMessage', jsonString)` 入站 → 按 `messageType` 找处理器 → 返回/事件；Unity 在协程中 `yield return SendToJsAsync(...).Routine` 出站到 `.jslib` 导出函数 `FrameworkBridgeEmit` → `window.FrameworkBridge.onMessage`，读 `op.Result` 得 `BridgeResponse`；两侧名称同批变更。
6. **交互与相机**：`IInputService` 轮询输入源 → 状态快照与 `Interaction` 事件 → 已注册 `IInteractable`；相机控制套件（fps/focus/third）仅通过 `ICameraService` 读取主相机、切换视角/背景；业务对交互的响应在后续阶段实现。
7. **资产与场景**：业务/后续阶段在协程中 `yield return IAssetService.LoadAsync(...).Routine`，从 `op.Result` 取得带引用计数的 `AssetHandle` 并在结束时 `Release`；`ISceneService` 的异步加载/卸载/切换/设为活动场景同样以 `CoroutineOperation<SceneOperationResult>`/`SceneOperationResult` 驱动，加载前通过资产钩子确保依赖资产，再加载、增删或切换场景并发出状态事件；场景结构按 §3.0，底座初始化后加载并激活 `1_MainContent`、卸载 `0_Setup`，业务场景操作只影响 `1_MainContent`。
8. **关闭**：`FoundationRoot` 在 `OnDestroy`/`OnApplicationQuit` 逆序 `Shutdown` 八项服务，停协程并清空缓存/订阅；注销桥/CLI 处理器与轮询、释放资产/音频/相机句柄与订阅；测试断言无残留订阅与句柄泄漏。场景卸载边界：`0_Setup` 在启动完成后卸载，仅 `FoundationServices` 常驻物体（含 `MainCamera`、`EventSystem` 子物体）与八项服务实例及其数据/缓存/订阅存活；运行期业务场景操作只卸载/切换 `1_MainContent` 及业务对象；常驻物体仅在应用退出时随生命周期终止。

### 3.6 目录、程序集与命名约定（拟定）

```text
Assets/
  Scenes/
    0_Setup.unity                  # 启动场景，根对象 0_Setup 挂 FoundationServices 预制体实例；初始化完成后卸载
    1_MainContent.unity            # 业务内容场景，根对象 1_MainContent 只放业务对象、不挂服务组件
  Prefabs/
    Foundation/
      FoundationServices.prefab    # 根物体挂八项服务组件与 FoundationRoot，子物体 MainCamera 与 EventSystem；DontDestroyOnLoad 常驻
  Scripts/
    Framework.Runtime.asmdef        # 现有，程序集名保持 Framework.Runtime，不改名
    Foundation/
      Common/                       # IFoundationService、FoundationError、小件（EventBus/对象池/文本源等）
      Data/
      Camera/
      Input/
      Assets/
      Audio/
      Scene/
      Cli/
      Bridge/
      Composition/                  # FoundationRoot（最小组合根）
  StreamingAssets/
    Data/
      framework-config.json         # 拟定路径；schemaVersion + webConfig.cliEnabled=false
  Plugins/
    WebGL/
      FrameworkBridge.jslib         # 拟定路径；W4 交付的 WebGL 桥传输
  Tests/
    EditMode/                       # 拟定测试程序集 Framework.Tests.EditMode
    PlayMode/                       # 拟定测试程序集 Framework.Tests.PlayMode
cli/                                # 拟定 Node HTTP CLI 服务端（阶段 4 按阶段 1 契约交付，非 Unity 资产，无 .meta）
```

- 数据文件名英文小写，数据子目录段同样英文小写；C# 源文件与类型沿用 Unity/C# 常规 PascalCase，测试文件按被测域命名；目录名不使用 `Build`/`build`/`Builds`/`builds`（根 AGENTS §3 第 9 条）。
- 新增测试程序集与 asmdef 引用须在实现前按 [Assets/Scripts/AGENTS.md](../../Assets/Scripts/AGENTS.md) 得到确认，并在实现 issue/PR 中说明依赖方向（测试程序集引用 `Framework.Runtime` 与 Unity Test Framework 测试程序集，不反向依赖）。`Framework.Runtime.asmdef` 保持 `name = Framework.Runtime`；若实现需要修改其 `references`（例如接入包），按红线与设计同批确认并记录。
- 测试程序集按目录分层统一约定：`Assets/Tests/EditMode/` 放置框架根 asmdef `Framework.Tests.EditMode`，各业务域可在其子目录放置独立 asmdef（如 `Assets/Tests/EditMode/CircuitCore/`、`Assets/Tests/EditMode/Lit/`）覆盖父级作用域；引用方向保持单向（测试 → 被测），引用列表与 `includePlatforms` 由各域方案按同一模板列齐。
- 所有位于 `Assets/` 的新增目录/文件（含场景 `0_Setup.unity`、`1_MainContent.unity`，预制体 `FoundationServices.prefab`，`StreamingAssets/Data/framework-config.json`、测试程序集、`.jslib`）由 Unity 编辑器/MCP 刷新/创建并生成配对 `.meta`，不手写 `.scene`/`.prefab`/`.meta`；本文不声称任何上述新增路径已在仓库存在。
- 若实现中契约命名与本方案拟定不同，须同批更新本文件、实现与测试，其他文档只链接本文件，不另立平行定义。

## 4. 依赖与接口契约

### 4.1 上游输入

| 来源 | 提供内容 | 使用方式 |
| --- | --- | --- |
| #19 正文与 Owner 评论、#4–#10、#12–#18 | 执行顺序、阶段 1 范围、数据/CLI/包/平台口径 | 权威口径，冲突按 [总体方案](00-overall-plan.md) §2 覆盖规则 |
| [总体方案](00-overall-plan.md) §3.2–§3.6、§5 阶段 1 | 全局技术口径、单一真源、门禁与阶段边界 | 阶段 1 方案的上位编排，不重复定义 |
| [原始需求](../raw/requirement.md) §底座 | 八项服务职责要点 | 需求输入，不视为已定接口 |
| [初步调研报告](../research/01-initial-research.md)、[参考项目复用调研](../research/02-reference-reuse.md) | 当前基线、A/B 级候选与许可事实 | 选型线索，不是设计决定 |
| [审查阶段方案](99-review-stage-plan.md) | R0/R1 审查判据与流程 | 方案审查与退出审查依据 |

### 4.2 向后续阶段输出的契约

| 下游 | 输出契约 | 承接要求 |
| --- | --- | --- |
| 阶段 2 UI Mockup | 无运行时接口依赖；阶段 2 只做静态样张 | 不因阶段 2 修改底座契约；UI 数据/样式不进阶段 1 底座 |
| 阶段 3 非电业务 | 八项服务接口与生命周期、数据文件规范、事件类型 | 只消费 `Framework.Runtime.Foundation` 契约；需求变更先更新本文件与实现同批交付 |
| 阶段 4 Web 基线与 Electron 壳 | 数据根 `Assets/StreamingAssets/Data/`、相对路径规则（含子目录英文小写）、`schemaVersion` 校验与业务原生 `schema` 共存/包装规则、`framework-config.json` 与 `webConfig.cliEnabled`（拟定）、CLI 宿主边界与阶段 1 CLI 契约、JS-bridge 传输/信封契约与 `.jslib` 拟定名称（`FrameworkBridge.jslib`）、A 级 loader 线索 | 阶段 4 **不裁决协议**，只按拍板后写入本文件 §3.4.7 的阶段 1 CLI 契约在 `cli/` 实现 Node HTTP CLI 服务端，并完成 Electron 宿主拉起/停止、代理与页面状态适配；负责把同一数据目录映射为站点 URL（开发/构建同源），不建第二份真源，同源读取校验同一 `schemaVersion` 并遵循同一路径规则；负责 JS 侧 `bridge.ts` 实现与 WebGL 联调，`.jslib` 导出名/window 键/对象名/方法名与 C# 同批改 |
| 阶段 5 步骤 Demo | 输入事件、相机、数据、资产、场景等底座接口 | 步骤模块属业务，不写入底座；需要新底座能力时先提 issue 并同批更新本文件 |
| 阶段 6 电业务、阶段 7 电路解算、阶段 8 Lit 套件 | 同上；阶段 7 `CircuitCore` 仍保持独立程序集边界，不在阶段 1 引入 | 不预置电路/Shader 相关代码到 `Framework.Runtime` 底座 |

### 4.3 单一真源约定

- 数据真源唯一：`Assets/StreamingAssets/Data/`（F-03/F-04）。本文件定义其格式与读取契约；阶段 4 只做站点 URL 映射；任何阶段不得复制出第二份权威数据。
- 底座接口契约唯一：本文件 §3 是八项服务接口、数据结构、目录与错误约定的定义处；总体方案 §3.2/§3.3 只保留已拍板口径摘要并链接本文件；其他阶段方案引用本文件，不复制字段与消息名。
- CLI 与桥：本文件定义开关契约、服务接口、桥信封与 `.jslib` 传输名；阶段 1 负责 Unity 客户端与 CLI 契约，阶段 4 按阶段 1 契约在 `cli/` 实现 Node HTTP CLI 服务端并做宿主拉起/代理与页面状态适配，不裁决协议；线级协议/端口/鉴权/CORS 在决策 issue 拍板后，先写入本文件 §3.4.7，再同批更新实现、测试与阶段 4 适配。
- 契约变更规则：字段、接口名、消息名、schema 或路径变更须“决策/任务 issue → 本文件 → 实现 → 测试”同批更新，不留平行版本。

### 4.4 与阶段 1 实施任务的输入输出

- 输入：通过 R0 的方案集、阶段 1 实现 issue、本文件、Unity 编辑器/MCP 可用状态。
- 输出：`Assets/Scripts/Foundation/` 契约与核心实现、`Assets/Scenes/0_Setup.unity` 与 `Assets/Scenes/1_MainContent.unity`、`Assets/Prefabs/Foundation/FoundationServices.prefab`（均为拟定路径，由 Unity 编辑器/MCP 创建并生成 `.meta`）、`Assets/Plugins/WebGL/FrameworkBridge.jslib`（拟定路径）、`Assets/StreamingAssets/Data/framework-config.json`、测试程序集与测试、更新后的本文件（若实现首定调整命名/键名）、验证证据与 PR；`cli/` Node HTTP CLI 服务端按拟定分工由阶段 4 实现，不在阶段 1 输出内；未执行验证项逐条标注“未验证”与补验条件。

## 5. 验收标准与验证方法

> 状态声明（2026-12-23 更新）：下表为验收判据；实际执行结果记录于阶段 1 PR 正文与关联 issue（#22/#23/#24/#27/#28、返工 #78、场景流程修正 #80、Input System 接入 #82）。`node .github/scripts/check.mjs` 通过；Unity 编辑器刷新编译 Console 0 错误；EditMode 23/23 通过、PlayMode 2/2 通过（#82 后复跑）；Input System（`com.unity.inputsystem` `1.14.4-t1`）已按 #82 接入并验证编译与 EditMode/PlayMode；WebGL 浏览器真实桥/CLI 联调、Cinemachine/AA/AB 第三方包接入仍按 A1/A3/T-PKG-01 标为未验证，补验条件见 §5.3 与 §6.2。

### 5.1 验收标准（对应 #19“底座接口/数据结构/最小验证可跑”）

| 编号 | 验收项 | 通过判据 |
| --- | --- | --- |
| A1 | 八项服务契约与核心实现 | `Assets/Scripts/Foundation/` 中八项服务均有接口契约与可编译核心实现；Unity 内部 C# 异步接口与实现均按协程口径（`IEnumerator` + `CoroutineOperation<T>`/`StartCoroutine`/可泵送调度），无 `Task`/`async-await`/`CancellationToken` 异步实现（F-11、R-C32）；Input System 已按 #82 接入（`com.unity.inputsystem` `1.14.4-t1`，Unity 编译与 EditMode/PlayMode 通过）；Cinemachine、AA/AB 等其余第三方包按 #5 选型并在 Unity 编译通过后接入，未接入/未验证项标注清楚，不得冒充已完成；`Framework.Runtime` 程序集名未改 |
| A2 | 数据契约 | 数据根、UTF-8 JSON、英文小写文件名与子目录段、顶层 `schemaVersion` 加载校验及与业务原生 `schema` 的共存/包装规则、运行期只读、用户数据写可写存储均有实现与测试；`framework-config.json`（拟定路径）存在且 `schemaVersion` 与 `webConfig.cliEnabled=false` 可加载（`GetWebConfigAsync` 协程操作完成后 `Result` 为类型化结果）；无第二份数据源、无 StreamingAssets 写接口 |
| A3 | CLI 口径 | `ICliService` 默认 `Disabled`；唯一启用条件为 `WebConfig.cliEnabled`（`ApplyConfig` 注入的 `GetWebConfigAsync` 结果为 `Ok` 且 `Value.cliEnabled` 同时满足）；`Assets/Scripts/` 无本地进程启动调用与 `Task`/`async-await`；阶段 1 交付 Unity 客户端/开关/契约，阶段 4 按阶段 1 契约在 `cli/` 实现 Node 服务端并做宿主适配（协议拍板后）；纯浏览器不拉起进程、Electron 宿主负责生命周期的边界在本文件与实现中一致；未决协议未写死 |
| A4 | 底座纯净性 | 未引入业务模块、业务数据 schema、Demo 内容、UI/展示/步骤/接线/解算/装配代码；小件仅限通用最小件（EventBus、对象池、JSON/文本 IO 等）且有来源/许可记录，未扩成“基础模块” |
| A5 | 最小验证可跑 | §5.3 测试清单中标记为阶段 1 可执行的 EditMode 测试在 Unity Test Runner 运行并通过（协程操作由手动协程泵驱动）；PlayMode/集成项在 Unity 可用时执行并留证；未执行项逐条标“未验证”与补验条件 |
| A6 | Unity 编译与 Console | 编辑器刷新/导入后 Console 无新增编译错误，`.meta` 由 Unity 生成且配对；未实机验证前不得写通过 |
| A7 | 门禁与流程 | 本地 `node .github/scripts/check.mjs` 通过，PR `static-gate` 绿色，PR 关联 issue 并写明验证证据；R1 阶段退出审查按 [审查阶段方案](99-review-stage-plan.md) 通过后进入阶段 2 |
| A8 | 场景结构与生命周期 | 按 §3.0 由 Unity 编辑器/MCP 生成/修改并经检查：`Assets/Scenes/0_Setup.unity` 与 `Assets/Scenes/1_MainContent.unity` 存在，`0_Setup` 根对象 `0_Setup` 挂载 `FoundationServices` 预制体实例，`1_MainContent` 根对象 `1_MainContent` 只放业务对象、不挂服务组件；`FoundationServices.prefab` 根物体挂齐八项服务组件与 `FoundationRoot`，子物体含 `MainCamera`（Camera + AudioListener，tag `MainCamera`）与 `EventSystem`（EventSystem + InputSystemUIInputModule，见 #82）；八项服务继承 `FoundationServiceBase<I*Service>`、自身持有数据/缓存/订阅/协程，经 `FoundationServices.Get<T>()`（或 `FoundationRoot.Current.GetService<T>()`）按接口零场景搜索获取；状态机 `Created → Initializing → Ready → ShuttingDown → Disposed`（含 `Failed`）、幂等 `Initialize`/`Shutdown`、启动异常隔离与逆序单次 `Shutdown`、受跟踪协程停止与清理动作生效；`FoundationRoot` 脱离 `0_Setup` 场景根并对 `FoundationServices` 执行 `DontDestroyOnLoad`，初始化完成后 Additive 加载并激活 `1_MainContent`、卸载 `0_Setup`，`MainCamera`/`EventSystem` 随常驻物体保留且唯一；`1_MainContent` 切换/重载不丢服务数据；Build Settings 仅登记 `0_Setup`/`1_MainContent`，不残留 `SampleScene`；PlayMode 场景加载验证通过（#80 后已执行） |

### 5.2 验证层次与方法

1. **静态门禁**：每次改动运行 `node .github/scripts/check.mjs`；检查文档链接、编码/换行、必需文件、`.meta` 配对、JSON 有效性、禁止入库物与过程台账。这是静态检查，不等于编译或运行验证。
2. **Unity 导入与编译（未验证）**：由唯一持锁 agent 通过 Unity MCP 刷新工程并读取 Console；确认 `Framework.Runtime` 与测试程序集无编译错误、`StreamingAssets` 与 C# 文件均有 Unity 生成的 `.meta`。当前 PTC/无 MCP 时记为“未验证”，不启动第二编辑器或批处理实例。
3. **单元测试（未验证）**：使用 `com.unity.test-framework` `1.1.33`，拟定在 `Assets/Tests/EditMode` 与 `Assets/Tests/PlayMode` 建立测试程序集（创建前按 `Assets/Scripts/AGENTS.md` 确认）。EditMode 用自写手动协程泵（递归驱动返回的 `IEnumerator`/`CoroutineOperation.Routine`，不依赖真实帧/真实时间，不使用 `Task.Wait`/`GetAwaiter`）做确定性断言；纯逻辑/假输入源/假传输/假提供者用例在 EditMode；`GameObject`、场景加载、`UnityWebRequest` 等运行时协程用例放 PlayMode，由 Unity 协程运行器或测试协程驱动。
4. **最小集成与运行验证（已执行项见 §5 状态声明；WebGL 仍标未验证）**：编辑器内以协程读取 `framework-config.json`、`0_Setup` 启动完成后加载并激活 `1_MainContent`、卸载 `0_Setup`，`FoundationServices` 常驻物体携带 `MainCamera`/`EventSystem`，`1_MainContent` 切换/重载后服务数据保留（§3.0）；真实资产加载/释放与音频状态保留待阶段后续扩展；WebGL 浏览器内 JS-bridge/CLI 链路依赖阶段 4 构建与宿主，阶段 1 交付 C# 侧、`FrameworkBridge.jslib`（拟定）与 `ICliService`/开关契约（含假传输与手动协程泵测试），`cli/` Node 服务端与宿主/浏览器联动由阶段 4 在协议拍板后实现并联调补验，标“未验证”。
5. **MCP Console 验证安排**：实现 PR 提交前，由当前唯一持有 Unity MCP 的 agent 依次执行“刷新/编译 → 读取 Console（确认 0 新增编译错误）→ 运行测试（Unity Test Runner 或 MCP 测试入口）→ 记录结果”；证据写入 PR 正文或评论。若 MCP 不可用，按 #19 风险段处理：先提交可静态检查的代码/测试与文档，在 PR 中逐项标“未验证”并写明补验条件与 owner；不得伪造 Console 结果或测试通过记录。

### 5.3 测试清单（阶段 1 清单；已执行项见行内标注与 §5 状态声明）

| 编号 | 验证点 | 层次 | 通过判据 |
| --- | --- | --- | --- |
| T-C-01 | EventBus 订阅/发布/退订/重复订阅去重/派发中退订/异常隔离 | EditMode | 事件按约定送达，异常不影响其他订阅者 |
| T-C-02 | 对象池生成/回收/预热/上限/归属校验/重复回收 | EditMode | 按行为约定返回成功或对应错误码 |
| T-C-03 | 文本数据源桌面读取与错误映射 | EditMode | 手动协程泵驱动 `ReadAllText` 的 `CoroutineOperation` 完成后，UTF-8 读取成功；缺文件/读取失败返回类型化错误 |
| T-C-04 | `CoroutineOperation<T>` 完成/取消/幂等与手动泵驱动；协程口径静态检查 | EditMode/静态检查 | 手动泵可将 `Routine` 驱动至 `IsDone` 并读取 `Result`；`Cancel()` 幂等并返回 `ERR_OPERATION_CANCELLED`；`Assets/Scripts/` 无 `Task`/`async-await`/`CancellationToken` 异步实现（纯 .NET/Editor-only 边界除外） |
| T-D-01 | 合法数据文件加载与缓存 | EditMode | 手动泵驱动 `LoadAsync` 的 `CoroutineOperation` 完成后 `Result` 为 `Ok` 与强类型数据，重复加载命中缓存 |
| T-D-02 | `schemaVersion` 缺失/非整数/不支持 | EditMode | 返回 `ERR_DATA_SCHEMA_UNSUPPORTED`，不返回部分数据 |
| T-D-03 | 非法 JSON、缺文件、非法文件名/子目录段、路径穿越 | EditMode | 分别返回类型化错误，不访问数据根外路径 |
| T-D-04 | 用户数据存储读写删 | EditMode | 内存实现与 `PlayerPrefs` 实现往返一致；数据服务无 StreamingAssets 写接口 |
| T-D-05 | `framework-config.json` 默认配置读取与损坏回落 | EditMode | 手动泵驱动 `GetWebConfigAsync` 完成后，正常 `Ok=true` 且 `cliEnabled=false`；缺失/损坏 `Ok=false`、`Value.cliEnabled=false` 并有诊断 |
| T-D-06 | 顶层 `schemaVersion` 与业务原生 `schema` 共存/包装，以及 1130 原生格式夹具边界 | EditMode | 同级共存与信封包装两种落位通过校验并交业务适配层；无 `schemaVersion` 的 1130 原生网表夹具被拒绝且不作权威数据加载 |
| T-CAM-01 | 主相机/AudioListener/Brain 唯一性与存在性 | EditMode/PlayMode | 重复配置初始化后仅一个有效主相机；Cinemachine 部分在包接入后验证（当前未验证） |
| T-CAM-02 | 主相机访问、背景设置读取、切换事件 | EditMode/PlayMode | 访问非空；背景往返一致；事件次数正确 |
| T-IN-01 | 交互物注册/注销与轮询事件、去重规则 | EditMode | 命中时 `OnInteraction` 一次且 `Interaction` 广播一次（同一事件、`Target`/`Kind`/`ScreenPosition` 正确）；未命中仅广播 `Target=null` 一次；未注册不收到；注销后不再收到 |
| T-IN-02 | 鼠标/键盘状态快照映射 | EditMode | 假输入源状态映射正确 |
| T-IN-03 | 相机控制套件互斥切换 | EditMode | 仅一个套件生效，旧套件释放 |
| T-IN-04 | 主指针本帧按下/松开查询与共享主相机射线拾取、拖拽组合口径 | EditMode | 假输入源与主相机下查询准确；拾取结果与已注册交互物一致；拖拽由 `PointerSnapshot` + `TryPickInteractable` 在业务层组合，输入服务无独立 Drag 事件 |
| T-IN-05 | 新 Input System 适配器设备快照映射（`InputSystemPollSource`） | EditMode | 无设备时返回空快照不抛异常；InputTestFixture 添加 Mouse/Keyboard 后位置、本帧按下/松开、保持与 `KeyCode` 映射正确（#82 已实现并通过） |
| T-AS-01 | 资产加载/共享引用/释放/事件顺序/泄漏检查 | EditMode | 手动泵驱动 `LoadAsync` 协程完成后，引用归零卸载，事件顺序符合约定，重复释放报错 |
| T-AS-02 | 资产缺失失败与错误事件 | EditMode | 手动泵驱动协程完成后返回类型化错误并派发失败事件；取消返回 `ERR_OPERATION_CANCELLED` |
| T-AU-01 | 音频播放/暂停/恢复/停止状态机与事件 | EditMode | 状态与事件按约定一致 |
| T-AU-02 | 总线音量/静音与句柄音量混合 | EditMode | 混合结果符合约定公式 |
| T-SC-01 | 场景状态机、事件、注册/注销/未知场景、并发请求拒绝、设为活动场景 | EditMode | 手动协程泵驱动 `LoadAsync`/`UnloadAsync`/`SwitchAsync` 协程；状态转换正确（卸载成功后回到 `Idle`）；最小配置默认登记 `0_Setup`、`1_MainContent` 且不含 `SampleScene`；重复登记与未知键报错；`SetActiveScene` 未知键/未加载返回类型化错误；并发返回 `ERR_SCENE_BUSY`；取消返回 `ERR_OPERATION_CANCELLED`（已实现并通过） |
| T-SC-02 | 场景注册表与内容场景切换 | PlayMode | 默认注册表仅含 `0_Setup`/`1_MainContent`，加载 `SampleScene` 返回 `ERR_SCENE_UNKNOWN_KEY`；启动后 `1_MainContent` 为活动场景，`SetActiveScene` 幂等；`SwitchAsync` 重载后常驻服务不重建（已实现并通过） |
| T-SET-01 | `0_Setup`/`1_MainContent` 场景存在且层级正确 | 编辑器/MCP 检查 + PlayMode | `Assets/Scenes/0_Setup.unity` 根对象 `0_Setup` 下挂 `FoundationServices` 预制体实例（无独立 `Main Camera`）；`Assets/Scenes/1_MainContent.unity` 根对象 `1_MainContent` 只放业务对象、不挂底座服务组件；`SampleScene` 已移除（已检查） |
| T-SET-02 | `FoundationServices.prefab` 挂齐八项服务组件、`FoundationRoot` 及 `MainCamera`/`EventSystem` 子物体 | 编辑器/MCP 检查 | 预制体 `Assets/Prefabs/Foundation/FoundationServices.prefab` 根物体挂八项服务组件与 `FoundationRoot` 各恰一份；子物体 `MainCamera`（Camera + AudioListener + URP 相机数据，tag `MainCamera`）与 `EventSystem`（EventSystem + InputSystemUIInputModule，见 #82）；不含业务内容（已检查） |
| T-SET-03 | 服务数据跨 `1_MainContent` 加载/切换/卸载不丢 | PlayMode | 启动后 `0_Setup` 已卸载、`1_MainContent` 已加载并激活；切换/重载 `1_MainContent` 后 `FoundationRoot.Current` 实例、数据缓存、相机/输入注册等仍由常驻服务持有并可按接口读取（已实现并通过） |
| T-SET-04 | 生命周期顺序与逆序 `Shutdown` | EditMode/PlayMode | `Awake` 注册服务并仅绑定/读取自身配置引用、不跨服务依赖；`OnEnable` 订阅内部事件；`Start` 中 `FoundationRoot` 启动协程按 `InitializationOrder` 顺序初始化；`Update` 仅输入/CLI 轮询；`OnDisable` 退订；`OnDestroy`/`OnApplicationQuit` 逆序单次 `Shutdown` 八项服务并停受跟踪协程、清缓存/订阅；顺序可观察且无残留订阅与协程（EditMode 已实现 T_SET_04；PlayMode 启动与常驻链路已随 #80 验证） |
| T-SET-07 | `FoundationServices` 静态门面 | EditMode | 按接口类型与具体类型 O(1) 解析，`TryGet`/`Require`/`IsReady` 正确，`Awake` 自注册、`OnDestroy` 自注销，不依赖 `FindObjectOfType`/`FindGameObject` |
| T-SET-08 | 基类生命周期幂等与自注册 | EditMode | `Created → Ready → Disposed`，`Initialize`/`Shutdown` 重复调用各只执行一次，`OnDestroy` 不再触发第二次 `Shutdown` 并自注销 |
| T-SET-09 | 服务初始化失败状态 | EditMode | `OnInitialize` 抛异常后服务进入 `Failed`，再次 `Initialize` 被拒绝，异常上抛供组合根隔离 |
| T-SET-10 | 组合根启动失败隔离 | EditMode | 某服务初始化抛异常时 `FoundationRoot.State = Failed`、`StartupError.Code = ERR_SERVICE_INIT_FAILED`，按 `InitializationOrder` 其后的服务不初始化，已构造服务在销毁时逆序 `Shutdown` |
| T-SET-05 | 常驻物体与启动场景切换 | PlayMode | 从 `0_Setup` 启动，`FoundationServices` 物体脱离场景根并进入 `DontDestroyOnLoad`；初始化成功后 Additive 加载 `1_MainContent`、设为活动场景并卸载 `0_Setup`；`MainCamera` 与 `EventSystem` 为其子物体并存活，相机与 AudioListener 各仅一个（已实现并通过） |
| T-SET-06 | PlayMode 场景加载验证 | PlayMode | 启动完成后仅 `1_MainContent` 处于加载状态；`SwitchAsync` 重载 `1_MainContent` 后 `FoundationRoot.Current` 实例、状态 `Running`、服务数据与子物体保持不变；全程以协程驱动（不以 `Task`/`async-await` 替代）（已实现并通过） |
| T-CLI-01 | 默认开关关闭 | EditMode | 未注入配置或 `ApplyConfig` 为 `Ok=false`/`cliEnabled=false` 时 `IsEnabled=false`、`State=Disabled`、不创建传输、不启动进程 |
| T-CLI-02 | `ApplyConfig` 缺省/损坏回落与诊断 | EditMode | 配置缺失/损坏（`GetWebConfigAsync` 返回 `Ok=false`）时关闭且有诊断 |
| T-CLI-03 | 开关启用状态转换、协程命令处理器与事件注册 | EditMode | 假传输 + 手动协程泵下状态与分发正确，`CliCommandHandler` 协程完成回调一次，`SendEventAsync` 协程结果正确；静态检查 `Assets/Scripts/` 无进程启动调用与 `Task`/`async-await` |
| T-CLI-04 | `cli/` Node HTTP CLI 服务端与 Unity 轮询端到端闭环 | 阶段 4 联调/Unity | 协议/端口/鉴权/CORS 拍板并写入 §3.4.7 后，阶段 4 按契约在 `cli/` 实现服务端并完成宿主与 Unity 轮询联调；当前未验证 |
| T-BR-01 | 桥处理器注册/重复注册/注销/入站派发/未知类型 | EditMode | 按行为约定派发或返回错误与诊断 |
| T-BR-02 | 桥出站消息经传输发送与协程完成 | EditMode | 手动泵驱动 `SendToJsAsync` 的 `CoroutineOperation` 完成后，传输收到类型、负载与请求 ID，`Result` 为响应/错误；取消返回 `ERR_OPERATION_CANCELLED` |
| T-BR-03 | `FrameworkBridge.jslib` 导出函数名 `FrameworkBridgeEmit`、window 键 `FrameworkBridge.onMessage`、对象名/方法名 `FrameworkBridge`/`OnBridgeMessage` 与 C# 常量一致 | 静态检查 | 两侧名称同批一致 |
| T-PKG-01 | 第三方包接入项（Input System/Cinemachine/AA/AB） | Unity 编译/PlayMode | Input System 已按 #82 接入（`com.unity.inputsystem` `1.14.4-t1`，编译与 EditMode/PlayMode 通过）；Cinemachine/AA/AB 仍按 #5 未接入、保持“未验证” |

## 6. 风险、未决与应对

### 6.1 风险与应对

| 风险 | 依据 | 应对 |
| --- | --- | --- |
| PTC 模式下 Unity MCP 不可用，编译、`.meta` 导入、PlayMode 与可视化验证无法即时完成 | #19 风险段、F-09 | 先交付可静态检查的接口、实现、配置与测试；未执行项在 PR 中逐项标“未验证”并写补验条件；待 MCP/编辑器可用时补做并通过 R1；绝不把未跑项写成通过 |
| 除已接入的 Input System 外，第三方包（Cinemachine、Addressables、JSON 库）版本与许可未定，且当前不安装 | #5、F-02、#82、`../research/02-reference-reuse.md` §2 | 契约不依赖具体版本；实现时按 #5 选型并以 `2022.3.62t16` 编译通过为准；需改 `manifest.json` 时与 Unity 更新的 `packages-lock.json` 同批提交；Input System 已按 #82 接入，其余未接入部分标注条件与未验证状态 |
| 参考项目许可多数未知（7 个中仅 1130 有根 MIT）；A 级件未在 1222 编译验证 | `../research/02-reference-reuse.md` §1–§4 | 只作线索，不默认复制；复制前核对来源与许可并记录在实现 issue/PR；未知许可不复制、不再分发；B 级管理器须剥离业务耦合后重写，不整文件照搬 |
| 参考实现已知隐患被带入：VRF AA handle 疑泄漏、`BundleBuilder.sweepStale` 删目标目录其它产物、Rehab 本地服务数组无上限、`StreamingTextLoader` 无缓存/并发策略 | `../research/02-reference-reuse.md` §3、§4 | 资产句柄引用计数与泄漏告警；不引入危险构建工具；CLI 队列设上限并压测；自补缓存与单飞并发策略，作为实现与审查检查项 |
| CLI 协议/端口/鉴权/CORS 未拍板，阶段 1 无法闭环 Unity 轮询真实链路与阶段 4 服务端 | #7/#12/#19、[总体方案](00-overall-plan.md) §6.3 | 阶段 1 先落开关、默认关闭、服务契约、边界与假传输测试；线级内容在决策 issue 拍板后写入本文 §3.4.7，再由阶段 1 接入 Unity 轮询、阶段 4 在 `cli/` 实现 Node 服务端与宿主；不写死端口/口令 |
| 相机/输入参考实现与业务、旧包版本强耦合，`third` 套件不完整，FPS 参考含许可待核的 Starter Assets | `../research/02-reference-reuse.md` §4 | 只保留最小契约与核心；相机/输入控制不携带业务字段，不复制来源不明控制器；`third` 如有缺口如实标注 |
| 新增 Unity 资产/目录/测试 asmdef 产生 `.meta` 与程序集边界问题 | 根 AGENTS §3 第 4 条、[Assets/Scripts/AGENTS.md](../../Assets/Scripts/AGENTS.md) | 由 Unity 编辑器/MCP 刷新生成并回读 `.meta`；新增 asmdef 先确认；不手写 `.meta`、不伪造 GUID、不手改 `packages-lock.json` 与生成物 |
| 范围蔓延：底座混入业务模块或演示内容 | #19、F-08、R-C14 | 以 §1.4 与 A4 验收卡边界；小件仅限通用最小件；发现业务需求先记 issue，进入对应阶段 |
| 实现默认（键名/路径/接口名）与后续阶段理解不一致 | F-05、§2.3 | 本文件明标“拟定”；实现首改确认后同批更新本文、代码、测试；其他文档只链接本文件 |
| 实现偏离 Unity 协程口径，混用 `Task`/`async-await`/`CancellationToken` 导致 R-C32 不通过或 WebGL 运行异常 | F-11、[总体方案](00-overall-plan.md) §3.7、[审查阶段方案](99-review-stage-plan.md) R-C32 | 接口统一为 `CoroutineOperation<T>` 与 `IEnumerator`/回调协程处理器；EditMode 用手动协程泵；实现与评审按 R-C32 做静态检查（纯 .NET 核心、Editor-only、Node CLI、Web/Electron JS 除外）并拦截 |

### 6.2 未决项（本方案不裁决，均指向 issue 或待开 issue）

| 未决项 | 来源/状态 | 对阶段 1 的影响 | 处理方式 |
| --- | --- | --- | --- |
| `WebConfig.cliEnabled` 键名、嵌套结构、`framework-config.json` 路径的最终定稿；`schemaVersion` 数值与数据文件拆分 | #12/#13/#19；键名与路径仅为拟定，#13 授权技术侧拟定数值 | 影响配置加载测试与数据文件规范 | 阶段 1 按 §3.4.1 拟定值实现并补测试；最终定稿走 `type/decision` issue 或实现首改确认，同批更新本文 |
| CLI 协议、端口、鉴权、浏览器连接方式与 CORS | #7/#12/#19 未定（[总体方案](00-overall-plan.md) §6.3） | 阻止阶段 1 接入 Unity 轮询真实协议与阶段 4 `cli/` Node 服务端/宿主联动验证 | 需另开 `type/decision` + `status/待拍板` issue 跟踪；拍板后先写入本文件 §3.4.7，再由阶段 1 接入 Unity 轮询客户端、阶段 4 按契约在 `cli/` 实现服务端并做宿主/页面适配；拍板前阶段 1 只落默认关闭开关、契约边界与假传输测试 |
| 第三方包产品/版本/许可：Input System 已按 #82 由负责人确认使用并接入 `com.unity.inputsystem` `1.14.4-t1`；Cinemachine、Addressables、JSON 库与是否同时做 AA/传统 AB 仍未定 | #5/#19/#82；#5 授权实现侧以编译通过为准选型 | 影响相机/资产服务的完整实现与验证；输入服务已解除该未决 | 其余包实现时按 #5 选型并记录编译结果；AA/AB 是否都做未决，先按需接入内置提供者，不预设两套构建 |
| 相机/输入/资产/音频/场景服务接口命名与细节（本文拟定稿） | 本方案 §3；非负责人已拍板细节 | 决定实现形态 | R0 方案审查确认；实现首改如调整须同批更新本文与测试 |
| 场景资产路径与命名：`Assets/Scenes/0_Setup.unity`、`Assets/Scenes/1_MainContent.unity` 及根对象 `0_Setup`/`1_MainContent` | F-12 已拍板 `0_Setup`/`1_MainContent` 场景分层方向；实现首改已确认（§2.3） | 影响场景创建、构建场景列表、场景服务默认配置与 PlayMode 场景验证 | 已确认并落地：由 Unity 编辑器/MCP 创建并维护，§3.0、实现与测试同批更新 |
| 服务预制体路径/命名：`Assets/Prefabs/Foundation/FoundationServices.prefab` | F-12 已拍板“`0_Setup` 中一个预制体空物体挂所有服务”；实现首改已确认路径与命名（§2.3） | 影响预制体创建、挂载与调用入口 | 已确认并落地：根物体含 `MainCamera`/`EventSystem` 子物体，由 Unity 编辑器/MCP 创建并维护 |
| 八项服务组件字段命名与 Inspector 暴露字段/最小引用 | F-12 要求服务挂预制体并数据自持；具体组件字段为拟定，非负责人已拍板细节 | 影响预制体序列化配置与测试注入 | 实现首改已确认；受控静态入口按 #78 定为 `FoundationServices` 门面（见 §2.3、§3.3） |
| 常驻策略与启动场景卸载 | F-12 已拍板 `1_MainContent` 可切换不丢服务数据；#80 明确 `0_Setup` 初始化后卸载、`FoundationServices` 物体 `DontDestroyOnLoad` | 影响场景切换实现、PlayMode 验证与编辑器场景列表 | 已确认并落地（§2.3、§3.0）：`FoundationServices` 常驻并携带 `MainCamera`/`EventSystem`，启动后加载并激活 `1_MainContent`、卸载 `0_Setup` |
| `SampleScene` 处置 | 负责人已手动移除 `Assets/Scenes/SampleScene.scene` 与 `.meta`（#80） | 影响场景服务默认登记、Build Settings 与测试 | 已确认并清理：移除默认登记、Build Settings 项、测试与文档引用，不保留该场景 |
| EventBus、对象池、JSON/文本 IO 是否复用参考实现及其许可 | #19 要求评估；参考项目许可见 `../research/02-reference-reuse.md` §2 | 影响 W2 采用或自写 | 实现时评估并在实现 issue/PR 记录结论与许可；未知许可不自写进复制路径 |
| `assistant/` 定位与后续实现 | #12/#19 首版不实现 | 不影响阶段 1 | 保持不实现，后续另立 issue |
| Demo 题材、业务模块拆分、业务数据 schema、场景内容 | #19 明示进入对应阶段再定 | 不属于阶段 1 | 不预先编造；由对应阶段立项后另定 |

## 7. 流程与双仓库要求

### 7.1 阶段关口与 GitHub 流程

- 实施前须通过 R0 方案审查；实施完成后按 [审查阶段方案](99-review-stage-plan.md) 通过 R1 才能进入阶段 2。
- 阶段 1 实施前先按 `.github/ISSUE_TEMPLATE/` 建立任务 issue（含 `type/*`、`area/*` 标签与 milestone）；禁止直接向 `main` 提交；分支名 `<type>/<slug>`，提交与 PR 标题用 Conventional Commits 前缀。
- 只用显式路径提交：`git add -- <路径...>`；禁止 `git add .` / `git add -A` / `git commit -a`。
- 提交前运行 `node .github/scripts/check.mjs`；PR 正文按模板写 `Closes #<issue>`、说明验证证据与未验证项，保留官方 dsh 徽章；PR 通过 `static-gate` 后用 rebase merge 合并并删除源分支，本地切回 `main` 并 `git pull --ff-only`。
- 合入时同步更新 [docs/design/AGENTS.md](AGENTS.md) 索引表：保持 `01-foundation.md` 一行在册，文档状态、摘要与本次契约/实现变更一致；索引与正文同批提交，不留给后续补录。
- 过程记录（待办、待拍板、进度、决策过程）只进 GitHub issue；不新建 `TODO.md`/`DECISION.md`/`ROADMAP.md` 等台账；不提交密钥、令牌、口令或本机绝对路径；`.env*` 只可提交脱敏示例。

### 7.2 Unity 与资产纪律

- `Assets/` 下任何新增、移动或重命名（含 `Foundation/` 源码、`Assets/StreamingAssets/Data/framework-config.json`、`Assets/Tests/` 测试程序集、`Assets/Plugins/WebGL/FrameworkBridge.jslib`）须经 Unity 编辑器或 MCP 刷新导入并取回生成的 `.meta`；不手写、伪造、修改 `.meta` 或 GUID。`cli/` 为阶段 4 按阶段 1 契约实现的 Node 服务端目录，不在 `Assets/` 内，不生成也不提交伪造的 `.meta`。
- 同一工程同一时刻只保留一个编辑器实例；同一时刻只让一个 agent 独占 Unity MCP（含只读调用）；活动编辑器未关闭时不对同一工程启动第二编辑器或批处理实例；不得为刷新杀死活动编辑器。
- 不手改 `Library/`、`Temp/`、`Logs/`、`obj/`、`UserSettings/`、生成的 `*.csproj`/`*.sln`、`Packages/packages-lock.json`、构建产物、依赖目录、`.plastic/`、`.git/`；`manifest.json` 变动与 Unity 更新的 `packages-lock.json` 同批提交。
- 场景、预制体等资产由 Unity 管：`0_Setup`/`1_MainContent` 场景、`FoundationServices` 预制体及其他 `.scene`/`.prefab` 序列化资产一律经 Unity 编辑器/MCP 创建与修改，并由 Unity 生成配对 `.meta`，不手写或伪造场景/预制体 YAML、不伪造 GUID；若创建 `AudioMixer` 等资产同样由 Unity 生成并配对 `.meta`。
- Unity 内部调用的 C# 异步一律用协程实现（`IEnumerator` + `StartCoroutine`/可泵送调度 + `CoroutineOperation<T>`），不做 `Task`/`async-await`/`CancellationToken` 异步接口；纯 .NET 核心（阶段 7 `CircuitCore` 及 `noEngineReferences=true` 测试）、Editor-only 工具、Node CLI 服务与 Web/Electron JS 按各自运行时约定处理（F-11、[总体方案](00-overall-plan.md) §3.7、[审查阶段方案](99-review-stage-plan.md) R-C32）。实现、测试与 PR 说明须体现该口径，评审按 R-C32 检查。
- 文本与编码：所有新增/修改的文档、脚本、配置为 UTF-8 无 BOM、LF；Markdown 用中文、路径用 `/`、相对链接指向真实存在的文件；仓库内容不使用 emoji；不用 `Build`/`build`/`Builds`/`builds` 命名项目目录。
- 变更本文件契约时，实现、测试与文档同批交付；新增事实有证据，建议与决定分开标注；未实机验证项保持“未验证”。

### 7.3 双仓库同步（GitHub 先、PlasticSCM 后）

- 完成 GitHub PR 合并并同步 `main` 后，再在同一工作副本做 PlasticSCM checkin；两步针对同一最终基线，只排除 VCS 元数据与生成物。
- 用 `cm status --all --xml=<文件> --encoding=utf-8` 或 `cm status --header` 读取状态；修改已纳管文件按需 `cm co <显式路径>`，新文件用 `cm add <显式路径>`；禁止 `cm add .`、`cm co .`、`cm undo`、强制合并或历史改写。
- 用 `cm checkin --commentsfile=<UTF-8 说明文件> <显式路径...>`，说明包含本次 GitHub PR/commit 线索；提交后读回新 changeset（`cm log` 等）核对路径、`.meta` 配对与最终状态，并在 GitHub PR 下补评论记录该 `cs:N`。完整命令与排错按 [.agents/skills/dual-repo.md](../../.agents/skills/dual-repo.md)。
- 合并/同步后的证据（`static-gate` 结果、Unity Console 与测试输出、Plastic `cs:N` 回读）作为 R1 退出审查输入；无法在 Plastic 侧绕过评审，临时例外须明确说明并补记。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
