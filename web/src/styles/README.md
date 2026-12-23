# web/src/styles —— 阶段 3 产品样式（自阶段 2 样张移植）

本目录是界面模块的样式唯一来源。阶段 2 的静态样张 `docs/design/mockups/styles/` 自本阶段起转为评审存档；产品页面只引用本目录的 `index.css`，不复制第二份样式，也不在 JS 里注入全局 `<style>`。

## 分层与入口

[index.css](./index.css) 按与样张相同的分层顺序 `@import`：

1. `tokens.css`：**唯一允许出现颜色 / 尺寸 / 阴影 / 时长等字面量的文件**（以及本阶段新增的 `@font-face`）。明暗两套语义色写在 `[data-theme='light']` / `[data-theme='dark']`，选择器不绑定 `:root`；变量名与阶段 2 一致。
2. `base.css`：标签级复位、焦点可见、滚动条、`prefers-reduced-motion` / `[data-motion='reduced']`。
3. `layout.css`：整窗一屏、应用壳三行、舞台最底层、HUD 锚点、宽高比 / 宽度 / 高度断点、竖屏降级（#85）。
4. `components/*.css`：`panel`、`control`、`topbar`、`tree`、`detail`、`stage`、`dock`、`state`、`dialog`、`hud-fold`、`toast`、`statusbar`、`deco`、`instance`（14 个文件，与样张一致）。
5. `screens/*.css`：`loading`、`welcome`、`login`、`catalog`、`roam`、`task`、`display`（7 个状态页）。
6. `fallback.css`：不支持 `backdrop-filter` 时把玻璃表面回退为不透明面。

评审外壳 `spec.css` / `overview.css`（`.spec-*`、`.overview__*`）未移植；`mockups.html` 本身未复制。

## 自阶段 2 样张的移植差异（全部记录于此）

样式文件自 `docs/design/mockups/styles/` 逐字节复制后，仅做以下修改；**没有新增令牌、没有第二套令牌表**，除 `tokens.css` 外未增加颜色 / 尺寸 / 阴影 / 时长字面量（新增规则全部使用 `var(--*)`、`color-mix()` 与结构值 `0` / `100%` / `1fr` / 角度）。

| 文件 | 改动 | 原因 |
| --- | --- | --- |
| `tokens.css` | 文件头注释改为阶段 3 说明；把顶部注释形态的 `FrameworkHei` 占位替换为 3 组真实 `@font-face`（`Noto Sans SC`，400/500/700，`./fonts/*.woff2`，`font-display: swap`）；`--font-sans` 首位加入 `'Noto Sans SC'`，其余回退栈与所有令牌变量名不变 | #84 黑体 + 静态字体自托管落地（#37） |
| `layout.css` | 末尾追加「阶段 3 产品层补充」：`.ui-root`（`mountUi` 的挂载根获得整窗高度，`#app-root` 由此撑满视口）；`.stage-layer--host` / `.host-placeholder*`（漫游、任务的 Unity 宿主占位区） | 阶段 3 界面需要真实挂载根与宿主占位；样张用 `.mock-viewport` 固定定位，不复用评审外壳 |
| `screens/welcome.css` | 追加 `.welcome__actions`（主次按钮并排布局）、`.welcome__secondary` 最小宽度、覆盖 `.welcome__enter` 的顶部外边距 | 欢迎页新增「登录占位」次按钮（任务要求主次按钮分别进入 catalog / login） |
| `screens/catalog.css` | 追加 `.menu-demo*`（侧栏「演示导航」按钮组，2 列网格）与 `.menu__main > .menu-empty`（搜索无结果时在主线区域复用空态视图） | 在界面内可达登录、漫游、任务等状态；搜索过滤后的空结果可见 |
| `screens/display.css` | 追加 `.display-stage`（隐藏舞台层的网格/柔光伪元素，避免盖住展示模块的 canvas）、`.display-layer`（加载 / 错误 / 空条目遮罩，由 `data-display-state` 控制显示）、`.display-card`、`.display-loading-spin`、`.display-switcher`、未就绪时缩放/重置控件禁用态 | 展示模块把真实 `canvas.display-canvas` 挂载到 `[data-display-host]`；加载、错误、空条目需要可见且不白屏 |

未移植样张的实例图片 `assets/images/start-dark.webp` / `start-light.webp`（以及其 MIT 许可文本）：阶段 3 的漫游 / 任务舞台按设计使用 `.host-placeholder` 宿主占位，展示使用展示模块的真实 canvas，页面均不使用 `.stage-layer--instance` / `.instance-photo`。`components/instance.css` 作为 `components/*` 的一部分原样移植，当前无页面引用它；如需清理，应在后续批次同时从样张与本目录移除。

## 令牌使用规则（延续阶段 2）

- `tokens.css` 是唯一令牌源；`base.css`、`layout.css`、`components/*`、`screens/*`、`fallback.css` 只引用 `var(--*)` 或基于令牌的派生计算。阶段 3 未新增任何令牌。
- 明暗差异只由 `[data-theme='light']` / `[data-theme='dark']` 两组变量切换；`mountUi` 把 `data-theme` 同时写到 `document.documentElement` 与挂载根；真实 3D 画面（展示 canvas）不套主题滤镜，`data-theme` 只作用于界面层。
- 响应式断点沿用样张：宽高比 `17/10`、`29/20`，宽度 `1280 / 1080 / 860`，高度 `700px`，竖屏 `(orientation: portrait), (max-aspect-ratio: 1/1)`。竖屏规则为 #85 已确认的拟定最低规则：应用壳单列 + 侧栏抽屉；沉浸页左右面板 / 工具 / 徽标 / 提示默认隐藏，保留标题栏、操作坞与可展开信息条，不横向滚动。
- 减少动效：`prefers-reduced-motion: reduce` 或 `[data-motion='reduced']` 下时长令牌归零且停用动画 / 过渡，状态、内容与折叠能力保留。

## 字体

- 自托管 Noto Sans SC（OFL 1.1）的 `chinese-simplified` 子集 400 / 500 / 700，文件、许可全文、来源包、SHA-256 与验证方式见 [fonts/README.md](./fonts/README.md)。
- `tokens.css` 的三组 `@font-face` 均为相对 URL（`./fonts/...`），离线可用；不引用外网。

## 图标与许可

- 图标：Lucide 1.94.0（ISC；部分图标源自 Feather，MIT）。82 个 `<symbol>` 由 `docs/design/mockups/mockups.html` 原样提取到 [web/src/ui/icons.js](../ui/icons.js)，由 `mountUi` 注入一次 `svg.sprite`；页面只通过 `<svg class="icon"><use href="#i-*"></use></svg>` 引用，不使用 emoji，不手绘路径。许可全文：[licenses/Lucide-ISC.txt](./licenses/Lucide-ISC.txt)；id 对照见 `docs/design/mockups/assets/icons/lucide-icons.json`。
- 字体：Noto Sans SC，OFL 1.1，许可全文 [fonts/LICENSE](./fonts/LICENSE)，来源与哈希 [fonts/README.md](./fonts/README.md)。
- 本目录未引入 Lucide 之外的图标包、字体或图片；阶段 2 样张的 `start-*.webp` 与 `Grand-View-Garden-MIT.txt` 未复制到产品目录。

## 本地验证

- 无头 Chrome（`--headless=new`、`--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"`）下 `document.fonts` 的 `Noto Sans SC` 400/500/700 均为 `loaded`，`CSS.getPlatformFontsForNode` 返回 `isCustomFont=true`；所有请求均在 `http://127.0.0.1:4173/`，无外网请求。
- 1920×1080、1024×768、720×1280 下七个状态与子态无横向滚动、关键元素在视口内；竖屏 HUD 面板隐藏、信息条可展开；1024×768 下读数/详情面板按断点收起。
- 完整命令、逐项结果与截图见 [web/src/ui/README.md](../ui/README.md)。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
