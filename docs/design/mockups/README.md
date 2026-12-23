# 阶段 2 UI Mockup 样张说明

- 读者：阶段 2 评审人、阶段 3 业务界面实现者、阶段 4 Web 基线实现者、项目负责人
- 状态：2026-12-23，阶段 2 静态样张已产出（7 状态主帧 + 5 个建议子态，共 12 帧；1920×1080 明暗截图）。**#90 视觉修订**：Lucide 开源矢量图标与装饰、目录 / 主菜单伪三维卡片轮转、指定 Unity / Three.js 实例图（按主题切换）。**#92 float 折叠修订**：漫游 / 任务 / 展示的 HUD 浮层（顶部左右栏、视口工具、侧边 / 提示 / 详情面板）与帮助浮窗均支持折叠、再展开与可逆过渡；另出 12 张 Float 折叠 / 展开补充截图。
- 权威方案：[02-ui-mockup.md](../02-ui-mockup.md)；协作手册：[根 AGENTS.md](../../../AGENTS.md)、[docs/AGENTS.md](../../AGENTS.md)、[docs/design/AGENTS.md](../AGENTS.md)
- 边界：样张只做视觉与布局评审；**不绑定真实业务逻辑**，不发起网络请求，不读取 `Assets/StreamingAssets/Data/`，不调用桥 / CLI / Unity，不进入产品构建，不是第二套前端或第二份数据源。

## 1 打开方式

离线可打开、零运行时第三方依赖、零构建；双击即可，不需要 `package.json` / `node_modules` / Vite。样张内置本地 Lucide 图标与指定图片（许可见 §3.4），不发起网络请求。

- 总览与导航：[index.html](index.html)：七状态卡片、明暗令牌速览、来源映射摘要、覆盖矩阵、未决与限制。
- 单帧评审页：[mockups.html](mockups.html)：默认带评审条与底部来源标注；使用 `?shot=` 时只渲染样张本体（供截图）。
- 样式与脚本入口：`styles/index.css`（唯一产品样式入口，按层 `@import`）、`styles/tokens.css`（唯一令牌源）、`mockups.js`（极小评审脚本；含主菜单卡片轮转、HUD 浮层自动补折叠按钮与帮助浮窗折叠 / 展开）。

### URL 参数

| 参数 | 取值 | 说明 |
| --- | --- | --- |
| `state` | `loading` / `welcome` / `login` / `catalog` / `roam` / `task` / `display` | 选择状态主帧；未知或缺失时回退到 `loading-progress` |
| `variant` | `progress` / `failed` / `default` / `error` / `empty` / `running` / `paused` / `done` | 配合 `state` 选择子态（如 `?state=task&variant=paused`） |
| `shot` | 帧 ID（见覆盖矩阵） | 精确选择帧并进入单帧模式，隐藏评审外壳；只渲染样张本体 |
| `only` | 状态名 | 只看某一状态：隐藏其它状态页签；与 `shot` 同时出现时以 `shot` 为准 |
| `theme` | `light` / `dark` | 首帧主题；优先级：`?theme=` → `localStorage` 的 `theme` 键 → `prefers-color-scheme` → 默认 `dark`；URL 指定不落盘，产品内切换才写入 `theme` 键 |
| `float` | `expanded` / `collapsed` | 仅对 `roam` / `task` / `display` 生效；将当前帧全部 HUD 浮层设为对应状态，并同时显示帮助浮窗为对应状态，供截图 / 评审。缺省时 HUD 全部展开、帮助浮窗隐藏（帮助入口可正常打开） |

示例：`mockups.html?state=task&variant=paused&theme=light`、`mockups.html?shot=catalog-empty&theme=dark`、`mockups.html?shot=display&float=collapsed&theme=light`。

## 2 目录与文件

```text
docs/design/mockups/
  README.md                     # 本文件：打开方式、来源与许可、令牌来源表、状态×来源映射、覆盖矩阵、类清单、限制与未决
  index.html                    # 总览与导航（评审/索引页，离线可开；同样使用 Lucide 符号）
  mockups.html                  # 7 状态主帧 + 5 建议子态的静态 HTML 骨架（?state=&variant=&shot=&only=&theme=&float=）
  mockups.js                    # 极小评审脚本：参数解析、帧/主题切换、主菜单伪三维轮转、轻提示、HUD 浮层自动折叠初始化、帮助浮窗开合、抽屉、信息条
  assets/
    icons/lucide-icons.json     # 82 个 symbol id 对应 Lucide 1.94.0 原始文件名 / 许可清单
    images/start-dark.webp      # 指定暗色实例图（2200×1238，MIT）
    images/start-light.webp     # 指定亮色实例图（2200×1238，MIT）
    licenses/Lucide-ISC.txt     # Lucide 许可全文（ISC + Feather MIT 部分）
    licenses/Grand-View-Garden-MIT.txt  # 指定图片来源工程的 MIT 许可全文
  styles/
    tokens.css                  # 唯一令牌源（明暗两组、尺度、层级、动效、布局、玻璃、装饰、HUD 折叠宽度与断点）
    base.css                    # 复位、标签级排版、焦点、滚动条、减少动效
    layout.css                  # 应用壳、全屏舞台、HUD 锚点、宽高比/宽度/高度断点、竖屏降级
    index.css                   # 产品样式入口：tokens → base → layout → components → screens
    fallback.css                # 不支持 backdrop-filter 时全部玻璃/半透明表面回退为不透明面（产品入口末尾）
    spec.css                    # 评审外壳（.spec-*、.mock-viewport），仅 mockups.html 引用，不进入产品层
    overview.css                # 总览页样式（.overview__*），仅 index.html 引用，不进入产品层
    components/                 # 一组件一文件：panel / control / topbar / tree / detail / stage / dock / state / dialog / hud-fold / toast / statusbar / deco / instance
    screens/                    # 一状态一文件：loading / welcome / login / catalog / roam / task / display
  scripts/
    render-previews.ps1         # 可选无头截图脚本：Chrome/Edge 逐帧独立仓库外临时 profile，输出 1920×1080 PNG；-FloatState 可复现 float 展开 / 折叠
  preview/                      # 1920×1080 PNG：<帧ID>-<theme>.png（12 帧 × 明暗两套，共 24 张）
  preview/viewports/            # 视口抽查 PNG（7 主帧 × dark）：<帧ID>-dark-1024x768.png 与 <帧ID>-dark-720x1280.png（共 14 张）
  preview/float/                # #92 Float 状态补充 PNG：<帧ID>-float-<expanded|collapsed>-<theme>.png（roam / task / display × 2 状态 × 2 主题，共 12 张）
```

- 本地复核脚本位于 `.github/scripts/verify-mockups.mjs`（在样张目录之外，避免样张目录内出现浏览器自动化/网络 API）；需要 Node.js 22+ 与本机 Chrome/Edge，仅本地验证使用，不参与产品构建或 CI。

- 不创建 `package.json`、`node_modules`、`vite.config.*`、`dist/` 或任何 `build`/`Build` 命名目录；不提交浏览器二进制或临时 profile。
- 截图脚本只依赖本机 Chromium 浏览器（可按 `-Browser` 或环境变量 `MOCKUP_BROWSER` 指定），不下载浏览器、不安装 npm 依赖；临时 profile 在系统临时目录中创建并在每帧后清理。

## 3 来源与提炼（只读）

- 抽样/复核日期：2026-12-23（方案原抽样 2026-12-22，本次逐项复核一致）。两个参考工程只读，未修改、未安装依赖、未构建、未复制其源码或素材。
- 视觉样式参考：`HumanAnatomyVirtualTraining_2026_v2_Js`（Web 技术栈 Vite + TS + three.js，HTML/CSS 界面）。
- 布局参考：`RehabilitationProject_TK_2027`（团结工程 + 独立 `web/` 壳 + `docs/ui-mockups/` 静态稿）。
- 两项目根目录均**未发现 LICENSE**；因此只提炼令牌数值、分层方法、骨架关系、布局规则与主菜单的伪三维表现方法，CSS/HTML/JS 与文案全部重写，不复制参考项目源码、图片或字体。
- #90 经负责人明确要求引入的可再分发素材：Lucide 1.94.0 开源矢量图标（ISC）与 `recreate-grand-view-garden` 的 `start-dark.webp` / `start-light.webp`（MIT）；来源、许可、SHA-256 与用途见 §3.4。
- `HumanAnatomyVirtualTraining_2026_v2_Js` 在既有调研（`docs/research/01-initial-research.md`、`02-reference-reuse.md`）中没有结论；本样张**不引用 v1 评价**，只采用本次对 v2_Js 的只读复核结果。
- 「原值采用 / 改造 / 新建」三档对应 #19 验收的「抄取 / 改造」口径；其中「抄取」仅指令牌原值采用或结构、布局规则借鉴，不复制参考项目源码与素材。

### 3.1 视觉样式提炼（v2_Js）

| 维度 | 参考事实与路径 | 本项目处理 |
| --- | --- | --- |
| 样式分层 | `src/styles/README.md`、`index.css`：`tokens.css` → `base.css` → `layout.css` → `components/*.css`；只有 `tokens.css` 可写字面量 | 原值采用分层方法；本项目拆为 `components/` + `screens/` 并新增 `layout.css` 壳层规则 |
| 令牌组 | `src/styles/tokens.css`：字体族、字号 11–28、行高 1.25/1.55/1.7、字重 400–700、间距 8 项（4–40，无 7/9）、圆角 6/8/10/14/20/999、动效 120/220/360ms 与 `cubic-bezier(0.22,0.61,0.36,1)`、层级 0/1/2/3/20/30、布局 16/56/288/360、玻璃 22px/175%/1.08 | 原值采用数值与令牌名（值为统一后的一组） |
| 明暗两色 | `tokens.css` `[data-theme='light']` / `[data-theme='dark']`：浅色 `#e9f1fb/#ffffff/#1f7ae0/#16202d`，深色 `#0c1420/#131f2d/#3f9bf0/#e7eef8`；选择器不绑定 `:root` | 原值采用；补充 `--c-overlay/--c-highlight/--c-shade/--c-danger-soft` 等改造项 |
| 玻璃材质 | `components/panel.css`：半透明玻璃 + `backdrop-filter`（blur/saturate/brightness）+ 135° 斜面高光 + 径向镜面高光 + 多层内阴影 + ±1px 色散边 + `@supports not (backdrop-filter)` 不透明回退 | 原值采用材质配方与方法；类名与面板变体按本项目重写（改造） |
| 控件皮肤 | `components/control.css`：主按钮品牌实心、次按钮玻璃描边 / 幽灵态、图标按钮 32px、分段选择、标签、字段、表单控件 | 原值采用令牌与交互态；以本项目 `.btn` / `.seg` / `.tag` / `.field` / `.input` 重写（改造） |
| 载入/开始骨架 | `components/screen-start.css`、`screen-loading.css`：全屏舞台 + 开始页居中进入按钮 / 闪烁提示 / 右上角小控件；加载页提示块 + 底部 500×20 进度条；无 `@font-face`，字体走系统栈 | 改造：去掉未授权的开场视频、背景图与白色遮罩；加载页改为居中玻璃卡 + 圆环 + 进度条 + 页脚（结合 Rehab `.boot` 多态）；#90 提示与装饰使用 CSS 轨道 + Lucide 图标 + 品牌徽章 |
| 舞台组件 | `components/stage.css`：`pointer-events:none` 的舞台浮层、顶部工具胶囊（`left: calc(50% - 36px)`）、右上角徽标、底部提示 | 原值采用令牌与指针事件规则；类名改为本项目 `.tools` / `.stage-badge` / `.stage-hint`；舞台画面由 `.stage-layer` 与 `instance.css` 承载（改造） |
| 明暗切换脚本 | `index.html` 内联首帧脚本按 `?theme=` → `localStorage` → `prefers-color-scheme` 定 `data-theme`；`src/ui/theme.ts` | 原值采用思路，重写为本项目首帧脚本（`theme` 键只保存主题） |
| 不采用项 | 人体解剖业务语义、AI 对话面板、开场视频、临床素材图片、中英 i18n 规则 | 不采用（不复制、不带入本项目视觉/业务语汇） |

### 3.2 布局规则提炼（Rehab）

| 维度 | 参考事实与路径 | 本项目处理 |
| --- | --- | --- |
| 单窗口壳 | `web/src/styles/shell.css`：`html, body` 锁 100% 且 `overflow:hidden`；`.app` 为 `auto minmax(0,1fr) auto` 三行网格并显式 `grid-row`，整窗一屏、文档不滚动、长内容只在面板内部滚动 | 原值采用壳层不变量；`.app` / `.app__body` / `.app__statusbar` 重写为本项目类名；状态栏高度用令牌（改造） |
| 尺寸令牌 | `web/src/styles/tokens.css`：`--h-hud:60px`、`--h-ctl:26/34/42px`、`--w-panel:360px`、`--w-aside:288px`、`--z-*`、`--blur-*`、`--dur-*`、`--focus-w:2px`；`docs/ui-mockups/tokens.css` 同名变量 | 合并为单套：采用 HUD/控件尺寸与焦点、动效语义；按统一令牌组重命名为 `--hud-*` / `--ctl-h*` / `--btn-icon`（改造）；不保留 Rehab 第二套层级与绿色/衬线品牌语汇 |
| 会话 HUD | `web/src/styles/screens.css` §实训会话：顶部左右玻璃栏、左步骤轨（距顶 92、距左 16、宽 272）、右读数（宽 252）、左下提示（宽 396）、底部字幕、右下操作坞（图 36 / 主 46）；`data-state` 遮罩 + 居中状态卡 | 改造：锚点与尺寸进入本项目 `.hud__*` 与令牌；顶部条高统一为 `--topbar-h:56px`；`.state-layer` / `.state-card` 采用遮罩 + 单一卡片规则 |
| 宽高比断点 | `shell.css` / `screens.css`：`max-aspect-ratio:17/10` 收窄右栏/压矮舞台，`29/20` 改单列/紧凑并隐藏次要读数；`max-height:700px` 收装饰 | 改造：断点值采用，变量覆写集中在 `tokens.css`，隐藏顺序写入 `layout.css`；`--viewport-h` 随高度收缩 |
| 宽度断点 | 参考稿有 1220/1040/860 与 v2_Js 1280/1080 两套；意图为逐级收起右栏/侧栏 | 合并统一为 1280 / 1080 / 860：≤1080 隐藏详情/读数/字幕与底部提示并启用紧凑主操作，另隐藏顶部栏副标题 / 计时读数、工具按钮仅留图标（#92）；≤860 隐藏侧栏/步骤轨/工具胶囊与顶部搜索（改造） |
| 竖屏降级 | 两参考项目均无竖屏规则 | 新建：按方案 §3.4 第 6 条拟定最低规则实现，负责人 2026-12-23 拍板（#85）作为基线；样张覆盖 1080×1920 与 720×1280（改造/确认后成为基线） |
| 浮窗 / 模态边界 | `docs/ui-mockups/README.md` §5.2：无遮罩可关闭为浮窗，有遮罩阻塞为一屏一个的模态 | 采用判定标准：`.float-window`（无遮罩、Esc/关闭按钮可关、焦点进入与归还）与 `.state-layer`（遮罩 + 状态卡）分别实现；不引入业务弹窗（改造） |
| 减少动效 | `docs/ui-mockups/README.md` §5.3、`[data-motion="reduced"]` 与 `prefers-reduced-motion`：时长归零但保留状态色与内容 | 采用：令牌时长在媒体/属性下归零，`base.css` 停用动画与过渡（改造） |
| 可用性基线 | 焦点可见、`[hidden]` 生效、滚动条令牌化、点击目标约 32px、文本截断与内部滚动 | 采用并落地：`base.css` 焦点与滚动条；按钮/分段/工具按钮最小高度 32px；长文本省略或面板内滚动（改造） |
| 不采用项 | 康复业务页面（答题/结果表/知识阅读/记录）、暗绿品牌色、宋体大标题、诊室底图、教学提示语义 | 不采用（不带入本项目视觉与业务） |

### 3.3 两项目统一时的取舍

- 同名角色取值统一：顶栏/HUD 条高统一为 `--topbar-h:56px`（不混用 56 与 60）；层级使用 v2_Js 一套（scene 0 → scene-ui 1 → panel 2 → float 3 → toast 20 → overlay 30），不并行保留 Rehab 编号；间距只保留 `--space-1..10` 八个（4–40，无 7/9）。
- 视觉语言取 v2_Js（玻璃材质、蓝色品牌、黑体系统字族、圆角 20/14），不把 Rehab 的绿/宋体带入；布局骨架取 Rehab（整窗一屏、壳层三行、HUD 锚点、断点降级、状态遮罩）。
- 参考项目缺失项按方案新建并在样张标注：静态字体接口（字体族已按 #84 采用黑体；`@font-face` 占位骨架写在 `tokens.css` 注释中，字体文件待许可后打包）、竖屏最低规则（#85 已确认）、登录页骨架与错误态（#86 只做视觉占位）、展示视口占位（形态待阶段 3）。
- **真实 3D 画面与主题边界（阶段 3/4 约束）**：`data-theme` 只作用于界面层。#90 样张在 `roam` / `task` / `display` 的 `.stage-layer` 内放指定 `start-dark/light` 静态实例示意并按主题显示对应图片，**不套主题滤镜、不调色**；任务暂停/完成态的 `.stage-layer` 压暗 / `.state-layer` 遮罩属于交互状态表达，不是主题层。真实 3D 画布接入后沿用同一最底层与不调色口径。

### 3.4 #90 视觉修订来源与许可（2026-12-23）

- 负责人反馈：当前样张文字偏多、图标与必要装饰不足；主菜单需要参考 Rehab 的伪三维卡片样式重写；用指定的两张 `start` 图作为 Unity 实例与 Three.js 实例示意。
- 主菜单参考（只读）：Rehab 的 `docs/ui-mockups/app.html`、`app-v2.css`、`app-v2.js`、`app-v3.css` 主菜单 v0.9。借鉴其 12 卡环形轮转（相对位移 `translateX` / `translateZ` / `rotateY` / `scale`）、侧卡透明度与模糊层级、左侧索引轨、底部刻度、键盘 / 点击侧卡 / 滚轮 / 指针拖拽切换方法。HTML / CSS / JS 与文案全部由本项目重写，未复制参考工程源码或图片（其根目录无 LICENSE）。
- 图标：**Lucide 1.94.0**（ISC；一部分图标源自 Feather，MIT）。`assets/icons/lucide-icons.json` 记录 82 个 symbol id 对应 Lucide 原始文件名；`<symbol>` 几何数据由发布包 `dist/esm/icons/*.mjs` 原样提取；许可全文见 `assets/licenses/Lucide-ISC.txt`。样张 HTML / CSS / JS / 文档内无 emoji，图标不使用手绘路径（校验脚本静态审计）。图标语义均为占位，不代表具体业务图例。
- 实例图：`assets/images/start-dark.webp`（2200×1238，292118 字节，SHA-256 `e4dfe1844f9a7c2b2c86d89d6ddc911be0697e9f4347b79f138551303324d2c4`）与 `assets/images/start-light.webp`（2200×1238，261250 字节，SHA-256 `45b5d59a55a436392f412e02b522bfd36d5a0af987aa6322ba4cb0c7e8f3f229`）逐字节来自 `recreate-grand-view-garden/public/images/ui/`。该工程 `public/images/ui/manifest.json` 记明两图原创、AI 辅助、MIT；许可全文见 `assets/licenses/Grand-View-Garden-MIT.txt`。
- 图片用法：`roam` / `task` / `task-paused` / `task-done` 的 Unity WebGL 实例示意与 `display` 的 Three.js 实例示意共用同一对主题图——暗色显示 `start-dark.webp`、亮色显示 `start-light.webp`；仅切换本地图片资源，不加主题滤镜。图片仅作阶段 2 的实例示意，不代表阶段 3 三维运行效果或产品业务视觉资产。
- 新增的 `--c-accent` / `--c-accent-soft` 是样张辅助强调色，不构成产品品牌终值决定；新增图标徽章、轨道节点、取景框和特性胶囊均为 CSS + Lucide 图标。

### 3.5 #92 Float 折叠与过渡（2026-12-23）

- 负责人反馈：漫游、任务、展示三种场景的 float 都应有折叠样式与过渡动画；负责人补充 `panel--detail hud__detail`、`panel--hud-bar hud__bar--right`、`tools`、`panel--hud-bar hud__bar--left` 都是 float，均需可折叠。因此覆盖 **HUD 浮层本身** 与原帮助浮窗，不新增业务。
- HUD 覆盖（每帧独立折叠）：`roam` / `task` 主帧为顶部左栏、顶部右栏、视口工具、位置 / 步骤轨、信息 / 读数面板、提示面板共 6 个；`display` 为顶部左栏、顶部右栏、视口工具、右侧模型信息面板共 4 个；`task-paused` / `task-done` 各 5 个（无 tools），全样张共 26 个 `.hud-fold`（含子态的既有 HUD，遮罩状态中的 HUD 仍为 `inert`）。
- HUD 共用机制：`mockups.js` 的 `initHudFolds()` 给目标加 `.hud-fold`（顶部栏与 tools 另加 `.hud-fold--row`），把可折叠内容包入 `.hud-fold__body > .hud-fold__content`，在头部 / 末尾生成 `.hud-fold__toggle`（Lucide `chevron-down`，展开时 rotate 180°）。`data-hud-fold='expanded'|'collapsed'` 控制状态；按钮同步 `aria-expanded` / `aria-controls` / `aria-label`（折叠 / 展开 + 名称）；折叠后正文设 `inert`，如焦点在正文内回到按钮；点击后独立展开。
- HUD 折叠样式：顶部左右栏与 tools 折为仅余折叠按钮（顶栏左端保留返回按钮，按钮为品牌浅底高亮），仍保留玻璃胶囊外壳；`hud__rail` / `hud__readout` / `hud__tips` / `hud__detail` 折为 212px 标题条（`--hud-fold-w`、padding 12、`--radius-lg`），隐藏 `.hud-fold__meta` 的 hint / tag 与全部内容，只保留标题 / 图标与展开按钮。展开默认态除追加折叠按钮外与原样张一致。
- HUD 过渡：`--dur-dialog` 320ms、`--ease-out`。顶部栏 / tools 由 `.hud-fold__body` 的 `grid-template-columns:1fr→0fr`、opacity 与父级 gap 过渡；侧边 / 详情面板由 `grid-template-rows:minmax(0,1fr)→0fr`、opacity 与 width / padding / gap / border-radius 过渡；chevron 随状态旋转。减少动效行为同下。
- 帮助浮窗（原 `.float-window`）：`roam` / `task` / `display` 各一个（标题区含 Lucide 徽章与 eyebrow，带文字的折叠 / 展开按钮与关闭按钮）；默认隐藏，320px 展开态，`data-float-state='collapsed'` 时为 280px 紧凑胶囊（`--float-w-compact`、`--radius-pill`），隐藏 eyebrow 与正文并 `inert`。开 / 关由 `.is-entering` / `.is-leaving` 的 opacity、`translateY` 与 `scale(var(--scale-float-from))` 完成，`--dur-dialog` 320ms；关闭过渡结束后用一次性 `setTimeout` 隐藏节点，再打开回到展开态。
- 减少动效与窄屏：`prefers-reduced-motion: reduce` 或 `[data-motion='reduced']` 下时长归零并停用过渡，状态 / 内容 / 折叠能力保留。`≤1080` 顶部栏隐藏副标题与 `hud-bar__timer`、tools 按钮改为仅图标，避免新增折叠按钮后相互覆盖；`≤860` / 竖屏的既有隐藏规则不变。
- 评审 / 截图入口：`?float=expanded|collapsed` 对当前可见帧的全部 HUD 浮层应用状态，同时显示帮助浮窗为对应状态（仅 `roam` / `task` / `display`）；`preview/float/` 的 12 张补图展示三类主帧 × 2 状态 × 明暗两套。
- 边界：无网络请求、无业务数据、无新增依赖；不实现拖拽 / 停靠等更多浮动操作。


## 4 令牌来源表

规则：**`styles/tokens.css` 是阶段 2 样张唯一令牌源**；`base.css`、`layout.css`、`components/*.css`、`screens/*.css`（以及评审层 `spec.css` / `overview.css`）只引用 `var(--*)` 或基于令牌的派生计算（`calc()` / `color-mix()` / 渐变角度与断点等结构值），不出现字面颜色、尺寸、阴影或时长。明暗差异只写在 `[data-theme='light']` 与 `[data-theme='dark']` 两组变量中。

| 令牌组 | 令牌 / 取值基线 | 来源（参考路径） | 处理 |
| --- | --- | --- | --- |
| 字体族 | `--font-sans` 黑体栈（Microsoft YaHei / Heiti SC / PingFang SC / Noto Sans CJK SC / SimHei / Segoe UI / system-ui）、`--font-mono` 等宽栈 | v2_Js `src/styles/tokens.css` 字体角色与字号体系；负责人 2026-12-23 拍板 #84 使用黑体 | 改造（角色与命名沿用，字族改为黑体栈）；`tokens.css` 顶部以注释保留 `@font-face` 占位骨架（`FrameworkHei` → `./fonts/FrameworkHei-Regular.woff2`）；静态字体**文件**待取得明确许可后启用，当前不加载字体文件、不声称已打包 |
| 字号 / 行高 / 字重 | `--fs-11/12/13/14/16/20/28`、`--lh-tight/base/loose`、`--fw-regular/medium/semibold/bold` | v2_Js `src/styles/tokens.css:6-22` | 原值采用 |
| 字距 | `--ls-tight/normal/wide/caps` | Rehab `web/src/styles/tokens.css` 的 `--ls-*` 语义 | 改造（收敛为 4 个） |
| 间距 | `--space-1/2/3/4/5/6/8/10` = 4/8/12/16/20/24/32/40，无 7/9 | v2_Js `src/styles/tokens.css:24-32` | 原值采用 |
| 圆角 | `--radius-xs/sm/md/lg/xl/pill` = 6/8/10/14/20/999 | v2_Js `src/styles/tokens.css:34-40` | 原值采用 |
| 边框宽度 | `--bw-1/2/3` = 1/2/3px | Rehab `tokens.css` `--bw-*` | 改造（统一命名） |
| 动效时长 / 缓动 | `--dur-fast/base/slow` = 120/220/360ms、`--ease-out`；新增 `--dur-dialog/page/long/pulse` = 320/560/900/1400ms、`--ease-standard/ease-in/ease-spring`、`--dur-zero` | 前三条 v2_Js `tokens.css:42-46` 原值采用；其余时长与缓动语义参考 Rehab `tokens.css`（320/560/900ms 与缓动） | 原值采用 + 改造 |
| 层级 | `--z-scene/scene-ui/panel/float/toast/overlay` = 0/1/2/3/20/30；`--z-panel-content:1`（面板内容抬升层）、`--z-spec-bar:40`（评审条） | 0/1/2/3/20/30 取 v2_Js `tokens.css:48-54`；`--z-panel-content` 为本项目新增的内部层号；`--z-spec-bar` 仅评审外层 | 原值采用 + 改造（内部层）/新建（评审层） |
| 布局尺寸 | `--pad:16px`、`--topbar-h:56px`、`--sidebar-w:288px`、`--detail-w:360px`；`--statusbar-h:32px`、`--hud-rail-w:272px`、`--hud-readout-w:252px`、`--hud-tips-w:396px`、`--hud-detail-w:320px` | 前四项 v2_Js `tokens.css:56-60`；后五项 Rehab `web/src/styles/tokens.css`、`screens.css` §实训会话（32/272/252/396）并延伸出展示侧栏 320 | 原值采用 + 改造（统一命名、单套） |
| 玻璃与光学 | `--glass-blur:22px`、`--glass-sat:175%`、`--glass-brightness:1.08/1.03`、面板高光/色散/边框令牌；`--glass-blur-soft:16px`、`--glass-blur-xs:10px`、`--overlay-blur:4px` | v2_Js `tokens.css:62-65, 83-134`、`panel.css`；软/轻量模糊参考 Rehab `--blur-*` | 原值采用 + 改造；不支持 `backdrop-filter` 时由 `fallback.css` 覆盖全部玻璃/半透明表面并回退为不透明 `--c-surface`（遮罩层去模糊），评审外层 `spec.css`/`overview.css` 各自提供同名回退 |
| 明暗语义色 | 浅色/深色两组 `--c-bg/deep/surface/text-1/2/3/line/brand/brand-ink/brand-soft/danger`、`--glass*`、`--specular`、`--chroma-*`、`--edge-dark`、`--shadow-1/2/3`、`--inner-glow`、`--glow-a/b`、`--scene-grid`、`--scene-bg`、`--track` | v2_Js `tokens.css:69-143` | 原值采用；补充 `--c-overlay`、`--c-highlight`、`--c-shade`、`--c-mask`、`--c-danger-soft`、`--shadow-small`、`--inner-glow-soft` 为改造项；#90 新增 `--c-accent/-ink/-soft` 辅助强调（样张专用，不是品牌终值） |
| 场景与舞台 | `--scene-grid-size:46px`、`--scene-mask-inner/outer`、`--scene-glow-blur/bleed`；#90 新增 `--menu-deck-w/h`、`--menu-floor-*`、`--stage-frame-*`、`--stage-marker*`、`--instance-photo` 相关布局 | 场景网格/柔光取 v2_Js `layout.css` `.scene::before/::after`（原值/改造）；主菜单透视卡组与实例舞台装饰按 #90 新建 | 原值采用 + 新建（旧占位视口令牌保留在 tokens 中，不再用于样张） |
| 控件尺度 | `--btn-icon:32px`、`--ctl-h:34px`、`--ctl-h-sm:26px`、`--ctl-h-lg:42px`、`--focus-w:2px`、`--focus-offset:2px`、`--input-h:44px`、`--progress-h/thin`、`--ring-*`、`--step-dot:24px` | v2_Js 图标按钮 32px；Rehab `--h-ctl*`、`--focus-w/offset`；输入/进度/圆环/步骤点为本项目新建 | 改造 + 新建 |
| 舞台 HUD 浮件 | `--tools-offset:36px`、`--dock-size:46px`、`--dock-btn:36px`、`--caption-w`、`--hint-max-w`、`--hud-rail-clear:196px` | v2_Js `.stage__tools` 偏左 36px；Rehab 操作坞 36/46、字幕宽度语义 | 改造（字幕宽度改为按可用空间与令牌计算） |
| 浮窗 / 卡片宽度 | `--dialog-w:min(560px,92vw)`、`--state-card-w:min(440px,calc(100% - var(--pad)*2))`、`--float-w:320px`、`--toast-w`、`--state-icon:40px` | v2_Js `.panel--dialog` 尺寸；Rehab `.session__state-card` 遮罩卡片边界 | 原值采用（对话框）+ 改造 |
| 断点 | 宽高比 `17/10`、`29/20`；宽度 `1280/1080/860`；高度 `700px`；竖屏 `orientation: portrait` / `max-aspect-ratio: 1/1` | 宽高比/宽度/高度合并自 v2_Js `layout.css` 与 Rehab `shell.css`、`screens.css`；竖屏为新建，负责人 2026-12-23 拍板 #85 | 改造 + 新建（竖屏按 #85 确认） |
| 减少动效 | `@media (prefers-reduced-motion: reduce)` 与 `[data-motion='reduced']` 将时长令牌归零，保留状态色与内容 | Rehab `tokens.css` / `README.md` 减少动效口径；v2_Js `prefers-reduced-motion` | 改造 |
| 可选覆盖变量 | `--tint`、`--progress-value`、`--ring-value`、`--light-x/--light-y` | v2_Js `--tint` 与指针高光变量（静态样张仅允许内联静态演示值） | 原值采用思路 + 改造（给出默认值） |
| #90 视觉修订令牌 | `--menu-rail-w`、`--menu-deck-w/h`、`--menu-no-size`、`--menu-title-size`、`--deco-orbit-size`、`--deco-node-size`、`--welcome-emblem*`、`--login-card-w/aside-w/orbit-size`、`--loading-orbit-size`、`--stage-frame-*`、`--stage-marker*` | #90 视觉修订（主菜单伪三维 / 轨道装饰 / 登录分栏 / 实例舞台） | 新建（样张专用；`--c-accent` 不构成品牌终值） |
| #92 Float 折叠令牌 | `--hud-fold-w:212px`、`--float-w-compact:280px`、`--scale-float-from:0.97`（沿用 `--float-w:320px`、`--dur-dialog:320ms`、`--ease-out`、`--radius-pill`、`--c-brand` 等） | #92 Float 折叠修订（HUD 折叠标题条宽度、帮助胶囊宽度、开合起始缩放） | 新建（样张专用；不构成后续产品终值） |
| 评审/总览外层 | `--doc-*`、`--spec-*`、`--mockup-thumb-h` 等 | 本项目新建 | 新建（只服务 `spec.css` / `overview.css`，不进入产品层与后续 `web/` 移植） |

## 5 状态 × 来源映射

说明：下表「视觉（v2_Js）」「布局（Rehab）」列中的标签表示该维度的主要处理：**原值采用**（令牌原值或结构/规则借鉴）、**改造**（取骨架/方法后按本项目重写）、**新建**（参考项目缺失或本项目占位）。全部样张文案均为占位，不含真实课程、项目、解剖或电路内容。

| 帧 ID | 状态 / 子态 | 视觉（v2_Js）来源与处理 | 布局（Rehab）来源与处理 | 新建部分 | 占位与不绑定说明 |
| --- | --- | --- | --- | --- | --- |
| `loading-progress` | 载入 / 主帧 | 改造：玻璃面板、圆环、进度条、令牌 + Lucide 图标（`panel.css`、`control.css`、`loading.css`） | 改造：v2_Js 全屏舞台 + 提示/进度条位置；结合 Rehab `.boot` 居中卡片与页脚元信息 | 新建：#90 图标节点轨道、载入阶段胶囊、图标读数占位 | 64% 进度、阶段 2/3、版本与构建信息均为静态占位；不接真实加载器 |
| `loading-failed` | 载入 / 建议子态（失败） | 改造：同载入主帧 + 危险色令牌与 Lucide 告警 / 重试图标 | 改造：Rehab `.boot` 失败卡结构 + v2_Js 舞台 | 新建：#90 告警图标环、错误码样式与带图标的重试 / 二维回退按钮占位 | `ERR-0000`、错误文案与按钮均为占位；不执行重试/回退/诊断 |
| `welcome` | 欢迎 / 主帧 | 改造：v2_Js `.screen--start` 的进入按钮、底部闪烁提示、右上角小控件骨架与令牌 + Lucide 图标 | 改造：v2_Js 全屏舞台；就绪/提示语义参考 Rehab `.boot.is-ready`；去掉开场视频与白色遮罩 | 新建：#90 品牌徽章、轨道节点、图标特性胶囊、占位标题与副标题 | 无真实品牌名、无视频/背景素材；按钮与提示为占位 |
| `login` | 登录 / 主帧 | 新建：复用 v2_Js `.panel--dialog` 与 `control.css` 控件皮肤 + Lucide 图标；#90 左侧品牌轨道插画 | 新建：无应用壳（无顶栏/状态栏），居中分栏玻璃卡 + 页脚；字段布局参考 Rehab `components.css` `.field`；窄屏折叠为顶部品牌条 | 新建：登录分栏卡、轨道节点、图标徽章、字段、按钮、页脚 | 中性账号/口令表单占位；#86：不实现校验、认证或跳转 |
| `login-error` | 登录 / 建议子态（错误） | 新建：同登录主帧 + 危险色错误提示 + Lucide 告警 / 重试图标 | 新建：同登录主帧 + 顶部错误提示条与字段级错误位 | 新建：`.login__alert` 与 `.field__error` 错误态样式 | 错误提示与字段值均为占位；不实现真实校验逻辑 |
| `catalog` | 目录 / 主菜单（#90 重写） | 改造：v2_Js 玻璃 / 控件 / 标签 / 令牌 + Lucide 图标；卡片皮肤按本项目令牌新建 | **重写**：借鉴 Rehab 主菜单 v0.9 的伪三维卡片轮转（`app.html` / `app-v2.css` / `app-v2.js`）；单窗应用壳：左侧索引轨 + 中央透视卡组 + 底部刻度 | 新建：12 卡环形轮转、`translateX/Y/Z + rotateY + scale`、索引 / 刻度联动、键盘 / 滚轮 / 拖拽切换 | 模块名称、数量与图标语义均为占位；不读取真实目录数据、不绑定真实路由 |
| `catalog-empty` | 目录 / 主菜单 · 空态 | 改造：同主菜单令牌 + Lucide 图标 | 改造：同主菜单应用壳；主区为空态轨道 + 核心图标占位 | 新建：#90 空态核心图标、轨道节点与刷新 / 筛选操作图标 | 空态说明、0 项与按钮均为占位；不读取真实空列表 |
| `roam` | 漫游 / 主帧 | 改造：v2_Js 玻璃、工具胶囊、徽标、提示与面板皮肤 + Lucide 图标；#90 指定实例图 | 改造：Rehab `.session` HUD 锚点——顶部左右玻璃栏、左列表、右信息、左下提示、底部提示、右下操作坞 | 新建：Unity WebGL 实例示意（按主题 `start-dark/light`）、图标标记 / 取景框装饰、#92 可折叠 HUD 浮层（顶部左右栏、tools、rail、readout、tips）与帮助浮窗（320px / 280px 胶囊、展开 / 折叠 / 收回过渡） | 地点、字段、操作提示均为占位；不实现相机、碰撞、大场景加载 |
| `task` | 任务 / 主帧 | 改造：v2_Js 玻璃、控件、标签、进度条 + Lucide 图标；#90 指定实例图 | 改造：Rehab 实训会话 HUD——步骤轨、提示、读数、字幕、操作坞 | 新建：Unity 实例示意（按主题）、靶标装饰、占位步骤与读数（01–03、00.0、00:00）、#92 可折叠 HUD 浮层（顶部左右栏、tools、rail、readout、tips）与帮助浮窗（320px / 280px 胶囊、展开 / 折叠 / 收回过渡） | 不绑定步骤判定、条件、跳转、计分或真实数据 |
| `task-paused` | 任务 / 建议子态（暂停） | 改造：同任务主帧 + 品牌色暂停图标与状态卡令牌 | 改造：Rehab `data-state` 遮罩 + 居中状态卡结构 | 新建：暂停文案与带图标的「继续 / 退出」按钮占位 | 不实现暂停恢复逻辑或计时；状态卡仅演示遮罩与按钮布局 |
| `task-done` | 任务 / 建议子态（完成） | 改造：同任务主帧 + 完成图标 | 改造：Rehab `data-state=done` 遮罩与状态卡结构 | 新建：完成文案与带图标的结果 / 返回主菜单按钮占位 | 不绑定完成判定、评分或结果数据 |
| `display` | 展示 / 主帧 | 改造：v2_Js 工具胶囊、徽标、详情字段与面板皮肤 + Lucide 图标；#90 指定实例图 | 改造：Rehab 舞台 + 单侧详情面板；工具胶囊 / 徽标 / 提示沿用本项目 HUD 锚点 | 新建：Three.js 实例示意（按主题 `start-dark/light`）、图标标记 / 取景框装饰、模型信息面板与占位操作（画中画 / 全屏待阶段 3）、#92 可折叠 HUD 浮层（顶部左右栏、tools、detail）与帮助浮窗（320px / 280px 胶囊、展开 / 折叠 / 收回过渡） | 以指定图作 Three.js 实例示意；不引入 three.js / GLB / 贴图，展示布局与三维行为属阶段 3 |

## 6 覆盖矩阵

| 状态（#19 / 需求原文） | 主帧 | 建议子态 | 帧数 | 覆盖说明 |
| --- | --- | --- | --- | --- |
| 载入 `loading` | `loading-progress` | `loading-failed` | 2 | 全屏舞台、进度条、图标轨道与阶段胶囊、页脚元信息；失败卡与带图标的重试 / 回退按钮 |
| 欢迎 `welcome` | `welcome` | — | 1 | 品牌徽章、图标轨道节点、特性胶囊、进入主按钮、底部提示、主题 / 版本小控件；无视频 |
| 登录 `login` | `login` | `login-error` | 2 | 左品牌轨道插画 + 右表单分栏卡、2 个字段、图标主 / 次按钮、页脚、错误提示条与字段错误态 |
| 目录 / 主菜单 `catalog` | `catalog` | `catalog-empty` | 2 | 顶栏 / 内容区 / 状态栏、左侧索引轨、12 张伪三维卡片、底部刻度、键盘 / 滚轮 / 拖拽切换；空态轨道 |
| 漫游 `roam` | `roam` | — | 1 | Unity WebGL 实例图示意、可折叠 HUD 浮层（顶部左右栏、tools、rail、readout、tips）、徽标、操作坞、图标标记、可折叠帮助 float（320 / 280px 胶囊） |
| 任务 `task` | `task` | `task-paused`、`task-done` | 3 | Unity WebGL 实例图示意、可折叠 HUD 浮层（顶部左右栏、tools、rail、readout、tips）、字幕条、操作坞、靶标装饰、可折叠帮助 float（320 / 280px 胶囊）、暂停 / 完成状态卡 |
| 展示 `display` | `display` | — | 1 | Three.js 实例图示意、可折叠 HUD 浮层（顶部左右栏、tools、detail）、徽标、图标标记、提示、操作坞、可折叠帮助 float（320 / 280px 胶囊） |
| **合计** | **7 主帧** | **5 子态** | **12** | 七状态覆盖下限全部满足；建议子态全部产出 |

- 每帧入口：`mockups.html?shot=<帧 ID>`；每个状态可用 `mockups.html?state=<状态>` 打开主帧，用 `&variant=` 打开子态。
- 截图：`preview/<帧 ID>-dark.png` 与 `preview/<帧 ID>-light.png`，均为 1920×1080；共 12 帧 × 2 主题 = 24 张，可由 `scripts/render-previews.ps1` 重跑。
- 视口抽查截图：`preview/viewports/<帧 ID>-dark-1024x768.png` 与 `<帧 ID>-dark-720x1280.png`（7 个主帧 × 2 个视口 = 14 张），由同一脚本以 `-Width/-Height/-OutDir/-SizeTag` 生成；其余视口与交互由 `verify-mockups.mjs` 实测并记录在 PR/issue。
- Float 状态补充截图：#92 的 `preview/float/<帧 ID>-float-<expanded|collapsed>-<theme>.png`（`roam` / `task` / `display` × 2 状态 × 明暗两套 = 12 张，1920×1080），由同一脚本加 `-FloatState expanded|collapsed` 生成。`collapsed` 图展示当前帧全部 HUD 浮层折叠后的紧凑样式，并同时把帮助浮窗显示为折叠态；`expanded` 图展示全部展开并打开帮助浮窗。默认的 24 张主截图展示 HUD 默认展开态（帮助浮窗未打开）。
- 各视口（1920×1080、1440×900、1280×800、1024×768、1080×1920、720×1280）与交互走查结果见阶段 2 实现 PR / issue 记录，不写入本仓库作为过程台账。

## 7 类清单

类名统一 BEM 两级（`block` / `block__element` / `block--modifier`），业务无关；新增、改名或删除类名须与样张同批更新本清单。

### 7.1 产品样式类（`styles/index.css` 及其引用的组件/屏幕文件）

以下按来源文件列出 `tokens.css` 以外的类名；同名类可能在不同文件复用（如 `icon` / `is-active`）。

- 根与布局（`base.css`、`layout.css`）：`app`、`app__body`、`app__detail`、`app__main`、`app__sidebar`、`app__statusbar`、`app__topbar`、`caption`、`deco`、`dock`、`float-window`、`hud`、`hud-action--secondary`、`hud-mobile-bar`、`hud__bar--left`、`hud__bar--right`、`hud__bars`、`hud__detail`、`hud__rail`、`hud__readout`、`hud__tips`、`mockup`、`mockup--display`、`panel`、`screen`、`sidebar__close`、`sprite`、`stage-badge`、`stage-hint`、`stage-layer`、`statusbar`、`statusbar__item--optional`、`tools`、`topbar__drawer-btn`、`topbar__search`
- 控件基础（`control.css`）：`avatar`、`btn`、`btn--ghost`、`btn--icon`、`btn--large`、`btn--primary`、`btn--quiet`、`btn--round`、`btn--small`、`check`、`check__box`、`divider`、`field`、`field__control`、`field__error`、`field__hint`、`field__icon`、`field__label`、`form`、`icon`、`icon--lg`、`icon--sm`、`icon--thick`、`icon--xl`、`input`、`input--with-icon`、`progress`、`progress--flow`、`progress--thin`、`progress__fill`、`ring`、`ring__content`、`ring__label`、`ring__value`、`seg`、`seg__item`、`seg__item--active`、`tag`、`tag--muted`、`watermark`
- 装饰与图标徽章（`deco.css`）：`corner-frame`、`deco-orbit`、`deco-orbit--backdrop`、`deco-orbit__node`、`deco-orbit__node--1`、`deco-orbit__node--2`、`deco-orbit__node--3`、`deco-orbit__node--4`、`deco-orbit__node--accent`、`deco-orbit__ring`、`deco-orbit__ring--inner`、`deco-orbit__ring--outer`、`feature-chip`、`feature-chip--accent`、`feature-chip--plain`、`feature-row`、`glow-dot`、`icon`、`icon-badge`、`icon-badge--accent`、`icon-badge--danger`、`icon-badge--lg`、`icon-badge--plain`
- 面板（`panel.css`）：`icon`、`panel`、`panel--detail`、`panel--dialog`、`panel--float`、`panel--hud-bar`、`panel--rail`、`panel--readout`、`panel--tips`、`panel--topbar`、`panel__foot`、`panel__head`、`panel__hint`、`panel__title`
- 顶栏 / 品牌（`topbar.css`）：`brand-mark`、`brand-mark--lg`、`brand-mark--xl`、`brand-text`、`brand-text__sub`、`brand-text__title`、`hud-bar__actions`、`hud-bar__sub`、`hud-bar__timer`、`hud-bar__title`、`hud-bar__titles`、`icon`、`input`、`sidebar__close`、`topbar__actions`、`topbar__brand`、`topbar__drawer-btn`、`topbar__search`
- 树 / 步骤轨（`tree.css`）：`rail__progress`、`rail__progress-meta`、`step`、`step--current`、`step--done`、`step--todo`、`step__body`、`step__dot`、`step__meta`、`step__title`、`steps`、`tree`、`tree__group`、`tree__group-title`、`tree__index`、`tree__item`、`tree__item--active`、`tree__label`、`tree__meta`
- 详情 / 读数 / 提示 / 浮窗（`detail.css`、`dialog.css`）：`btn`、`detail__actions`、`detail__head`、`detail__label`、`detail__list`、`detail__note`、`detail__row`、`detail__section`、`detail__section-title`、`detail__sub`、`detail__tags`、`detail__text`、`detail__title`、`detail__value`、`detail__value--text`、`float-window`、`float-window__actions`、`float-window__body`、`float-window__chevron`、`float-window__content`、`float-window__controls`、`float-window__eyebrow`、`float-window__fold`、`float-window__head`、`float-window__heading`、`float-window__mark`、`float-window__name`、`float-window__text`、`float-window__title`、`icon`、`is-entering`、`is-leaving`、`readout__legend`、`readout__number`、`readout__range`、`readout__swatch`、`readout__swatch--muted`、`readout__unit`、`readout__value-row`、`readout__wave`、`readout__wave-line`、`tips__actions`、`tips__answer`、`tips__head`、`tips__kind`、`tips__text`、`tips__title`
- HUD 浮层折叠（`hud-fold.css`）：`hud-fold`、`hud-fold--row`、`hud-fold__body`、`hud-fold__chevron`、`hud-fold__content`、`hud-fold__head`、`hud-fold__meta`、`hud-fold__tools`、`hud-fold__toggle`。其中 toggle 与 body / content / head / meta / tools 由 `mockups.js` 初始化时补入或包裹既有 DOM，不改变原内容的语义。
- 舞台 / 操作坞 / 状态 / 轻提示 / 状态栏（`stage.css`、`dock.css`、`state.css`、`toast.css`、`statusbar.css`）：`btn`、`caption`、`caption__text`、`deco`、`dock`、`dock__btn`、`dock__divider`、`dock__primary`、`hud-mobile-bar`、`hud-mobile-bar__text`、`icon`、`is-active`、`mockup`、`stage-badge`、`stage-hint`、`stage-layer`、`state-card`、`state-card__actions`、`state-card__icon`、`state-card__meta`、`state-card__text`、`state-card__title`、`state-layer`、`statusbar`、`statusbar__dot`、`statusbar__group`、`statusbar__item`、`toast`、`toast__icon`、`toast__text`、`tools`、`tools__btn`
- 实例舞台（`instance.css`）：`icon`、`instance-frame`、`instance-frame__corner`、`instance-frame__corner--bl`、`instance-frame__corner--br`、`instance-frame__corner--tl`、`instance-frame__corner--tr`、`instance-photo`、`instance-photo--dark`、`instance-photo--light`、`stage-layer--instance`、`stage-marker`、`stage-marker--a`、`stage-marker--accent`、`stage-marker--b`、`stage-marker--c`、`stage-marker--center`、`stage-marker--lower`、`stage-markers`
- 屏幕 · 载入（`screens/loading.css`）：`brand-text__title`、`icon`、`loading__actions`、`loading__brandline`、`loading__card`、`loading__code`、`loading__content`、`loading__eyebrow`、`loading__foot`、`loading__foot-group`、`loading__foot-item`、`loading__icon`、`loading__icon-orbit`、`loading__orbit`、`loading__progress-wrap`、`loading__ring-badge`、`loading__ring-wrap`、`loading__status`、`loading__status-value`、`loading__text`、`loading__title`、`mockup--loading`、`screen`
- 屏幕 · 欢迎（`screens/welcome.css`）：`icon`、`mockup--welcome`、`screen`、`welcome__brand`、`welcome__content`、`welcome__corner`、`welcome__emblem`、`welcome__enter`、`welcome__eyebrow`、`welcome__features`、`welcome__hint`、`welcome__orbit`、`welcome__subtitle`、`welcome__title`
- 屏幕 · 登录（`screens/login.css`）：`btn--primary`、`icon`、`login__actions`、`login__alert`、`login__aside`、`login__aside-lead`、`login__aside-orbit`、`login__brand`、`login__card`、`login__card--error`、`login__feature`、`login__feature-sub`、`login__feature-text`、`login__feature-title`、`login__features`、`login__foot`、`login__foot-group`、`login__form-col`、`login__head`、`login__row`、`login__text`、`login__title`、`login__wrap`、`mockup--login`、`screen`
- 屏幕 · 主菜单（`screens/catalog.css`）：`app--menu`、`app--menu-empty`、`app__body`、`deck`、`deck-card`、`deck-card__body`、`deck-card__enter`、`deck-card__glyph`、`deck-card__inner`、`deck-card__kind`、`deck-card__meta`、`deck-card__no`、`deck-card__signature`、`deck-card__title`、`deck-card__top`、`deck__floor`、`deck__glow`、`deck__orbit`、`deck__stage`、`deck__tick`、`deck__ticks`、`icon`、`is-active`、`is-dragging`、`is-far`、`is-near`、`is-on`、`menu-empty`、`menu-empty__actions`、`menu-empty__core`、`menu-empty__eyebrow`、`menu-empty__features`、`menu-empty__orbit`、`menu-empty__text`、`menu-empty__title`、`menu-rail`、`menu-rail__fill`、`menu-rail__icon`、`menu-rail__item`、`menu-rail__list`、`menu-rail__name`、`menu-rail__no`、`menu-rail__track`、`menu__controls`、`menu__counter`、`menu__counter-sep`、`menu__eyebrow`、`menu__head`、`menu__heading`、`menu__hint`、`menu__hint-opt`、`menu__key`、`menu__main`、`menu__rail`、`menu__rail-foot`、`menu__title`、`mockup--catalog`
- 屏幕 · 漫游 / 任务 / 展示（`screens/roam.css`、`task.css`、`display.css`）：`btn`、`detail__actions`、`detail__row`、`hud__detail`、`hud__rail`、`hud__readout`、`hud__tips`、`mockup--display`、`mockup--roam`、`mockup--task`、`panel__head`、`task__readout`、`tips__answer`、`tips__text`

### 7.2 评审外壳类（仅 `mockups.html` / `spec.css`）

`frame`、`mock-body`、`mock-viewport`、`spec-bar`、`spec-bar__brand`、`spec-tabs`、`spec-tab`、`spec-bar__tools`、`spec-theme-label`、`spec-note`、`spec-note__item`、`spec-note__k`、`spec-note__v`、`is-active`（页签激活态）。这些类使用 `.spec-` / `.mock-` 前缀，不进入产品 CSS，不供后续阶段移植。

### 7.3 总览页类（仅 `index.html` / `overview.css`）

`icon`、`icon--sm`、`icon--lg`、`sprite`、`overview__bar`、`overview__brand`、`overview__brand-mark`、`overview__bar-actions`、`overview__main`、`overview__hero`、`overview__eyebrow`、`overview__title`、`overview__lead`、`overview__meta`、`overview__section`、`overview__section-head`、`overview__h2`、`overview__desc`、`overview__nav`、`overview__chip`、`overview__grid`、`overview__card`、`overview__card-head`、`overview__card-title`、`overview__card-id`、`overview__preview`、`overview__card-text`、`overview__links`、`overview__tag`、`overview__tag--muted`、`overview__swatches`、`overview__theme-demo`、`overview__theme-demo-title`、`overview__swatch-grid`、`overview__swatch`、`overview__swatch-chip`、`overview__swatch-chip--bg`、`overview__swatch-chip--deep`、`overview__swatch-chip--surface`、`overview__swatch-chip--text1`、`overview__swatch-chip--text2`、`overview__swatch-chip--brand`、`overview__swatch-chip--brandsoft`、`overview__swatch-chip--danger`、`overview__swatch-chip--line`、`overview__sample`、`overview__sample-panel`、`overview__sample-btn`、`overview__table-wrap`、`overview__table`、`overview__list`、`overview__foot`

## 8 评审脚本边界（`mockups.js`）

- 只做：URL 参数解析（`state` / `variant` / `shot` / `only` / `theme` / `float`）、帧选择与页签同步、主题切换与 `theme` 键持久化、轻提示显示/关闭、HUD 浮层初始化折叠按钮与折叠 / 再展开、帮助浮窗打开 / 折叠 / 再展开 / 关闭（焦点进入与归还、Esc 关闭）、目录抽屉开关（焦点进入与归还、Esc 关闭）、竖屏信息条/详情条展开（Esc 收起）、主菜单伪三维卡组切换。
- 主菜单卡组（#90）：12 张 `.deck-card` 仅保存相对当前卡的横 / 纵深 / Y 轴旋转 / 缩放与 `is-active` / `is-near` / `is-far`；左侧索引、底部刻度、当前序号与进度同步。支持点击索引 / 侧卡、上一张 / 下一张、← →、滚轮与指针左右拖拽；只改 DOM 状态与行内 transform，不绑定真实路由或数据。
- HUD 浮层折叠（#92）：`initHudFolds()` 给 `.hud__bar--left` / `.hud__bar--right` / `.tools` / `.hud__rail` / `.hud__readout` / `.hud__tips` / `.hud__detail` 加 `.hud-fold`，将原内容包进 `.hud-fold__body > .hud-fold__content`，并在头部 / 末尾生成 `.hud-fold__toggle`；`data-hud-fold='expanded'|'collapsed'` 控制状态，`aria-expanded` / `aria-controls` / `aria-label` 同步，折叠后正文设 `inert`。顶部栏与 tools 用横向列轨收缩，其余面板用纵向行轨与 width（`--hud-fold-w:212px`）收缩。只处理现有 DOM 的评审态，不改业务内容。
- 帮助浮窗折叠（#92）：三类场景共用 `.float-window`；`data-float-state='expanded'|'collapsed'` 控制 320px 展开态与 280px 紧凑胶囊；`is-entering` / `is-leaving` 配合 CSS 过渡完成打开 / 关闭；折叠后 `.float-window__body` 设 `inert`，折叠按钮同步 `aria-expanded` / `aria-controls` / `aria-label` 与「折叠 / 展开」文案；关闭过渡结束后用一次性 `setTimeout` 隐藏节点并重置为展开态。`?float=expanded|collapsed` 只直接设置评审 / 截图初始态：对可见 `roam` / `task` / `display` 帧的所有 `.hud-fold` 与 `.float-window` 统一置为对应状态，不改变默认（HUD 展开、帮助浮窗隐藏）与点击流程。
- 不做：任何网络请求、任何业务数据读写、任何步骤/计时/判定/计分逻辑、任何桥/CLI/Unity 调用、第二份数据源；不使用周期自动计时器或业务延迟回调，仅保留关闭过渡结束的一次性 `setTimeout` 收尾。
- 轻提示 Toast 无自动消失计时，仅通过关闭按钮收起；再次触发轻提示会更新文本；浮窗折叠、浮窗开关与抽屉用 `aria-expanded` 同步状态；`localStorage` 只允许 `theme` 键。
- 焦点与模态：HUD 折叠按钮为原生 `button`、带 `aria-expanded` / `aria-controls` / `aria-label`（折叠 / 展开 + 名称），折叠后正文 `inert` 不可聚焦、展开后恢复；浮窗打开时焦点进入浮窗（先落在折叠按钮），折叠时如焦点在正文内则回到折叠按钮，Esc/关闭后归还触发按钮，再打开回到展开态；竖屏抽屉关闭时 `visibility: hidden` 不可聚焦、打开时焦点进入、Esc 后归还；任务暂停/完成帧切入时初始焦点进入 `.state-card` 主按钮，背景 `.hud` 标记 `inert`；竖屏信息条展开/收起同步 `aria-expanded`。
- 无障碍与降级：卡组为原生 `button`，只有当前卡 `tabIndex=0`，其他卡 `tabIndex=-1` 且 `aria-hidden=true`（指针仍可点击侧卡切换）；当前卡 Enter / Space 触发占位轻提示；`prefers-reduced-motion` 下过渡停用但 3D 位置与内容保留。
- 动效与减少动效：`base.css` 在 `prefers-reduced-motion: reduce` 或 `[data-motion='reduced']` 下停用动画与过渡，令牌时长同步归零；内容与状态色保留。
- 静态审计（`verify-mockups.mjs`）：内联符号引用全部可解析且 82 个 symbol 全部来自 Lucide 1.94.0 manifest；无手绘 SVG path；全部样张文本无 emoji；两张实例图 SHA-256 与许可文件存在；98 组视口组合中所有帧复核图标、装饰与实例图主题匹配。视口检查同时验证 HUD 浮层之间无重叠（含 1024×768、竖屏）。浏览器交互复核另覆盖全部 26 个 HUD 浮层的折叠 / 再展开（width / 行轨或列轨 / 圆角 running transition）、aria / inert / 独立折叠、减少动效无过渡，并覆盖帮助浮窗开合 / 折叠 / 焦点归还与 `?float=` 全量复现。

## 9 本地复核命令

```powershell
# 仓库静态门禁（编码 / CRLF / 相对链接 / 必需文件 / 禁止入库项等）
node .github/scripts/check.mjs

# 浏览器复核（Node.js 22+，本机 Chrome/Edge；98 项视口/DOM 检查 + 105 项静态审计 / 交互 / URL / 离线 / float 过渡检查，共 203 项；
# 截图与结果写到已忽略的 .plan/vp/；不发起外部网络请求）
node .github/scripts/verify-mockups.mjs

# 重跑 1920×1080 截图（默认 12 帧 × 明暗两套，输出到 preview/，可用 -Frames / -Themes 取子集）
powershell -ExecutionPolicy Bypass -File docs/design/mockups/scripts/render-previews.ps1

# 示例：只重跑一个帧的深色截图
powershell -ExecutionPolicy Bypass -File docs/design/mockups/scripts/render-previews.ps1 -Frames catalog -Themes dark

# 重跑视口抽查截图（1024×768 与 720×1280 的 7 个主帧，dark）
powershell -ExecutionPolicy Bypass -File docs/design/mockups/scripts/render-previews.ps1 -OutDir preview/viewports -SizeTag '-1024x768' -Width 1024 -Height 768 -Themes dark -Frames @('loading-progress','welcome','login','catalog','roam','task','display')
powershell -ExecutionPolicy Bypass -File docs/design/mockups/scripts/render-previews.ps1 -OutDir preview/viewports -SizeTag '-720x1280' -Width 720 -Height 1280 -Themes dark -Frames @('loading-progress','welcome','login','catalog','roam','task','display')

# 重出 #92 Float 展开 / 折叠补充截图（3 场景 × 2 状态 × 2 主题 = 12 张，写到 preview/float/）
powershell -ExecutionPolicy Bypass -File docs/design/mockups/scripts/render-previews.ps1 -OutDir preview/float -Frames @('roam','task','display') -Themes @('dark','light') -FloatState expanded
powershell -ExecutionPolicy Bypass -File docs/design/mockups/scripts/render-previews.ps1 -OutDir preview/float -Frames @('roam','task','display') -Themes @('dark','light') -FloatState collapsed
```

- `render-previews.ps1` 固定传入 `--force-prefers-reduced-motion` 与 `--virtual-time-budget=3000`，让静帧避开动画中间态、等待脚本执行完成，提高可复现性；它覆盖的是 `prefers-reduced-motion: reduce` 分支，正常动效不体现在静帧中。Chrome 写盘进度在 stderr，脚本已做兼容处理并轮询落盘；本机用 PowerShell 5.1 实际跑通。
- `verify-mockups.mjs` 与样张目录分离，使用本机调试端口与 Chrome DevTools Protocol 做本地验证；它是工具脚本而非样张代码，不进入 `styles/index.css` 或产品构建。
- 断网或用 `file://` 直接打开 `index.html` / `mockups.html`；页面无 CDN、无外链字体、无外部图片、无控制台报错。
- 样张目录下检索 `fetch` / `XMLHttpRequest` / `WebSocket` / 外部 `http` 引用应无命中（README 徽章链接除外）；`tokens.css` 以外样式不应出现字面颜色、尺寸、阴影或时长。
- 视口矩阵建议：1920×1080、1440×900、1280×800、1024×768、1080×1920、720×1280；主题矩阵：每个主帧 × `light` / `dark`。本次走查证据记录在阶段 2 PR / issue 中。

## 10 已知限制与未决项

- **静态字体文件打包（#84 已拍板字体族，文件待许可）**：负责人 2026-12-23 拍板使用黑体（#84）；样张已以黑体字族 + 系统回退落地（`--font-sans`）；`tokens.css` 顶部以 CSS 注释保留 `@font-face` 占位骨架（`FrameworkHei`、`./fonts/FrameworkHei-Regular.woff2`、`font-display: swap`）。**尚未打包任何静态字体文件**；取得有明确许可的字体文件后，将文件放入 `styles/fonts/`、取消该注释并把 `'FrameworkHei'` 放到栈首即可。当前不声称已完成「打包静态字体文件」。
- **竖屏规则（#85 已确认）**：按负责人 2026-12-23 结论采用 `02-ui-mockup.md` §3.4 第 6 条拟定最低降级规则作为基线；样张按此实现 1080×1920 与 720×1280 竖屏布局（单列应用壳 + 可展开底部抽屉；沉浸页左右面板/工具/徽标/提示隐藏，保留标题栏、操作坞与可展开信息条）。后续评审如调整规则，按新结论同批更新方案与样张。
- **登录业务形态（#86 已关闭）**：本阶段 UI Mockup 只做静态视觉占位与错误态样式，不需要为登录考虑业务逻辑；是否需要登录、账号来源、错误与锁定策略不在样张内，不实现校验、认证或跳转。
- **展示模块布局（待阶段 3）**：画中画 / 全屏形态、Three.js / GLB / 贴图展示行为与面板位置属阶段 3；当前 `display` 以指定 `start-dark/light` 图作 Three.js 实例示意，只提供工具胶囊、模型信息面板与占位操作，不加载 three.js / GLB。
- **实例图是替代示意而非运行时**：`roam` / `task` / `task-paused` / `task-done`（Unity WebGL 示意）与 `display`（Three.js 示意）都按主题静态显示 `start-dark.webp` / `start-light.webp`，不启动 Unity、Three.js 或任何运行时；图片不代表最终场景或阶段 3 行为。
- **主菜单是静态样张原型**：`catalog` 的伪三维卡片轮转只做前端视觉与键盘 / 指针交互演示，不绑定真实模块数据、路由或权限；参考 Rehab 的无许可工程只提炼结构方法并重写。
- **Float 折叠为静态样张原型（#92）**：`roam` / `task` / `display` 的 HUD 浮层（顶部左右栏、tools、侧边 / 提示 / 详情面板）与帮助浮窗均可折叠并带过渡；HUD 默认展开，帮助浮窗默认隐藏并由帮助按钮打开。折叠只改评审 DOM 状态与 `inert`，不接真实帮助、设置或助手内容，不增加拖拽、停靠或业务状态。竖屏继续按 #85 的既有规则隐藏 float。
- **真实 3D 画面不套主题滤镜（阶段 3/4 约束）**：`data-theme` 只作用于界面层；真实 3D 画面接入后不调色、不加暗角或主题遮罩。当前 `.stage-layer` 的实例照片仅按主题切换本地资源、不套滤镜；任务暂停/完成态的 `.stage-layer` 压暗与 `.state-layer` 遮罩属于交互状态，不是主题滤镜。
- **CLI 状态（U-06）**：协议、端口、鉴权与开关键名未定；样张不画 CLI 专属状态，不定义协议或字段。
- **品牌与 Demo 内容（U-07）与 i18n（U-08）**：产品名、标题、品牌色终值、课程/项目/解剖/电路内容均为待定；样张只用占位文案，不做中英切换。
- **视觉与性能**：未做性能实测；浅色主题玻璃质感弱于深色（已通过面板描边、阴影与文字对比补齐可读性）。不支持 `backdrop-filter` 时，`fallback.css` 把全部玻璃/半透明表面（`.panel`、`.tools`、`.stage-badge`、`.caption`、`.dock`、`.toast`、`.hud-mobile-bar`、`.welcome__corner`、`.welcome__brand`、`.stage-hint`、`.deco-orbit__node`、`.stage-marker`）回退为不透明 `--c-surface`，`.state-layer` 去掉模糊并改用更实的遮罩底色；评审外层 `spec.css`/`overview.css` 各自提供同名回退。
- **截图范围与动效**：`preview/` 的 24 张主/子态截图为 1920×1080 静帧，`preview/viewports/` 的 14 张为 1024×768 / 720×1280 抽查静帧，`preview/float/` 的 12 张为 #92 三类场景 HUD 浮层 + 帮助浮窗的展开 / 折叠静帧；脚本以 `--force-prefers-reduced-motion` 生成，覆盖减少动效分支，展开 / 折叠 / 开合过渡本身由 `verify-mockups.mjs` 实测，不体现在静帧中。其余视口、交互与网络/异常记录由 `verify-mockups.mjs` 实测并记录在阶段 2 PR / issue。
- **不涉及**：不修改 `Assets/`、`Packages/`、`ProjectSettings/` 或任何 Unity 资产；不创建 Vite/Electron 工程或 `package.json`；样张只服务阶段 2 评审，后续移植以阶段 4 的 `web/src/styles/` 为唯一真源。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
