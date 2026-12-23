# Assets/Scripts/AGENTS.md

本文件是 `Assets/Scripts/` 的唯一局部手册；全局红线与双仓库流程见根 [AGENTS.md](../../AGENTS.md)，已定设计见 [docs/design/AGENTS.md](../../docs/design/AGENTS.md)。在本目录新增或修改 C# 代码前先读本文件。

## 当前状态（2026-12-23，阶段 3 非电业务）

- `Framework.Runtime.asmdef` 保持程序集名 `Framework.Runtime`，当前 `references` 只有 `Unity.InputSystem`。
- `Foundation/` 下共 22 个 C# 源文件，命名空间统一为 `Framework.Runtime.Foundation`，按域分目录：
  - `Common/`：`IFoundationService.cs`（生命周期契约 `IFoundationService` / 基类 `FoundationServiceBase<TContract>` / 服务定位器 `FoundationServices` / 错误与结果模型 `FoundationError(s)`、`FoundationResult` / 日志门面与实现）、`IEventBus.cs`（`IEventBus`、`EventBus`）、`CoroutineOperation.cs`（`CoroutineOperation<T>`、`CoroutinePump`）、`ObjectPool.cs`、`ITextDataSource.cs`（文本源、路径校验、JSON 头校验）。
  - `Composition/`：`FoundationRoot.cs`（唯一组合根）。
  - 八项底座服务（契约模型与实现同域放置）：`Data/`（初始化顺序 10）、`Cli/`（20）、`Bridge/`（30）、`Camera/`（40）、`Input/`（50）、`Assets/`（60）、`Audio/`（70）、`Scene/`（80）。通常 `I<域>Service.cs` 放模型与 `I<域>Service` 契约，`Foundation<域>Service.cs` 放 `Foundation<域>Service` 实现及该域后端/辅助类。
- 服务实现继承 `FoundationServiceBase<TContract>` 并实现对应 `I<域>Service`；依赖通过 `SetDependencies`（仅 `Created` 状态可调用）注入，或在 `OnBind` 中通过 `FoundationServices` 按契约解析；外部只通过契约接口与 `FoundationServices` / `FoundationRoot.GetService<T>()` 获取服务，不直接 `FindObjectOfType` 或自行创建第二个服务实例。
- Input 使用新 Input System（`UnityEngine.InputSystem`）；Bridge 协议常量需与 `Assets/Plugins/WebGL/FrameworkBridge.jslib` 一致；数据服务默认从 `StreamingAssets/Data` 读取，配置默认文件为 `framework-config.json`。
- `Roam/` 是阶段 3 漫游业务模块（#42，见 [docs/design/03-non-electrical-business.md](../../docs/design/03-non-electrical-business.md) §3.5 与 §3.5.1），仍在 `Framework.Runtime` 程序集内：
  - `RoamSession.cs`（`Framework.Runtime.Roam`）：显式注入 `IDataService/ISceneService/IAssetService/ICameraService/IInputService/logger` 的普通类；`EnterAsync/SwitchAsync/MoveToAsync/ExitAsync` 负责数据校验、分块 Additive 加载/迟滞卸载、展品/展板 `Texture2D`/`TextAsset` 句柄按需加载与释放、相机第一人称控制器装配/恢复；不接步骤/任务/电业务逻辑。
  - `RoamSceneModels.cs`：`roam-scenes.json` 的序列化模型、默认值/范围与 `RoamSceneDataValidator`；`RoamSessionContracts.cs`：`RoamErrors`、状态/事件/结果类型。
  - `InputController/InputControllerBase.cs`：抽象输入控制器基类（俯仰钳制参数、FOV 缩放/恢复共享单协程、`Transport`）；按负责人 2026-12-23 指示参考只读工程 `MCV_Module_0928/Assets/Scripts/InputController` 结构，经 `Initialize(ICameraService, IFoundationLogger)` 适配阶段 1 服务，不使用 Cinemachine/全局管理器。
  - `InputController/FirstPersonController/FirstPersonController.cs`（含 `RoamFirstPersonSettings`）：`CharacterController` 第一人称移动/跳跃/重力/球体着地检测/视角旋转/传送，主相机即玩家根；不使用 `PlayerInput`。
  - `InputController/Common/InputSystem/StarterAssetsInputs.cs` 是控制器唯一输入状态出口；`RoamInputFeeder.cs` 从阶段 1 `IInputService` 快照写入输入缓存（`DefaultExecutionOrder(-100)`）。`IInputService` 暂无滚轮通道，滚轮只在 `RoamInputFeeder.ReadZoomDelta` 直接读 `Mouse.current.scroll` 适配，后续输入服务补齐后应迁入；其余输入不直接读设备。
- 本目录没有额外的全局管理器或单例；测试程序集位于 `Assets/Tests/`（EditMode / PlayMode，含 `Roam*Tests.cs`），不在本目录。漫游演示场景在 `Assets/Scenes/Roam/`（已加入 Build Settings），漫游数据/素材在 `Assets/StreamingAssets/Data/roam-scenes.json` 与 `Assets/StreamingAssets/Roam/`。

## 局部规则

1. **先有设计或明确任务，再写代码。** 不在没有任务的情况下批量生成占位脚本、管理器或公共接口。实现前先读 [docs/design/AGENTS.md](../../docs/design/AGENTS.md) 指向的已定设计；需要新程序集、asmdef 引用或公共契约时先提出并等确认。
2. **Unity 资产规则优先。** 这里的文件在 `Assets/` 内：不得手写或修改 `.meta`；新增、移动、重命名、删除后通过 Unity 编辑器或 MCP 刷新/导入，由 Unity 生成或维护 `.meta`，并保留 GUID。不要手工编辑场景、预制体等序列化资产。
3. **保留程序集边界。** 当前程序集名为 `Framework.Runtime`。未经设计决定不改名、不移动 asmdef、不新增分域 asmdef，不靠 `Assembly-CSharp` 兜底；跨程序集引用写在 asmdef 的 `references` 中并说明依赖方向（当前 `references` 为 `Unity.InputSystem`，新增包引用先确认）。
4. **与现有风格一致。** 先看同域现有源码再写；C# 文件用 UTF-8 无 BOM、LF、4 空格缩进，命名清晰，避免无必要的全局状态和可写静态字段。
5. **验证。** 写入 C# 后通过 MCP 请求 Unity 刷新并读取 Console，确认没有新增编译错误，再运行 `node .github/scripts/check.mjs`。未运行的测试不能写成通过。若活动编辑器或 MCP 不可用，停下来告知，不另起批处理实例、不杀编辑器。
6. **保持本目录整洁。** `Library/`、`Temp/`、`Logs/`、`obj/`、生成的 `.csproj` / `.sln` 与用户设置不入库；不要在本目录放置业务数据、文档或运行期依赖。

## C# 与 Unity 代码规范

### 命名与文件组织

- 类型、接口实现类、公共方法/属性/事件/常量用 PascalCase；接口加 `I` 前缀；私有字段用 `_camelCase`；`[SerializeField]` 私有配置字段用 lowerCamelCase（如 `createDefaultBackend`）。
- 底座按域放到 `Foundation/<域>/`，跨服务共享的小件放 `Foundation/Common/`，只有组合根放 `Foundation/Composition/`；阶段 3 业务模块按已定设计放 `Roam/`（输入控制器在 `Roam/InputController/`）。不得在 `Scripts/` 下新增无设计的 Managers、单例或全局入口。
- 同一文件可放多个关联小类型（契约 + 请求/事件/结果模型），保持现有粒度；主要契约与实现仍按 `I<域>Service.cs` / `Foundation<域>Service.cs` 命名，避免为每个小 DTO 机械拆文件。
- 底座统一命名空间 `Framework.Runtime.Foundation`；阶段 3 漫游用 `Framework.Runtime.Roam` 及 `Roam.InputController[.FirstPersonController / .Common.InputSystem]`（已写入设计 03 §3.5.1）；除非有新设计，不新增命名空间层级。

### 生命周期、异步与 Unity API

- 服务必须继承 `FoundationServiceBase<TContract>` 并实现对应契约；业务初始化写在 `OnBind` / `OnInitialize` / `OnShutdown`，不重写或隐藏基类的 `Awake` / `OnDestroy` 等 Unity 消息，需要时使用 `OnServiceAwake` / `OnServiceEnabled` / `OnServiceDisabled` 钩子。
- 服务内部协程通过 `StartServiceCoroutine` 启动，清理动作通过 `TrackCleanup` 登记；`OnShutdown` 必须清空集合、释放句柄并解除事件订阅（必要时置 `null`），保证重复初始化/关闭幂等。
- 所有异步操作统一返回 `CoroutineOperation<T>`：协程实现返回 `IEnumerator`，公开异步方法以 `Async` 结尾并返回 `CoroutineOperation<T>`，失败/取消通过类型化结果与错误码表达。禁止使用 `Task` / `async` / `await` / `CancellationToken` 风格，禁止在运行时代码中调用 `Process.Start`（静态门禁会扫描整个 `.cs` 文本，注释中也不要出现这些标识符）。
- 业务方法入口先校验生命周期状态（`EnsureReady` 或显式判断 `LifecycleState`）；参数契约违规抛 `ArgumentException` / `ArgumentNullException` / `InvalidOperationException`，可预期失败返回类型化结果，不静默吞错。
- 输入统一使用新 Input System（`UnityEngine.InputSystem`），不引入旧 `UnityEngine.Input`。平台差异代码用 `#if UNITY_WEBGL && !UNITY_EDITOR` 隔离，并保证非 WebGL 分支可编译、可运行。
- 销毁 Unity 对象区分运行/编辑模式（`Application.isPlaying ? Destroy : DestroyImmediate`）；不新增跨场景常驻的 `DontDestroyOnLoad` 对象，常驻职责只归组合根。

### 序列化、错误与日志

- 供 `JsonUtility` / Inspector 序列化的数据模型加 `[Serializable]` 并使用 public 字段；服务配置使用 `[SerializeField] private` 字段并给出安全默认值；不在序列化模型中使用字典、属性或接口。数据文件必须无 UTF-8 BOM，新字段的默认值须保持旧行为（例如 `cliEnabled` 默认 `false`）。
- 复用 `FoundationErrors` 中的错误码，新增错误码按 `ERR_<域>_<原因>` 定义在 `Common/IFoundationService.cs`，不在业务代码里散落无前缀字符串。
- 服务与业务代码通过 `IFoundationLogger`（基类 `Logger` 属性）记录，不直接散布 `Debug.Log*`；只有日志实现与平台适配层可以调用 Unity 调试接口。循环处理多项时，单项失败按现有模式捕获、记录并继续，避免阻断其余项。
- 事件订阅返回的 `IDisposable` 句柄在退出/销毁路径释放；服务关闭时清空自身事件与处理器表。

### 注释规范

- 每个 `.cs` 文件顶部写文件职责头：说明本文件职责、包含的主要类型/分组、对应设计位置（如 `docs/design/01-foundation.md` 对应章节，文档中写相对路径或章节号）。
- 公共契约（public 类型、枚举及有语义的枚举值、接口全部成员、事件、公共方法/属性、静态工具方法）补 XML 文档注释：`/// <summary>`，必要时补 `<typeparam>`、`<param>`、`<returns>`、`<exception>`。类内继续用 `// 公开参数`、`// 私有参数`、`// 生命周期`、`// 事件`、`// 公开方法`、`// 私有方法`、`// 工具方法` 分节。
- 只对“为什么这么做 / 边界条件 / 时序约束”写短中文注释，例如生命周期状态迁移、取消与超时兜底、缓存/单飞读取、引用计数归零、互斥标志、拾取点击判定、异常隔离；不逐行复述代码。
- 注释使用中文，类型名/协议名/英文标识符保持原样。由于门禁按文件全文扫描，注释中也避免出现上面禁止的英文标识符。
- 对外行为、参数、默认值或错误语义改变时，同批更新对应 XML 注释与设计文档，不保留与实现不符的注释。
