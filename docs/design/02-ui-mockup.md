# 阶段 2 UI Mockup 详细方案

- 读者：项目负责人、方案审查 agent、阶段 2 实施 agent、阶段 3 业务界面实现者与阶段 4 Web 基线实现者
- 类型：阶段实施方案（阶段 2：UI Mockup）；编排已拍板口径，给出可执行步骤、目录与令牌约定、验收方法，不预先裁决未拍板项
- 权威范围：以 [GitHub #19 首轮实施方案（简版）](https://github.com/kuaizhongqiang/Framework_1222/issues/19) 正文及 2026-12-22 Owner 评论为准，上游依据为已关闭决策 issue #4、#6、#7、#12、#13、#18（界面、平台、数据、CLI 相关口径）与 #5、#8–#10、#14–#17；配套 [总体方案](00-overall-plan.md) 与 [审查阶段方案](99-review-stage-plan.md)；原始需求见 [requirement.md](../raw/requirement.md)「界面模块」；协作纪律见根 [AGENTS.md](../../AGENTS.md)、[docs/AGENTS.md](../AGENTS.md)、[docs/design/AGENTS.md](AGENTS.md)。文中「已拍板」表示来自上述 issue 结论；「本方案约定（拟定/执行默认）」表示为使阶段可执行由本方案给出的工作口径，待 R0 方案审查确认，不等同于 issue 拍板；「未决」表示尚未拍板、需登记 `type/decision` issue 或进入阶段后另立 issue 的事项。
- 状态：2026-12-23，v1.3；阶段 2 静态样张已产出（`docs/design/mockups/`，12 帧 + 24 张 1920×1080 明暗截图 + 14 张视口抽查截图 + 12 张 Float 状态补充截图 + README），R2 退出审查待执行。v1.1 同步状态、字体族（#84）、竖屏确认（#85）、实现文件说明、测试结果与未决编号（#84–#86）；**v1.2（#90 视觉修订）** 增补 Lucide 开源矢量图标与装饰、`catalog` / `catalog-empty` 主菜单伪三维卡片重写、指定 `start-dark/light` 作为 Unity / Three.js 实例示意，并同步 README §3.4 来源与许可。**v1.3（#92 float 折叠修订）** 把 `roam` / `task` / `display` 的 HUD 浮层（顶部左右栏、tools、rail / readout / tips / detail）与帮助浮窗纳入折叠样式与 320ms 可逆过渡，并补 `?float=expanded|collapsed` 与 `preview/float/` 截图。
- 依赖：#19 与 #4–#10、#12–#18 的结论；[总体方案](00-overall-plan.md)、[审查阶段方案](99-review-stage-plan.md)；[原始需求](../raw/requirement.md)、[初步调研报告](../research/01-initial-research.md)、[参考项目复用调研](../research/02-reference-reuse.md)。注意：两份调研只记录了 `HumanAnatomyVirtualTraining_2026_v1`，未覆盖 `HumanAnatomyVirtualTraining_2026_v2_Js`；参考项目只读，原始需求是输入而非已定设计。
- 适用平台：Windows / WebGL（#4/#19 现阶段不做 VR）；界面与运行目标以 WebGL 为准；阶段 2 样张为浏览器可离线打开的静态 HTML/CSS，不依赖 Unity。
- 不适用范围：VR 的 Unity UI（#4/#19 不在首版）；真实业务逻辑与业务数据、步骤判定、电路解算、漫游碰撞与场景加载、展示模块的三维实现（属阶段 3、5、6、7）；`web/` Vite 工程与 `desktop/` Electron 壳实现（属阶段 4）；CLI 协议/鉴权/端口与开关键名定稿（#7/#12/#19 未决）；Demo 题材与业务模块拆分（#19 明确进入对应阶段再定）；不修改任何参考工程。

## 1 目标与边界

### 1.1 目标

按 #19 的阶段 2 口径，在阶段 1 之后、阶段 3 之前完成一次**只读提炼 + 静态样张**：

1. 先对两个参考项目做只读提炼：**视觉样式参考 `HumanAnatomyVirtualTraining_2026_v2_Js`（人体解剖）**，**布局参考 `RehabilitationProject_TK_2027`（康复）**；提炼各自的样式令牌、典型页面骨架与布局规则，并记录来源与许可事实。
2. 再产出一套可直接在浏览器打开审阅的**静态 HTML/CSS 样张**，覆盖载入 / 欢迎 / 登录 / 目录 / 漫游 / 任务 / 展示七个状态（覆盖下限），同时体现明暗两色、横竖屏与分辨率自适应、可打包静态字体的样式接口。
3. 样张明确标注每个状态「原值采用 / 改造 / 新建」（对应 #19 的「抄取 / 改造」；本文所称「抄取」一律指令牌原值采用或结构、布局规则借鉴，**不复制参考项目源码与素材**）了哪些样式和布局、哪些是占位；本轮不绑定真实业务逻辑（#19）。
4. 样张作为阶段 3 业务界面实现与阶段 4 令牌/主题机制/基础壳层样式移植的前置参照，并给出可复现的验收方法与证据要求。

### 1.2 交付物（阶段 2 实施时产出）

| 交付物 | 内容 | 说明 |
| --- | --- | --- |
| 本方案 | 本文件 | 阶段 2 的实施与验收依据，随 PR 合入 `docs/design/` |
| 静态样张目录 | `docs/design/mockups/` 下的 `index.html`、`mockups.html`、`styles/`、可选 `scripts/` 与 `preview/` | 目录与文件约定见 §3.8；离线可开、零第三方依赖、零构建 |
| 样张说明 | `docs/design/mockups/README.md` | 打开方式、来源与提炼记录、状态 × 来源映射、状态覆盖矩阵、已知限制；由 dsh 产出时末尾带官方徽章 |
| 截图（可选） | `docs/design/mockups/preview/*.png` | #19「可按现有调研决定是否截图」；是否产出及帧清单见 §3.7 与 §6 |
| 阶段报告与证据 | 阶段 2 关联 issue / PR 正文中的验证证据 | 不在仓库新建进度、台账或审查文档（根手册 §3 第 11 条） |

### 1.3 边界与明确不做

- **不绑定真实业务逻辑**（#19）：样张中的交互仅限评审用切换（状态、主题、变体、弹窗演示）；不发起网络请求、不读 `Assets/StreamingAssets/Data/`、不调用 JS-bridge、CLI、Unity、IndexedDB/PlayerPrefs，不做步骤推进或答题判定。
- **不编造 Demo 内容**（#19）：样张文案一律是可识别的通用占位（如「示例条目」「步骤 1/2/3」「说明文本占位」），不出现真实课程、项目、解剖或电路题材，也不替后续阶段决定 Demo 做什么。
- **不建第二套前端或第二份数据源**（#18/#13/#19）：本阶段不创建 Vite 工程、`package.json`、`node_modules` 或构建产物；`web/` 仍按 [web/AGENTS.md](../../web/AGENTS.md) 保持占位，直到阶段 4 立项；样张不是运行时前端，不进入产品构建。
- **不复制参考项目代码或资产**：两个参考项目根目录均未发现 LICENSE（2026-12-22 只读抽样；见 §2.3），因此只提炼令牌、骨架与规则并**重写** CSS/HTML；不复制参考项目的 CSS 文件、图片、视频、模型、图标字体或字体文件。
- **不做 VR 的 Unity UI**：#4/#19 现阶段不考虑 VR；原始需求中 Unity UI 的基础样式、panel/AA、TMP 静态字体等不在本轮范围。
- **不新增技术决策**：本方案不裁决静态字体选型、竖屏细则、登录业务形态、细分页面范围、截图范围等未决项；需要拍板的登记为 issue（§6）。

## 2 已拍板口径与来源

### 2.1 已拍板口径（事实，来自 issue 结论）

| 编号 | 来源 | 已拍板口径（摘要） | 对阶段 2 的约束 |
| --- | --- | --- | --- |
| F-01 | #19 正文、2026-12-22 Owner 评论 | 执行顺序为 1 底座 → 2 UI Mockup → 3 非电业务 → 4 Web 基线 → 5 步骤 Demo → 6 电业务 → 7 电路解算 Demo → 8 Lit 套件；Demo 具体内容等对应阶段再定 | 阶段 2 在阶段 1 退出审查通过后进入；不提前做阶段 3–8 的实现 |
| F-02 | #19「2. UI Mockup」 | 在底座之后先做**静态 UI 样张（HTML/CSS，可按现有调研决定是否截图）**；**视觉样式参考 `HumanAnatomyVirtualTraining_2026_v2_Js`（人体解剖），布局参考 `RehabilitationProject_TK_2027`（康复）** | 样张必须是静态 HTML/CSS；截图为可选；两个参考项目分工不得互换 |
| F-03 | #19「2. UI Mockup」 | 先提炼两项目的**样式令牌、典型页面骨架与布局规则**，再产出覆盖主要状态（**载入 / 欢迎 / 登录 / 目录 / 漫游 / 任务 / 展示**）的静态 mockup | 七状态是覆盖下限；提炼在前、样张在后，提炼结果要有记录 |
| F-04 | #19「2. UI Mockup」 | 本轮先做可审阅样张，**不直接绑定真实业务逻辑** | 样张只做视觉与布局评审，不做业务、不接数据、不接桥 |
| F-05 | #19「2. UI Mockup」验收 | 样张**明确抄取 / 改造了哪些样式和布局**、包含主要状态，供后续界面实现直接参照 | 每个状态需有来源标注（统一写作原值采用 / 改造 / 新建，对应 #19 的抄取 / 改造；其中「抄取」仅指令牌原值采用或结构、布局规则借鉴，不复制参考项目源码与素材）与可复用说明；不能只交截图 |
| F-06 | #19 风险与未决段 | **Demo 具体内容、UI 样张的状态范围、每个业务模块的拆分**将在进入对应阶段时另行登记，不在本轮预先编造 | 本方案只固定七状态覆盖下限与建议骨架；细分页面范围、帧数量标注为未决（§6） |
| F-07 | #4 结论、#19 | 现阶段**不考虑 VR**；Windows 与 WebGL 基本是同一件事，按 WebGL 路线走；界面与运行目标以 **WebGL** 为准 | 不画 Unity UI；界面按 Web 浏览器交付；VR 相关需求不纳入样张 |
| F-08 | #18 结论、#19 | Vite Web 远程部署 + Electron 壳打包 Windows EXE，两端**共用同一份 Web / WebGL 内容**，没有第二套前端代码 | 阶段 2 只做静态样张；不为 Electron 单独设计第二套界面；Web 工程与壳留给阶段 4 |
| F-09 | #6、#13、#19 | 权威数据源唯一为 `Assets/StreamingAssets/Data/`；UTF-8 JSON、英文小写文件名、顶层 `schemaVersion` 加载时校验；Web 与 Unity 共读同一发布源（映射为站点 URL）；运行期只读，用户数据写 `PlayerPrefs` / `IndexedDB` | 样张不建第二份数据源，不伪造 `schemaVersion` 或业务 JSON；占位文案不落成数据文件 |
| F-10 | #7、#12、#19 | CLI 走 Rehab 路线（Node HTTP CLI + Unity 轮询）；默认不启动，拟定以单个开关值 `WebConfig.cliEnabled = false`（拟定位置 `Assets/StreamingAssets/Data/framework-config.json`）为唯一启用条件；纯浏览器不拉起本地进程；Electron 宿主在开关为 true 时负责本地服务生命周期 | 样张不定义 CLI 协议、端口、鉴权、开关键名，也不伪造 CLI 状态；页面侧状态显示留到阶段 4，协议未决项仍归 #7/#12/#19 |
| F-11 | #19；根 [AGENTS.md](../../AGENTS.md) §3 | 过程记录只进 GitHub issue；不新建 TODO/DECISION/ROADMAP 等台账；文本 UTF-8 无 BOM、LF、中文、路径用 `/`、禁用 emoji；保留 dsh 官方徽章 | 阶段 2 的待办、拍板、进度与验证记录只进 issue/PR；样张文件同样遵守编码与格式约束 |

### 2.2 原始需求输入（事实，原文快照，不是设计决定）

[requirement.md](../raw/requirement.md)「界面模块」是范围与意图的原始输入，阶段 2 须覆盖其 Web UI 要求：

- WebGL / Windows 平台使用 **Web UI（HTML + CSS + JS）**；VR 平台使用 Unity UI（本轮不适用，#4/#19）。
- Web UI 要求：**全局权威 css 样式**；**适应性考量，横竖屏**；**分辨率自适应**；**打包静态字体**；**明暗两色**。
- 界面状态：**载入 / 欢迎 / 登录 / 目录 / 漫游 / 任务 / 展示**；每个状态对应若干种 UI。
- 原文同时提到展示模块为画中画（WebGL + Windows，Three.js 渲染 GLB 白模与贴图）、漫游模块含相机运动与大场景加载、步骤模块的阶段与条件等；这些业务行为属后续阶段，阶段 2 只为其界面预留位置与占位，不在样张中实现或裁决。

### 2.3 调研与只读抽样事实（事实，2026-12-22 抽样）

**文档事实**

- [初步调研报告](../research/01-initial-research.md) §5 与 [参考项目复用调研](../research/02-reference-reuse.md) §2/§4 中的 `Human` 指 **`HumanAnatomyVirtualTraining_2026_v1`**（Unity 2022.3.53f1c1，171 个 `.cs`，文档化的复用结论围绕其 UGUI/TMP、ProjectInitializer 等）；两份文档均**没有** `HumanAnatomyVirtualTraining_2026_v2_Js` 的调研结论。进入阶段 2 必须先对 `v2_Js` 做只读提炼，**不得把 v1 评价、v1 的 Unity UI 结论套用到 v2_Js**。
- `RehabilitationProject_TK_2027` 在调研中被列为参考项目（团结 2022.3.62t16，113 个 `.cs`，含 `web/`、`cli/`、`docs/design/` 等），但两份调研未对其 Web UI 令牌与布局做系统提炼；本阶段须补做只读提炼。
- 许可事实：`v2_Js` 根目录未发现 LICENSE（只读列举目录，2026-12-22）；`Rehab` 根目录未发现 LICENSE（见 `02-reference-reuse.md` §2）。两者均不能默认复制或再分发其代码与素材。

**`HumanAnatomyVirtualTraining_2026_v2_Js` 只读抽样（视觉样式参考项）**

- 项目形态：Web 技术栈（Vite + TS + three.js），另有 Electron 桌面容器，非 Unity 工程（`package.json`：Vite 5 + TypeScript + three.js 0.170；README 技术栈表列 Electron 仅作容器，当前 `package.json` 未见 electron 依赖）；以 Unity v1 的数据/功能/三维素材为基线、UI 重新设计。其 UI 天然是 HTML/CSS/TS，目录为 `src/styles/`、`src/ui/`、`docs/design/`、`docs/ui-spec.md`。
- 样式分层（`src/styles/README.md`、`index.css`）：四层 `tokens.css` → `base.css`（标签级复位）→ `layout.css`（屏幕容器与场景背景）→ `components/*.css`（一组件一文件）；规则是**只有 `tokens.css` 允许出现颜色/尺寸/阴影/时长字面量**，组件一律 `var(--*)`；BEM 命名（`block` / `block__element` / `block--modifier`，最多两级）；新增或改类名同批更新 `docs/ui-spec.md`。
- 令牌组（`src/styles/tokens.css`）：字体族 `--font-sans` / `--font-mono`；字号 11/12/13/14/16/20/28；行高 1.25/1.55/1.7；字重 400/500/600/700；间距 8 个令牌 `--space-1/2/3/4/5/6/8/10`（4/8/12/16/20/24/32/40，无 7、9）；圆角 6/8/10/14/20/999；动效 120/220/360ms 与 `cubic-bezier(0.22,0.61,0.36,1)`；层级 scene 0 → scene-ui 1 → panel 2 → float 3 → toast 20 → overlay 30；布局尺寸 `--pad:16px`、`--topbar-h:56px`、`--sidebar-w:288px`、`--detail-w:360px`；玻璃参数 `--glass-blur:22px`、`--glass-sat:175%`、`--glass-brightness:1.08`（深色 1.03）。
- 明暗两色：用 `[data-theme='light'|'dark']` 两组变量覆写语义色、玻璃、光学、阴影、场景光（浅色背景 `#e9f1fb`、面 `#ffffff`、品牌 `#1f7ae0`、文字 `#16202d`；深色背景 `#0c1420`、面 `#131f2d`、品牌 `#3f9bf0`、文字 `#e7eef8`），组件不感知明暗；选择器写成 `[data-theme]` 而非 `:root[data-theme]`，便于样张页同页并列明暗两帧；运行期 `--tint` 表示选中系统色。首帧由 `index.html` 内联脚本在样式到达前按 `?theme=` → `localStorage` → `prefers-color-scheme` 定下 `data-theme`，避免闪白（`src/ui/theme.ts`）。
- 玻璃材质（`components/panel.css`）：`.panel` = 半透明底 + `backdrop-filter: blur() saturate() brightness()` + 135° 斜面高光 + 多层内阴影/外投影 + 径向镜面高光（`--light-x/--light-y` 跟随指针）+ ±1px 色散边；`@supports not (backdrop-filter)` 回退到不透明 `--c-surface` 保证可读；变体 `--dialog`（`min(560px,92vw)`）/`--topbar`/`--sidebar`/`--detail`/`--chat`。
- 三屏骨架（`src/ui/app.ts`、`src/ui/screens/*.ts`、`docs/ui-spec.md` §4）：`start`（全屏舞台：背景图 + 开场视频淡入 0.5s + 点击任意处跳过 + 白遮罩 1s + 0.5s 后 160×30「进入软件」+ 底部闪烁提示 + 右上角语言/主题/水印小控件；注释声明「照搬上游 `1_Start`/`StartPanel`」）；`loading`（全屏舞台：背景图 + 居中偏下提示块 419px + 底部进度条 500×20 距底 150px，两段进度，无阶段清单与取消；「照搬上游 `LoadingPanel`」）；`content`（场景铺底 `.scene`（网格 + 三团柔光）+ `.stage` 悬浮件（顶部居中工具胶囊、右上徽标、底部提示、SVG 占位剪影）+ 四块玻璃面板：顶栏、系统树、详情、AI 对话 + `.toast`）；另有 `?screen=model` 实验预览页，注释声明「文案为开发期直写，不进正式界面」。
- 布局口径（`docs/design/README.md` §4，1920×1080）：四周留白 16；顶栏高 56、圆角 14；左/右侧栏宽 288/360、顶 88、底 16；AI 对话宽 342、最高 52vh；场景工具胶囊顶部居中并偏左 36px。窄屏规则为宽度断点：`max-width:1280px` 时 `--detail-w` 改 320；`max-width:1080px` 时 `--sidebar-w` 改 262、详情面板隐藏、对话/徽标回贴右侧、工具胶囊与提示居中。**没有竖屏（portrait）或基于宽高比的布局规则。**
- 资源与评审产物：`docs/design/tokens.html`、`mockups.html`、`design.css` 可离线双击打开（无 CDN、无构建），通过 `@import` 复用 `src/styles/`；`mockups.html` 含 §1 合屏 9 幕、§2 面板逐节（特写 + 状态矩阵 + 口径）、§3 类覆盖矩阵，支持 `?shot=<id>` / `?only=<id>`；`docs/design/preview/` 有 17 张 1920×1080 PNG，由 `tools/render-previews.ps1` 调本机无头 Chrome/Edge 生成（每帧独立 `--user-data-dir`，profile 在仓库外临时目录）；`docs/design/README.md` §6 记录了已知限制（样张自带一份假数据、三维区为 SVG 占位、浅色玻璃质感弱于深色、标注层不参与实现）。
- 字体与文案：**没有 `@font-face` 或字体文件**，`--font-sans` 为系统栈（`'Segoe UI', 'Microsoft YaHei', system-ui, ...`）；可见文案全部走 `src/ui/i18n.ts` 字典（中/英），缺词回退键名；`AGENT.md` §3 记录两条表现层硬口径（文案走字典、明暗走一套 token）。
- 方法事实：`src/styles/README.md` 与 `docs/design/README.md` 都把 `tokens.css` 定为视觉令牌唯一源，样张页只做可视化核对、复用应用样式而不另起一套；该「令牌唯一源 + 令牌页/样张页复用 + 无头脚本出图」的方法可借鉴。

**`RehabilitationProject_TK_2027` 只读抽样（布局参考项）**

- 项目形态：团结 2022.3.62t16；`docs/ui-mockups/` 为静态界面评审稿（`tokens.css` / `components.css` / `screens.css` / `shell.css`（`app.css`+`app-v2.css`）/ `boot-v3.css` / `app-v3.css` / `polish-v3.css`，以及 `app.html`、9 个产品页与设计基础页；README 记录 v0.5→v0.9 变更、评审参数 `theme/motion/lang/tab/state/open`）；`web/` 为 Vite 5 + TypeScript + 原生 DOM 的实现（运行时依赖 0），`web/src/styles/` 逐份移植 mockup 样式，`tokens.css` 注释声明「移植自 `docs/ui-mockups/tokens.css`，变量名不改」。
- 设计语言（`docs/ui-mockups/README.md` §2）：生命刻度（Vital Gauge）——虚空舞台（Unity 画布永远最底层；HUD/浮窗随主题切换，画面本身不被调色、加暗角或加遮罩）；生命弧度/刻度/读数贯穿进度、计时、步骤、评分；浅色为康养纸本（宋体大标题 + 黑体正文 + 等宽读数）。产品界面不展示内部字段名；禁止大面积红绿、emoji、图标字体。
- 令牌组织（`web/src/styles/tokens.css`）：**深色默认在 `:root`，浅色用 `[data-theme="light"]` 覆写同名变量，字号/间距/圆角/动效不变**；`--stage-*` 令牌随主题整体翻转（深色暗场 / 浅色纸面）；`[data-motion="reduced"]` 把动效时长令牌统一置 1ms；字体三类 `--font-display`（衬线）/`--font-ui`（黑体系统栈）/`--font-num`（等宽），**不引入外链字体，图标全部内联 SVG**。尺寸令牌：`--h-topbar:56px`、`--h-hud:60px`、`--w-panel:360px`、`--w-drawer:420px`、`--w-aside:288px`、`--w-prose:62ch`、`--h-ctl:26/34/42px`；层级 `--z-base:0`、`--z-sticky:10`、`--z-hud:30`、`--z-drawer:40`、`--z-mask:50`、`--z-toast:60`、`--z-tooltip:70`；模糊 `4/7/11/5px`；动效 120/200/320/560/900ms 与四条缓动；深色底色 `#07100d`、浮起 `#0e1a16`、主色生命绿 `#3ed598`、辅色体征青 `#45c7d6`；浅色底 `#f2f6f2`、主色 `#0f8a5b`。
- 单窗口应用壳（`web/src/app/shell.ts`、`web/src/styles/shell.css`、`web/src/styles/screens.css` §产品外壳）：`index.html` 在首帧前内联脚本定 `data-theme` / `data-motion` / `lang` 并写首帧底色；`html, body` 锁 100% 且 `overflow:hidden`；`#app` 先放固定在最底层的 `.stage-layer`（内含全站唯一 `#unity-canvas`），再放 `.app`（`height:100dvh`，`grid-template-rows: auto minmax(0,1fr) auto`，显式 `grid-row:1/2/3` 分别为 `.appbar`（高 64px）/ `.app-view` / `.statusbar`（最小高 32px））；**整窗一屏、文档不滚动，长内容只在面板内部滚动**；视图切换只替换 `.view-root` 内容（顶栏、状态栏、画布不重建），`view-root--opaque` 为不透明页、`view-root--session` 透明让 3D 透出；不变量是「`#unity-canvas` 全站唯一且在最底层；其它层不截获指针事件；会话视图外不透明」。
- 宽高比与断点适配（`shell.css` 顶部、`screens.css` §响应式）：默认按 16:9；`@media (max-aspect-ratio: 17/10)`（16:10）收窄右栏/舞台变矮；`@media (max-aspect-ratio: 29/20)`（4:3 及更方）右栏改为底部紧凑条、主区单列、舞台压矮、隐藏次级读数；`@media (max-height: 700px)` 优先收装饰；产品页宽度断点 `max-width:1220px / 1040px / 860px` 逐级隐藏次要面板、把多列改单列；舞台高度用 `clamp(230px, 40vh, 430px)` 随视口伸缩而非固定像素。参考稿的页面基线是 1440×900，评审壳目标 16:9 并验证 16:10 与 4:3。**同样没有竖屏（portrait）布局规则**；部分参考页面写了 `min-height:780px/820px`，用于整窗一屏时需改为内部滚动或去掉（改造点）。
- 典型页面骨架：
  - 启动/加载（`views/boot.ts`、`screens.css` §启动/加载、`boot-v3.css`）：整屏深色舞台 `.boot`（`grid-template-rows:1fr auto`），背景 `.void`（网格、光斑、弧、准星、暗角）；中心 `.boot__panel` 为「生命刻度仪」SVG 进度环（四节点随装载点亮、中心心电脉冲与扫描线）+ eyebrow/中文大标题/英文副题 + 进度读数 + 2px 进度条 + 状态点；底部 `.boot__foot` 放构建信息/画质/版本等元信息；状态含装载中、100% 等待态（流动高光）、就绪（整页可点 + 提示 + 计数）、失败/缺失/超时（失败卡片：徽标、标题、正文、重试主按钮、诊断浮窗、2D 回退、错误码）。
  - 主菜单（`views/home.ts`、`shell.css` §入口大厅、`app-v3.css`）：`entry` 网格，上方「继续上次」续作卡（宽 `min(400px,100%)`、eyebrow + 呼吸点、衬线标题、主按钮、元信息、底部分段步骤线、右上角弧）+ 模块轮转舞台（居中当前卡带取景框角标/光标高光/刻度环，侧卡 `is-near`/`is-far` 做透明度与模糊，底部刻度，支持拖动/滚轮/方向键）+ 左侧索引浮条 `rail`（`clamp(200px,14vw,232px)`，序号 + 名称，当前项高亮）；主菜单专属底图只在该视图铺底。
  - 实训会话（`views/session.ts`、`screens.css` §实训会话、`polish-v3.css`）：全幅 3D 舞台 + HUD 浮层——顶部左右两条玻璃栏（左：返回 + 分隔线 + 标题/副题；右：暂停、计时、分隔线、内容选择/知识/AI/帮助/设置）；左侧步骤轨面板（距顶 92、距左 16、宽 272，含面板头/收起按钮、步骤列表、进度）；右侧读数面板（距顶 92、距右 16、宽 252，弧线/读数/单位/图例）；左下提示面板（距左 16、距底 16、宽 396，类型/题号/标题/正文/答案/操作）；底部居中字幕（左侧品牌色竖条，宽 `min(520px, 100% - 740px)`）；右下操作坞（胶囊，圆形按钮 36px，主按钮 46px 品牌实心）；HUD 面板用 `.panel-stage`（`--bg-glass` + `blur(--blur-lg)` + `saturate(125%)` + 1px 强线 + `--r-lg` + `--sh-2`，浅色主题下会话玻璃降到 40% 不透明度，深色保持 78%）；四态 `data-state="running|paused|done|failed"` 通过 `.session__state-layer` 遮罩 + 居中状态卡（宽 `min(440px, ...)`）+ 舞台压暗模糊表达；资源切换有 `.session__loading` 遮罩（最短停留 900ms）。
  - 其他页面（`exam` 答题 / `table` 结果 / `reader` 知识阅读 / `doc` 图文 / `records` 记录）：统一在应用壳内容区渲染，卡片/表格/阅读器各有断点降级；作为「列表面板 + 内容区」次级页面参考，阶段 2 不要求逐一还原。
- 浮窗 / 模态 / 底部动作表边界（`docs/ui-mockups/README.md` §5.2）：判定标准是「用户是否需要先处理完这个面板才能继续 3D」；**浮窗 Float**（无遮罩、不阻塞、贴边玻璃面板 + 背景模糊、Esc 关闭、可收起为标题胶囊）用于 AI 助手、帮助、设置、Toast、Tooltip；**遮罩弹窗 Modal**（有遮罩、阻塞、一屏只开一个）用于退出确认、提交确认、错误等；**底部动作表 Sheet** 仅窄屏承载 3–4 个动作。
- 动效与减少动效（Rehab README §5.3、v2_Js `prefers-reduced-motion`）：模态 320ms 进 / 200ms 出；浮窗 320ms 侧滑 / 200ms 出；选项卡 260ms/120ms；整页 560ms/320ms 且只作用于内容根；Toast 320ms 进 / 200ms 出、2.6s 自动消失；退出先进入 closing 状态再摘状态，不用 `display` 直接切；`prefers-reduced-motion` 与 `data-motion="reduced"` 把时长归零但保留状态色与内容。
- 评审产物与验证记录：`docs/ui-mockups/README.md` 有 9 个产品页 + 设计总览/令牌/组件/浮窗/动效/状态矩阵页的文件地图与页面-消息对应表；`_shots-w5/view-*.png` 为 9 页 1600×900 历史截图；`web/README.md` §5 记录 typecheck/build 与无头浏览器逐视图验证。

**两项目对照（事实汇总）**

| 维度 | `v2_Js`（视觉样式参考） | `Rehab`（布局参考） | 对阶段 2 的含义 |
| --- | --- | --- | --- |
| 形态 | Web 技术栈（Vite + TS + three.js），另有 Electron 桌面容器，非 Unity 工程；UI 即 HTML/CSS | Unity 工程 + 独立 `web/` 壳 + 独立 `docs/ui-mockups/` 静态稿 | 两者都可作静态样张参照；Rehab 的「评审稿与产品 web 分离、后续移植」方法可借鉴 |
| 视觉语言 | 浅蓝/深蓝、毛玻璃面板、镜面高光与色散、系统无衬线 + 等宽 | 墨绿暗场/纸面浅色、生命绿 + 体征青、衬线标题 + 黑体正文 + 等宽读数、线稿刻度装饰 | **视觉按 v2_Js 的令牌结构与材质方法**；不把 Rehab 的绿/衬线品牌语汇带进来 |
| 令牌结构 | 4 层样式，`tokens.css` 唯一字面量源；`[data-theme]` 两套；含间距/圆角/动效/层级/布局/玻璃/光学/场景光 | `tokens.css` 唯一真源；`:root` 深色默认 + `[data-theme="light"]`；含语义色/线/阶段令牌/排版/控件尺寸/层级/动效/模糊/舞台令牌；`data-motion` | 合并为一套令牌：视觉组与命名以 v2_Js 结构为主，补入 Rehab 的页面骨架尺寸与舞台令牌、减少动效开关 |
| 布局骨架 | 三屏：全屏舞台（开始/加载）与「场景铺底 + 四面悬浮玻璃面板」内容屏；纯宽度断点 | 单窗口壳（顶栏/视图区/状态栏）+ 启动页 + 主菜单索引/续作卡 + 会话 HUD（四角面板 + 底部坞）+ 浮窗/模态边界 + 宽高比断点 | **布局按 Rehab 的壳层与 HUD 规则**，面板材质与控件皮肤取 v2_Js |
| 响应式 | 1280 / 1080 宽度断点，隐藏详情/收窄侧栏 | 16:9 基准、16:10 / 4:3 宽高比断点、高度断点、1220/1040/860 宽度断点 | 采用宽高比 + 宽度 + 高度三类断点；**竖屏规则两项目都没有，需新设计并标注未决** |
| 主题 | `[data-theme]` + 首帧内联脚本 + `?theme=` 评审参数；localStorage 记忆 | `[data-theme]` + 首帧内联脚本 + 首帧底色；localStorage 记忆；`?theme=` 评审参数 | 采用：首帧内联脚本防闪白、`?theme=` 可评审、`[data-theme]` 两套令牌 |
| 字体 | 系统字体栈，无字体文件 | 系统字体栈（衬线/黑体/等宽），无外链字体 | **两项目都未实现「打包静态字体」**；该要求需在本阶段建立接口并在字体获批后落地（未决） |
| 许可 | 根目录未发现 LICENSE | 根目录未发现 LICENSE | 只提炼方法、令牌与规则，CSS/HTML 全部重写；素材零引入或自有 |

### 2.4 判断与建议（非决定，待 R0 审查）

以下为本方案基于上述事实给出的判断与建议，均不构成已拍板结论：

1. **判断**：`v2_Js` 已是 Web 技术栈（Vite + TS + three.js），另有 Electron 桌面容器，非 Unity 工程；其界面天然是 Web 原生 HTML/CSS，其「令牌唯一源 + 四层样式 + 玻璃材质 + 明暗两套变量 + 首帧防闪白 + 样张页复用应用样式 + 无头出图」可直接作为本阶段视觉与评审方法的基础；但其业务语义（解剖系统色、AI 对话、开场视频等）与上游贴图不属于本项目，应只取方法和令牌结构，文案、图标、占位图均重写。
2. **判断**：`Rehab` 的价值在布局与状态体系：单窗口壳、整窗一屏、舞台最底层 + HUD 浮层、宽高比断点、浮窗/模态边界、启动页多态、会话四态与减少动效；其颜色、字体、业务页面（答题、结果表格、知识阅读等）不作为本项目视觉或业务模板。
3. **判断**：以「Rehab 的壳层/舞台/HUD 结构」承载「v2_Js 的玻璃面板与控件皮肤」时，两边层级、圆角、字号与断点存在重叠但不完全一致（例如 v2_Js 顶栏 56 / Rehab 顶栏 64，v2_Js 侧栏 288 / Rehab HUD 左栏 272，层级两套编号不同），必须在阶段的 `tokens.css` 中统一为一套数值并在此记录取舍，不能两边混用造成两套并行令牌。
4. **建议**：样张放在 `docs/design/mockups/`（与运行时 `web/` 隔离），阶段 4 再把令牌与布局移植到 `web/src/styles/`；移植后以 `web/src/styles/tokens.css` 为唯一真源，样张转为评审存档，避免出现两份并行维护的令牌。
5. **建议**：截图采用「本机无头 Chrome/Edge + 本地 PowerShell 脚本 + 每帧独立仓库外临时 profile + 输出 1920×1080 PNG」；若执行环境没有可用浏览器，则不产出截图、在阶段报告登记「未截图（未验证）」，不阻断 HTML/CSS 样张交付。
6. **建议**：所有可交互切换（状态/主题/变体）只靠 URL 参数与极小评审脚本实现，保持零依赖、离线可开；不把业务数据、`fetch`、桥消息、CLI 逻辑带进样张；`localStorage` 仅允许主题偏好使用，不得存业务数据。
7. **建议**：阶段 2 进入时先建立任务 issue，并把细分页面范围、静态字体选型与许可、竖屏规则、登录业务形态登记为决策/任务 issue（§6），本方案不代替拍板。

## 3 详细方案

### 3.1 执行步骤（阶段 2 实施时的可执行顺序）

| 步骤 | 动作 | 输入 | 输出 | 检查点 |
| --- | --- | --- | --- | --- |
| S0 立项 | 确认阶段 1 已通过退出审查 R1；建立阶段 2 任务 issue（模板、`type/*`、`area/*`、milestone）；把 §6 的未决项登记为 issue 或明确引用已有 issue | #19、[总体方案](00-overall-plan.md)、[审查阶段方案](99-review-stage-plan.md) | 阶段 2 issue 编号；未决项清单与 issue 对应 | 不带着未登记的分歧开工；不自行裁决未决项 |
| S1 只读提炼 | 按 §3.2 的方法读取 `v2_Js` 与 `Rehab` 的样式、骨架与规则文件；记录抽样日期与路径；不修改、不安装依赖、不构建参考工程 | 两个参考项目只读目录 | `docs/design/mockups/README.md` 的「来源与提炼」结果与许可记录 | 能指出每条采用结论对应的参考文件；不引用 v1 评价代替 v2_Js |
| S2 令牌 | 建立 `styles/tokens.css`：合并两项目令牌为唯一一套，写明明暗两组与尺度/层级/动效/布局/玻璃变量；其余 CSS（`base.css`、`layout.css`、`components/*.css`、`screens/*.css`）不写字面量 | S1 结果、§3.3 | `tokens.css` | `base.css`/`layout.css`/组件/页面 CSS 无硬编码色值/尺寸/阴影/时长字面量；明暗差异只在两组 `[data-theme]` |
| S3 基座与骨架 | 写 `base.css`（复位、标签级排版、焦点、滚动条、减少动效）、`layout.css`（应用壳、全屏舞台、HUD 锚点、响应式与竖屏降级），再写 `components/` 通用件 | §3.4、§3.5 | 样式分层文件 | 样式分层与 `@import` 顺序固定：tokens → base → layout → components → screens |
| S4 七状态样张 | 按 §3.5 的映射逐状态写 `screens/*.css` 与 HTML 骨架，覆盖七状态及最低子态；文案用可识别占位 | §3.5 状态表 | `index.html`、`mockups.html`、`screens/*.css` | 七状态全部可见；无业务逻辑、无网络请求、无真实 Demo 内容 |
| S5 来源标注 | 在样张总览页与 README 写「状态 × 来源映射」「令牌来源表」「覆盖矩阵」；每帧标注 原值采用/改造/新建、参考位置、占位说明 | S1、S4 | README 的映射表与样张内标注层 | 逐状态能回答「原值采用了什么样式、改造了什么布局、哪些是新建」 |
| S6 多态与自适应自检 | 手工在浏览器按 §5 的视口矩阵与主题矩阵逐帧检查；记录证据（截图或文字记录） | S4 | 验证记录（进 issue/PR） | 未实际打开浏览器检查的项不得写成通过；问题回改并复测 |
| S7 截图（条件执行） | 若确认需要截图且本机有可用无头 Chrome/Edge：写 `scripts/render-previews.ps1`，按帧 id 输出 `preview/<id>.png`（1920×1080）；否则跳过并记录原因 | S4、§3.7 | `preview/*.png`、脚本（如有） | PNG 尺寸、命名、可复现；浏览器二进制与临时 profile 不入库 |
| S8 文档、门禁与交付 | 更新 `docs/design/AGENTS.md` 索引（补入 `02-ui-mockup.md` 与样张目录位置，如有必要同步路由）；运行 `node .github/scripts/check.mjs`；按 §7 走 PR 与双仓库；阶段报告写验证证据与未验证项 | S1–S7 | 合并后的 PR；PlasticSCM `cs:N` 记录 | 门禁、PR、双仓库均通过；证据可复查；未决项都指向 issue |

> 说明：S0 与 S8 中的索引更新、issue 建立发生在阶段 2 实际实施时；本轮方案编写只交付本文件，不修改其他文件。

### 3.2 只读提炼方法（样式令牌 / 典型页面骨架 / 布局规则）

提炼按「令牌 → 骨架 → 规则 → 许可」四步对两个参考项目分别进行，结果写入样张 README 的「来源与提炼」一节；每条结论必须附「参考项目 / 文件路径（节或行） / 抽样日期」，并标注处理方式：**原值采用 / 改造 / 不采用 / 新建**。本文在状态与令牌来源标注中统一使用「原值采用 / 改造 / 新建」三档（对应 #19 验收用语「抄取 / 改造」）：**「抄取」仅指样式令牌原值采用或结构、布局规则借鉴，不复制参考项目源码与素材**。

1. **样式令牌提炼**
   - 读 `tokens.css`（v2_Js：`src/styles/tokens.css`；Rehab：`web/src/styles/tokens.css`，并与 `docs/ui-mockups/tokens.css` 对照确认同名变量），逐组登记：字体族、字号、行高、字重、间距、圆角、动效（时长/缓动）、层级、布局尺寸、玻璃/模糊、主题色（底色/面/文字三级/线/品牌/语义色）、阴影、场景光/舞台令牌、运行时注入变量（如 `--tint`）。
   - 对每个变量判定语义角色与是否采用；同一角色两边值不同时（如顶栏高度、侧栏宽度、层级编号）在 §3.3 给出统一取值与理由，不保留两套并存。
   - 检查字面量边界：是否只有令牌文件出现颜色/尺寸字面量；明暗是否只靠一组属性切换；是否存在首帧防闪白脚本；是否定义了减少动效/DOM `hidden`/焦点可见样式。
2. **典型页面骨架提炼**
   - 读入口与屏幕/视图装配文件（v2_Js：`index.html`、`src/ui/app.ts`、`src/ui/screens/{start,loading,content}.ts`；Rehab：`web/index.html`、`web/src/main.ts`、`web/src/app/shell.ts`、`web/src/views/{boot,home,session}.ts`）以及对应样式/说明（`docs/ui-spec.md`、`docs/ui-mockups/README.md`、`docs/design/README.md`）。
   - 为每个典型屏幕写一份区域树（区域、定位方式、是否浮层、是否滚动、对应类名），并注明哪些是视觉装饰、哪些是占位（如 v2_Js 的 SVG 人体、Rehab 的诊室替代图）。
   - 仅提取**结构关系与锚点规则**，不照抄类名与业务内容；本项目类名按 §3.6 重新命名。
3. **布局规则提炼**
   - 读 `layout.css` / `shell.css` / `screens.css` / 组件面板样式中的结构规则与媒体查询，登记：视口锁定与滚动策略、画布层级与指针事件、区域尺寸与锚点、宽高比断点与宽度/高度断点、隐藏顺序、浮窗/模态边界、动效与减少动效、文本截断策略。
   - 对每条规则输出「原文事实 → 本方案处理（采用/改造/新增）→ 落点文件」；两项目缺失的规则（竖屏、打包静态字体、登录页骨架）明确列为新建/未决。
4. **许可与素材核查**
   - 在每个参考项目根检查 LICENSE / ThirdPartyNotices（只读列举）；记录「未发现根许可」的事实，明确不复制 CSS/HTML/JS/JSON/图片/视频/模型/字体/图标。
   - 样张素材只允许：CSS 绘制（渐变/网格/伪元素）与已确认许可的开源素材。#90 负责人明确要求后引入 Lucide 1.94.0 矢量图标（ISC，部分 Feather MIT）与 `recreate-grand-view-garden` 的 `start-dark.webp` / `start-light.webp`（MIT）；来源、SHA-256 与许可见样张 README §3.4。除此之外的字体/图标/图片/模型素材仍须先获得负责人对来源与许可的确认（§6）。

### 3.3 令牌体系（本方案约定，阶段 2 产出为唯一源）

在 `docs/design/mockups/styles/tokens.css` 中建立一套令牌；**这是阶段 2 样张的唯一令牌源**，移植到 `web/` 后由 `web/src/styles/tokens.css` 接替（§4）。令牌命名与分组以 v2_Js 的语义结构为骨架，补齐 Rehab 的壳层与舞台所需；以下为方案约定，具体数值以 S1 只读复核为准，并在样张 README 的「令牌来源表」逐项标注来源。

| 令牌组 | 约定令牌/取值（基线） | 来源与处理 |
| --- | --- | --- |
| 字体族 | `--font-sans`（界面正文）、`--font-mono`（读数/编号） | 视觉取 v2_Js 角色与字号体系；负责人 2026-12-23 #84 拍板使用黑体：已以黑体字族 + 系统回退落地，`tokens.css` 顶部保留注释形态的 `@font-face` 占位骨架（`FrameworkHei`、`./fonts/FrameworkHei-Regular.woff2`）；静态字体文件本体待取得有明确许可的字体文件后再启用（当前不加载字体文件，§6） |
| 字号 / 行高 / 字重 | `--fs-11/12/13/14/16/20/28`；`--lh-tight:1.25`、`--lh-base:1.55`、`--lh-loose:1.7`；`--fw-regular:400` 至 `--fw-bold:700` | 原值采用 v2_Js；Rehab 的大号展示字号（22–52、clamp）不引入，保持 v2_Js 单一尺度 |
| 间距 | `--space-1`、`--space-2`、`--space-3`、`--space-4`、`--space-5`、`--space-6`、`--space-8`、`--space-10` 共 8 个（4/8/12/16/20/24/32/40，无 7、9；与 v2_Js `tokens.css` 实际令牌一致） | 原值采用 v2_Js |
| 圆角 | `--radius-xs/sm/md/lg/xl/pill`（6/8/10/14/20/999） | 原值采用 v2_Js（面板用 `xl`，控件用 `md`，胶囊用 `pill`） |
| 动效 | `--dur-fast:120ms`、`--dur-base:220ms`、`--dur-slow:360ms`；`--ease-out`；并补齐 Rehab 的页面/弹窗时长需求（`320/560ms` 可按需新增） | 数值基线取 v2_Js，动效清单参考 Rehab；另设减少动效属性（`data-motion="reduced"` 或 `prefers-reduced-motion`）统一切断 |
| 层级 | `--z-scene:0`、`--z-scene-ui:1`、`--z-panel:2`、`--z-float:3`、`--z-toast:20`、`--z-overlay:30` | 原值采用 v2_Js 单一套；Rehab 的层级编号不并行保留 |
| 布局尺寸 | `--pad:16px`、`--topbar-h:56px`、`--sidebar-w:288px`、`--detail-w:360px`；补 `--statusbar-h:32px`、`--hud-rail-w:272px`、`--hud-readout-w:252px`、`--hud-tips-w:396px`（按 Rehab 会话 HUD 基线） | 前四项取 v2_Js；后五项取 Rehab 壳层/HUD 尺寸并令牌化 |
| 基础色与语义色 | 背景/深背景/面/文字三级/线/品牌/品牌前景/品牌浅底/危险色；明暗各一组 | 结构与语义角色取 v2_Js；样张以 v2_Js 明暗值作为视觉基线，品牌终值由设计评审确认（不写成框架品牌决定） |
| 玻璃与光学 | `--glass`、`--glass-strong`、`--glass-border`、`--glass-sheen`、`--specular`、`--chroma-a`、`--chroma-b`、`--edge-dark`、`--inner-glow`、`--glass-blur:22px`、`--glass-sat:175%`、`--glass-brightness`（明/暗不同值） | 原值采用 v2_Js；提供不支持 `backdrop-filter` 时的回退样式（不透明面） |
| 阴影 | `--shadow-1/2/3`、`--shadow-glow`（可选） | 原值采用 v2_Js 三级抬升；不引入 Rehab 的绿光阴影 |
| 场景与舞台 | `--scene-bg`、`--scene-grid`、`--glow-a`、`--glow-b`、`--tint`（运行时/样张静态值）；舞台底色与占位区域的明暗两套令牌 | 场景光与网格取 v2_Js；舞台占位区两套底色方法参考 Rehab `--stage-*` 随主题翻转 |
| 控件尺度 | 按钮内边距/高度、图标按钮 32px、输入框高度等以 `--space-*` 组合为主，必要时新增 `--h-ctl` 一类令牌 | 参考 Rehab 控件尺寸令牌的最小集；不搬其视觉值 |

规则（本方案约定）：

- `tokens.css` 是唯一允许出现颜色、尺寸、阴影、时长字面量的文件；`base.css`、`layout.css`、`components/*.css`、`screens/*.css` 一律只引用 `var(--*)` 或基于令牌的派生计算（`calc()`/`color-mix()` 等），不得出现字面色值、尺寸、阴影或时长（仅允许 `0`、`100%` 等纯结构值）。
- 明暗差异只写在 `[data-theme='light']` 与 `[data-theme='dark']` 两组变量里（选择器不绑定 `:root`，便于样张页同页并列两帧）；`html` 上由首帧内联脚本按 `?theme=` → `localStorage` → `prefers-color-scheme` 设定 `data-theme`。样张的 `localStorage` 仅允许存放主题偏好（如 `theme` 键），**不得存业务数据**；`?theme=` 评审参数不落盘。
- 运行期强调色类令牌（如 `--tint`）在样张中只允许由静态内联样式给值，用于演示列表/读数选中态；不得借助脚本写业务状态。
- 不保留两套并行令牌名称；v2_Js 与 Rehab 的原始变量名只在样张 README 的来源表中出现，不出现在样张 CSS 中。

### 3.4 布局规则（从 Rehab 提炼并改造，本方案约定）

以下规则是本方案在 #19「布局参考康复项目」方向下给出的可执行细则，实施时按 S1 复核结果校准并在 README 标注来源：

1. **整窗一屏**：`html, body, #app` 锁满视口，`overflow: hidden`；长内容只在面板内部滚动；根容器用 `display: grid` 显式行（顶栏 / 内容区 / 状态栏），避免某一行隐藏时其余行错位。样张的所有状态页都遵守该不变量（全屏舞台页可省去状态栏，但不得让文档出现滚动条）。
2. **舞台最底层、单一画面**：沉浸状态（漫游/任务/展示）设一个全幅舞台层 `.stage-layer`（阶段 2 不引入 canvas 或 three.js；#90 起在 `.stage-layer` 内以按主题对应的指定静态图作实例示意），其上的 HUD 容器默认 `pointer-events: none`，仅交互子元素 `pointer-events: auto`（参考 Rehab `stage-layer`/`#unity-canvas` 不变量与 v2_Js `.stage > *` 规则）；舞台层是后续「替换为 Unity 画布/Three.js 视口」的布局接口，阶段 2 不得把 HUD 画进舞台层内部。
3. **页面骨架分三类**：目录页使用「应用壳」：顶栏（品牌/标题 + 右侧控件） + 内容区（可滚动） + 底部状态栏（版本/连接/状态等占位）；载入、欢迎为整屏舞台（无应用壳）；**登录与欢迎页一致：不带应用壳顶栏/状态栏，仅整屏居中玻璃卡 + 页脚（版本/版权占位）**；漫游、任务、展示为「全屏舞台 + 浮层（HUD）」，保留顶部两栏式玻璃条与四角 HUD。
4. **HUD 锚点与尺寸**：四周留白 `--pad:16px`；顶部左右两条玻璃栏贴顶、高度 `--topbar-h`；左侧面板 `top: calc(var(--pad) * 2 + var(--topbar-h))`、距左 `var(--pad)`、宽 `--hud-rail-w`；右侧面板同上、距右 `var(--pad)`、宽 `--hud-readout-w`；左下提示面板距左/底 `var(--pad)`、宽 `--hud-tips-w`；底部居中提示/字幕与右下操作坞胶囊；所有 HUD 面板用统一 `.panel` 玻璃材质（明暗由令牌切换）。参考 Rehab 会话 HUD 的锚点，不照抄其具体业务文本。
5. **浮窗 / 遮罩弹窗 / 底部动作表三分**（布局规则采用 Rehab 判定标准）：是否需要先处理完该面板才能继续操作舞台来决定；样张如需演示弹层，只用通用的提示/确认/帮助示例，不引入业务页面；遮罩弹窗有遮罩且一屏一个，浮窗无遮罩可关闭。
6. **响应式维度**（合并两项目并统一）：
   - 基准视口 1920×1080（16:9），同时验证 1440×900（16:10）与 1024×768（4:3）。
   - 宽高比断点（参考 Rehab）：`max-aspect-ratio: 17/10` 收窄侧栏/面板并压矮舞台；`max-aspect-ratio: 29/20` 把次要侧栏改为底部紧凑条/单列，隐藏次要读数；`max-height: 700px` 优先收装饰。
   - 宽度断点（合并 v2_Js 1280/1080 与 Rehab 1220/1040/860 的意图，统一为 1280 / 1080 / 860 三档，实施时可按实测微调）：按「详情 → 对话/读数 → 侧栏」的顺序逐级隐藏或收窄，主区与主操作不能被挤出视口。
   - 尺寸弹性：舞台高度、面板宽度与内边距使用 `clamp()`/`min()`/`max()` 与令牌，不写死像素导致小视口溢出；参考稿里的页面 `min-height` 在整窗一屏中改为内部滚动或去掉。
   - **竖屏（portrait）**：两项目均无参考，本方案给出拟定的最低降级规则（2026-12-23 负责人 #85 已确认按该思路作为基线并已落地到样张，见 §6）：`(orientation: portrait)` 或 `max-aspect-ratio: 1/1` 时，应用壳保持单列、侧栏收起为可展开抽屉/底部面板；沉浸页 HUD 顶部栏只保留返回/标题与一个更多按钮，左右面板默认隐藏，底部保留操作坞与一条可展开的信息条；所有主操作仍可达、不出现横向滚动。样张必须至少在 1080×1920（或 720×1280）竖屏下不破版。
7. **明暗与舞台**：`data-theme` 只作用于界面层；舞台占位区可用随主题翻转的舞台底色令牌（参考 Rehab `--stage-*`），但真实 3D 画面接入后不套主题滤镜（沿用 Rehab「画面不调色、不加暗角」的规则，作为阶段 3/4 的约束写入样张说明）。
8. **动效与减少动效**：切屏/面板入场使用令牌时长与 `--ease-out`；样张交互不依赖动画完成才能看到内容；同时响应 `prefers-reduced-motion: reduce` 与 `[data-motion="reduced"]`，把过渡与动画时长归零；不使用 emoji 作为图标或装饰。
9. **可访问性基线**：保留 `:focus-visible` 可见轮廓、`[hidden]{display:none!important}`、按钮复位与 `cursor:pointer`、表单标签关联、可点击目标不小于约 32px（`--btn` 图标按钮 32px）；滚动条使用令牌着色。
10. **文本与内容呈现**：产品界面不展示内部字段/ID（参考 Rehab README §2 的规则）；长文本使用省略号或内部滚动，不在样张中用真实业务内容撑版面。

### 3.5 七状态骨架与来源映射（覆盖下限；细分页面范围未决）

状态 ID 与帧 ID 是本方案约定的评审入口参数（`?state=` / `?shot=`），供 `index.html` 与截图脚本复用。每个状态至少交付「主帧」，标注为「建议最低子态」的帧用于展示状态差异，其数量与是否全部纳入截图见 §6 未决项。下表的「改造 / 新建 / 原值采用」为来源处理标签（对应 #19 的「抄取 / 改造」；「抄取」仅指样式令牌原值采用或结构、布局规则借鉴，不复制参考项目源码与素材）。

| 状态（#19 / 需求原文） | 帧 ID（拟定） | 骨架来源与处理 | 必须覆盖的元素与子态 | 占位与不绑定说明 |
| --- | --- | --- | --- | --- |
| 载入 | `loading-progress`、`loading-failed` | **改造**：视觉舞台与进度条/提示卡取 v2_Js `.screen--loading`（全屏背景舞台 + 提示块 + 底部进度条）；就绪/失败卡片的位置与页脚元信息布局参考 Rehab `.boot` 的多态结构 | 全屏舞台占位（CSS 绘制，不用参考图片/视频）；进度条（确定进度与等待流动高光两种表现）；提示文本占位；页脚版本/状态元信息；失败态卡片（标题、说明、重试主按钮、次按钮） | 不接真实加载器；进度为静态值或纯视觉演示；不显示阶段清单/取消按钮（参考稿如此，是否增加属阶段 3 界面实现需求，未决） |
| 欢迎 | `welcome` | **改造**：舞台 + 居中「进入」主按钮 + 底部闪烁提示 + 右上角小控件骨架取 v2_Js `.screen--start`；去掉开场视频与白色收尾遮罩（无授权视频素材），就绪提示可每处点击语义参考 Rehab `boot.is-ready` | 全屏舞台占位；产品标题占位；主操作按钮；底部提示占位；右上角主题切换 + 版本/水印占位 | 不放真实产品名/品牌；不引入开场视频；无登录业务含义（进入后到登录或目录由后续流程决定，样张只展示单屏） |
| 登录 | `login`、`login-error`（建议子态） | **新建**：两项目均无登录页。与欢迎页一致采用整屏无壳页（不带应用壳顶栏/状态栏）；使用 v2_Js `.panel--dialog` 居中玻璃卡（`min(560px,92vw)`、`--shadow-3`）与 `control.css` 控件皮肤；表单字段/错误提示布局参考 Rehab `components.css` 的 `.field` / `.field__error` 规则 | 全屏无壳居中玻璃卡（不带应用壳顶栏/状态栏）；标题与说明占位；2 个输入占位（账号/口令类标签可由评审替换）；主按钮 + 次按钮（如返回）；错误提示位；页脚版本/版权占位 | **登录业务形态未决**（是否需要登录、账号来源、是否游客模式、是否对接外部系统）；样张只提供中性表单布局，不实现校验与认证 |
| 目录 | `catalog`、`catalog-empty`（建议子态） | **改造**：布局取 Rehab 应用壳（顶栏 / 内容区 / 状态栏）+ 左侧索引/分类（`--sidebar-w`）+ 主区条目列表或卡片网格 + 右侧详情（`--detail-w`）；索引树选中态、顶栏与详情面板的玻璃视觉取 v2_Js `.panel--topbar`、`tree`、`detail` 令牌 | 顶栏（标题占位、右侧控件）；左侧分类/目录列表（含选中态）；主区卡片/行列表（选中态、空态占位）；右侧详情面板（标题、标签、字段占位、主按钮）；底部状态栏（版本/状态占位） | 不放真实课程/项目名与数量；不读真实数据；卡片网格列数按断点降级；「目录」是否分级/是否用 3D 舞台属阶段 3 立项 |
| 漫游 | `roam` | **改造**：沉浸骨架取 Rehab `.session`（全幅舞台 + 顶部左右玻璃栏 + 左侧导航面板 + 右侧信息面板 + 底部操作坞 + 底部提示）；舞台内工具胶囊（旋转/复位/聚焦/全屏）与徽标/底部提示取 v2_Js `stage` 组件样式 | 全幅舞台占位；顶部左栏（返回 + 标题占位）与右栏（若干图标按钮占位）；左侧位置/展品列表面板（选中态）；右侧信息/详情面板（字段占位）；底部居中提示；右下操作坞（含主按钮）；可展开/收起的浮窗演示（可选） | 不实现相机运动、碰撞、大场景包加载（阶段 3）；地点/展品文案全部占位；工具按钮点击仅演示选中态或轻提示 |
| 任务 | `task`、`task-paused`、`task-done`（建议子态） | **改造**：直接取 Rehab 实训会话 HUD 布局（左侧步骤轨 + 左下提示面板 + 右侧读数/状态面板 + 底部字幕条 + 右下操作坞）；状态遮罩与居中状态卡参考 Rehab `data-state` 与 `.session__state-card`；玻璃/按钮/进度视觉取 v2_Js 令牌 | 顶部两栏；步骤轨面板（步骤 1/2/3、当前步高亮、进度条、完成/进行/待办态）；提示面板（类型标签、标题、正文、提示/操作占位）；读数/状态面板（大数字占位 + 单位/范围/图例）；底部字幕/提示条；右下操作坞；`task-paused` 遮罩 + 状态卡（继续/退出）；`task-done` 状态卡（完成文案 + 主/次按钮） | 不绑定步骤判定、条件与跳转语义（阶段 5）；步骤名与提示全为占位；不显示真实分数/计时数据；四态是否全部出样张由细分范围确认 |
| 展示 | `display` | **改造**：沉浸骨架取 Rehab 舞台 + 单侧信息面板；舞台内工具胶囊（旋转/复位/聚焦/全屏）、徽标、底部提示与详情字段取 v2_Js `.stage` / `detail` 的组件皮肤；画中画与全屏切换的交互留待阶段 3 | 视口/舞台占位（画中画或全屏二选一作为主帧，另一形态标注为待定）；顶栏（标题 + 返回/关闭占位）；工具胶囊；右侧或底部信息面板（模型元信息字段占位、操作按钮）；可选加载/空态占位 | **展示模块布局（画中画/全屏/面板位置）与 GLB/贴图展示行为属阶段 3**；样张只提供占位视口与控件位置，不加载 three.js/GLB；不放解剖或电路模型 |
**#90 视觉修订（2026-12-23 Owner 反馈）**：在 §3.5 骨架上增补 ——（1）全样张补充 Lucide 1.94.0 开源矢量图标（ISC，部分 Feather MIT）与 CSS / 图标装饰，精简占位文案；不使用 emoji、不手绘图标路径。（2）`catalog` / `catalog-empty` 重写：参考 Rehab 主菜单 v0.9 的伪三维卡片轮转（左侧索引轨、12 卡透视轮转、底部刻度、键盘 / 滚轮 / 拖拽切换），HTML/CSS/JS 与文案全部重写；`catalog` 即主菜单页。（3）`roam` / `task` / `task-paused` / `task-done` 作为 Unity WebGL 实例示意、`display` 作为 Three.js 实例示意：暗色显示 `start-dark.webp`、亮色显示 `start-light.webp`，来源、SHA-256 与许可见样张 README §3.4。七状态覆盖、冻结的业务边界与不绑定真实逻辑不变；详见 #90。

**#92 Float 折叠与过渡（2026-12-23 Owner 反馈）**：负责人补充 `panel--detail hud__detail`、`panel--hud-bar hud__bar--right`、`tools`、`panel--hud-bar hud__bar--left` 都是 float，均需可折叠；样张因此把沉浸 HUD 浮层本身纳入。初始化后 `roam` / `task` 主帧各有 6 个 `.hud-fold`（顶部左右栏、tools、rail、readout、tips），`display` 4 个（顶部左右栏、tools、detail），`task-paused` / `task-done` 各 5 个（无 tools），共 26 个。`initHudFolds()` 将原可折叠内容包入 `.hud-fold__body > .hud-fold__content` 并生成 `.hud-fold__toggle`；顶部栏 / tools 折为仅留折叠按钮的玻璃胶囊（顶栏左端保留返回），侧边 / 读数 / 提示 / 详情面板折为 212px 标题条（`--hud-fold-w`），隐藏 hint / tag 与正文；`data-hud-fold`、`aria-expanded` / `aria-controls` / `aria-label` 同步，折叠后正文设 `inert`。过渡沿用 `--dur-dialog` 320ms / `--ease-out`：顶部栏 / tools 用 `grid-template-columns:1fr→0fr` + opacity + gap，侧边面板用 `grid-template-rows:minmax(0,1fr)→0fr` + opacity + width / padding / gap / 圆角，chevron 随状态旋转；每个浮层可独立折叠、再展开。`prefers-reduced-motion` / `[data-motion='reduced']` 时长归零并停用过渡但保留状态；`≤1080` 隐藏顶部副标题与计时读数、tools 按钮改仅图标，避免新增折叠按钮后重叠；竖屏 #85 降级不变。帮助浮窗 `.float-window` 保留独立折叠：默认隐藏，打开为 320px 展开态，折叠为 280px 紧凑胶囊（`--float-w-compact`、`--radius-pill`），`is-entering` / `is-leaving` 开合用 opacity + `translateY` + `scale`，关闭过渡结束后隐藏节点；折叠按钮 / `aria` / 焦点规则与 `Esc` 归还同前。`?float=expanded|collapsed` 只用于评审截图：同时设置三类主帧的全部 HUD 浮层与帮助浮窗的对应状态。细节与 12 张补充截图见样张 README §3.5 / §6。

**样张页面组织（本方案约定）**

- `docs/design/mockups/index.html`：样张总览与导航。展示提炼说明摘要、七状态入口、令牌速览、状态 × 来源映射、覆盖矩阵、已知限制与「占位样张，不绑定业务」声明；可并列显示明暗两帧（利用 `[data-theme]` 可作用在子树）。不引入构建工具，双击即可打开。
- `docs/design/mockups/mockups.html`：合用样张展示页，按 `?state=<状态>&theme=<light|dark>&variant=<可选>&shot=<帧ID>` 打开单帧；支持 `?only=<状态>` 只看某一状态；单帧模式只渲染产品样张本体（不渲染说明外壳），用于评审与截图。
- 每帧右上/下方的评审标注只存在于样张页（使用 `.spec-` 前缀的标注类，不进入产品 CSS），内容包含：帧 ID、状态、主题、来源处理（原值采用/改造/新建 + 参考位置）、占位声明；参考 v2_Js「解剖标注幕不参与实现」的做法。
- 不新建任何过程台账文件；评审进度与问题记录进 issue/PR 评论（与根手册 §3 第 11 条一致）。

### 3.6 组件、命名与代码约定

- **样式分层**（文件顺序即优先级）：`tokens.css` → `base.css` → `layout.css` → `components/*.css` → `screens/*.css` → `fallback.css`（不支持 `backdrop-filter` 时的不透明面回退），由 `styles/index.css` 按序 `@import`；只有 `tokens.css` 允许出现字面量，其余产品样式只引用令牌或基于令牌的派生计算（§3.3）。该分层方法取 v2_Js，目录名按本项目 ASCII 小写命名。评审外层 `spec.css` / `overview.css` 不进入 `index.css`，分别只由 `mockups.html` / `index.html` 引用。
- **命名**：BEM `block` / `block__element` / `block--modifier`，最多两级；类名用通用框架语义（如 `.app`、`.shell`、`.stage-layer`、`.panel`、`.panel--topbar`、`.panel--rail`、`.panel--detail`、`.panel--tips`、`.tree`、`.list-row`、`.field`、`.btn`、`.btn--primary`、`.btn--ghost`、`.seg`、`.tag`、`.toast`、`.dialog`、`.statusbar`、`.state-card`、`.mock-*` 仅样张外壳、`.spec-*` 仅评审标注），不使用解剖/康复业务词；新增或改名类名须在样张 README 的类清单同批登记。
- **组件清单（最低集）**：面板（玻璃基座与变体）、顶栏/品牌区、按钮（主/次/幽灵/图标/开关态/块级）、分段选择、标签/徽标、表单字段与输入（含错误态）、进度条、列表/树、详情字段、舞台工具胶囊、操作坞、状态卡/对话框、Toast、状态栏；每个组件一文件，按需增补，不预先铺开未用组件。
- **脚本边界**：只允许 `mockups.js` 一类极小评审脚本，做 URL 参数解析、主题/状态/变体切换、弹窗演示与焦点管理；不得包含 `fetch`、`XMLHttpRequest`、`WebSocket`、桥接、CLI、计时逻辑或业务判定；`localStorage` 仅允许存放主题偏好（如 `theme` 键），不得存业务数据；如某交互不能纯静态表达，用 CSS 状态或直接省略。
- **文案**：实现采用内联静态占位文案直接写在 `mockups.html` 各帧 DOM 中，统一带「占位」字样便于离线评审直读，并由帧级 `data-placeholder` 标注；不引入中英双语切换（需求未要求，且参考项目的 i18n 规则属于各自工程，不做移植）。
- **图标与图片素材**：图标统一取自开源矢量图标库 Lucide 1.94.0（ISC，部分 Feather MIT），以内联 `<symbol>` + `<use>` 引用，不使用 emoji，不手绘图标路径；实例舞台图仅用 #90 指定的 `recreate-grand-view-garden` `start-dark` / `start-light`（MIT，见样张 README §3.4）。其他参考项目 PNG/WebP/JPG/MP4/GLB/字体仍禁止引用；装饰用 CSS 渐变/网格/伪元素。
- **数据与状态结构（样张级）**：不引入业务数据文件；状态由 `Frame = { id, state, theme?, variant?, title, source: { style: '原值采用'|'改造'|'新建', layout: ..., ref: string }, placeholder: true }` 这类静态元数据描述，仅用于样张导航与说明展示；不写入 `docs/design/` 以外的目录，不构造成 `StreamingAssets` 或 `schemaVersion` 数据。

### 3.7 截图与评审说明（条件执行）

- **依据**：#19 允许「按现有调研决定是否截图」。调研事实：v2_Js 有 17 张 1920×1080 预览与无头渲染脚本；Rehab 有 9 页 1600×900 历史截图。两者都把截图作为评审辅助。因此**建议**在阶段 2 产出截图，但不是硬门槛；是否产出及最终帧清单属未决（§6）。
- **建议范围**：七状态各 1 张主帧 × 明暗两套（共至少 14 张）为基准；建议子态（`loading-failed`、`login-error`、`catalog-empty`、`task-paused`、`task-done`）按评审需要追加；实产 12 帧 × 2 主题 = 24 张 1920×1080 PNG，文件名 `<帧ID>-<theme>.png`（含帧 ID 与主题），写入 `preview/`；另产出 `preview/viewports/<帧ID>-dark-1024x768.png` 与 `<帧ID>-dark-720x1280.png` 共 14 张视口抽查截图（7 主帧 × 2 视口）；#92 另产出 `preview/float/<帧ID>-float-<expanded|collapsed>-<theme>.png` 12 张（`roam` / `task` / `display` × 2 状态 × 2 主题）。
- **建议方法**：复用 v2_Js 的无头思路但脚本重写：本机 PowerShell 脚本定位 Chrome/Edge（支持环境变量覆盖），逐帧独立临时用户目录（放在仓库外，运行后清理），打开 `mockups.html?shot=<id>&theme=<dark|light>` 截图；不引入 npm 依赖、不下载浏览器；脚本固定传 `--force-prefers-reduced-motion` 与 `--virtual-time-budget=3000`，轮询截图落盘；强制减少动效以避开动画中间态（静帧覆盖减少动效分支，正常动效不体现在静帧中）；若环境没有可用浏览器，跳过截图并在阶段报告写明「未截图（未验证）」，不得把截图写成已通过。
- **评审入口**：`index.html` 用于总览与对照明暗；`mockups.html?state=...&theme=...` 用于逐帧评审；参数口径需在样张 README 记录（参考 Rehab 的 `theme/motion/lang/tab/state/open` 与 v2_Js 的 `?screen=`/`?theme=`/`?shot=` 做法，只保留本项目需要的 `state/theme/shot/only`，以及 #92 评审截图用的 `float`）。

### 3.8 目录与文件约定（阶段 2 实施时）

```text
docs/design/
  02-ui-mockup.md            # 本方案
  mockups/                   # 阶段 2 静态样张根（不参与构建、不进入产品包）
    README.md                # 打开方式、来源与提炼、状态×来源映射、覆盖矩阵、类清单、已知限制
    index.html               # 样张总览与导航（离线可开）
    mockups.html             # 单帧/分节样张页（?state=&theme=&shot=&only=&float=）
    styles/
      tokens.css             # 唯一令牌源（明暗两组、尺度、层级、动效、布局、玻璃、断点）
      base.css               # 复位与标签级排版、焦点、滚动条、减少动效
      layout.css             # 应用壳、全屏舞台、HUD 锚点、响应式与竖屏降级
      index.css              # 产品层按序 @import（末尾含 fallback.css）
      fallback.css           # 不支持 backdrop-filter 时全部玻璃/半透明表面回退为不透明面
      spec.css               # 评审外壳样式（.spec-*），仅 mockups.html 引用，不进入产品层
      overview.css           # 总览页样式（.overview__*），仅 index.html 引用，不进入产品层
      components/            # 一组件一文件（panel/topbar/control/tree/detail/stage/dock/state/dialog/toast/statusbar/deco/instance）
      screens/               # 一状态一文件（loading/welcome/login/catalog/roam/task/display）
    mockups.js               # 可选：极小评审脚本（参数解析、状态/主题/浮窗折叠/主菜单卡组演示）
    assets/icons/            # #90：Lucide 1.94.0 symbol id 映射清单（lucide-icons.json）
    assets/images/           # #90：start-dark.webp / start-light.webp（MIT，主题实例示意）
    assets/licenses/         # #90：Lucide-ISC.txt / Grand-View-Garden-MIT.txt
    scripts/render-previews.ps1  # 可选：无头截图脚本（支持 -OutDir/-SizeTag/-FloatState 输出视口抽查与 Float 状态图）
    preview/                 # 1920×1080 PNG：<帧ID>-<theme>.png（12 帧 × 明暗两套 = 24 张）
    preview/viewports/       # 视口抽查 PNG：<帧ID>-dark-1024x768.png 与 <帧ID>-dark-720x1280.png（7 主帧 × 2 = 14 张）
    preview/float/           # #92 Float 状态 PNG：<帧ID>-float-<expanded|collapsed>-<theme>.png（3 场景 × 2 状态 × 2 主题 = 12 张）
```

- 本地复核脚本 `.github/scripts/verify-mockups.mjs` 放在样张目录之外（避免样张目录内出现浏览器自动化/网络 API），仅用于本地验证，不进入产品构建或 CI。

- 不创建 `package.json`、`node_modules`、`vite.config.*`、`dist/` 或任何 `build`/`Build` 命名目录（根手册 §3 第 9 条）；不提交浏览器二进制或临时 profile。
- 所有文本文件（`.md/.html/.css/.js/.ps1`）保持 UTF-8 无 BOM、LF；中文叙述；内部链接用相对路径；不使用 emoji；样张 README 由 dsh 产出时末尾保留官方徽章。
- 阶段 2 实施时已在 `docs/design/AGENTS.md` 索引表补入 `02-ui-mockup.md` 状态与 `mockups/`（见该文件同批 diff）。样张目录作为 `docs/design/` 的子目录，沿用 `docs/AGENTS.md` 与 `docs/design/AGENTS.md` 的规则，不新增独立手册。

## 4 依赖与接口契约

### 4.1 与前后阶段的输入输出

| 阶段 | 方向 | 内容 | 契约/约束 |
| --- | --- | --- | --- |
| 阶段 1 底座 | 前置（顺序依赖） | 阶段 1 退出审查 R1 通过是进入阶段 2 的前置（#19、[总体方案](00-overall-plan.md) §4） | 阶段 2 的静态样张不调用八项底座服务、不引用其代码；不得在样张中预设服务接口、消息或全局管理器 |
| 阶段 2 UI Mockup | 产出 | `docs/design/mockups/` 静态样张、`README.md`（来源映射/覆盖矩阵/类清单）、可选截图；本方案文档 | 样张是**阶段 2 期间的视觉令牌与布局骨架唯一参照源**；不绑定业务；不进入产品构建、不建立第二份数据源 |
| 阶段 3 非电业务 | 下游 | 界面、展示、漫游、机械装配的界面实现直接参照样张的令牌、组件皮肤、HUD/壳层骨架与浮窗边界 | 阶段 3 可扩展业务页面，但不得绕过令牌另起一套颜色/字号；展示（画中画/GLB/贴图）、漫游（相机/碰撞/大场景）的业务行为由阶段 3 立项，样张只给占位；任务 HUD 在阶段 3 若涉及步骤驱动内容须显式排除或延后到阶段 5（总体方案 §4 依赖要点） |
| 阶段 4 Web 基线 | 下游 | 阶段 4 仅承接令牌/主题机制与基础壳层样式；载入/欢迎/登录/目录/漫游/任务/展示业务页面归阶段 3；`desktop/` Electron 壳只承载同一前端 | 阶段 4 把 `docs/design/mockups/styles/` 的令牌与布局**移植**为 `web/src/styles/`（建议同名/同构，便于对照）；样张不进入 `web/` 构建；不新建第二套前端（#18/#19）；阶段 4 不实现业务页面；CLI 状态显示与开关以阶段 4 与 #7/#12/#19 为准，样张不定义 |
| 阶段 5 步骤 Demo | 下游（间接） | 任务的步骤轨、提示、状态卡只是视觉占位；步骤语义、8 条件与跳转由阶段 5 定义 | 样张不出现 `StepManager`、条件枚举、消息名或步骤数据 schema |
| 阶段 6 电业务 | 下游（间接） | 电业务界面沿用同一令牌与组件；不新增主题体系 | 样张不画接线/端子/解算界面（未立项，不编造） |
| 阶段 8 Lit 套件 | 无直接依赖 | 材质与 Shader 属 Unity 侧，不影响 Web 样张 | 样张不涉及 URP/Lit/贴图通道 |
| 原始需求 / 调研 | 输入 | [requirement.md](../raw/requirement.md) 界面模块、[01-initial-research.md](../research/01-initial-research.md)、[02-reference-reuse.md](../research/02-reference-reuse.md) | 原始需求只读；调研不修改、不追加 v2_Js 结论；本阶段只读提炼记录写入样张 README |

### 4.2 单一真源约定

| 关注点 | 阶段 2 期间的唯一来源 | 后续转移/维护 |
| --- | --- | --- |
| 视觉令牌（颜色/尺度/层级/动效） | `docs/design/mockups/styles/tokens.css` | 阶段 4 移植为 `web/src/styles/tokens.css` 后，以 `web/` 文件为唯一真源；样张转为评审存档，若再改令牌须同批更新样张或明确标注样张已冻结，避免双源漂移 |
| 布局骨架与响应式规则 | `docs/design/02-ui-mockup.md` §3.4 + `docs/design/mockups/styles/layout.css` | 阶段 4 的 `web/src/styles/` 接替基础壳层与布局规则实现；业务页面由阶段 3 按本规则扩展；规则变更回写本方案或对应设计文档 |
| 来源与提炼记录（v2_Js/Rehab 原值采用/改造/新建对照） | `docs/design/mockups/README.md`「来源与提炼」「状态 × 来源映射」 | 只在样张目录维护；如需长期引用，由后续任务同批更新此 README，不改写 `docs/research/01`、`02` |
| 状态覆盖与帧登记 | `docs/design/mockups/README.md` 的覆盖矩阵（`index.html` 从同一静态清单渲染或保持同步） | 阶段 3/4 若增删状态，另立任务并同批更新 |
| 决策与未决事项 | GitHub Issues（`type/decision` 等） | 本文件只写已定方案与未决指向，不代替决策；[docs/design/AGENTS.md](AGENTS.md) 记录文档索引与状态 |
| 阶段方案本身 | `docs/design/02-ui-mockup.md` | R0 审查后修订；与总体方案冲突时回写并说明 |

### 4.3 明确不交叉的契约边界

- 阶段 2 不产生、不修改任何跨端消息名、`BridgeEmit.jslib` 导出名、CLI 协议字段、`WebConfig` 键名或 `schemaVersion` 值（这些归 #6/#7/#12/#13/#19 与对应阶段）。
- 阶段 2 不修改 `Assets/`（不触碰 Unity 资产、`.meta`、asmdef、`Packages/`）；不引入第三方包或前端依赖（#5 的包选型归实现侧，本阶段无需任何包）。
- 阶段 2 的样张页面结构不承诺最终路由 URL；业务页面归阶段 3，实际路由与宿主由阶段 4 按 Web 基线决定；样张只提供视觉与布局骨架参考。

## 5 验收标准与验证方法

> 当前状态说明（2026-12-23）：阶段 2 样张、截图与验收检查已执行；§5.3 逐项填写复现动作、实际结果与证据位置。`verify-mockups.mjs` 输出、截图清单与 PR/PlasticSCM 记录以阶段 2 PR 与 issue 评论为准；未完成项（静态字体文件本体）保持「部分完成 / 未打包」标注，不写成通过。

### 5.1 验收判据（对应 #19「交付物与验收标准」阶段 2）

| 编号 | 验收项 | 复现动作 | 通过判据 | 证据 |
| --- | --- | --- | --- | --- |
| A1 | 交付物齐全 | 列出 `docs/design/mockups/` 与 `docs/design/02-ui-mockup.md`；通读 README | 存在样张入口 HTML、样式分层文件、README（含来源映射与覆盖矩阵）；无缺失引用；无多余过程台账文件 | PR 文件清单、README |
| A2 | 离线可审阅 | 断网或用 `file://` 直接打开 `docs/design/mockups/index.html` 与 `mockups.html`；检查 DevTools Network 无外部请求 | 无需构建/安装即可渲染；无 CDN、无外链字体、无网络请求、无控制台报错（评审脚本自身逻辑除外） | 操作记录；DevTools/控制台截图或文字记录 |
| A3 | 七状态覆盖（覆盖下限） | 在总览页逐一点开 `loading` / `welcome` / `login` / `catalog` / `roam` / `task` / `display`；对照 §3.5 表 | 七个状态全部有可评审帧；每状态至少覆盖 §3.5「必须覆盖的元素与子态」中的主帧要素；建议子态若未产出须在 README 标注未产出 | 覆盖矩阵勾选；逐帧截图或记录 |
| A4 | 明暗两色 | 对每个状态分别以 `?theme=light`、`?theme=dark` 打开并切换 | 两套主题下文字/背景/面板/控件对比可读，无硬编码漏改（检查 `base.css`、`layout.css`、`components/*`、`screens/*` 无字面色值）；切主题不重建页面、不闪白；实例舞台按主题显示对应 `start-dark/light` 图 | 明暗对照截图/记录；CSS 搜索记录 |
| A5 | 横竖屏与分辨率自适应 | 按视口矩阵逐状态检查：1920×1080、1440×900、1280×800、1024×768、1080×1920（竖屏）；必要时加 860 宽检查 | 每个视口下：文档无横向/纵向滚动条、主操作按钮可见可点、面板不互相遮挡至不可用、次要面板按规则隐藏或收窄、文字不溢出容器；竖屏下至少满足 §3.4 第 6 条的降级规则（竖屏细则本身属未决，通过与否以评审确认的规则为准） | 各视口检查记录（建议附代表性截图） |
| A6 | 来源标注 | 对照 §3.5 与 `mockups/README.md` 的「状态 × 来源映射」「令牌来源表」逐项抽查；核对样张页标注层 | 每个状态的风格（v2_Js）与布局（Rehab）来源都能指出「原值采用 / 改造 / 新建」（对应 #19 的抄取 / 改造；抄取仅指原值采用或结构、布局规则借鉴，不复制参考项目源码与素材）及参考文件路径；令牌表逐项标注原值采用/改造/不采用/新建；无「来源不明」的视觉元素 | README、样张页标注、抽查记录 |
| A7 | 可参照性 | 由非作者按 README 的类清单与令牌说明，尝试把一个状态的结构/样式对应到阶段 3 业务界面或阶段 4 基础壳层实现说明中（纸面走查） | 能明确说出：复用哪些令牌、哪些组件类、哪些布局规则、哪些属于样张标注层不参与实现、占位如何替换为真实内容/3D 视口 | README 类清单；走查记录或审查意见 |
| A8 | 不绑定真实业务逻辑 | 代码检索样张目录；人工检查交互 | 无 `fetch`/`XMLHttpRequest`/`WebSocket`/Unity 桥/CLI 调用；无业务判定、计时计分、步骤推进逻辑；无真实数据文件；`localStorage` 仅含主题偏好、不含业务数据；控制台无网络请求；无真实 Demo/课程/项目内容 | 检索命令输出；人工检查记录 |
| A9 | 无未知许可素材 | 检查样张目录内所有非文本文件与内联资源；对照参考项目许可事实 | 无复制自参考项目（v2_Js / Rehab）的 CSS/JS/JSON/图片/视频/模型/字体；#90 引入的开源图标与实例图须有明确许可、负责人确认与来源记录（Lucide 1.94.0 ISC；`start-dark/light` MIT，见 README §3.4）；不使用 emoji、不手绘图标路径 | 文件清单与来源说明；许可记录；校验脚本静态审计 |
| A10 | 核心 Web UI 要求（全局权威 CSS、主题、字体接口） | 检查样式分层与令牌引用；检查 `@font-face`/字体说明 | 所有样式集中在样张 `styles/`，业务无关；只有 `tokens.css` 含字面量，`base.css`、`layout.css`、`components/*.css`、`screens/*.css` 均为令牌引用或基于令牌的派生计算；明暗两色可切换；字体接口已定义且无外链。**静态字体若在评审时仍未获批，必须标为「未决/未完成」，不得把系统字体栈写成已完成「打包静态字体」** | 样式检查记录；§6 未决项指向 |
| A11 | 截图（可选，条件项） | 若产出：核对 `preview/*.png` 的命名/尺寸/内容与脚本复现；若未产出：检查报告是否明确说明 | 产出时：PNG 为 1920×1080、与帧 ID 对应、可由脚本重跑、仓库内无临时 profile/浏览器二进制；未产出时：阶段报告写明「未截图（未验证）」及原因，不写成通过 | 文件列表、脚本与重跑记录，或报告说明 |
| A12 | 门禁与文档同步 | 运行 `node .github/scripts/check.mjs`；检查 `docs/design/AGENTS.md` 索引与链接 | 门禁通过；所有文本文件 UTF-8 无 BOM、LF、无 emoji；内部相对链接有效；`docs/design/AGENTS.md` 已补入本方案与样张入口；样张 README 末尾保留 dsh 官方徽章 | 命令输出、PR diff |

### 5.2 验证矩阵（可复现动作清单）

**主题矩阵**：7 个主帧 × {`light`, `dark`}；每个状态至少人工检查两套主题。

**视口矩阵**（浏览器窗口，建议桌面 Chrome/Edge 及目标分辨率）：

| 视口 | 说明 | 期望 |
| --- | --- | --- |
| 1920×1080 | 16:9 基准（与参考稿预览一致） | 完整布局，无遮挡 |
| 1440×900 | 16:10 桌面基线（参考 Rehab 产品基线） | 侧栏/面板略收窄，主区不溢出 |
| 1280×800 | 窄桌面 | 触发窄屏断点，次要面板隐藏/收窄，主操作可用 |
| 1024×768 | 4:3 | 多列降级、侧栏转底部/隐藏，无横向滚动 |
| 1080×1920（或 720×1280） | 竖屏 | 按 §3.4 第 6 条竖屏降级规则展示；作为拟定规则评审样本 |

**结构/主题检查命令（建议在阶段 2 实施时执行并把输出贴进 PR）**：

```bash
node .github/scripts/check.mjs
# 浏览器可复跑验证（Node.js 22+；本机 Chrome/Edge；98 项视口/DOM + 105 项静态审计/交互/URL/离线/float 过渡 = 203 项，截图写 .plan/vp）
node .github/scripts/verify-mockups.mjs
# 样张无外链与无网络/业务调用（排除 README 徽章链接）：
# 检查 docs/design/mockups 下 html/css/js 是否出现 http(s)、fetch、XMLHttpRequest、WebSocket、@import url
# 检查 docs/design/mockups/styles 下 base.css、layout.css、components/*、screens/*、fallback.css 等是否出现颜色/尺寸/阴影/时长字面量（只允许 tokens.css）
```

（具体检索命令在阶段 2 实施时按实际文件写成可复跑命令；上述为验收动作定义。）

### 5.3 测试清单（阶段 2 退出前逐项填写）

| 编号 | 测试项 | 复现动作 | 预期结果 | 结果 |
| --- | --- | --- | --- | --- |
| T-01 | 离线打开总览页 | 断网双击 `index.html` | 页面正常渲染，七状态入口可见，无外部请求与控制台错误 | 通过（`verify-mockups.mjs`：`file://` 无头 Chrome 打开 `index.html`，7 张状态卡、0 项外部请求、无异常/错误日志；缩略图见 `preview/`） |
| T-02 | 七状态直达 | 依次访问 `mockups.html?state=<七状态>&theme=dark` | 每状态渲染正确帧，不出现上一状态残留 | 通过（`verify-mockups.mjs` 逐项验证 7 个 `?state=` 选择、`?shot=` 12 帧、`&variant=paused` 与 `?only=roam`；未知/缺省回退 `loading-progress`） |
| T-03 | 明暗切换 | 访问 `?theme=light` / `?theme=dark` 或点击主题切换 | 两套令牌生效，无闪白、无未覆盖的硬编码颜色 | 通过（`verify-mockups.mjs` 验证 `?theme=light/dark` 选择、产品与总览主题切换、`theme` 键持久化；12 帧 × 2 主题 1920×1080 截图；非令牌样式无字面颜色/尺寸/时长） |
| T-04 | 视口矩阵 | 按 §5.2 的五个视口逐状态检查 | 满足 A5 判据 | 通过（`node .github/scripts/verify-mockups.mjs`：98 项视口/DOM 检查 0 失败——0 文档溢出、0 元素越界、0 点击目标 <30px、0 文本裁切；每帧同时校验 ≥4 个 Lucide 图标、≥1 个装饰、实例图与主题匹配；另以 800×600、1024×768、720×1280 专项验证窄屏；并在全部视口验证 HUD 浮层两两不重叠（≤1080 启用副标题 / 计时收起与 tools 图标化）；抽查截图见 `preview/viewports/`） |
| T-05 | 竖屏降级 | 1080×1920 打开各状态 | 侧栏/次要面板按拟定规则收起，主操作可达，无横向滚动 | 通过（`verify-mockups.mjs` 覆盖 1080×1920 与 720×1280 竖屏 12 帧；抽屉展开/收起（关闭时 `visibility:hidden` 不可聚焦）、信息条/详情条展开与 Esc 收起、焦点归还均通过；规则已由 #85 确认） |
| T-06 | 状态变体（若产出） | 打开 `loading-failed`、`login-error`、`task-paused` 等建议子态 | 状态卡/错误态样式与令牌一致；未产出项在 README 明示 | 通过（5 个建议子态全部产出并纳入 24 张截图；`verify-mockups.mjs` 验证暂停态遮罩/状态卡焦点与 `inert`、状态卡操作轻提示位于遮罩之上；错误/空态在视口矩阵中检查） |
| T-07 | 交互仅评审用 | 点击工具胶囊、操作坞、主题切换、打开 / 折叠 / 展开 / 关闭演示浮窗；主菜单索引 / 箭头 / 按钮 / 侧卡 / 滚轮切换 | 只有视觉反馈/轻提示与卡组状态变化，无数据请求与业务状态变更 | 通过（`verify-mockups.mjs` 静态审计与交互/URL/离线/float 过渡共 105 项 + 98 项视口/DOM = 203 项全部通过：Lucide 符号解析、82 symbol 来自 manifest、无手绘路径、无 emoji、实例图 SHA-256；主菜单 12 卡透视、索引点击、← →、下一张 / 上一张、侧卡聚焦、滚轮切换与轻提示；其余轻提示、浮窗/抽屉/信息条、主题持久化、Esc 返回焦点、状态卡 `inert` 均通过；26 个 HUD 浮层独立折叠 / 再展开与 3 个帮助浮窗 320 / 280px 折叠 / 再展开过渡、`?float=` 全量复现均通过；98 组视口/DOM 的 HUD 浮层两两无重叠；0 外部请求、0 异常、0 error 日志） |
| T-08 | 来源标注可核对 | 随机抽查 3 个状态的来源标注 | 每个都能在 README 映射表与参考项目文件中复核；原值采用/改造/新建标注准确（抄取仅指原值采用或结构、布局规则借鉴，不复制源码） | 通过（README 状态×来源映射、令牌来源表与帧 `data-source-*` 标注一致；已核对 loading / task / display 等参考路径与处理标签） |
| T-09 | 无未知许可素材 | 列文件并检查素材来源 | 无参考项目代码/素材副本；CSS / Lucide 图标 / 指定实例图有许可记录 | 通过（Lucide 1.94.0 ISC + Feather MIT 许可全文与 `lucide-icons.json` 随样张附带；`start-dark/light.webp` 为 Grand View Garden MIT 原创图，SHA-256 与来源 manifest 记录，许可全文随附；未复制参考工程源码/素材；无 emoji、无手绘图标、无字体文件、无外链资源） |
| T-10 | 静态字体接口 | 检查令牌与 `@font-face` 说明 | 若字体未批：明确标注未决，不声称已打包静态字体；若已批：字体文件本地随样张打包、无外链、许可可查 | 部分完成（#84 已拍板使用黑体：`--font-sans` 黑体栈落地，`tokens.css` 顶部保留注释形态 `@font-face` 占位骨架（`FrameworkHei` → `./fonts/FrameworkHei-Regular.woff2`）；字体文件本体待取得明确许可后启用，当前**未打包**，不写成已完成） |
| T-11 | 编码与门禁 | 运行 `node .github/scripts/check.mjs` | 通过；所有新增文本文件无 BOM/CRLF | 通过（本地 `node .github/scripts/check.mjs` 通过；全部新增文本 UTF-8 无 BOM、LF；PR `static-gate` 以 PR 检查记录为准） |
| T-12 | 截图复现（若产出） | 执行 `scripts/render-previews.ps1`（指定子集即可） | 产出 PNG 尺寸/命名正确，重复执行结果一致；无临时文件残留 | 通过（脚本默认输出 12 帧 × 2 主题共 24 张 1920×1080 PNG + `-OutDir/-SizeTag` 额外输出 14 张视口抽查 PNG + `-FloatState expanded|collapsed` 输出 12 张 Float 状态补充 PNG；反复重跑命名/尺寸一致；逐帧独立仓库外临时 profile 已清理；脚本固定 `--force-prefers-reduced-motion` 与 `--virtual-time-budget=3000` 并轮询落盘，在当前 Windows PowerShell 5.1 实际出图） |
| T-13 | Float 折叠与过渡（#92） | 对 `roam` / `task` / `display` 的每个 HUD 浮层（顶部左右栏、tools、rail / readout / tips / detail）逐个折叠、再展开；检查帮助浮窗与 reduced-motion、`?float=` | 26 个 `.hud-fold`：顶部栏 / tools 折为仅按钮、面板折为 212px 标题条并可独立再展开；帮助浮窗 320 / 280px；内容 `inert`、aria / 焦点同步；320ms 过渡可逆；减少动效无运行过渡；截图可复现 | 通过（`verify-mockups.mjs` 对 16 个主帧 HUD 浮层逐一验证 width 与 grid-template-columns / rows 的 running transition、折叠态 212px / body 不可聚焦、aria / 标签 / 独立 state、再展开尺寸还原；另确认含 task 子态的 26 个 `.hud-fold` 初始化与 5 / 5 子态计数。帮助浮窗 3 个场景的 320 / 280px 折叠 / 再展开、Esc 与关闭按钮归还焦点、`prefers-reduced-motion` 下无运行过渡、`?float=collapsed|expanded` 全量复现均通过；共 203 项 / 0 失败） |

## 6 风险、未决与应对

### 6.1 未决项（标注「未决」，本方案不自行裁决）

| 编号 | 未决事项 | 影响 | 当前指向 | 建议处理 |
| --- | --- | --- | --- | --- |
| U-01 | **UI 样张的细分页面范围**：七状态为覆盖下限，各状态包含哪些子页面/子态（如错误态、空态、暂停/完成态、弹窗、是否含列表详情二级页）、帧数量与是否截图、截哪些帧 | 决定阶段 2 的工作量与验收勾选项 | #19「2. UI Mockup」与风险与未决段明确：Demo 具体内容、UI 样张的状态范围、业务模块拆分进入对应阶段时另行登记；[总体方案](00-overall-plan.md) §6.3 | 阶段 2 立项 issue 中列出建议帧清单（本方案 §3.5、§3.7），由负责人确认后作为验收范围；未确认前只保证七状态主帧，不把建议子态/截图写成必须 |
| U-02 | **打包静态字体的字体族、字重、字符集/子集、文件格式、存放位置与许可** | 原始需求「界面模块」要求 Web UI 打包静态字体；两参考项目都只用系统字体栈，无可直接沿用的方案；不知许可字体不得引入 | **#84**（2026-12-23 负责人结论：使用黑体；静态字体文件待取得有许可的字体文件后经 `@font-face` 打包） | 字体族已按 #84 落为黑体栈（`--font-sans`），`tokens.css` 顶部保留注释形态 `@font-face` 占位骨架；字体文件本体当前未打包，样张 README 与阶段报告标注「静态字体文件未完成」 |
| U-03 | **竖屏（portrait）布局规则** | 原始需求要求「适应性考量，横竖屏」；两参考项目都只有横屏/宽度断点；需确定竖屏下壳层、HUD、面板、目录卡片的降级方式 | **#85**（2026-12-23 负责人结论：按方案思路执行，即采用 §3.4 第 6 条拟定最低降级规则作为基线） | 已按 #85 回写 §3.4 并落地到样张（1080×1920 / 720×1280）与 README；后续阶段沿用该基线 |
| U-04 | **登录态的业务形态**：是否需要登录、账号来源（本地/外部/游客/免登录）、错误与锁定策略 | 决定登录页字段、按钮与后续跳转；两参考项目均无登录页，样张只能新建中性表单 | **#86**（2026-12-23 负责人结论：本阶段 UI Mockup 只做静态视觉样张，不需要为登录考虑业务逻辑；业务形态留待阶段 3 按需立项） | 样张已按 #86 只交付中性布局与错误态视觉占位，不实现校验、认证或跳转，不假定账号体系 |
| U-05 | **展示模块的界面布局**（画中画/全屏、面板位置、与 Unity 主场景的关系）与三维展示行为 | 影响 `display` 状态主帧的形态；展示模块归阶段 3 | #19「3. 除电相关的其余业务」；原始需求展示模块（Three.js、GLB 白模、贴图、FOV 缩放） | 样张以指定 `start-dark/light` 图作 Three.js 实例示意 + 工具胶囊 / 信息面板，并写明「画中画/全屏待阶段 3 定」；阶段 2 不引入 three.js 或 GLB |
| U-06 | **CLI 状态是否/如何在页面显示** | 阶段 4 要求页面侧显示 CLI 开关与链路状态；协议、端口、鉴权与开关键名未定 | #7/#12/#19；[总体方案](00-overall-plan.md) §6.3 | 阶段 2 样张不画 CLI 专属状态、不定义文案与消息；待 #7/#12/#19 定稿后由阶段 4 实现 |
| U-07 | 品牌色、产品名称与标题文案（样张使用占位） | 影响欢迎/顶栏/状态栏等；不属于阶段 2 可裁决内容 | 原始需求未给定；参考项目品牌不可用 | 样张使用明显占位（如「产品标题占位」），在 README 注明；品牌与命名由负责人另行确定 |
| U-08 | 是否需要中英双语/i18n | 两参考项目都有中英切换，但原始需求未要求，属额外范围 | 无既有 issue | 阶段 2 不做 i18n，文案集中管理便于后续接入；是否引入由负责人决定 |

### 6.2 风险与应对

| 风险 | 依据 | 应对 |
| --- | --- | --- |
| 把 v1 的评价套到 v2_Js，或直接引用过期调研结论 | [01-initial-research.md](../research/01-initial-research.md) §5、[02-reference-reuse.md](../research/02-reference-reuse.md) §2/§4 仅记录 v1；#19 明确 v2_Js 无既有调研结论 | S1 必须对 `v2_Js` 重新只读提炼并记录抽样日期与路径；样张 README 写明「v2_Js 提炼为本次新增，不引用 v1 评价」；本方案 §2.3 为 2026-12-22 抽样基线，进入阶段时复核 |
| 参考项目被修改或与抽样时不一致 | 参考项目只读但会演进 | 每条事实带日期与路径；以进入阶段时的只读复核为准，复核结果与本文不一致时同批更新样张 README 与本方案并说明 |
| 误复制参考项目代码/素材造成许可风险 | 两项目根目录均未发现 LICENSE；v2_Js `public/media` 为上游素材提取物；Rehab 含上游诊室图 | 只提炼方法/结构与令牌数值并全量重写；#90 外部素材仅限负责人确认的 Lucide 1.94.0（ISC）与 Grand View Garden `start-dark/light`（MIT，README §3.4 记录来源、哈希、许可）；其他外部字体/图标先确认许可（U-02） |
| 玻璃质感与性能：每屏多块 `backdrop-filter` 可能拖慢低端浏览器 | v2_Js `docs/ui-spec.md` §5 注明玻璃面数量影响 GPU（每屏最多 4 大 + 3 小，降级策略在 TODO）；Rehab 会话多块玻璃 + 多处模糊 | 样张控制同屏玻璃面板数量、复用同一材质类；实现 `@supports not (backdrop-filter)` 回退不透明面；阶段 4/3 实现时按性能实测降级；样张不承诺性能指标（未实测） |
| 浅色主题玻璃对比不足 | v2_Js `docs/design/README.md` §6 注明浅色玻璃质感弱于深色 | 浅色令牌单独调整玻璃底不透明度/边框/文字对比（按样张实测调）；验收 A4 要求两主题均可读 |
| 竖屏规则为新建，可能出现破版或评审异议 | 两参考项目无竖屏布局 | 拟定最低规则并设竖屏样本帧；明确 U-03 未决；评审确认后再固化为规则 |
| 「打包静态字体」未落地被误写为完成 | 两参考项目无字体打包；字体授权未定 | 验收 A10/T-10 明确区分「接口 + 回退栈」与「已打包」；阶段报告如实写「未决/未完成」 |
| 样张膨胀成第二套前端或与 `web/` 漂移 | 参考 Rehab 把 mockup 移植到 web 的经验；#13/#18/#19 禁止第二套前端/第二份真源 | 样张放 `docs/design/mockups/`、不建工程不建依赖；阶段 4 移植后以 `web/src/styles/tokens.css` 为唯一源并冻结样张（§4.2）；评审脚本最小化 |
| 执行环境无可用浏览器，截图无法产出 | 截图依赖本机 Chrome/Edge；PTC 等其他能力不可用不应被用来跳过验证 | 截图按条件项处理：无浏览器时如实记录「未截图（未验证）」并说明原因；HTML/CSS 样张仍须人工在可用浏览器检查，不得只凭读代码宣称通过 |
| 把占位/建议写成已拍板，或未决项被静默吞掉 | 根手册 §3 第 2 条、[docs/AGENTS.md](../AGENTS.md) 第 1 条；#19 未决段 | 本文与样张 README 统一使用「已拍板 / 本方案约定 / 未决」标记；未决项全部指向 issue；R0/R2 审查按 [审查阶段方案](99-review-stage-plan.md) R-C15、R-C30 核对 |
| 门禁对新增 HTML/CSS 文件的编码与链接检查失败 | [.github/scripts/check.mjs](../../.github/scripts/check.mjs) 检查 BOM/CRLF/相对链接 | 所有文本文件统一 LF、无 BOM、UTF-8；Markdown 内相对链接只指向真实存在文件；提交前运行门禁 |

## 7 流程与双仓库要求

阶段 2 的全部实施动作（S1–S8）按根 [AGENTS.md](../../AGENTS.md) §4 与 [.agents/skills/dual-repo.md](../../.agents/skills/dual-repo.md)、[.github/README.md](../../.github/README.md) 执行：

1. **issue 先行**：使用 `.github/ISSUE_TEMPLATE/` 的 `type/task`（实现类）或 `type/decision`（§6 未决项）模板，带正确的 `type/*`、`area/*` 标签与 milestone；阶段 2 入口任务 issue 引用 #19；未决项 U-01 至 U-08 按需建 issue，不在仓库新建台账。
2. **分支与提交**：从最新 `main` 建分支，命名 `<type>/<slug>`（如 `feat/ui-mockup` 或 `docs/ui-mockup-plan`）；提交与 PR 标题用 Conventional Commits 前缀（`docs(design): ...` / `feat(ui): ...`）；只按显式路径 `git add -- <路径...>`，禁止 `git add .`、`git commit -a`；中文提交说明写 UTF-8 无 BOM 文件再传入（根手册 §3 第 7 条）。
3. **提交前门禁**：运行 `node .github/scripts/check.mjs` 必须通过；不得以 `--no-verify`、`--admin`、force push 或直推 `main` 绕过（根手册 §3 第 10 条）。
4. **PR 要求**：PR 正文写 `Closes #<issue>`（关联至少一个模板 issue），说明验证证据（按 §5 填写复现实测结果与未验证项）；`static-gate` 必须为绿色；默认 rebase merge 并删除源分支；合并后本地切回 `main` 并 `git pull --ff-only`。
5. **双仓库同步**：GitHub PR 合并并同步 `main` 后，在同一工作副本对 `docs/design/02-ui-mockup.md` 与 `docs/design/mockups/` 及其同批更新的索引/说明文件执行 `cm co`（已纳管）或 `cm add`（显式路径），用 `cm status --all --xml=<文件> --encoding=utf-8` 核对状态；用 UTF-8 说明文件执行 `cm checkin --commentsfile=<文件> <显式路径...>`，说明中包含 GitHub PR / commit 线索；提交后 `cm log` 回读新 changeset，核对路径与最终状态，并在 GitHub PR 下补评论记录 `cs:N`。禁止 `cm add .`、`cm co .`、`cm undo` 等操作（根手册 §4.2）。
6. **Unity 资产纪律**：阶段 2 不触碰 `Assets/`、不涉及 `.meta` / GUID / 编辑器实例 / MCP；若因误操作需要改动 Unity 资产，应另立任务并按根手册 §3 第 3–5 条执行。阶段 2 不依赖 Unity MCP 或浏览器自动化 MCP；任何因环境不可用而未能执行的验证（如截图）如实标注「未验证」，不跳过写入通过项。
7. **过程与徽章**：待办、进度、评审问题、验证日志与未决跟踪只进 GitHub issue / PR 评论；样张 README 与本文件末尾保留官方 dsh 徽章，样式与链接不得改动；仓库内不新增 TODO/DECISION/ROADMAP 等过程文件（根手册 §3 第 11、12 条）。
8. **R0 / R2 审查衔接**：本方案作为 R0 方案审查的输入（按 [审查阶段方案](99-review-stage-plan.md) R-C15、R-C23、R-C30、R-C31 等核对）；阶段 2 交付后按 R2 审查静态样张、样式/布局提炼说明、状态覆盖与验证证据；R0/R2 未通过不得进入下一阶段，审查问题由阶段 2 owner 修订后复审并形成新记录。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
