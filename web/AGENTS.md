# web/AGENTS.md

本文件是 `web/` 的唯一局部手册；全局规则见根 [AGENTS.md](../AGENTS.md)，阶段 3 设计与验收见 [docs/design/03-non-electrical-business.md](../docs/design/03-non-electrical-business.md) §3.3、§3.4、§3.8、§3.9，阶段 4 交接见 [docs/design/04-web-baseline.md](../docs/design/04-web-baseline.md) §3.2、§4.4。

## 当前状态（2026-12-23，阶段 3 非电业务）

- `web/` 是唯一 Web 目录；阶段 3 落盘原生 ES module（`.js`）模块与静态预览，仍**没有** Vite 工程、`package.json`、`node_modules`、`dist` 或构建步骤；Vite + TypeScript 壳与 Electron 宿主归阶段 4，原位接管本目录源码。
- 目录：

```text
web/
  AGENTS.md                      # 本文件
  preview/
    index.html                   # 阶段 3 静态预览页（站点根提供，不进入产品构建）
    preview.js                   # 预览装配脚本：import { mountUi } from '../src/ui/index.js'
    serve.mjs                    # 零依赖只读预览服务：/ → preview，/src/ → src，/StreamingAssets/ → Assets/StreamingAssets
  src/
    styles/                      # 自阶段 2 移植的产品样式：tokens.css（唯一令牌源）、components/、screens/、fonts/、licenses/
    ui/                          # 界面模块入口 index.js（mountUi）：七状态静态外壳、主题、响应式、挂载展示画中画
    display/                     # 展示模块入口 index.js（createDisplayModule）：Three.js 画中画、GLB + 四类贴图、旋转/重置/FOV 缩放
      vendor/three/              # three@0.188.0（MIT）本地 vendor 与许可/来源说明，离线可用
    shared/                      # 入口 index.js：相对 StreamingAssets URL、JSON 读取与 schemaVersion 校验、错误与释放辅助
  tools/display/                 # 展示条目原创程序化资产（GLB/贴图）离线生成脚本，仅开发工具，不进运行时
```

- 阶段 3 模块边界：界面/展示/共享之间只经各自 `index.js` 入口引用；业务数据在 `Assets/StreamingAssets/Data/`（`ui-content.json`、`display-items.json`），不在此目录复制 Data；展示资产在 `Assets/StreamingAssets/Display/`。
- 静态预览：`node web/preview/serve.mjs --port 4173` 后打开 `http://127.0.0.1:4173/`。`serve.mjs` 只作阶段 3 预览工具，不进入产品入口与 `web/dist`；阶段 4 dev 中间件落地后由后者接管开发期映射。

## 局部规则

1. **不提前建阶段 4 工程**：不要在 `web/` 创建 `package.json`、`vite.config.*`、`tsconfig.json`、`index.html`、`src/main.ts`、`src/unity/`、`src/cli/`、`src/config/`、`src/storage/`、`desktop/`、`node_modules/` 或 `dist/`。需要第三方库时按设计以带许可的 vendor 文件落盘并记录来源，不引入运行时构建或外网 CDN。不得用 `build`/`Build` 命名目录。
2. **唯一令牌源**：`web/src/styles/tokens.css` 是阶段 3 起产品样式的唯一令牌源（自阶段 2 冻存样张移植，变量名不改）。只有 tokens 允许颜色/尺寸/阴影/时长等字面量，其余样式只引用 `var(--*)` 或基于令牌的派生计算；不新增第二套令牌表。改动令牌须记录用途并同步受影响页面。
3. **相对 URL 与单一数据源**：数据与资产一律用 `StreamingAssets/...` 相对站点基准的 URL（经 `src/shared/index.js` 的 `resolveStreamingUrl` / `fetchJsonData`，默认以 `document.baseURI` 为基准），不写前导 `/`、不写死 host、磁盘路径或外网地址；不复制第二份数据或第二套 URL 映射。业务 JSON 顶层必须带整数 `schemaVersion`（阶段 3 数据为 `1`），校验失败进入可见错误态。
4. **只读与边界**：页面只读 `StreamingAssets`，不写回；用户偏好只写 `localStorage`（如 `theme` 键），不提交密钥/令牌/本机路径。不实现步骤条件/任务推进（阶段 5）或电业务/解算（阶段 6/7）；登录仅中性视觉占位（#86）。
5. **静态预览服务**：`web/preview/serve.mjs` 零依赖，仅 `GET`/`HEAD`；`StreamingAssets/` 只读映射到仓库 `Assets/StreamingAssets/`，解码归一化后越界 403、缺失 404、写方法 405，响应统一 `Cache-Control: no-store`；不提供第二套 URL 约定。不得为了预览方便把 Data/资产复制到 `web/` 下。
6. **第三方与许可**：`src/display/vendor/three/` 是 three.js 0.188.0（MIT）最小 vendor，保留 LICENSE、来源与改动说明；`src/styles/fonts/` 是 Noto Sans SC（OFL 1.1）自托管 woff2 子集与许可全文；图标沿用 Lucide（ISC）并保留许可。不引入无明确许可的素材或字体。
7. **验证**：改动后运行 `node .github/scripts/check.mjs`。本地浏览器复核脚本位于 `.github/scripts/verify-stage3.mjs`（需要本机 Chrome/Edge 与 Node.js 22+；不进产品构建、不提交浏览器二进制/临时 profile/截图）；结果与未验证项如实记录在 PR/issue，不把未运行的测试写成通过。
8. **编码与格式**：`.html/.css/.js/.mjs/.json/.md` 统一 UTF-8 无 BOM、LF；中文注释与文档；不使用 emoji；由 dsh 产出的文档末尾保留官方 dsh 徽章。
