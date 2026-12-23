# web/src/ui —— 阶段 3 界面模块（七状态外壳 + 展示装配）

本目录实现 GitHub issue #37 的界面模块与 #43 的界面部分：在阶段 2 令牌 / 组件皮肤 / 布局骨架上，做出可交互的七状态界面外壳，并消费 `Assets/StreamingAssets/Data/` 的两份数据与 `web/src/display/index.js` 展示模块。原生 ESM、无构建、无第三方运行时依赖（除展示模块内部的 three vendor）。

- 入口：`web/src/ui/index.js`，导出 `mountUi(root, options)`（见下）。
- 样式：`web/src/styles/index.css`（见 [styles/README.md](../styles/README.md)）。
- 数据：`Assets/StreamingAssets/Data/ui-content.json`（界面文案）与 `display-items.json`（展示条目，展示模块共用同一份）。
- 边界：只经 `../shared/index.js` 与 `../display/index.js` 入口引用；不写 StreamingAssets（只读 GET）；不调用 Unity / CLI / 桥；不实现步骤条件 / 状态机 / 任务推进 / 电业务；登录只做中性视觉占位与错误态（#86）；不创建 Vite 工程、`package.json`、`node_modules`、`dist`。

## 1. 文件结构

```text
web/src/ui/
  index.js          # mountUi 控制器：数据加载、状态机、主题、事件、展示模块装配/释放
  content.js        # ui-content.json 结构校验、display-items.json items 归一化（失败抛 Stage3Error）
  dom.js            # HTML 转义 esc()、Lucide 图标引用 icon()（仅允许 sprite 内 id）
  icons.js          # 82 个 Lucide symbol 的 sprite（自阶段 2 mockups.html 原样提取）
  interactions.js   # 共用交互：轻提示、HUD 浮层折叠、帮助浮窗开合/折叠、抽屉、竖屏信息条、Esc
  pages/
    shared.js       # 共用片段：toast / 主题按钮 / 品牌行 / 装饰轨道 / 帮助浮窗 / tools / 特征胶囊 / 操作按钮
    loading.js      # loading / progress | failed
    welcome.js      # welcome
    login.js        # login / default | error（纯视觉占位）
    catalog.js      # catalog：索引轨 + 伪三维卡组 + 搜索 + 空态/错误态 + 状态演示导航
    roam.js         # roam：HUD 外壳 + [data-roam-host] 宿主占位
    task.js         # task：running | paused | done 静态外壳 + 状态卡 + [data-task-host]
    display.js      # display：展示页 DOM、状态遮罩、详情、控件映射（canvas 由展示模块挂入 [data-display-host]）
    content-error.js# ui-content.json 不可用时的兜底错误屏（唯一含固定中文提示的模板）
```

样式文件与字体 / 图标许可见 [styles/README.md](../styles/README.md)、[styles/fonts/README.md](../styles/fonts/README.md)、[styles/licenses/Lucide-ISC.txt](../styles/licenses/Lucide-ISC.txt)。

## 2. Controller API（最终形态）

```js
import { mountUi } from './web/src/ui/index.js';
const ui = mountUi(root, { baseUrl?, preview?, initialState? });
```

`mountUi` 同步返回 controller；内部异步读取 `ui-content.json` 与 `display-items.json` 并渲染首次页面。`ready` 在初始内容加载并完成首次页面渲染后 resolve（初始状态为 `display` 时还等待展示模块首次 `mount` 落定）；即使数据加载失败也 resolve，不产生 unhandled rejection。`preview` 只是预览入口传入的标记，行为一致。

| 成员 | 说明 |
| --- | --- |
| `ready: Promise<snapshot>` | 首次渲染完成；resolve 值为快照（失败也 resolve） |
| `openState(state, { variant?, itemId? } = {}) → Promise<snapshot>` | 切换并渲染状态；未知 state 回退 `welcome`；`display` 会创建展示模块并等待首次 mount 落定（ready / error 均返回） |
| `openDisplay(itemId?) → Promise<snapshot>` | 进入 display 并打开指定条目；已处于 display 时直接调用展示 controller 的 `open(itemId)`；不传 itemId 时用当前条目或第一条目 |
| `getState() → string` | 当前主状态（`loading` / `welcome` / `login` / `catalog` / `roam` / `task` / `display`） |
| `getTheme() → 'dark' \| 'light'`、`setTheme(theme) → theme` | 写 `data-theme` 到挂载根与 `document.documentElement`，持久化 `localStorage.theme`；非法值忽略；触发 `themechange` |
| `on(event, handler) → unsubscribe` | `statechange`（`{state, variant, previousState, previousVariant}`）、`themechange`（`{theme, previousTheme}`）、`displaychange`（展示状态载荷）、`viewportchange`（`{width,height,orientation,reducedMotion}`） |
| `getSnapshot() → 纯 JSON 对象` | `{ state, variant, theme, contentReady, error: {code,message}\|null, display: <display 快照或 null>, viewport: {width,height,orientation,reducedMotion}, activeItemId, itemsCount, itemsError, contentError }` |
| `getDisplay() → 展示 controller \| null` | 仅处于 display 且展示模块已创建时非空；离开后为 null |
| `retry() → Promise<snapshot>` | 重新读取两份数据并重渲染当前状态（错误态重试按钮走此路径） |
| `destroy()` | 幂等：销毁展示 controller（释放 WebGL / canvas / 监听）、卸载页面与交互定时器、移除 window/document 监听、清空挂载根 |

初始状态优先级：URL `?state=&variant=&item=` > `options.initialState` > 默认 `welcome`；URL 中未知 state 回退 `welcome`。主题优先级：URL `?theme=`（不落盘）> `localStorage.theme` > `prefers-color-scheme` > `dark`；只有 `setTheme()` 才写入 `theme` 键。`?item=` 只在 display 初始状态使用（优先于首个条目）。

## 3. 七状态覆盖与交互

| 状态 | 子态 | 数据来源 | 主要交互 |
| --- | --- | --- | --- |
| `loading` | `progress`（默认）/ `failed` | `loading.progress` / `loading.failed` | 环形进度 + 进度条 + 状态文案；「进入主菜单」「重新载入界面数据」；失败子态「重试（重新读取界面数据）」「前往欢迎页」。仅界面状态演示，不接真实 WebGL 加载器 |
| `welcome` | — | `welcome.*` | 主按钮进入 `catalog`，次按钮进入 `login`；右上角主题切换；品牌徽章 / 轨道装饰 / 特征胶囊；底部提示 |
| `login` | `default` / `error` | `login.*` | 两个字段仅作中性占位；主按钮只弹「仅界面演示」轻提示（不校验、不认证、不跳转）；「查看错误态 / 返回默认态」切换静态样式；错误子态有顶部提示条与字段级错误；「返回欢迎页」 |
| `catalog` | `default` / `empty`（数据为空或搜索无结果）/ `error`（display-items.json 读取或校验失败） | `catalog.*` + `display-items.json.items` | 按 items 生成左侧索引轨 + 伪三维卡组 + 底部刻度；点击当前卡 / 点击侧卡 / 索引轨 / 上一张下一张 / `←` `→` 键 / 滚轮 / 指针左右拖拽切换；搜索框按标题/副标/分类过滤并在无结果时显示空态；空态/错误态有重试与清除搜索；侧栏「演示导航」可到欢迎页 / 登录 / 漫游 HUD / 任务 HUD；主题切换 |
| `roam` | — | `roam.*` | `[data-roam-host]` 舞台宿主占位（不含 Unity 壳）；顶部左右栏、tools、位置列表、信息面板、提示面板、底部提示、操作坞；6 个 HUD 浮层均可折叠 / 再展开（`aria-expanded` + `inert`）；帮助浮窗打开 / 折叠 / 展开 / 关闭 / Esc / 重开恢复展开；竖屏信息条与 Esc 收起；返回主目录 |
| `task` | `running` / `paused` / `done` | `task.*` | 与漫游同一套 HUD + 步骤轨 / 读数 / 提示 / 字幕 / 操作坞 / 帮助浮窗（仅 running）；`running` 6 个 HUD 浮层可折叠；`paused` / `done` 显示 `.state-layer` 状态卡、背景 HUD `inert`、初始焦点在状态卡主按钮；暂停卡主按钮仅切换到 running 静态变体，完成卡次按钮返回目录。**不实现**步骤条件、步骤状态机、任务推进或计分 |
| `display` | 加载 / 就绪 / 错误 / 条目为空 / 展示模块未就绪 | `display.*` + `display-items.json.items` + 展示模块快照 | 见 §5 |

公共交互：轻提示（`data-action="toast"`，不自动消失，可用关闭按钮收起）；主题切换按钮在欢迎、登录、目录、漫游、任务、展示页可用；`Esc` 关闭当前页的帮助浮窗 / 抽屉 / 信息条；所有按钮为原生 `button` 且保留 `:focus-visible` 轮廓（`base.css`）；无 emoji，图标只用 Lucide sprite。

## 4. 数据 schema 摘要

### 4.1 `Assets/StreamingAssets/Data/ui-content.json`（`schemaVersion: 1`）

UTF-8 无 BOM、LF、小写英文文件名；经 `shared.fetchJsonData('ui-content.json', { baseUrl })` 读取（内部 `validateSchemaVersion`），再由 `content.js` 的 `validateUiContent` 校验必需分组与关键字段，不合法即抛 `Stage3Error('CONTENT_INVALID', …)`。

| 顶层键 | 用途 / 关键字段 |
| --- | --- |
| `schemaVersion` | `1` |
| `meta` | `stage`、`version`、`build`、`copyright`（版本/阶段占位信息） |
| `common` | `themeToggle`、`dismissToast`、`toastDefault`、`fold`、`unfold`、`foldFloat`、`unfoldFloat`、`closeFloat`、`help`、`close`、`back`、`retry` 等通用文案 |
| `contentError` | `title`、`text`、`retry`（内容不可用时的兜底文案元数据；实际兜底屏在 `pages/content-error.js`） |
| `loading` | `progress{ brandTitle, brandSub, eyebrow, title, text, ringValue, ringLabel, features[], progressLabel, statusText, statusValue, actions[], footLeft[], footRight[] }`；`failed{ …, code, actions[] }` |
| `welcome` | `brandTitle, brandSub, watermark, eyebrow, title, subtitle, enter{label,icon,to}, secondary{…}, features[], hint` |
| `login` | `brandTitle, brandSub, brandSubError, asideAria, asideLead, features[], title, text, textError, formAria, fields[{id,label,icon,type,placeholder}], remember, help, toggleError, toggleDefault, primary{label,icon}, primaryError{…}, primaryToast, primaryErrorToast, secondary{…}, alert, fieldError, foot` |
| `catalog` | `brandTitle, brandSub, brandSubEmpty, drawerOpen, drawerClose, searchLabel, searchPlaceholder, indexTitle, indexAria, eyebrow, title, avatar, cardEnter, cardKindFallback, cardMetaFallback, railPosition, hints[], moreActions[], status{version,source,state}, empty{eyebrow,title,text,actions[],features[]}, error{…}, demoNav{title,aria,items[{label,icon,to}]}` |
| `roam` | `title, sub, badge, backLabel, topActions[], tools[], rail{aria,title,hint,groupTitle,items[],itemToast,footLabel,footValue,progress}, readout{aria,title,hint,rows[],text}, tips{aria,kind,tag,title,text,action}, hint, dockAria, dock[], dockPrimary, mobile{text,expand,collapse}, float{name,eyebrow,text,ok}, host{title,text}` |
| `task` | `title, sub{running,paused,done}, badge, backLabel, topActions[], resume, timer, tools[], rail{aria,title,progressLabel,progressValue,progressDoneValue,steps[],meta{done,current,paused,todo}}, readout{aria,title,hints,number,unit,range,legend[],rows[]}, tips{…,tags,texts,answer,action}, captions{running,paused,done}, dock, dockPrimary{running,paused,done}, mobile{texts,expand,collapse}, stateCards{paused{icon,title,text,meta,primary,secondary}, done{…}}, float, host` |
| `display` | `title, sub, badge, backLabel, moreLabel, moreToast, toolsAria, tools[], infoTitle, infoTag, status{idle,loading,ready,error,released,empty}, loading{icon,title,text,meta}, error{icon,title,text,meta,retry,catalog}, missing{…}, noItems{…}, detail{…,reset,catalog}, hint, dockAria, dock{zoom-out,reset,help,primary}, mobile, float, toasts{ready,resetDone,notReady,unavailable}, stageLabel` |

显示约定：

- 数组项 `{icon, …}` 的图标 id 必须属于 `icons.js` 的 82 个 Lucide symbol，`dom.icon()` 对非法 id 回退 `i-circle`。
- `actions[]` 的 `action` 支持 `state:<name>`、`reload`、`retry`、`clear-search`、`task-variant:<variant>` 等串（由对应模板 / 控制器解释）。
- 模板中不含大段业务可见文案；固定中文仅保留在结构性 `aria-label` / `title`（如 HUD 折叠名称）以及 `content-error.js`（ui-content 不可用时必须有无数据的兜底屏）中。其余全部来自 ui-content.json / display-items.json，并经 `esc()` 转义。
- 应用不写 `ui-content.json`；唯一用户态持久化是 `localStorage.theme`。

### 4.2 `display-items.json`（展示模块与界面共读）

界面用 `shared.fetchJsonData('display-items.json')` 读取（`schemaVersion` 必须为 1），`normalizeDisplayItems` 校验 `items` 为数组、每项 `id` 为非空唯一字符串，容错归一化 `title / subtitle / category / summary / highlights[]`（缺失时回退 id / 空串），其余字段（`glb`、材质与贴图等）由展示模块消费。界面不复制该文件，也不定义第二份条目索引。

失败处理：

- `ui-content.json` 缺失 / HTTP 失败 / 非法 JSON / `schemaVersion` 不符 / 结构不合法 → `contentReady=false`，`snapshot.error={code,message}`，所有状态渲染兜底错误屏（`data-frame="content-error"`，含错误代码与「重新加载界面数据」）。
- `display-items.json` 缺失 / 校验失败 → `snapshot.itemsError`（并体现在 `snapshot.error`）；`catalog` 进入 `error` 变体（可见错误壳 + 重试 / 前往欢迎）；`display` 显示错误遮罩 + 重试（不创建 canvas、不白屏）。重试重新读取两份数据。

## 5. 展示模块集成（`web/src/display/index.js`）

- 入口只经 `import('../display/index.js')`（动态 import，失败不产生未捕获异常）取 `createDisplayModule`；控制器按契约只使用 `mount(container,{itemId})`、`open(itemId)`、`retry()`、`destroy()`、`resetView()`、`zoomBy(steps)`、`on('statechange', handler)`、`getSnapshot()`。
- DOM：`<div class="stage-layer display-stage" data-display-host role="region" aria-label="…">` 是 J5 式挂载容器；展示模块直接在容器内创建/复用 `canvas.display-canvas`（填满容器）；`stage-layer` 是 HUD 之下最底层，`.display-stage::before/::after` 关闭网格/柔光伪元素以免盖住 canvas，不套主题滤镜。
- 生命周期：进入 display → 创建 controller → 订阅 `statechange` → `mount(host, { itemId })` → 用返回快照更新 UI；`openState()` / `openDisplay()` 会等待这次 mount 落定（ready 或 error）。离开 display（任何 `openState` 非 display、`openDisplay` 重建前、`destroy`）→ 先调用 controller `destroy()`（移除 canvas、监听、释放 GPU）并丢弃引用，再替换 DOM；过期回调按 `renderToken` / `controller` 引用丢弃。再次进入重新创建 controller 与 canvas；实测无重复 canvas / 监听。
- 页面状态（`data-display-state` 与 `.display-layer` 遮罩）：`loading`（初始 / 切换条目时「正在载入展示条目…」）、`ready`（遮罩隐藏、详情与控件可用）、`error`（展示模块 `state=error`，卡片显示 `error.code`/`error.message` 摘要 + 「重试当前条目」「返回目录」）、`empty`（无条目）、`missing`（展示模块入口不可用，含「重试加载展示模块」「返回目录」）。
- 控件映射：顶部返回 → `catalog`（触发 `destroy`）；tools 与操作坞「放大 / 缩小」→ `display.zoomBy(±1)`；「重置视角」→ `display.resetView()`；详情「重置视角」「返回目录」；`select[data-display-switch]` → `display.open(id)` 并更新标题/说明/亮点/元信息；错误卡「重试当前条目」→ `display.retry()`，无 controller 时回退为重新读取界面数据。非 ready 时缩放/重置按钮设为 `disabled` 并给出轻提示说明。
- 详情数据：优先取界面侧已读取的 `display-items.json` 条目的 title / subtitle / category / summary / highlights；条目找不到时用 `display.title`、`detail.*Fallback` 等数据文案；展示状态标签取自 `display.status`。

## 6. 响应式 / 竖屏 / 减少动效

- 全部沿用 `tokens.css` 的断点（宽高比 17/10、29/20；宽度 1280 / 1080 / 860；高度 700px；竖屏 `orientation: portrait` 或 `max-aspect-ratio: 1/1`）。
- 1920×1080：漫游 / 任务显示 rail + readout + tools + dock；display 显示 detail + tools + dock；catalog 显示侧栏。
- 1024×768：读数 / 详情面板按断点隐藏；步骤轨 / 信息（roam rail）/ tools / dock 保留；catalog 侧栏保留。
- 720×1280（#85）：沉浸页 rail / readout / detail / tools 等隐藏，保留标题栏（左侧返回 + 标题、右侧更多）、操作坞、一条可展开信息条（展开 `.hud__tips` 或 `.hud__detail`，`Esc` 收起）；catalog 为单列，侧栏收进底部抽屉（`data-drawer="open"`，`Esc` 收起）；无横向滚动。
- `prefers-reduced-motion: reduce`（或 `[data-motion="reduced"]`）：时长令牌归零、动画 / 过渡停用，状态、内容与折叠能力保留；`mountUi` 的 viewportchange 会反映 `reducedMotion`。

## 7. 本地验证（无头 Chrome 实测）

环境：Windows，Node v24.19.0，Chrome `C:\Program Files\Google\Chrome\Application\chrome.exe`，无头 `--headless=new` + CDP（`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`，`--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"` 切断外网解析）。临时脚本与结果在 `.plan/ui-scripts/`、`.plan/ui-verify/`（已被 gitignore，不入库）。

命令：

```powershell
node web/preview/serve.mjs --port 4173
node .plan/ui-scripts/verify-ui.mjs > .plan/ui-verify/verify-run-4.log 2>&1
```

最近一次结果（`verify-run-4.log` / `verify-result.json`）：**118 项全部通过，0 失败**。覆盖：

- 启动：`ready` resolve、初始 welcome 渲染、`ui-root`、`data-theme` 写入根与 documentElement、82 个 symbol sprite、仅本地请求。
- 七状态 + 子态共 11 项逐一 `openState` 可达、非空、可返回欢迎页；未知 state 回退 welcome；`statechange` / `themechange` 载荷与退订生效。
- 主题：`setTheme(light)` 写两处 `data-theme` 与 `localStorage.theme`，`--c-bg` 实际变化，非法值忽略；`?theme=light` 初始覆盖但不落盘；`?state=task&variant=done` 初始复现。
- 字体：`document.fonts` 中 `Noto Sans SC` 400/500/700 三个 face 均 `loaded`、`display=swap`；`--font-sans` 以 `"Noto Sans SC"` 开头并保留系统回退；`.woff2` 请求只来自 `http://127.0.0.1:4173/src/styles/fonts/`，无外网请求；`CSS.getPlatformFontsForNode` 对中文标题、正文、按钮均返回 `isCustomFont=true`（Noto Sans SC）。外网域名被解析阻断时仍正常渲染。
- 交互：欢迎主/次按钮 → catalog / login；登录主按钮只弹演示提示且不跳转，错误子态样式可见，次按钮返回 welcome；漫游 6 个 HUD 浮层逐个折叠/再展开（aria + inert）；帮助浮窗打开/折叠/展开/关闭/Esc/重开恢复展开；轻提示；任务 6 个浮层、暂停态状态卡 + HUD inert + 初始焦点、暂停→running 静态变体、完成卡→目录。
- 目录（真实 `display-items.json`，2 个条目）：卡片 / 索引轨数量与数据一致；下一张、`ArrowRight`（2 项时环绕到 01）、索引轨切换；搜索无结果显示空态、清除搜索恢复；点击当前卡进入 display。
- 展示联调：`glow-crystal` → display `state=ready`、`canvas.display-canvas` 1 个且尺寸 1920×1080、遮罩隐藏、详情标题「辉光晶簇」；放大 38→34、缩小回 38、连放两次 →30、重置回 initialFov 38；缩小 38→42 后重置 38；下拉切换到 `ember-bloom` 后仍只有 1 个 canvas 且标题更新；返回目录后 `getDisplay()===null`、`display===null`、canvas 数为 0；再次 `openDisplay` 仅 1 个 canvas；不存在的条目 → `ITEM_NOT_FOUND` 可见错误态 + 重试，再开有效条目恢复 ready；`?state=display&item=glow-crystal&theme=light` 初始复现；GLB 404（CDP 拦截）→ 展示模块 `MODEL_HTTP`、界面错误卡可见且可重试，解除拦截后点「重试当前条目」回到 ready、仅 1 个 canvas。
- 响应式：1920×1080、1024×768、720×1280 三视口 × 7 主状态：`documentElement.scrollWidth` / `body.scrollWidth` 不超过视口、无横向滚动条、所检查的可见面板/按钮/卡片均在视口内；1920 面板展开、1024 读数/详情按断点隐藏、720 竖屏 HUD 隐藏与标题栏/操作坞/信息条保留、catalog 竖屏侧栏隐藏且抽屉按钮可见；竖屏信息条展开/收起、display 信息条展开详情、目录抽屉展开（矩形在视口内）/Esc 收起；`prefers-reduced-motion` 时长令牌 0ms / transition 0s。
- 数据驱动与错误态（CDP Fetch 拦截，不改磁盘数据）：`ui-content.json` 404 → `DATA_HTTP`、`schemaVersion:2` → `SCHEMA_UNSUPPORTED`、`{schemaVersion:1}` → `CONTENT_INVALID`，均 `contentReady=false`、渲染 `content-error` 兜底屏（含错误代码与重试）；解除拦截点重试后重新读取成功并渲染 welcome；正常流程（注入前）无 console error / 未捕获异常 / 非预期失败请求（`diag-01` 为空数组）。
- 截图：36 张（11 个状态/子态 × 明暗两套 @1920×1080；7 主状态 dark @1024×768 与 @720×1280），保存于 `.plan/ui-verify/shots/`，未入库。
- `destroy()` 幂等：页面清空、`getDisplay()===null`、残留监听不再抛错。

关于“断网”：通过 Chrome `--host-resolver-rules` 让除 `127.0.0.1` 外的主机全部解析失败，页面在只允许 localhost 的条件下完整加载（包括 3 个 woff2），网络日志中无任何外网 URL；`CSS.getPlatformFontsForNode` 证明中文实际由自托管 Noto Sans SC 渲染。未做“连 localhost 一并断网后重载”的测试（那样页面自身无法加载）。

## 8. 已知限制 / 未验证

- 阶段 3 的 `loading` 进度数值（64%）与阶段文案是界面状态演示，不接真实 WebGL 加载进度；真实运行时加载归阶段 4/Unity。`roam` / `task` 的舞台只是 `[data-roam-host]` / `[data-task-host]` 宿主占位，不含 Unity 画布或漫游相机/碰撞逻辑；阶段 3 Web 侧的漫游接入留待阶段 4 联调。
- `task` 的 `paused` / `done` 是静态可切换变体（用于界面评审与状态卡布局），不是步骤状态机；没有步骤条件、跳转、计时、计分或电业务字段。
- 登录只做中性占位与错误态视觉（#86），输入框不校验、不认证、不保存账号。
- 展示模块的模型/贴图加载、FOV、释放逻辑由展示模块自身验证（不属于界面模块）；界面侧验证了挂载、状态订阅、错误重试、切换与销毁联动。展示模块加载时浏览器若找不到其入口文件，动态 import 的网络失败可能出现在浏览器网络日志中；正常存在入口时无此问题。
- 视觉与性能：未做真机 WebGL 性能 / 内存测量；展示 canvas 在 720×1280 竖屏也能自适应（展示模块按容器尺寸），但未测更多移动端尺寸（如 360×640）。1080×1920 未单独截图（与 720×1280 同为竖屏规则，已测 720×1280）。
- 阶段 2 样张的 `start-*.webp` 实例图与许可未复制到产品目录；`components/instance.css` 随 components 整目录移植但当前无页面引用（见 [styles/README.md](../styles/README.md)）。
- 本模块不修改 `web/src/display/**`、`web/src/shared/**`、`web/preview/**`、`Assets/Scripts/**`、`docs/**`、`.github/**`；新增的 `Assets/StreamingAssets/Data/ui-content.json` 的 `.meta` 由 Unity/lead 统一生成（本次工作不动 `.meta`）。
- 静态门禁：本次收尾时本地 `node .github/scripts/check.mjs` 通过（`1690 checks passed`）；`Assets/StreamingAssets/Data/ui-content.json.meta` 由 lead / Unity 统一生成，界面模块未手写或修改任何 `.meta`。行文中的 `.plan/` 脚本、日志与截图均已被 gitignore，不入库。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
