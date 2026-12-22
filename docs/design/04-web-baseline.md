# 阶段 4 Web 基线详细方案

- 读者：项目负责人、阶段 4 实施 agent、方案审查与 PR 评审者、后续阶段（5–8）实施 agent
- 类型：实施方案（阶段 4 Web 基线）；编排已拍板口径并给出阶段 4 的可执行设计、模块边界与验收方法，不新增技术决策
- 权威范围：已拍板口径以 [GitHub #19 首轮实施方案（简版）](https://github.com/kuaizhongqiang/Framework_1222/issues/19) 正文及 2026-12-22 Owner 评论、已关闭决策 issue #4–#10、#12–#18 为准；阶段顺序与全局口径以 [总体方案](00-overall-plan.md) 为准；审查判据以 [审查阶段方案](99-review-stage-plan.md) 为准；工程事实以当前仓库文件与参考项目只读实读（2026-12-22）为准；协作纪律以根 [AGENTS.md](../../AGENTS.md)、[docs/AGENTS.md](../AGENTS.md)、[design/AGENTS.md](AGENTS.md) 为准
- 状态：2026-12-22，v1.0；依据 #19 与相关决策 issue 的最终结论编写。文中“已拍板”指来自上述 issue 结论；“拟定/实现默认”指 #19 给出或本方案为实现可执行而提出的工作口径，尚未在 decision issue 定稿；“建议/判断”指实现建议与分析，不是结论；“未决”指需由负责人拍板或另立 `type/decision` issue 的事项
- 适用平台：Windows / WebGL（现阶段不做 VR）；交付形态为 Vite Web 与 Electron Windows EXE
- 不适用范围：VR、`assistant/` 首版实现、阶段 2 UI Mockup 业务界面、阶段 3 非电业务实现、阶段 5 步骤 Demo 内容、阶段 6/7 电业务与电路解算、阶段 8 Lit 套件；不预先编造任何 Demo 题材、场景或业务模块拆分
- 依赖：#19 与 #4–#10、#12–#18 决策；[总体方案](00-overall-plan.md)；[阶段 1 底座详细方案](01-foundation.md)（数据契约、`framework-config.json` 拟定结构、CLI 服务边界与 JS-bridge 契约的上游来源）；[原始需求](../raw/requirement.md) §功能框架-底座（CLI 服务、JS-bridge 服务）与 §业务模块-界面模块；[初步调研报告](../research/01-initial-research.md)、[参考项目复用调研](../research/02-reference-reuse.md) §3/§4；阶段 2 UI Mockup（状态层样式可参照）

## 1. 目标与边界

### 1.1 目标

阶段 4 在阶段 1 底座、阶段 2 UI Mockup、阶段 3 非电业务之后，打通“Web 壳 + Electron 壳 + Unity WebGL + 同源数据 + CLI 开关”的最小闭环（#19）：

1. `web/` 落地 Vite + TypeScript 壳，加载 Unity WebGL 构建，支持相对路径部署（挂任意子目录不写死根路径）。
2. `desktop/` 落地 Electron 壳，加载同一前端并打包 Windows EXE；不写第二套前端代码（#18/#19）。
3. 开发与构建时把 `Assets/StreamingAssets/Data/` 映射为同一只读站点 URL，Unity 与 Web 共读同一发布源，不建立第二份数据真源（#6/#13/#19）。
4. CLI 默认关闭：按拟定的单个开关值 `WebConfig.cliEnabled = false` 不启动本地 CLI 服务；开关为 true 时才按 Rehab 路线（Node HTTP CLI + Unity 轮询客户端）启动/连接本地服务，且只有 Electron 宿主可以拉起本地进程；页面侧显示 CLI 状态（#7/#12/#19）。
5. 满足 #19 阶段 4 验收：浏览器可加载 WebGL；Electron EXE 可打开同一页面；默认不启动 CLI；改配置一个值后 CLI 链路跑通。

### 1.2 边界（明确不做）

- 不建立第二套 Web 前端：`desktop/` 只含主进程、预加载、静态服务与 CLI 代理等壳层代码，不复制业务页面源码（#18/#19）。
- 不建立第二份权威数据源或数据镜像：不在 `web/`、`desktop/` 维护 `Data/` 的平行副本（#13/#19）。
- 不实现 `assistant/`（#12/#19）；不实现 VR；不实现步骤 Demo、电业务、电路解算、Lit 材质套件业务内容。
- 不在本阶段实现业务页面与 Demo：阶段 2 的静态样张只作为令牌与壳层样式来源，阶段 4 只做样式接管、壳与加载/配置/CLI 状态显示；界面模块的载入/欢迎/登录/目录/漫游/任务/展示业务页面归阶段 3 落盘于 `web/src/{ui,display}` 并在阶段 4 建立 Vite 工程后原位接入、补验（见 §3.3.6、§4.4），阶段 4 不预先编造 Demo 内容（#19 明确进入对应阶段再定）。
- 不把 #19 的拟定值（开关键名/路径、CLI 协议/端口/鉴权、Electron 加载远程 URL 或本地前端等）自行定稿为已拍板结论（见 §6）。
- 不实现第二套数据写路径：运行期对 StreamingAssets 只读；用户数据按阶段 1 数据契约（[阶段 1 底座详细方案](01-foundation.md) §3.4.1）的 `IUserDataStore` 约定写 `PlayerPrefs`（Unity 侧）/ IndexedDB（Web 壳侧）。阶段 1 的 `IUserDataStore` 是同步 C# 接口（`TryGet`/`Set`/`Remove`）；Web 壳为浏览器异步 IndexedDB API，`web/src/storage/` 只对齐键名命名空间、数据范围与读写删语义（可选提供 Promise 化的异步 JS 适配层），不声称与同步 C# 签名逐字一致。本阶段不设计业务数据模型、不写回 `Assets/StreamingAssets/Data/`。

## 2. 已拍板口径与来源

### 2.1 已拍板口径（来自 issue 结论）

| 编号 | 已拍板口径 | 来源 |
| --- | --- | --- |
| D-1 | 现阶段不做 VR；Windows 与 WebGL 基本是同一件事，按 WebGL 路线走，界面与运行目标以 WebGL 为准 | #4 |
| D-2 | Web 端用 Vite 构建并远程部署，Windows 端用 Electron 壳打包 EXE；两端共用同一份 Web / WebGL 内容 | #18 |
| D-3 | 阶段 4 交付物：`web/` Vite + TypeScript 壳加载 Unity WebGL 构建（参考 Rehab/Museum 的 loader 思路，支持相对路径部署）；`desktop/` Electron 壳加载同一前端并打包 Windows EXE，无第二套前端代码；开发/构建时把 `Assets/StreamingAssets/Data/` 映射为同一只读 URL；默认 `cliEnabled=false`，开启时才按 Rehab Node CLI 协议启动/连接本地服务（仅 Electron 宿主可拉起进程）；页面侧显示状态 | #19 |
| D-4 | 阶段 4 验收：浏览器可加载 WebGL；Electron EXE 可打开同一页面；默认不启动 CLI；改配置一个值后 CLI 链路跑通 | #19 |
| D-5 | 权威数据根为 `Assets/StreamingAssets/Data/`；文件名英文小写；UTF-8 JSON、顶层 `schemaVersion` 并在加载时校验（具体数值由技术侧拟定）；运行期只读 StreamingAssets，保存/缓存写 IndexedDB / PlayerPrefs 等可写位置；Web 发布把同一份 StreamingAssets 映射到站点 URL，不建立第二份源数据 | #6/#13/#19 |
| D-6 | CLI 走 Rehab 路线：复用/改写其 Node HTTP CLI 服务 + Unity 轮询客户端 | #7 |
| D-7 | WebGL-only 默认不启动 CLI；配置中提供开关值，打包前后修改该值即可启用/停用；仍沿用 #7 的路线；`assistant/` 本轮未定位，首版实施方案不纳入实现 | #12/#19 |
| D-8 | 纯浏览器不拉起本地进程；Electron 宿主在开关为 true 时负责本地服务生命周期 | #12/#19、[总体方案](00-overall-plan.md) §3.3 |
| D-9 | 第三方包版本由实现侧后续选定，以编译通过为准；现不安装、不定版 | #5/#19 |
| D-10 | PTC 模式可能无法调用 Unity MCP；先写可静态检查的代码/设计，Unity 编译、`.meta` 导入与可视化验证待编辑器/MCP 可用时补做，不因后续 MCP/包问题跳过验证，未验证不得写成通过 | #19 风险段 |
| D-11 | 全局纪律：UTF-8 无 BOM、LF、中文、路径 `/`、无 emoji；不直推 `main`、走 issue → 分支 → PR → `static-gate` → merge → Plastic 同步；过程记录只进 GitHub issue | 根 [AGENTS.md](../../AGENTS.md) §3/§4 |

说明：D-3 中的 `WebConfig.cliEnabled = false` 与 `Assets/StreamingAssets/Data/framework-config.json` 在 #19 中明确标注为“拟定”，尚未在 decision issue 中定稿（见 §6.2 U-3）；本方案按总体方案 §2 冲突与覆盖规则第 6 条作为实现默认执行，不在本文件写成最终键名契约。

**覆盖关系（事实）**：#18 引入 Vite 远程 Web 部署 + Electron 壳打包 Windows EXE，细化了 #4/#12 中“WebGL-only / 无桌面壳”的表述；当前交付口径为两端共用同一份 Web / WebGL 内容、无第二套前端（#18/#19；[总体方案](00-overall-plan.md) §2 冲突与覆盖规则第 2 条、§3.1）。本方案按 #18/#19 执行，不保留“不做桌面壳”的旧表述。

### 2.2 事实（2026-12-22 实读）

当前仓库事实（已核对工作区）：

| 事实 | 位置 / 依据 |
| --- | --- |
| `web/`、`cli/`、`assistant/` 目前只有各自的 `AGENTS.md`，无源码、无包管理文件；`desktop/` 与 `Assets/StreamingAssets/` 尚不存在 | 仓库根目录实读；[web/AGENTS.md](../../web/AGENTS.md)、[cli/AGENTS.md](../../cli/AGENTS.md)、[assistant/AGENTS.md](../../assistant/AGENTS.md) |
| `Assets/Scripts/` 只有 `Framework.Runtime.asmdef`，没有 `.cs`；场景只有 `SampleScene`；无 WebGL 构建产物 | [初步调研报告](../research/01-initial-research.md) §3；`Assets/` 实读 |
| 引擎与包基线：团结引擎 `2022.3.62t16`（Tuanjie `1.10.4`），URP `14.2.0-t1`；`com.unity.test-framework` 已声明但无测试程序集 | [初步调研报告](../research/01-initial-research.md) §3.1/§3.2 |
| 根 `.gitignore` 已忽略 `node_modules/`、`dist/`、`coverage/`、`*.tsbuildinfo` 等；`ignore.conf` 排除任意深度的 `Build`/`build`/`Builds`/`builds` 目录；静态门禁拒绝被跟踪的生成物（`node_modules`、`dist/`、`*.exe` 等） | `.gitignore`、`ignore.conf`、[check.mjs](../../.github/scripts/check.mjs) |
| 静态门禁扫描已跟踪 Markdown 的相对链接与文本编码，并检查 `Assets/` 下每个资产/目录的 `.meta` 配对 | [check.mjs](../../.github/scripts/check.mjs) |

参考项目只读实读事实（2026-12-22 抽样，只作为经验，不是本项目决定）：

| 事实 | 位置（Rehab = `RehabilitationProject_TK_2027`） |
| --- | --- |
| Web 壳：Vite 5 + TypeScript，`base: './'`，dev 显式绑 `127.0.0.1:5173` 并固定端口；自定义 Vite 插件把 `/StreamingAssets/` URL 前缀映射到仓库 `Assets/StreamingAssets/`，只做读取并带目录穿越防护；`watch.ignored` 排除 Unity 产物与 `dist`；产物输出 `web/dist` | Rehab `web/vite.config.ts`、`web/package.json` |
| WebGL 加载器：产物目录约定 `unity/<key>/`；先探 `build-info.json`（`name`/`version`/`buildPath`/`buildStamp`），读不到退回约定前缀 `key`，四件带 `?v=<buildStamp>`；工厂函数先查 `createTuanjieInstance` 再退 `createUnityInstance`，返回 Promise 必须 await；错误分类 `absent`/`timeout`/`error`；超时、AbortSignal、进度回调钳制；`dispose()` 依次 Quit、摘 canvas、清 window 工厂；`streamingAssetsUrl` 传给引擎 | Rehab `web/src/unity/loader.ts`（依据 Museum 已用实现） |
| 桌面壳：`main.mjs` 先起本地静态服务（默认端口 7701、冲突重试），开 `BrowserWindow`（`contextIsolation: true`、`nodeIntegration: false`、preload，单实例锁），并把 CLI 代理收在窗口生命周期内；`preload.cjs` 用 `contextBridge` 只暴露 `window.rehabCli` 的 `onCommand` / `postResult` / `postEvent`；`cli-proxy.mjs` 先探 `/health`，已监听则复用，否则 `spawn` CLI 服务（`127.0.0.1`、默认端口 8767、`--parent-pid`），每 500 ms 轮询 `/v1/commands?since=` 并带 `X-Auth-Name` / `X-Auth-Token` 头，退出/异常路径 `kill` 子进程；端口或鉴权不通只记日志不阻断窗口 | Rehab `desktop/main.mjs`、`desktop/preload.cjs`、`desktop/cli-proxy.mjs` |
| 参考桌面壳**无条件**启动 CLI 代理（`main.mjs` 直接 `await cli.start()`），没有“配置开关默认关闭”的逻辑；默认端口与默认鉴权值写死在参考代码里 | Rehab `desktop/main.mjs`、`desktop/cli-proxy.mjs`、`cli/src/service.ts` |
| CLI 服务：零运行时依赖 `node:http`，仅 loopback；端点 `/health`（免鉴权）、`POST/GET /v1/state`、`POST/GET /v1/command(s)`、`POST/GET /v1/result(s)`、`POST/GET /v1/event(s)`；`cursor N` + 行分隔 JSON 游标协议；命令/结果/事件为内存数组，**无容量上限**（[参考项目复用调研](../research/02-reference-reuse.md) §3 “CLI 本地服务协议”行已点名隐患） | Rehab `cli/src/service.ts`、`cli/src/protocol.ts`、`desktop/cli-proxy.mjs` |
| 静态服务器：零第三方依赖、MIME 表（含 `.wasm`、`.data`、`.unityweb`）、Range、路径穿越防护、端口重试、`index.html`/`build-info.json` 与可变数据 `no-cache`、带 hash 资源长缓存 | Rehab `desktop/server.mjs` |
| 打包：electron-builder 以 `extraResources` 原样带入三项：`../web/dist` → `web`、`../Assets/StreamingAssets/version.json` → `web/StreamingAssets/version.json`、`../Assets/StreamingAssets/Cli` → `cli`（CLI 可执行与技能包位于 `Assets/StreamingAssets/Cli/`，**不把仓库 `cli/` 源码目录带入**）；`asar: false`；Windows 目标为 nsis + portable | Rehab `desktop/package.json` |
| 许可事实：7 个参考项目中仅 `Framework_1130` 根目录有 MIT LICENSE，其余 6 个（含 Rehab、Museum）根目录未发现 LICENSE / ThirdPartyNotices，未知即不能默认复制或再分发 | [参考项目复用调研](../research/02-reference-reuse.md) §1 第 5 条、§2 |

### 2.3 判断与建议（非拍板）

- **判断**：Rehab/Museum 的 loader 约定（`unity/<key>/` + `build-info.json` + 工厂探测 + 如实报 `absent` + `dispose`）与 Vite 插件映射 StreamingAssets 的做法能直接满足 #19 的“相对路径部署”和“同一只读 URL、不做第二份真源”，建议阶段 4 采纳其思路。
- **判断**：参考桌面壳无条件启动 CLI、写死默认端口与默认鉴权值，与 #12/#19 “默认不启动、唯一开关值”相冲突，不能照抄；本方案要求 desktop 必须先读配置再决定是否启动 CLI，并按 fail-closed 处理读取失败。
- **建议**：`web/` 采用 Vite + TypeScript + 原生 DOM，不额外引入前端框架或运行时库；测试工具链与依赖版本由实现侧按 #5 选定并记录。
- **建议**：`web/`、`desktop/` 的代码实现以本方案描述的最小自研为主；若确需复用 Rehab/Museum 源码，先确认来源与许可并记录，不整文件复制，也不复制参考项目的默认口令、端口或业务词表（根 AGENTS.md §3 第 8 条）。
- **建议**：Unity WebGL 产物的 `streamingAssetsUrl` 指向站点根同一份 `StreamingAssets/`，发布站点只保留一份数据目录（详见 §3.2）；此为待实包验证的实现默认，不是已拍板口径。

## 3. 详细方案

### 3.1 目录与产物约定（拟定实现默认）

```text
web/                          # 唯一前端工程（Vite + TypeScript），落地后更新 web/AGENTS.md
  package.json                # 阶段 4 新增
  tsconfig.json               # 阶段 4 新增
  vite.config.ts              # 阶段 4 新增：base: './'；dev 映射 StreamingAssets；watch 忽略 WebGL 产物与 dist
  index.html                  # 阶段 4 新增：唯一的 #unity-canvas（全屏、位于最底层）、载入/错误状态区、CLI 状态区
  AGENTS.md                   # 实现落地后同步补充实际结构
  preview/                    # 阶段 3 静态预览入口（index.html、preview.js、serve.mjs）；不进入产品入口与 web/dist（03 §3.8）
    index.html
    preview.js
    serve.mjs                 # 仅预览用零依赖静态服务；阶段 4 dev 中间件落地后由后者接管开发期映射
  src/
    main.ts                   # 阶段 4 壳入口：读配置 → 启动 WebGL 加载 → 装配状态显示与桥/CLI 状态 → 经导出入口装配阶段 3 模块
    styles/                   # 阶段 3 已从阶段 2 样张移植的令牌/样式（tokens.css 变量名不改、index.css 等）；阶段 4 原位接管为唯一样式真源（§3.3.6）
    ui/                       # 阶段 3 界面模块（入口 index.js）与阶段 4 壳层状态显示（status-overlay.ts）并存，互不覆盖
    display/                  # 阶段 3 展示模块（Three.js 画中画等，入口 index.js）；阶段 4 只提供壳与挂载点
    shared/                   # 阶段 3 模块共享辅助（相对 URL 解析、Data 读取与 schemaVersion 校验等，入口 index.js）
    config/                   # 阶段 4：读取 StreamingAssets/Data/framework-config.json、校验 schemaVersion（只读）
    unity/loader.ts           # 阶段 4：WebGL 加载器（§3.3）
    unity/bridge.ts           # 阶段 4：JS↔Unity 桥封装；信封/接口以阶段 1 契约为准（§3.3）
    cli/status.ts             # 阶段 4：CLI 状态模型与宿主接口探测；浏览器下 no-op
    storage/                  # 拟定：阶段 4 的异步 IndexedDB 最小键值适配层（对齐阶段 1 IUserDataStore 的键名命名空间与读写删语义；同步 C# 签名不照搬；不写 StreamingAssets）
    ui/status-overlay.ts      # 阶段 4：加载进度、错误分类、CLI 状态显示（样式取 web/src/styles/ 令牌，与阶段 3 ui/ 并存）
desktop/                      # 新增目录（实现阶段创建；按根规则补 desktop/AGENTS.md）
  package.json                # Electron + electron-builder（版本实现阶段按 #5 选定）
  main.*                      # 主进程：读配置、静态服务/加载目标、窗口、CLI 生命周期、退出清理
  preload.cjs                 # contextBridge 最小注入面（渲染进程无 Node 权限）
  static-server.*             # 可选：本地零依赖静态服务（参考 Rehab server.mjs 思路）
  cli-proxy.*                 # CLI 子进程生命周期与命令/结果/事件代理（仅 cliEnabled=true）
cli/                          # 阶段 4 按拍板后写入阶段 1 的线协议实现的 Node HTTP CLI 服务端（拟定分工，见 §4.1；落地时同步更新 cli/AGENTS.md 与根路由）
  package.json / src/...      # 仅 loopback；命令/结果/事件队列（有界）、游标与状态、鉴权、/health；进程生命周期由 desktop 管理
Assets/StreamingAssets/Data/  # 权威数据根（#6/#13）；当前尚不存在，按阶段 1 方案 W3 交付
  framework-config.json       # 阶段 1 交付（拟定位置与拟定开关，阶段 1 §3.4.1）；阶段 4 只读消费，见 §3.6
```

约定要点：

- 目录命名不得使用 `Build` / `build` / `Builds` / `builds`（`ignore.conf` 会在任意深度静默排除；根手册 §3 第 9 条）。
- 生成物与依赖不入库：`web/node_modules/`、`web/dist/`、`desktop/node_modules/`、Electron 打包输出（建议放 `desktop/dist/`，已被 `.gitignore` 的 `dist/` 规则覆盖）、Unity WebGL 构建产物与站点发布目录均不提交；若把 WebGL 产物放到 `web/public/unity/` 等未忽略路径，须在同一 PR 补忽略规则，并确认 `check.mjs` 不报被跟踪生成物。
- `Assets/StreamingAssets/` 与 `framework-config.json` 属于 Unity 资产：创建后必须经 Unity 编辑器或 MCP 刷新导入取回 `.meta`，不手写 `.meta`、不伪造 GUID（根手册 §3 第 4 条；`check.mjs` 会校验 `Assets/` 下 `.meta` 配对）。
- WebGL 构建产物（生成物）存放位置与 Unity 侧打包脚本由实现侧选定；本方案只固定站点内 URL 形态 `unity/<key>/`（key 拟定，例如 `framework`），不固定磁盘输出目录。

### 3.2 站点 URL 与单一数据源映射

目标（#13/#19）：Web、Unity 与发布站点使用同一份 `Assets/StreamingAssets/Data/`，站点内只存在一个 `StreamingAssets/` URL 前缀，页面代码与 Unity 使用同一相对路径读取。

1. **URL 约定（拟定）**：站点根下的 `StreamingAssets/` 为唯一映射前缀，数据 URL 形如 `<站点基准>/StreamingAssets/Data/<file>`；页面与 Unity 均只拼相对路径，不写死 `/StreamingAssets/...` 或任何绝对地址，站点挂在任意子目录时随基准自动带前缀。
2. **开发期映射**：`web/vite.config.ts` 增加开发中间件插件，把 `StreamingAssets/` 前缀映射到仓库 `Assets/StreamingAssets/`（参考 Rehab `web/vite.config.ts` 的 `streamingAssetsPlugin` 思路）：
   - 只服务 `GET`/`HEAD`，不提供写方法；解码、归一化后必须仍在 `Assets/StreamingAssets/` 根内，越界返回 403；不存在返回 404；
   - 按扩展名返回内容类型（至少 `.json` 为 `application/json; charset=utf-8`，`.csv`/文本为 UTF-8）；响应带 `Cache-Control: no-store`（开发期避免旧数据）；
   - 页面侧 URL 在 dev 与线上完全一致，不需要“构建期复制一份 Data 到 `public/`”的双真源做法。阶段 3 的静态预览服务 `web/preview/serve.mjs` 仅作预览工具、按同一只读规则把 `StreamingAssets/` 映射到 `Assets/StreamingAssets/`（03 §3.8）；阶段 4 的 Vite dev 中间件落地后由其接管开发期映射，`serve.mjs` 不进入产品构建或发布（§4.4）。
3. **构建与发布**：`vite build` 只产出壳静态资源，不把 `Assets/StreamingAssets/Data/` 复制进 `web/dist` 形成第二份；联调/发布时把同一份数据目录或 Unity WebGL 构建生成的 `StreamingAssets/` 放到站点根的 `StreamingAssets/`（与站点其余产物同批部署）。发布站点内只保留这一份 `StreamingAssets/`。
4. **Unity 侧**：加载器传给引擎的 `streamingAssetsUrl` 指向站点根同一个 `StreamingAssets/`（即与 Web 相同的 URL 前缀），而不是 `unity/<key>/StreamingAssets/` 的另一份拷贝；Unity WebGL 构建输出中随附的 `StreamingAssets/`（由 `Assets/StreamingAssets/` 构建生成，仍属同一来源）在发布时移动到/落位为站点根 `StreamingAssets/`，不保留第二处嵌套副本。**未验证**：Unity 运行时在 WebGL 下按 `streamingAssetsUrl` 拼接请求的实际行为需在阶段 4 用真实构建验证，并据结果在 PR 中记录结论。
5. **只读边界**：dev 中间件与发布静态服务均不提供写接口；页面侧不实现写 StreamingAssets 的代码路径；用户数据由页面侧按阶段 1 契约的键名命名空间写 IndexedDB（拟定 `framework.user.<domain>.<key>`，不存密钥/凭据），不写回数据根（#13，[阶段 1 底座详细方案](01-foundation.md) §3.4.1）。阶段 1 `IUserDataStore` 为同步 C# 接口（`TryGet`/`Set`/`Remove`），Web 壳只对齐命名空间/数据范围/读写删语义，并以 Promise 化的异步 IndexedDB JS 适配层实现，不声称与同步 C# 签名一致。
6. **Electron 壳下的同一性**：无论 Electron 加载远程 URL 还是本地打包前端（未决，见 §6.2），页面都只使用相对 `StreamingAssets/` 路径；打包带入的数据文件是构建时从同一权威源/发布站点带入的产物，不在 `desktop/` 维护独立编辑的副本（#13/#19）。
7. **配置归属**：`Assets/StreamingAssets/Data/framework-config.json` 由阶段 1 随数据根交付（[阶段 1 底座详细方案](01-foundation.md) §3.4.1、W3 产物），阶段 4 只读消费、只做站点 URL 映射，不修改该文件、不承担其定义职责，也不在 `web/` 或 `desktop/` 另建副本或第二份配置真源。

### 3.3 Web 壳（web/）

#### 3.3.1 Vite 配置（拟定实现默认）

- `base: './'`：产物可挂任意子目录，页面不得写死绝对路径（#19 “支持相对路径部署”）。
- `server.host: '127.0.0.1'`：显式绑 IPv4，避免 `localhost` 解析到 `::1` 造成 fetch 连不上；端口与 `strictPort` 由实现侧选定并记录（参考 Rehab 用 5173，非本项目拍板）。
- `server.watch.ignored`：排除 WebGL 产物目录与 `dist`，避免 Unity 大文件触发 dev 进程 EBUSY。
- `build.outDir: 'dist'`、`emptyOutDir: true`；`npm` 脚本按实现定义（如 `dev` / `build` / `typecheck` / `preview`），本方案不预设脚本名。

#### 3.3.2 页面骨架与状态层

- `index.html`：唯一的全屏 Unity canvas（id 沿用阶段 2 样张壳层约定，拟定 `unity-canvas`，页面内 `#unity-canvas` 全站唯一且位于最底层，界面层不对舞台调色或加遮罩）、一个载入进度/错误提示区、一个 CLI 状态提示区。本阶段不实现业务界面，状态层样式取自 `web/src/styles/`（见 §3.3.6）。
- 状态层至少表达（#19 “页面侧显示状态”）：
  - WebGL 载入：`idle` → `loading(progress)` → `ready`；失败分 `absent`（产物未就位）、`timeout`、`error`，各自不同文案，不得把 `absent` 显示成“正在加载”的假进度（Rehab 经验）。
  - 配置状态：配置已加载 / 配置读取失败（含 `schemaVersion` 不匹配）；配置失败不阻断 WebGL 加载，但 CLI 按关闭处理（fail-closed）。
  - CLI 状态（**唯一集合，冻结**，页面显示、宿主通知、测试统一使用，不再使用其他别名）：

| 页面状态 | 含义 | 与阶段 1 `ICliService.State`（`CliConnectionState`）的映射 |
| --- | --- | --- |
| `Disabled` | 配置 `cliEnabled !== true`（false、缺省、读取/校验失败，fail-closed） | `Disabled`（同名一一对应） |
| `HostUnavailable` | 配置为 true 但当前宿主不能拉起本地 CLI（纯浏览器无宿主注入接口） | 无对应（宿主层状态；Unity 侧无连接，以其自身诊断呈现，不扩展阶段 1 枚举） |
| `Connecting` | Electron 宿主正在拉起/探测 CLI，或宿主已就绪等待 Unity 轮询连通 | `Connecting`（同名一一对应） |
| `Connected` | 宿主与 Unity 轮询链路均连通，CLI 命令/事件可通 | `Connected`（同名一一对应） |
| `AuthFailed` | 宿主或 Unity 收到鉴权拒绝 | `AuthFailed`（同名一一对应） |
| `Error` | 拉起失败、CLI 缺失、端口不可用、协议/心跳异常等 | `Error`（同名一一对应） |
| `Stopped` | 宿主主动停止 CLI 且页面仍可见（如开发重启/关闭流程） | 无对应（宿主层状态） |

    说明：`Disabled`/`Connecting`/`Connected`/`AuthFailed`/`Error` 与阶段 1 `CliConnectionState`（[阶段 1 底座详细方案](01-foundation.md) §3.4.7）同名一一对应；`HostUnavailable` 与 `Stopped` 为宿主层扩展，仅用于页面显示，不新增或修改阶段 1 枚举。连接态优先镜像 Unity 上报的 `ICliService.State`/`StateChanged`；纯浏览器下即使开关为 true，也只显示 `HostUnavailable`，不尝试拉起进程。

#### 3.3.3 WebGL 加载器（`src/unity/loader.ts`）

以 Rehab/Museum loader 思路为底本（[参考项目复用调研](../research/02-reference-reuse.md) §3 “WebGL 加载器”行），约定如下：

- **入口参数**：`key`（产物目录 `unity/<key>/`）、`canvas`（元素或 id，默认 `'unity-canvas'`）、`timeoutMs`、`onProgress`、`signal`（AbortSignal）、`config`（覆盖传给引擎的配置项）。
- **产物解析**：拼出相对站点基准的 `unity/<key>/build-info.json` 并探测（`cache: 'no-cache'`）；读取字段 `name`、`version`、`buildPath`、`buildStamp`，任一非法/缺失按缺省处理，读不到返回 `null` 不抛错。`resolveBuildFiles(key, info)` 推出 `loaderUrl`、`dataUrl`、`frameworkUrl`、`codeUrl`，四件带 `?v=<buildStamp>`（有值时）；来源标记 `build-info` 或 `convention`。站点基准通过模块自身位置或 `document.baseURI` 相对推导，不写死 `/`。
- **工厂与实例**：动态插入 `<script>` 加载 loader，`load` 后按 `createTuanjieInstance` → `createUnityInstance` 顺序取工厂；团结引擎工厂返回 Promise，必须 `await` 后才可 `SendMessage`。不修改 Unity 产物自带的 `index.html`。
- **引擎配置**：`dataUrl`、`frameworkUrl`、`codeUrl`、`streamingAssetsUrl`（站点根 `StreamingAssets/`，见 §3.2）、`companyName`、`productName`、`productVersion`（取本项目实际值，不复制参考项目值），并允许外部 `config` 覆盖。
- **错误分类**：`UnityLoadError` 带 `kind: 'absent' | 'timeout' | 'error'`；loader 脚本取不到（404/网络中断）为 `absent`；loader 已加载但 window 上没有工厂、初始化失败、被取消为 `error`；加载 loader 或实例初始化超过 `timeoutMs` 为 `timeout`。错误信息脱敏成单行文案，页面按 `kind` 分支。
- **进度与清理**：进度回调钳制到 `[0, 1]`；返回句柄包含 `instance`、`files`、`canvas` 与幂等 `dispose()`（`Quit()` → 摘除 canvas → 清理 window 上的工厂函数）；仅接受 http(s) 环境，不做 `file://` 分支。
- **验证依赖**：加载器能否真实加载取决于 Unity WebGL 构建产物与浏览器实测（§5 W4）；无产物时只能验证路径解析与错误分类的单元测试。

#### 3.3.4 配置读取（`src/config/`）

- 从同一站点 URL 读取 `StreamingAssets/Data/framework-config.json`（文本经 `fetch`，`cache: 'no-store'` 或等价策略）。
- 校验：合法 UTF-8 JSON；文件名符合阶段 1 拟定规则（英文小写 `^[a-z0-9][a-z0-9._-]*\.json$`）；顶层存在 `schemaVersion` 且等于当前支持的版本（阶段 1 拟定首期值 `1`，#13 授权技术侧拟定）；不通过则进入配置错误状态并令 CLI 视为关闭，不返回部分数据（与阶段 1 §3.4.1 行为一致）。
- 读取 `cliEnabled`：拟定 JSON 路径 `webConfig.cliEnabled`（#19 写作 `WebConfig.cliEnabled`，对应 C# 类型 `WebConfig` 的 `cliEnabled` 字段；键名/路径/嵌套结构为拟定，见 §3.6 与 [阶段 1 底座详细方案](01-foundation.md) §3.4.1）；缺省、非布尔或解析失败一律按 `false`（fail-closed）；解析集中在一个访问函数中，键名/结构定稿时只改一处与对应测试。
- 配置只读：页面不修改配置文件；CLI 开关的变更方式是“修改配置值后重新加载/重启应用”（#12/#19 “打包前后改值即可开关”）。

#### 3.3.5 JS 桥与 CLI 页面侧（`src/unity/bridge.ts`、`src/cli/status.ts`）

- `unity/bridge.ts` 封装 `SendMessage` 下行与 Unity→JS 上行（window 回调/事件订阅）。信封、处理器注册/注销、出站调用与消息字段以阶段 1 JS-bridge 契约为唯一真源（[阶段 1 底座详细方案](01-foundation.md) §3.4.8 拟定：`RegisterHandler` / `UnregisterHandler` / `MessageReceivedFromJs` 与出站调用接口，信封字段 `Type` / `PayloadJson` / `RequestId`，最终名称在实现与阶段 4 联调时同批定稿）；阶段 1 明确桥不携带业务词表、业务消息由使用方注册，故阶段 4 只定义自身闭环所需的最小链路自检命令/消息（用于验证“CLI→页面→Unity→回执”链路），不编造业务消息词表。
- **最小链路自检命令的归属（单一答案）**：由**阶段 4 定义并负责交付**，不属未决项，也不依赖阶段 1 预置。阶段 4 在 `Assets/Scripts/` 下新增阶段 4 自有的最小 C# 处理器文件（如 CLI 自检命令处理器 + 对应桥自检消息处理器），经阶段 1 接口注册（`ICliService.RegisterCommandHandler` 与 `IBridgeService.RegisterHandler`），经 Unity 编辑器/MCP 导入生成 `.meta` 并随 WebGL 构建进入产物；命令/消息名与信封字段在实现时与阶段 1 桥契约、C# 常量同批确认并回写阶段 1 文档，列入 W7 交付物。若阶段 1 实际交付已包含等价的最小回显处理器，则阶段 4 只定义自检命令名并复用该处理器，同样在 W7 记录处理器位置，避免双份定义。
- **WebGL `.jslib` 与传输名称（拟定，须与阶段 1 §3.4.8 同批定稿/修改，不写死为最终契约）**：`.jslib` 文件拟定 `Assets/Plugins/WebGL/FrameworkBridge.jslib`（按阶段 1 §3.4.8，由阶段 1 W4 自写最小实现并交付，不复制许可未知的参考文件）。Unity→JS：C# `[DllImport("__Internal")] FrameworkBridgeEmit(string utf8Json)` → `.jslib` 导出函数 `FrameworkBridgeEmit` → `window.FrameworkBridge.onMessage(jsonString)`；JS→Unity：`SendMessage('FrameworkBridge', 'OnBridgeMessage', jsonString)`（对象名 `FrameworkBridge`、方法名 `OnBridgeMessage`）。以上均为拟定名，`web/src/unity/bridge.ts` 按此对接并把名称集中为常量；导出函数名、window 键、对象名与方法名与 C# 常量同批修改并加对照检查（R-C19）；真实调用在阶段 4 WebGL 联调补验（当前未验证）。
- **C# 异步口径（负责人 2026-12-22；适用阶段 4 自有的全部 C# 文件）**：Unity 内部调用的 C# 异步明确使用协程（`IEnumerator` + `StartCoroutine`），**不使用 `Task` / `async-await`**；阶段 4 最小自检命令的 C# 处理器如涉及异步（等待、轮询、延迟等）必须按协程实现；阶段 4 不编写 Task 风格 C# 接口（`cli/` Node CLI 服务、`web/` 与 `desktop/` 的 JS 异步使用 Promise / `async-await`，不受此限；阶段 1 `IBridgeService` 等拟定签名的最终形态以阶段 1 §3.4.8 按同一口径修订后的契约为准）。
- `cli/status.ts`：
  - 检测宿主注入接口（Electron preload 注入的全局对象；接口命名与主进程同批定义，参考 Rehab `window.rehabCli` 的 `onCommand`/`postResult`/`postEvent` 能力面，具体命名、字段与状态回调以阶段 1 CLI/桥契约为准）。纯浏览器无该对象时模块为 no-op，不报错、不输出噪声日志。
  - 维护页面可见的 CLI 状态（§3.3.2 冻结的 7 个状态集合）；只有宿主注入接口存在且配置为 true 时才进入 `Connecting`/`Connected` 等状态；纯浏览器且配置为 true 固定为 `HostUnavailable`。
  - 页面侧不发起 `child_process`/`spawn` 等任何能力；渲染进程为浏览器环境（`nodeIntegration: false`）。

#### 3.3.6 样式与令牌迁移（承接阶段 2）

- **承接边界**：按阶段 2 [02-ui-mockup.md](02-ui-mockup.md) §4.1/§4.2 的分工，阶段 4 仅承接令牌/主题机制与基础壳层样式；载入/欢迎/登录/目录/漫游/任务/展示业务页面归阶段 3；本阶段只做壳与状态显示（WebGL 载入/错误、配置、CLI 状态），不实现业务页面。
- **来源与落盘**：阶段 2 产出的 `docs/design/mockups/styles/`（以阶段 2 实际产出为准：`tokens.css`、`base.css`、`layout.css`、`components/*.css`、`screens/*.css`、`index.css` 等）按阶段 3 [03-non-electrical-business.md](03-non-electrical-business.md) §3.8 在阶段 3 实施时移植到 `web/src/styles/`（`tokens.css` 变量名不改；样式入口 `web/src/styles/index.css` 按阶段 2 分层顺序 `@import`：tokens → base → layout → components → screens）；阶段 4 建立 Vite 工程时**原位接管**该目录，不另建一套样式；若阶段 3 实际交付尚未完成某部分移植，则由阶段 4 按同一目标补齐。保留只有 `tokens.css` 可出现字面量的边界、`[data-theme]` 明暗两套、`[data-motion="reduced"]`、首帧内联脚本防闪白，以及 `#unity-canvas` 全站唯一且在最底层的壳层不变量；不复制 `docs/design/mockups/` 的 HTML/JS 评审样张或 `web/preview/` 预览文件进入产品入口或 `web/dist`。
- **唯一真源切换点**：阶段 4 接管后以 `web/src/styles/tokens.css`（及 `web/src/styles/`）为唯一样式真源，`docs/design/mockups/` 样张转为评审存档并冻结，不再并行维护令牌与布局；后续若改令牌或布局，须同批更新样张或按阶段 2 §4.2 约定明确标注样张已冻结，避免双源漂移。接管与冻结声明在阶段 4 首个建立 `web/` Vite 工程（含 `web/src/styles/` 接管）的 PR 中记录。
- **依赖与并存**：样式只依赖阶段 2 样张的移植结果，不引入阶段 1/2 未定的第三方 UI 框架；阶段 4 的 `web/src/ui/status-overlay.ts` 与阶段 3 的 `web/src/ui/` 模块并存、互不覆盖；业务页面的接入与挂载见 §4.4。

### 3.4 桌面壳（desktop/）

#### 3.4.1 壳层结构

- Electron 主进程 + `preload.cjs`（CommonJS，保证页面脚本执行前同步注入）+ 可选本地静态服务 + CLI 代理 + 打包配置；不含业务页面源码，不建立第二套前端（#18/#19）。
- 样式与令牌随同一 `web` 产物进入壳：`desktop/` 不维护独立样式表、第二套主题或第二套壳层样式，窗口视觉值（如背景色）取自 `web/src/styles/tokens.css` 的同一令牌并随同一前端产物带入，不手抄一份。
- 窗口安全口径（拟定，参考 Rehab 经验）：`contextIsolation: true`、`nodeIntegration: false`、`sandbox` 与 devtools 快捷键按实现需要设定；`preload` 只通过 `contextBridge` 暴露最小方法（CLI 命令订阅、结果/事件回投、状态查询/通知）；默认拒绝 `window.open` 新窗口；`app.requestSingleInstanceLock()` 保证单实例，第二实例聚焦已有窗口。
- **加载目标单一入口**：主进程把“加载远程 URL 还是本地打包前端”收敛为一个配置/常量点（见 §6.2 U-1）。两种候选均不改变页面代码：
  - A 远程 URL：`win.loadURL(<Vite 远程部署地址>)`；
  - B 本地打包前端：壳内零依赖静态服务服务打包带入的同一份 `web/dist`，`win.loadURL(http://127.0.0.1:<port>/)`（端口重试），或等价的安全自定义协议。
  - 模式未拍板前不写成结论；实现需保证 preload、页面与测试不感知模式差异，并在阶段任务中记录所选工作口径待确认。
- 配置读取入口集中在主进程：读取与页面同一来源的 `StreamingAssets/Data/framework-config.json`（远程模式下从部署 URL 读取或从打包带入的同一发布数据读取；本地模式下读打包带入的配置），解析规则与页面一致（`schemaVersion` 校验 + `cliEnabled` fail-closed）。不维护 `desktop/` 独立配置副本。

#### 3.4.2 CLI 生命周期（仅 Electron 宿主可拉起）

1. **开关判定**：启动时先读配置。`cliEnabled !== true`（false、缺省、读取/校验失败）→ 不调用任何启动逻辑，不创建子进程、不监听端口；页面状态 `Disabled`（配置错误时附配置错误提示）。
2. **开启时**（`cliEnabled === true`）：
   - 仅主进程负责本地服务生命周期（#12/#19）。阶段 4 不裁决线协议/端口/鉴权，只按拍板后写入 [阶段 1 底座详细方案](01-foundation.md) 的契约实现/适配；健康检查（参考 Rehab `GET /health` 思路）、端口、启动参数与鉴权头均取自该契约，不写死参考项目端口与默认口令。已有服务在监听时是否复用或报错依契约而定，复用前必须能确认对象身份/版本，不误连未知本地进程（端口/鉴权未决，见 §6.2 U-2）。
   - 未在监听且本地 CLI 可用 → 拉起本地 CLI 服务端（阶段 4 在 `cli/` 实现，见 §4.1/§4.3）：仅绑定 loopback `127.0.0.1`；启动参数（如 `--host`/`--port`/`--parent-pid` 或等价物）与鉴权方式以阶段 1 契约为准；子进程输出转日志并打标签。
   - 拉起失败、端口不可用、鉴权被拒、CLI 文件缺失 → 只记录并向页面报告 `Error`（鉴权被拒报告 `AuthFailed`），不阻塞窗口打开与 WebGL 加载（壳可用性优先，参考 Rehab 代理的降级方式）。
3. **命令/结果/事件代理**（链路以阶段 1 契约为准，参考 Rehab 闭环）：
   - 主进程轮询 CLI 服务的命令队列（游标增量，参考 `cursor N` + 行分隔 JSON；轮询间隔实现侧定，参考 500 ms）→ 经 IPC 发到渲染进程 → 页面转 `SendMessage` 下发 Unity；
   - Unity 的命令结果与上行事件经页面 `postResult` / `postEvent` 回投主进程 → 主进程转发回 CLI 服务；
   - 渲染进程尚不可用时的命令不静默丢失：按契约回投失败结果或按契约缓存（参考 Rehab 直接回 `unity-not-ready`），不无限增长待处理表（设上限，参考 Rehab 的 `MAX_PENDING` 思路）。
4. **退出与异常清理**：窗口 `closed`、`before-quit`、`will-quit`、`SIGINT`/`SIGTERM`、`uncaughtException`/`unhandledRejection`、`process exit` 均终止由本壳启动的子进程（`exit` 回调中只做同步 kill），避免孤儿进程；只终止自己创建的子进程，不按端口或进程名误杀其他进程。
5. **纯浏览器边界**：`web/` 不含任何拉起本地进程的代码与能力；纯浏览器在开关为 true 时只显示 `HostUnavailable`（#12/#19）。

#### 3.4.3 本地静态服务（如采用本地打包前端或开发联调）

- 参考 Rehab `desktop/server.mjs` 思路自研/改写的最小零依赖 Node 静态服务：MIME 表（至少 `.html`、`.js`/`.mjs`、`.css`、`.json`、`.wasm` 为 `application/wasm`、`.data`/`.unityweb`、`.png`/`.jpg`/`.svg`、`.woff2` 等）、Range 请求、路径穿越防护（归一化后必须在根内）、端口冲突逐次重试（次数实现侧定）、缓存策略（`index.html` 与 `build-info.json` 及 `StreamingAssets/Data/` 等可变内容 `no-cache`，带内容 hash 的构建资源长缓存）。
- 不复制参考项目的固定目录、端口与项目名假设；此模块未运行验证，列入 §5 测试与验收。

#### 3.4.4 Windows EXE 打包

- 工具链：Electron + electron-builder（参考 Rehab `desktop/package.json` 思路）；具体版本按 #5 由实现侧选定，以能安装依赖、打包并在目标 Windows 运行通过为准，本方案不写死版本。
- 打包内容：同一 `web/dist` 产物、阶段 4 `cli/` 交付的 Node HTTP CLI 服务端产物（分发形态未决，见 §6.2 U-6）、主进程/preload/静态服务/代理与 `package.json`；WebGL 产物与数据通过发布映射/打包带入，不在 `desktop/` 仓库内另存业务源码或数据副本。参考项目把 CLI 可执行与技能包放在 `Assets/StreamingAssets/Cli/` 并以 `extraResources` 带入 `resources/cli`（§2.2，**不把仓库 `cli/` 源码目录带入**）；本项目的 CLI 分发形态与落位未决（U-6），阶段 4 按自身 `cli/` 服务端的构建产物带入，不照搬参考项目的目录名与可执行名。
- 打包目标（安装包/便携版/二者）与输出目录实现侧首版选定并记录；输出目录不得入库（置于被忽略的 `dist/` 类路径）。
- 打包后修改单个配置值即可开关 CLI（#19）：要求打包带入的 `framework-config.json` 是可直接编辑的普通文件（或按所选加载模式从同一来源读取），不封进不可改的归档；此点与 U-1 加载模式耦合，定案后需同步验证。

### 3.5 关键流程

**流程 A：页面启动与 WebGL 加载**

1. 页面加载 → `config/` 以站点相对 URL 请求 `StreamingAssets/Data/framework-config.json`，校验 `schemaVersion`，解析 `cliEnabled`（失败按关闭并显示配置错误）。
2. `unity/loader.ts` 解析 `unity/<key>/build-info.json` 并推出四件地址 → 加载 loader 脚本 → 取 `createTuanjieInstance`/`createUnityInstance` → `await` 创建实例，进度回调更新状态层。
3. 产物缺失/超时/出错按 `kind` 显示不同错误；成功则 WebGL 状态 `ready`，`bridge.ts` 绑定实例，CLI 状态层按 §3.3.2 的冻结状态集合显示。
4. 页面全过程只读 `StreamingAssets/`，写操作不涉及。

**流程 B：默认不启动 CLI（`cliEnabled=false`）**

1. Electron 主进程读配置为 false → 跳过 CLI 探测与启动。
2. 窗口加载同一前端；页面 CLI 状态为 `Disabled`（显示 CLI 已关闭）。
3. 验收时确认 CLI 端口未监听、无 CLI 子进程。

**流程 C：改一个开关值后 CLI 链路跑通（`cliEnabled=true`，Electron）**

1. 仅把 `framework-config.json` 的开关值改为 true（打包前改源或打包后改产物中的同一文件；随 U-1 定案确认）→ 重启应用。
2. 主进程读配置为 true → 健康检查 → 按拍板后写入阶段 1 的契约，拉起（或按契约连接）阶段 4 交付的 `cli/` Node HTTP 服务端（loopback）；页面状态 `Connecting`。
3. 主进程建立命令轮询/结果/事件通道，页面/Unity 侧轮询客户端连上 CLI → 发送阶段 4 定义并交付的最小链路自检命令（§3.3.5、W7）→ 获得成功结果 → 页面状态 `Connected`；鉴权被拒转 `AuthFailed`，其他失败转 `Error`。
4. 关闭应用 → 主进程终止自有子进程 → 无残留监听与进程。

**流程 D：纯浏览器（任意开关值）**

1. 浏览器加载同一页面；WebGL 与数据映射与流程 A 相同。
2. 无论 `cliEnabled` 为 false 或 true，均不拉起任何本地进程；false 为 `Disabled`，true 为 `HostUnavailable`（显示当前宿主不能启动本地 CLI）。浏览器是否允许主动连接外部已启动的 CLI、CORS 如何处理属未决（§6.2 U-2），本阶段不假设。

### 3.6 模块、接口与数据结构约定

**模块边界（拟定）**

| 模块 | 责任 | 输入 | 输出 |
| --- | --- | --- | --- |
| `web/src/config/` | 读取并校验同一份配置，集中解析 `cliEnabled` | `StreamingAssets/Data/framework-config.json` URL | 配置视图 / 配置错误 |
| `web/src/unity/loader.ts` | 加载/销毁 WebGL 实例，错误分类与进度 | `unity/<key>/` 产物、`streamingAssetsUrl` | `UnityHandle` 或 `UnityLoadError` |
| `web/src/unity/bridge.ts` | JS↔Unity 消息收发封装 | 阶段 1 JS-bridge 契约（`.jslib` 拟定 `FrameworkBridge.jslib`、导出 `FrameworkBridgeEmit`、window 键 `FrameworkBridge.onMessage`、对象/方法 `FrameworkBridge`/`OnBridgeMessage`，以 01 §3.4.8 为准） | 下行 `SendMessage` / 上行事件（集中定义名称常量） |
| `web/src/cli/status.ts` | 探测宿主接口并维护页面 CLI 状态 | preload 注入接口、配置 | 状态迁移（§3.3.2 冻结的 7 状态集合） |
| `web/src/styles/` | 承接阶段 2 的样式令牌/布局/组件皮肤（§3.3.6），迁入后为唯一样式真源 | `docs/design/mockups/styles/`（阶段 2 交付） | 壳与状态层样式；不进入 `desktop/` 独立维护 |
| `web/src/storage/` | Web 壳侧用户数据异步 IndexedDB 适配层：对齐阶段 1 `IUserDataStore` 的键名命名空间与读写删语义（Promise 化 get/set/remove，无业务语义；不声称与同步 C# 签名逐字一致） | 阶段 1 用户数据契约（键名命名空间拟定 `framework.user.<domain>.<key>`） | IndexedDB 读写删；不触碰 StreamingAssets |
| `web/src/ui/status-overlay.ts` | 展示加载/错误/CLI 状态 | 上述状态、`web/src/styles/` 令牌 | 页面提示（不绑业务） |
| `Assets/Scripts/`（阶段 4 自有最小文件） | 最小链路自检命令/消息的 C# 处理器（§3.3.5）；涉及异步按协程（`IEnumerator` + `StartCoroutine`）实现，不使用 `Task`/`async-await` | 阶段 1 `ICliService`/`IBridgeService` 注册接口 | 注册到 CLI 命令与桥消息的处理器；随 WebGL 构建进入产物（W7） |
| `desktop/main.*` | 配置判定、加载目标、窗口、生命周期、退出清理 | 同一配置、`web/dist`/远程 URL | 窗口、IPC、子进程与日志 |
| `desktop/preload.cjs` | 最小上下文桥 | IPC 通道 | 页面可见的宿主接口 |
| `desktop/static-server.*` | 提供站点根与同源数据只读服务 | 打包/构建产物根 | HTTP 静态服务 |
| `desktop/cli-proxy.*` | CLI 进程生命周期、健康检查、轮询与回投 | 配置、阶段 1 CLI 契约、CLI 路径 | 子进程、IPC 命令、CLI 回投 |
| `cli/`（阶段 4 交付的 Node HTTP CLI 服务端） | 仅 loopback 的本地 HTTP 服务；按拍板后写入阶段 1 的线协议实现健康检查、鉴权、命令/结果/事件队列（有界）与游标/状态 | 阶段 1 契约（拍板后写入）、`desktop` 启动参数 | HTTP 端点供 `desktop/cli-proxy` 与 Unity 轮询客户端连接（W7） |

**配置数据结构（拟定示意，非已定 schema）**

```json
{
  "schemaVersion": 1,
  "webConfig": {
    "cliEnabled": false
  }
}
```

- `schemaVersion`：顶层整数字段，UTF-8 JSON，加载时校验（#13/#19）；首期支持值由技术侧拟定，阶段 1 方案 §3.4.1 拟定 `1`，本方案引用该值，最终数值变更须与阶段 1 文档、实现与全部数据文件同批更新。
- `webConfig.cliEnabled`：#19 写作拟定的 `WebConfig.cliEnabled`（`WebConfig` 为 C# 类型名，字段 `cliEnabled`），阶段 1 方案 §3.4.1 拟定 JSON 键路径为 `webConfig.cliEnabled`；键名、大小写、路径与嵌套/展平结构均未定稿，需实现首改时与 [阶段 1 底座详细方案](01-foundation.md)、C# 侧 `WebConfig` 读取、`web/` 与 `desktop/` 解析同批确认（§6.2 U-3）；缺省、非布尔或解析失败默认 `false`。
- 文件位置：拟定 `Assets/StreamingAssets/Data/framework-config.json`（#19、阶段 1 §3.4.1）；与 #13 的“权威数据根 `Assets/StreamingAssets/Data/`、英文小写文件名”一致。首个实现若需调整路径或键名，须在设计、C#、Web、Desktop 两侧解析同批更新并记录。

**加载器内部约定**

- `UnityLoadError.kind`：`'absent' | 'timeout' | 'error'`。
- `UnityBuildInfo` 读取字段：`name`、`version`、`buildPath`、`buildStamp`（均可缺省）。
- `UnityBuildFiles`：`loaderUrl`、`dataUrl`、`frameworkUrl`、`codeUrl`、`source: 'build-info' | 'convention'`。
- 产物目录与 canvas id 为 web 壳内部约定（`unity/<key>/`、`unity-canvas`），不跨端共享；调整时只改 `web/` 与相关测试。

**宿主注入接口（最小能力面，具体命名随阶段 1 契约冻结）**

- 命令订阅：主进程 → 页面（`onCommand(cb)` 语义，返回取消订阅函数）。
- 结果回投：页面 → 主进程（`postResult(id, result)` 语义）。
- 事件回投：页面 → 主进程（`postEvent(type, payload)` 语义）。
- 状态查询/通知：主进程 → 页面（CLI 状态变化，供状态层显示；实现侧可合并到上述通道）。
- 命名不使用参考项目的 `rehabCli` 前缀，不携带参考项目业务词表；信封字段、端点、鉴权头、端口一律以阶段 1 CLI/JS-bridge 契约为准；阶段 1 契约尚未落盘的部分用单一适配层隔离，契约冻结时同批替换并补测试。

## 4. 依赖与接口契约

### 4.1 上游输入（阶段 4 消费，不重复定义）

| 来源 | 提供给阶段 4 的输入 | 阶段 4 的使用方式 | 若尚未定稿 |
| --- | --- | --- | --- |
| 阶段 1 底座：数据服务 | 权威数据根读取、`schemaVersion` 校验（拟定首期值 `1`）、文件名规则、只读边界、`framework-config.json` 正式 schema（阶段 1 §3.4.1） | `web/` 按同一相对 URL 只读；`desktop/` 读同一配置；错误处理与阶段 1 一致（缺失/非法/schema 不符 → 默认 `cliEnabled=false` 并给诊断） | 若最终键名/schema 变化，按 U-3/U-4 同批更新 [阶段 1 底座详细方案](01-foundation.md)、本方案与两端解析 |
| 阶段 1 底座：用户数据契约 | `IUserDataStore` 为同步 C# 接口（`TryGet`/`Set`/`Remove`；键名命名空间拟定 `framework.user.<domain>.<key>`，不存密钥/凭据）；阶段 1 将 Web 壳侧 IndexedDB 写入划给阶段 4（阶段 1 §3.4.1） | `web/src/storage/` 只对齐命名空间/数据范围/读写删语义，提供 Promise 化的异步 IndexedDB JS 适配层（`tryGet`/`set`/`remove` 语义对应），不要求也不可能逐字照搬同步 C# 签名；不写 StreamingAssets | 业务数据模型不在阶段 4；具体实现范围在阶段 4 任务确认 |
| 阶段 1 底座：CLI 服务 | 阶段 1 负责 Unity 侧 C# `ICliService`（`IsEnabled` 仅由 `WebConfig.cliEnabled` 决定；`State` 为 `Disabled`/`Connecting`/`Connected`/`AuthFailed`/`Error`；`RegisterCommandHandler` 等）与 Unity 轮询客户端；CLI 线协议/端口/鉴权/CORS 未拍板，拍板后由阶段 1 先写入其文档对应小节；阶段 1 不预置业务或自检命令 | **阶段 4 不裁决协议/端口/鉴权**，只按拍板后写入阶段 1 的契约实现/适配：在 `cli/` 实现 Node HTTP CLI 服务端、在 `desktop/cli-proxy` 实现宿主拉起/探测/代理、页面 CLI 状态按 §3.3.2 冻结集合与 `ICliService` 同名一一映射；最小链路自检命令及 C# 处理器由阶段 4 定义并交付（§3.3.5、W7） | 协议未拍板前用单一适配层隔离，不写死 Rehab 的端口/口令/端点；线协议细节由 U-2 定稿并写入阶段 1，再实现 `cli/` 与 JS/Electron 侧（与阶段 1 §4.3“先写入本文件对应小节，再由阶段 4 实现 JS/Electron 侧并与 Unity 侧同批修改”一致） |
| 阶段 1 底座：Unity 轮询客户端 | Unity 侧轮询连接 CLI 的客户端与桥上行/结果回执 | 由 Unity 构建带入 WebGL；阶段 4 不重写 Unity 侧协议 | 待阶段 1 交付；阶段 4 闭环验收依赖它（W7） |
| 阶段 1 底座：JS-bridge | 信封、处理器注册/注销、出站调用、WebGL `.jslib` 拟定 `Assets/Plugins/WebGL/FrameworkBridge.jslib`（阶段 1 W4 自写最小实现并交付），拟定传输名 `FrameworkBridgeEmit` / `window.FrameworkBridge.onMessage` / `SendMessage('FrameworkBridge','OnBridgeMessage',json)` 与 C# 常量对照约定；不携带业务词表（阶段 1 §3.4.8） | `web/src/unity/bridge.ts` 按阶段 1 接口与拟定名字常量对接（名称以阶段 1 §3.4.8 最终契约为准，不写死为最终契约）；阶段 4 定义自身最小链路自检命令/消息并交付其 C# 处理器（注册到 `IBridgeService.RegisterHandler`；异步按协程实现），与阶段 1 桥契约、C# 常量同批确认（§3.3.5、W7） | 业务词表由各使用方阶段按需注册，阶段 4 不预造；`.jslib` 真实调用与名称对照在阶段 4 WebGL 联调补验（当前未验证） |
| 阶段 2 UI Mockup | `docs/design/mockups/styles/` 的令牌（`tokens.css`）、布局骨架（`layout.css`）、组件/屏幕样式与主题/减少动效机制（阶段 2 交付） | 阶段 3 按 03 §3.8 已将其移植到 `web/src/styles/`（`tokens.css` 变量名不改）；阶段 4 建立 Vite 工程时原位接管为唯一样式真源并冻结样张（§3.3.6）；`desktop/` 不另维护样式 | 样张不进入 `web/` 构建；样张冻结与令牌变更同批更新按阶段 2 §4.2 |
| 阶段 3 非电业务 | 无直接代码依赖（阶段 4 排在其后）；阶段 3 的 Web 侧模块在阶段 3 落盘于 `web/src/{styles,ui,display,shared}`，静态预览入口在 `web/preview/`，以模块文件 + 静态预览自验；阶段 4 新增 Vite 工程与壳层文件、经 `web/src/main.ts` 装配，阶段 3 目录原位保留不搬迁，集成闭环在阶段 4 R4 补验（§4.4、03 §3.8） | 按 §4.4 的接管方式、导出入口/URL 约定与同源 Data 路径交接点执行；阶段 4 只提供壳与挂载点，不重写业务逻辑 | 阶段 3 Web 模块清单、导出符号与静态预览证据在阶段 3 立项时登记，不替阶段 3 预设模块拆分或页面内容 |
| 参考项目只读素材 | Rehab/Museum 的 loader、Vite 映射、静态服务、CLI 闭环经验 | 只取思路与接口形态；复制源码前先核许可（§2.2） | 无 |

**C# 异步口径（负责人 2026-12-22）**：Unity 内部调用的 C# 异步明确使用协程（`IEnumerator` + `StartCoroutine`），不使用 `Task` / `async-await`。阶段 4 自有的 C# 处理器（含 §3.3.5 最小自检命令处理器）如涉及异步，必须按协程实现；阶段 4 不新增 Task 风格 C# 接口。`cli/` 的 Node CLI 服务（Node/JS）与 `web/`、`desktop/` 的 JS 异步（Promise / `async-await`）不受此限。若 [阶段 1 底座详细方案](01-foundation.md) §3.4.8 的拟定 C# 签名仍有 `Task` 风格写法，以负责人口径与阶段 1 同批修订后的契约为准，阶段 4 不据此编写 Task 风格 C# 代码，也不在本文件定义 C# 接口签名。

### 4.2 下游输出（后续阶段消费）

| 下游 | 阶段 4 交付给它的能力 | 约定 |
| --- | --- | --- |
| 阶段 5 步骤 Demo | 可加载 WebGL 的 `web/` 壳、JS 桥封装、CLI 状态与开关闭环、Electron EXE 加载同一页面 | 阶段 5 业务逻辑挂在桥/服务契约之上，不重写壳、不改 `base` 相对路径策略；Demo 题材与内容不在本阶段定 |
| 阶段 6 电业务、阶段 7 电路解算 Demo | 同一前端壳、同一数据 URL、同一 WebGL 加载流程 | 新业务界面/数据接入沿用 `web/` 与 `Assets/StreamingAssets/Data/`，不建平行前端或数据源 |
| 阶段 8 Lit 套件 | WebGL 产物随包接入 `unity/<key>/` 发布映射的流程 | 材质/Shader 为 Unity 资产，经构建进入 WebGL 产物；本阶段不预设其通道契约 |
| 总体验收与审查（R4、R8） | §5 的验收证据 | 未实机验证项如实标“未验证”，不写成通过 |

### 4.3 单一真源清单

| 关注点 | 唯一真源 | 其他位置如何引用 |
| --- | --- | --- |
| 权威业务数据与配置 | `Assets/StreamingAssets/Data/`（格式与读取契约见 [阶段 1 底座详细方案](01-foundation.md) §3.4.1；发布时映射为站点 `StreamingAssets/` 同一份） | 页面/Unity/desktop 只读同一 URL；禁止第二份副本（U-3 定稿键名/路径） |
| 阶段 4 自身设计口径 | 本文件 `docs/design/04-web-baseline.md` | [总体方案](00-overall-plan.md) 只给阶段摘要并链接本方案；实现与后续阶段引用本文件 |
| CLI 协议/端口/鉴权/信封 | 未决；拍板后先写入 [阶段 1 底座详细方案](01-foundation.md) 对应小节与决策 issue 结论 | 本文件只给接口边界，不复制端点与字段定义；阶段 4 不裁决，只按该契约实现/适配 |
| Node HTTP CLI 服务端实现与产物 | 阶段 4 按拍板后写入阶段 1 的线协议在 `cli/` 实现（拟定分工，与阶段 1 §4.3 “再由阶段 4 实现 JS/Electron 侧”一致；进入阶段 4 立项确认）；分发形态见 U-6 | 阶段 1 负责 Unity 轮询客户端与 `ICliService`；`desktop` 只负责宿主生命周期与代理；协议/端口/鉴权的真源仍是阶段 1 契约，不在 `cli/` 自行定义第二份 |
| JS-bridge 信封、传输接口与 `.jslib` 导出约定 | [阶段 1 底座详细方案](01-foundation.md) §3.4.8 及其实现（与 C# 常量同批）；拟定传输名 `Assets/Plugins/WebGL/FrameworkBridge.jslib`、导出函数 `FrameworkBridgeEmit`、window 键 `window.FrameworkBridge.onMessage`、对象/方法 `SendMessage('FrameworkBridge','OnBridgeMessage',json)`（均为拟定，同批定稿，不写死为最终契约） | `web/src/unity/bridge.ts`、`.jslib`、preload 同批对齐；业务消息词表由各使用方阶段定义并登记，阶段 4 定义最小链路自检命令/消息并交付其 C# 处理器（§3.3.5） |
| Unity 内部 C# 异步写法 | 负责人 2026-12-22 结论：协程（`IEnumerator` + `StartCoroutine`），不使用 `Task`/`async-await` | 阶段 4 自有 C# 处理器与接口一律协程；Node CLI 服务与 `web/`、`desktop/` 的 JS 异步不受限 |
| 样式令牌与基础壳层布局 | 阶段 2 样张为 `docs/design/mockups/styles/`；阶段 3 按 03 §3.8 移植到 `web/src/styles/`；阶段 4 接管合入后以 `web/src/styles/` 为唯一真源（§3.3.6） | `web/` 与壳内状态层统一引用 `web/src/styles/`；`docs/design/mockups/` 转为评审存档并冻结；`desktop/` 不另维护样式或第二套主题 |
| 用户数据存储契约 | [阶段 1 底座详细方案](01-foundation.md) §3.4.1 `IUserDataStore`（同步 C# 接口 `TryGet`/`Set`/`Remove`，Unity 侧 `PlayerPrefs`、Web 壳侧 IndexedDB） | 阶段 4 只提供 Web 壳侧异步 IndexedDB JS 适配层：对齐键名命名空间与读写删语义，不声称与同步 C# 签名一致；不定义业务键，不写入数据根 |
| WebGL 产物目录与加载约定 | `web/src/unity/loader.ts` 与本文件 §3.3.3 | 发布脚本、联调说明引用，不另立第二套约定 |
| `schemaVersion` 数值与数据 schema | [阶段 1 底座详细方案](01-foundation.md) §3.4.1（拟定首期值 `1`，最终以实现首改确认） | 本文件只引用，不另立数值 |

### 4.4 阶段 3 → 阶段 4 Web 模块交接约定（承接 03 ↔ 04）

依据阶段 3 [03-non-electrical-business.md](03-non-electrical-business.md) §3.8（与本节互为对照，任一侧调整须双方同批更新）与阶段 2 [02-ui-mockup.md](02-ui-mockup.md) §4.1：阶段 3 排在阶段 4 之前，不建 Vite 工程；其 Web 侧源码直接落盘于 `web/`，以静态预览自验，阶段 4 建立 Vite 工程后**原位接入**并通过 `web/src/main.ts` 装配，集成闭环在 R4 补验。具体交接点如下：

1. **源码落盘与接管方式**：
   - 阶段 3 源码落盘于 `web/src/{styles,ui,display,shared}`，静态预览入口在 `web/preview/{index.html,preview.js,serve.mjs}`；阶段 3 不创建 `web/package.json`、`web/vite.config.*`、`web/tsconfig.json`、`web/index.html`、`web/src/main.ts`、`web/src/unity/`、`web/src/cli/`、`web/src/config/`、`web/src/storage/` 与 `desktop/`，不产生 `node_modules/`、`dist/`。
   - 阶段 4 按 §3.1 新增 Vite/TypeScript 工程文件（`package.json`、`tsconfig.json`、`vite.config.ts`、`index.html`、`src/main.ts`）与壳层文件（`config/`、`unity/`、`cli/`、`storage/`、`ui/status-overlay.ts` 等）；阶段 3 的 `web/src/{styles,ui,display,shared}` **留在原位、不搬迁、不复制成第二份**。`web/src/ui/status-overlay.ts` 与阶段 3 的 `web/src/ui/` 并存，互不覆盖。
   - `web/src/main.ts` 通过第 2 条的导出入口装配阶段 3 的界面/展示模块；阶段 3 模块为原生 ES module（`.js`），阶段 4 可直接 `import`，或在接入 PR 内转换为 `.ts`（导出名与行为不变、同批更新调用方）。阶段 4 不重写阶段 3 业务逻辑，业务页面内容与样式扩展归阶段 3。
   - `web/preview/` 不进入产品入口与 `web/dist`（是否保留作开发预览由阶段 4 决定）；`docs/design/mockups/` 评审样张同样不进入构建。
2. **导出入口约定**：
   - 入口文件：界面模块 `web/src/ui/index.js`、展示模块 `web/src/display/index.js`、共享辅助 `web/src/shared/index.js`、样式入口 `web/src/styles/index.css`（按阶段 2 分层顺序 `@import`，预览页与产品入口引用同一份样式入口，不复制样式文件）。
   - 模块之间与阶段 4 只经入口引用，不依赖对方内部路径；界面模块导出页面/状态挂载与卸载函数，展示模块导出创建/挂载、重置/释放与状态事件订阅接口；具体导出符号名在阶段 3 立项时确定并写入模块代码头与 PR，被其他模块或 `main.ts` 引用后改名须同批更新调用方。
   - 模块不自行创建全局 `<script>`、不依赖独立构建或 `document.write`；不得写死站点根绝对路径或本机路径（根手册 §3 第 7 条）。
3. **URL 与路由约定**：
   - 页面、展示与后续接入模块读取数据/资源一律使用相对站点基准的 `StreamingAssets/Data/<file>` 与相对资源 URL（如 `new URL('StreamingAssets/Data/<file>', document.baseURI)` 或等价相对解析），不写前导 `/`、不写死 host 或绝对磁盘路径；与 §3.2 的唯一 URL 前缀 `StreamingAssets/` 一致，迁入后无需改业务代码即可在 dev 与子路径部署下工作。
   - 站点为纯静态相对部署（`base: './'`），不引入依赖服务端重写的 History 路由；壳内视图切换由模块挂载/卸载完成，刷新不依赖 URL 重写（避免子路径下 404）；需要可复现入口时仅使用查询参数或 hash，由壳统一解析后交给模块，具体形态在阶段 3/4 立项交接时确认，不预先自造。
4. **同源 Data 路径交接点**：
   - 阶段 3 数据文件落在 `Assets/StreamingAssets/Data/`（英文小写、UTF-8 JSON、顶层 `schemaVersion`，字段与文件名由阶段 1 数据契约与阶段 3 立项同批确定）；模块代码只写相对 URL，不内置数据副本。
   - 阶段 3 预览服务 `web/preview/serve.mjs` 仅作预览工具，零依赖，将 `StreamingAssets/` 只读映射到 `Assets/StreamingAssets/`，规则与 §3.2 dev 中间件一致（只允许 GET/HEAD、越界 403、缺失 404、`Cache-Control: no-store`、不提供写方法）；不建立第二套 URL 约定或数据副本。阶段 4 Vite dev 中间件落地后由其接管开发期映射，`serve.mjs` 不进入产品构建或发布。
   - 阶段 4 发布映射仍只保留站点根一份 `StreamingAssets/`（§3.2）；阶段 3 的 Data 读取与 `schemaVersion` 校验辅助（`web/src/shared/`）与阶段 4 `web/src/config/` 遵循阶段 1 拟定的同一校验规则与错误处理口径（缺失/非法/不支持版本即失败、不返回部分数据），集成时对齐为同一规则，不维护两套校验口径。
   - Three.js 展示/漫游所需 GLB、贴图等业务资源同样经同源 URL（或阶段 1 资产服务对应 Web 传递）加载，路径由阶段 3 数据文件引用，不写死磁盘路径，不建立第二份素材索引。
5. **R4 集成补验交接清单**：阶段 3 在立项时分开登记的“阶段 3 自验项 / 阶段 4 集成补验项”，在阶段 4 R4 逐项验证：阶段 3 界面状态与展示 PiP 在 `web/` 壳经 Vite 构建与子路径部署下回归正常（按 03 §5.2 B/A 项）、同源 `StreamingAssets/Data/...` 读取与 `schemaVersion` 校验一致、导出入口被 `main.ts` 正确装配、无第二套 HTML 入口/样式/数据副本、`web/preview/` 与样张未进入 `web/dist`；补验结果记入 R4 证据，阶段 3 静态预览证据保留为 R3 证据，两阶段验收分别记录，不把阶段 3 自验当作 R4 通过。

## 5. 验收标准与验证方法

截至 2026-12-22，阶段 4 尚未实施，`web/`、`desktop/` 无源码与产物；下表全部项目前均为**未验证（计划中）**，实施后按项执行并保留证据。PTC 模式下若无法构建 WebGL 或运行 EXE，相关项必须记为“未验证（原因 + 补验条件）”，不得写成通过（#19 风险段、[审查阶段方案](99-review-stage-plan.md) §1）。

### 5.1 验收项目

| 编号 | 验收项（#19 对应） | 可复现动作 | 通过判据 | 证据 | 当前状态 |
| --- | --- | --- | --- | --- | --- |
| W1 | 静态门禁与构建 | 改动后运行 `node .github/scripts/check.mjs`；在 `web/` 运行类型检查与构建（脚本名以实现定义，如 `typecheck` / `build`）；对 `desktop/` 主进程/preload 做语法检查并完成一次打包构建 | 门禁 exit 0；类型检查与 Vite 构建 exit 0；EXE 打包产物生成；被跟踪文件无 `node_modules/`、`dist/`、EXE、WebGL 构建产物、日志 | 命令与输出摘要、PR `static-gate` 结果 | 未验证 |
| W2 | 相对路径部署 | `base: './'` 构建后检查 `dist/index.html` 与产物引用为相对路径；将站点放到子路径（如 `/sub/app/`）用静态服务器访问 | 产物中无写死的 `/assets/`、`/unity/`、`http://localhost` 等绝对引用；子路径下页面、WebGL 四件、`StreamingAssets/Data/...` 请求全部成功 | 构建产物引用检查结果、浏览器网络日志 | 未验证 |
| W3 | StreamingAssets 同源只读映射 | dev 下请求 `StreamingAssets/Data/framework-config.json`；请求不存在文件与 `../` 越界路径；检查发布站点目录结构与仓库文件清单 | dev 响应来自 `Assets/StreamingAssets/`；越界被拒（403/404）；不存在返回 404；写方法不提供；仓库与站点内均只有一份 `StreamingAssets/Data/`，无 `web/src` 或 `web/public` 下的数据副本 | 网络日志、请求输出、文件清单 | 未验证 |
| W4 | 浏览器加载 WebGL（#19 验收 1） | 用 Unity 产出 WebGL 构建放入约定忽略目录，启动 dev 或构建后的站点，用现代浏览器打开；另做一次缺失产物用例（移除 `unity/<key>/`） | 正常用例：进度到达 100%、canvas 渲染、WebGL 状态 `ready`、无未捕获控制台错误；缺失用例显示“产物未就位”类错误且不出现假进度 | 浏览器截图、控制台日志、网络日志；缺失用例截图 | 未验证（依赖 Unity WebGL 构建；PTC 下可能无法执行） |
| W5 | Electron EXE 打开同一页面（#19 验收 2） | 打包 Windows EXE 后安装/运行，打开主窗口并观察加载的页面；比对窗口加载的页面与 `web/dist` 构建内容；检查 `desktop/` 源码 | 窗口成功打开并加载与 Web 端同一份前端与 WebGL 内容（页面资源哈希/文件一致）；`desktop/` 内无独立业务页面源码或第二套前端 | 运行截图、日志、加载 URL/资源清单、`desktop/` 文件清单 | 未验证（依赖打包环境） |
| W6 | 默认不启动 CLI（#19 验收 3） | 保持 `framework-config.json` 开关为 false（或缺失配置），启动 Electron EXE；同时用浏览器打开站点 | 页面 CLI 状态为 `Disabled`（配置错误时同样视为关闭并附错误提示）；系统进程列表无 CLI 子进程；CLI 端口无监听；浏览器同样不产生任何进程 | 页面截图、进程列表/日志输出、端口检查结果 | 未验证 |
| W7 | 改一个值后 CLI 链路跑通（#19 验收 4） | 只修改开关值为 true（打包前改源或打包后改产物中同一配置，按 U-1 定案的方式），重启 Electron EXE；发送一条**阶段 4 定义并随本阶段交付**的最小链路自检命令（阶段 4 在 `Assets/Scripts/` 下的最小 C# 处理器注册到阶段 1 `ICliService.RegisterCommandHandler`/`IBridgeService.RegisterHandler`，随 WebGL 构建带入，列入本项产物；若阶段 1 已交付等价回显处理器则复用并记录其位置，见 §3.3.5）；再关闭应用。CLI 服务端由阶段 4 按拍板后写入阶段 1 的线协议在 `cli/` 实现并交付 | 主进程拉起/连接阶段 4 交付的 `cli/` Node HTTP 服务端（仅 loopback）；页面 CLI 状态从 `Connecting` 到 `Connected`（鉴权被拒为 `AuthFailed`，其他失败为 `Error`）；阶段 1 交付的 Unity 轮询客户端连上 CLI，自检命令由阶段 4 交付（或复用记录）的 C# 处理器返回成功结果；关闭应用后子进程退出、端口释放 | 主进程日志、CLI 健康/端点响应、页面状态截图、命令结果、自检命令与 C# 处理器位置及注册检查、`cli/` 服务端与宿主代码位置、进程列表 | 未验证（依赖阶段 1 Unity 轮询客户端与 `ICliService` 交付，以及线协议/端口/鉴权拍板后写入阶段 1 契约；协议未拍板时本项阻塞并登记 issue，不自行写死端口/鉴权） |
| W8 | 纯浏览器不拉进程 | 开关为 true 时用浏览器打开站点并观察页面状态与进程列表 | 页面 CLI 状态为 `HostUnavailable`（显示当前宿主不能启动本地 CLI）；无子进程创建；页面代码不含 Node/子进程能力 | 页面截图、代码检索结果、进程列表 | 未验证 |
| W9 | 故障降级与退出清理 | 人为制造端口占用、CLI 文件缺失、鉴权拒绝、窗口直接关闭等情况 | 窗口与 WebGL 仍能加载；页面 CLI 状态为 `Error`（鉴权被拒为 `AuthFailed`）；无孤儿 CLI 子进程；不误杀非本壳启动的进程 | 日志、进程列表、页面截图 | 未验证 |

### 5.2 测试清单（实施阶段编写并运行）

自动化测试（测试框架与依赖由实现侧按 #5 选定；以下为必测行为，不以“已完成开发”替代）：

1. 配置解析：文件缺失、非法 JSON、`schemaVersion` 不匹配、`cliEnabled` 缺失/非布尔/为 false/为 true 的解析结果（全部 fail-closed 路径）。
2. 加载器路径解析：`build-info.json` 有/无、`buildPath`/`name`/`buildStamp` 缺省、站点子路径基准下 URL 仍相对正确；错误分类 `absent`/`timeout`/`error` 的触发分支；`dispose()` 幂等。
3. CLI 状态模型：§3.3.2 冻结的 7 个状态（`Disabled`/`HostUnavailable`/`Connecting`/`Connected`/`AuthFailed`/`Error`/`Stopped`）在配置 false / true + 浏览器 / true + Electron 下的迁移与显示文案映射；其中 5 个同名状态与阶段 1 `CliConnectionState` 一一对应，不出现集合外状态。
4. 主进程开关逻辑：配置 false 或读取失败时不调用任何 spawn/连接（以可注入依赖测试）；true 时按契约调用；退出路径触发清理。
5. CLI 代理：游标解析、未知 id/未就绪命令的回投、待处理表上限、鉴权失败与不可达的降级（若实现代理解析逻辑）。
6. 静态服务（如实现）：MIME（含 `.wasm`）、Range、路径穿越拒绝、缓存头策略、端口重试。
7. 单一真源检查：仓库内不存在数据副本；`desktop/` 不含独立页面源码或独立主题/样式副本；`web/dist` 不含 `docs/design/mockups/` 的评审样张（可用脚本或评审清单检查）。
8. 用户数据适配（若阶段 4 纳入实现）：按阶段 1 契约的键名命名空间写/读/删 IndexedDB 往返一致（异步 Promise 适配，对齐 `TryGet`/`Set`/`Remove` 语义而非同步 C# 签名）；不触碰 StreamingAssets；不存密钥或凭据。
9. 最小链路自检命令与 C# 处理器（阶段 4 交付，§3.3.5）：处理器注册到阶段 1 `ICliService.RegisterCommandHandler`/`IBridgeService.RegisterHandler`（C# EditMode 或内存传输测试下命令派发并返回成功）；若涉及异步按协程（`IEnumerator` + `StartCoroutine`）实现，静态检查阶段 4 自有 C# 代码不含 `Task`/`async-await` 异步写法；真实 CLI 链路在 W7 验证。
10. 样式接管与冻结（§3.3.6）：`web/src/styles/tokens.css` 为唯一样式字面量源；阶段 4 接管后阶段 2 样张标注冻结；`desktop/` 无独立样式表；`web/preview/` 与样张资源不在 `web/dist`。
11. Node HTTP CLI 服务端（阶段 4 在 `cli/` 实现，以线协议拍板并写入阶段 1 契约为前置）：仅绑定 `127.0.0.1`；`/health` 与鉴权通过/拒绝；命令、结果、事件的入队与游标增量读取；队列有界（超限按契约拒绝或淘汰，不无界增长）；状态读写与错误码符合阶段 1 契约；服务端不自行启动/停止进程。
12. 桥传输名称对照（拟定名，与阶段 1 §3.4.8 同批定稿）：`Assets/Plugins/WebGL/FrameworkBridge.jslib` 导出函数 `FrameworkBridgeEmit`、window 键 `window.FrameworkBridge.onMessage`、`SendMessage('FrameworkBridge','OnBridgeMessage',json)` 与 C# 常量、`web/src/unity/bridge.ts` 常量一致（复用阶段 1 的对照检查；真实 WebGL 调用在阶段 4 联调补验，当前未验证）。

运行期/实机验证（必须真实运行并留证，不能仅靠单测）：

- W4 浏览器加载 WebGL；W5 EXE 打开同一页面；W6 默认不启 CLI；W7 开关后链路闭环；W8 浏览器不拉进程；W9 故障与清理。
- 若环境缺少 Unity WebGL 构建或无法打包运行，未执行项在 PR 与审查记录中标“未验证”，并说明补验条件，不写成通过。

### 5.3 证据与报告要求

- PR 正文写清：运行的命令与结果摘要、门禁输出、W1–W9 逐项状态（通过/未验证）、验证环境（浏览器、Windows 版本、Node 版本等）、测试运行输出；截图或日志作为附件或可复查路径（不提交大体积产物到仓库）。
- 未实机验证项不得以“设计上可行”“参考项目已验证”替代实证（#19 风险段）。

## 6. 风险、未决与应对

### 6.1 风险与应对

| 风险 | 依据 / 事实 | 应对口径 |
| --- | --- | --- |
| PTC 模式下 Unity MCP 不可用，无法产出 WebGL 构建、导入 `.meta`，W4–W7 无法即时执行 | #19 风险段、D-10 | 先落可静态检查的代码、单测与配置；未执行项标“未验证（原因/补验条件）”，待编辑器/MCP 可用时补验；不跳过验证、不写成通过 |
| 许可风险：Rehab / Museum 根目录未发现 LICENSE；复制其 web/desktop/cli 源码可能带来再分发风险 | [参考项目复用调研](../research/02-reference-reuse.md) §1 第 5 条、§2；根 AGENTS.md §3 第 8 条 | 只按思路与本方案自研最小实现；确需复制前先核对来源与许可并记录；不复制参考代码中的默认口令、端口、业务词表或硬编码路径 |
| 照抄 Rehab 桌面壳会带入“无条件启动 CLI”与写死端口/鉴权，与 #12/#19 冲突 | §2.2 实读（Rehab `desktop/main.mjs` 直接 `cli.start()`、`cli/src/service.ts` 默认值写死） | 本方案强制主进程先读配置、默认关闭、fail-closed；端口/鉴权以阶段 1 契约为准，不写死 |
| 参考实现已有隐患被一并带入：CLI 队列数组无上限、静态服务带项目目录/端口假设、loader 依赖 `build-info` 约定 | [参考项目复用调研](../research/02-reference-reuse.md) §3（CLI 本地服务协议行）、§3–§4 | 复用时逐项加固：队列设上限/环转、去项目名与端口假设、产物缺失如实报 `absent`；列入审查检查项 |
| 第二真源/第二前端：Unity 构建自带 `StreamingAssets`、Vite `public/` 复制、desktop 另带 dist 或数据副本 | #13/#18/#19、[总体方案](00-overall-plan.md) §1、§3.1、§3.2 | 发布只保留站点根一份 `StreamingAssets/`；`unity/<key>/StreamingAssets` 不作为第二处读取；`desktop/` 只引用同一 `web/dist` 产物；评审按 W3/W5 检查重复 |
| 样式双源漂移：`docs/design/mockups/styles/` 与 `web/src/styles/` 并行维护；或阶段 3 Web 模块原位接入后保留第二套 HTML 入口/独立数据副本 | 阶段 2 §4.2、阶段 3 §3.8、本文件 §3.3.6/§4.4 | 阶段 4 接管后以 `web/src/styles/` 为唯一真源并冻结样张；阶段 3 模块只经唯一导出入口由 `main.ts` 装配、数据只走同源 `StreamingAssets/Data/...`；R4 按 §4.4 交接清单补验 |
| 相对路径/子路径部署被写死绝对路径破坏 | #19 “支持相对路径部署” | 所有 URL 经站点基准相对拼接；W2 用子路径实测；评审检索硬编码 `/unity/`、`/assets/`、`localhost` |
| WebGL 构建自带的 StreamingAssets 与显式 `streamingAssetsUrl` 的拼接行为未经实包验证 | §3.2 第 4 条为拟定 | 阶段 4 用真实构建验证并在 PR 记录结论；若行为不符，改为在发布侧把生成目录落位为站点根 `StreamingAssets/` 并同步更新设计文档 |
| 端口冲突、误连其他本地服务、退出遗留孤儿进程 | Rehab 代理经验；#12/#19 进程边界 | 单实例锁；健康检查 + 身份/版本确认后才复用；仅终止自有子进程；覆盖 `closed`/`before-quit`/`will-quit`/信号/异常/`exit` 清理；W9 验证 |
| 浏览器直连本地 CLI 的 CORS/鉴权边界未定，可能存在本地回环暴露面 | #7/#12 未决、Rehab 仅 loopback + 头鉴权经验 | 本阶段默认浏览器不拉进程、不假设可直连（U-2）；如后续放开，必须先在 decision issue 定鉴权、CORS 白名单与端口策略 |
| CLI 线协议/端口/鉴权/CORS 未拍板，W7 与 `cli/` 服务端、Unity 轮询侧无法闭环 | #7/#12/#19 未决；阶段 1 §4.3 约定协议先写入阶段 1 再实现 JS/Electron 侧 | 阶段 4 不裁决、不自行写死 Rehab 默认端口/口令/端点占位为契约；进入实现前推动拍板并写入阶段 1 文档；未拍板时 W7 记“未验证/阻塞”并登记 issue，`cli/` 服务端仅按最终契约实现 |
| 配置读取失败或键名变更导致误启动或两侧不一致 | #19 拟定键名；#13 schemaVersion | fail-closed 默认关闭；解析集中一处；键名/路径定稿时 C#、`web/`、`desktop/`、测试、设计文档同批更新 |
| 打包产物无法事后编辑配置，违背“打包前后改值即可开关” | #12/#19 要求 | 打包时保持 `framework-config.json` 为普通可编辑文件（或其他模式下的同一来源读取方式）；随 U-1 定案同步验证，纳入 W7 |
| 依赖版本未定（Vite/TypeScript/Electron/electron-builder）与本地环境/网络差异导致安装或打包失败 | #5/#19 | 实现侧选定版本并记录；锁定文件入库（不含 `node_modules`）；以实际构建与运行通过为准，失败即报告不跳过 |
| 文档/契约漂移：端点、词表、导出名、配置键变更只改一端 | 根手册 §3 第 2 条、[design/AGENTS.md](AGENTS.md) 第 3 条 | 跨端改动同批提交并补测试；拟定 `FrameworkBridge.jslib` 的导出名 `FrameworkBridgeEmit`、window 键 `FrameworkBridge.onMessage`、对象/方法 `FrameworkBridge`/`OnBridgeMessage` 与 C# 常量、`bridge.ts` 同批改；审查对照单一真源清单（§4.3） |

### 6.2 未决项（本方案不裁决）

| 编号 | 未决事项 | 当前状态 / 指向 issue |
| --- | --- | --- |
| U-1 | Electron 壳加载远程 URL 还是本地打包前端；Windows EXE 打包目标（安装包/便携版）与静态部署细节 | 未决；#18/#19。本方案把加载目标收敛在主进程一处，待拍板后实现与 W5/W7 按定案验证 |
| U-2 | CLI 线协议（端点/信封/游标）、端口、鉴权方式、浏览器连接方式与 CORS | 未决；#7/#12/#19。阶段 4 **不裁决**协议/端口/鉴权，只按拍板后写入阶段 1 的契约实现/适配（`cli/` Node 服务端与 JS/Electron 侧由阶段 4 实现，Unity 轮询侧由阶段 1 实现）；未拍板前用单一适配层隔离，W7 记阻塞/未验证。**不包含**最小链路自检命令：该命令由阶段 4 在已定线协议之上定义并负责交付其 C# 处理器（§3.3.5、W7），不属未决 |
| U-3 | 开关键名与路径定稿：拟定 `WebConfig.cliEnabled`（阶段 1 方案拟定 JSON 键路径 `webConfig.cliEnabled`）与 `Assets/StreamingAssets/Data/framework-config.json` | 未决；#12/#13/#19（#19 明确标“拟定”）。本方案按拟定值写作实现默认，与阶段 1 §3.4.1 对齐 |
| U-4 | `schemaVersion` 具体数值（阶段 1 拟定首期值 `1`）、`framework-config.json` 完整 JSON schema（嵌套或平铺结构）与数据文件拆分 | 未决；#13 授权技术侧拟定，阶段 1 方案给出拟定值，最终以实现首改确认并同批更新阶段 1 与本方案 |
| U-5 | JS-bridge 业务消息词表与 `.jslib`/传输名称定稿（拟定 `Assets/Plugins/WebGL/FrameworkBridge.jslib`、导出函数 `FrameworkBridgeEmit`、window 键 `FrameworkBridge.onMessage`、对象/方法 `FrameworkBridge`/`OnBridgeMessage`；阶段 4 自用最小链路自检命令/消息名不属未决，由阶段 4 定义并与阶段 1 桥契约、C# 常量同批确认，见 §3.3.5） | 桥信封/传输接口与上述拟定名由阶段 1 §3.4.8 给定，最终名称在阶段 1 实现与阶段 4 联调时同批定稿并更新 01 §3.4.8 与本方案（不写死为最终契约）；业务词表由使用方阶段定义并登记，阶段 4 不预造业务词表（#19） |
| U-6 | CLI 服务端分发形态（Node 脚本 / 打包单 exe）与产物落位（`cli/` 目录目前为预留） | 未决；`cli/AGENTS.md` 当前状态、#7/#12。**实现归属已明确（拟定分工，与阶段 1 §4.3 一致）**：Node HTTP CLI 服务端由阶段 4 在 `cli/` 按拍板后写入阶段 1 的线协议实现并交付（W7 依赖它）；阶段 1 负责 Unity 轮询客户端与 `ICliService` 接口；分发形态与打包落位进阶段 4 立项确认 |
| U-7 | 前端/桌面依赖版本选型（Vite、TypeScript、Electron、electron-builder、测试工具） | 未决；#5 授权实现侧以构建/运行通过为准选定，现不安装不定版 |
| U-8 | Unity WebGL 压缩方式、静态站点 MIME/缓存/托管服务配置 | 未决；属 #18 部署细节；影响纯 HTTP 静态站点可用性与 W2/W4 |

以上未决项按根手册 §3 第 11 条用 GitHub issue 跟踪（`type/decision` + `status/待拍板` 或阶段任务 issue）；进入阶段 4 前由负责人拍板或由实现首次设计给出明确的实现默认并记录，不在本文件写成既定事实。

## 7. 流程与双仓库要求

1. **立项与任务**：阶段 4 实施前按模板建任务 issue，带 `type/task`（文档或子任务可另分）、`area/web` / `area/cli` 等区域标签与 milestone，正文写清交付与验收证据；需要拍板的 U-1–U-8 用 `type/decision` + `status/待拍板` 跟踪并回写结论。仓库不新建 TODO / DECISION / ROADMAP / 进度类过程台账（根手册 §3 第 11 条）。
2. **分支与提交**：从最新 `main` 建 `<type>/<slug>` 分支（如 `feat/web-baseline`、`docs/web-baseline-plan`）；提交与 PR 标题用 Conventional Commits 前缀；只按显式路径 `git add -- <路径...>`，禁止 `git add .` / `git add -A` / `git commit -a`；禁止直推 `main`、`--admin`、force push 或跳过检查（根手册 §4.1、§3 第 10 条）。
3. **门禁与 PR**：提交前运行 `node .github/scripts/check.mjs`；PR 使用 [.github/PULL_REQUEST_TEMPLATE.md](../../.github/PULL_REQUEST_TEMPLATE.md)，正文写 `Closes #<issue>` 并说明验证证据（命令、输出、W1–W9 状态、截图/日志）；PR 的 `static-gate`（`check.mjs` + `check-pr.mjs`）必须为绿色；PR 正文末尾保留官方 dsh 徽章，不改色、文案、项目链接。
4. **资产与生成物纪律**：不提交 `node_modules/`、`dist/`、EXE/安装包、WebGL 构建产物、日志、本机配置与任何凭据；新增忽略规则与对应产物同 PR；`Assets/` 下新增（`Assets/StreamingAssets/`、`framework-config.json` 等）必须经 Unity 编辑器/MCP 刷新导入由 Unity 生成 `.meta`，不手写或伪造 `.meta`/GUID；不手改 `Library/`、`Temp/`、`Logs/`、生成的 `*.csproj`/`*.sln`、`packages-lock.json` 等生成物（根手册 §3 第 3、4 条）。涉及 Unity 刷新或 C# 改动时，同一工程只保留一个编辑器实例，同一时刻只让一个 agent 独占 Unity MCP，并通过 MCP 读取 Console 确认无新增编译错误；未实际运行的测试不写成通过（根手册 §3 第 5 条、§5）。
5. **双仓库同步（GitHub 先，Plastic 后）**：GitHub PR 以 rebase merge 合并且本地回 `main` 拉取后，按 [.agents/skills/dual-repo.md](../../.agents/skills/dual-repo.md) 在同一工作副本做 Plastic checkin：用 `cm status` 读状态，修改已纳管文件按需 `cm co <显式路径>`，新文件 `cm add <显式路径>`（禁止 `cm add .`、`cm co .`、`cm undo`、强制合并或历史改写）；`cm checkin --commentsfile=<UTF-8 说明文件> <显式路径...>`，说明含本次 GitHub PR/commit 线索；提交后回读新 changeset（`cm log` / `cs:N`），核对路径与 `.meta` 配对并在 GitHub PR 下补评论记录 `cs:N`。
6. **文档与手册同步**：实现落地时同步更新 [web/AGENTS.md](../../web/AGENTS.md)（现状由占位改为实际结构）、[cli/AGENTS.md](../../cli/AGENTS.md)（若阶段 4 在 `cli/` 实现 Node 服务端，现状由预留改为实际结构与分发说明）、新增 `desktop/AGENTS.md` 并在根 [AGENTS.md](../../AGENTS.md) §1 路由表补条目；涉及 `docs/design/` 索引时由对应负责人同批更新 [design/AGENTS.md](AGENTS.md)。字段、契约、消息名、端点或键名变更时，设计文档、C#、`web/`、`desktop/`、`cli/` 与测试同批交付（[design/AGENTS.md](AGENTS.md) 第 3 条）。文本文档保持 UTF-8 无 BOM、LF、中文、`/` 路径、无 emoji；相对链接只指向真实存在的文件；原始需求只引用 [requirement.md](../raw/requirement.md) 具体章节，不复制大段原文。
7. **退出审查（R4）**：阶段 4 交付与 PR 就绪后按 [审查阶段方案](99-review-stage-plan.md) 的 R4 执行退出审查，需满足交付清单、门禁、W1–W9 验证证据（未验证项显式标注）、双仓库 `cs:N` 回读与未决项登记；R4 通过后方可进入阶段 5。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
