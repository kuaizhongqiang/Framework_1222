# web/AGENTS.md

本文件是 `web/` 的唯一局部手册；全局规则见根 [AGENTS.md](../AGENTS.md)，阶段 3 设计与验收见 [docs/design/03-non-electrical-business.md](../docs/design/03-non-electrical-business.md) §3.3、§3.4、§3.8、§3.9，阶段 4 设计见 [docs/design/04-web-baseline.md](../docs/design/04-web-baseline.md) §3.2、§3.3、§4.4。

## 当前状态（2026-12-25，阶段 4 Web 基线）

- `web/` 是唯一前端工程（Vite 6.4.6 + TypeScript 5.9.3，锁文件 `web/package-lock.json`）；阶段 3 原生 ES module 原位保留，阶段 4 壳层文件按 04 §3.1 落地，不搬迁、不复制业务源码。
- 目录：

```text
web/
  AGENTS.md                      # 本文件
  package.json / package-lock.json / tsconfig.json / vite.config.ts / index.html
  preview/                       # 阶段 3 静态预览工具，不进入产品构建与 web/dist
  src/
    main.ts                      # 阶段 4 壳入口：配置 → 状态层 → 桥/CLI → WebGL 加载 → 装配阶段 3 模块
    config/index.ts              # 只读 framework-config.json，schemaVersion=1，cliEnabled fail-closed
    unity/loader.ts              # WebGL 加载器：build-info 探测、四件 URL、工厂探测、超时/Abort/dispose、absent/timeout/error
    unity/bridge.ts              # JS↔Unity 桥常量与信封；名称与 IBridgeService.cs、FrameworkBridge.jslib 同批
    cli/status.ts                # 冻结的 7 状态集合与宿主能力面探测；纯浏览器 no-op
    storage/index.ts             # IndexedDB 异步适配：framework.user.<domain>.<key>
    ui/status-overlay.ts         # 壳层加载/配置/CLI 状态显示
    styles/                      # tokens.css 唯一令牌源；index.css 入口新增 status-overlay.css
    ui/ display/ shared/         # 阶段 3 模块原位保留（index.js 入口不变）
  tests/stage4.test.ts           # Vitest 单元测试
```

- 脚本：`npm run dev` / `npm run typecheck` / `npm test` / `npm run build` / `npm run preview`。Vite `base: './'`、`publicDir: false`；`streamingAssetsPlugin` 把站点 `/StreamingAssets/` 只读映射到 `Assets/StreamingAssets/`。

## 局部规则

1. **唯一前端与单一数据源**：`desktop/` 不复制业务页面源码或样式；`web/dist` 不包含 `Assets/StreamingAssets/Data/` 副本、`docs/design/mockups/` 评审样张或 `web/preview/`；数据与资产一律用相对站点基准的 `StreamingAssets/...` URL，不写前导 `/`、主机名或磁盘路径。
2. **样式唯一真源**：`web/src/styles/tokens.css` 是唯一样式字面量源，阶段 2 样张已冻结；`status-overlay.css` 只引用 `var(--*)`。
3. **CLI 边界**：页面与 `web/` 不含任何 `child_process`/`spawn` 或本地进程能力；配置 `webConfig.cliEnabled` 解析失败一律 `false`；纯浏览器下开关为 true 仅显示 `HostUnavailable`。线协议/端口/鉴权由 #101 拍板后写入阶段 1 契约，本目录不写死。
4. **桥契约单一真源**：`BRIDGE_PROTOCOL` 与 `Assets/Scripts/Foundation/Bridge/IBridgeService.cs`、`Assets/Plugins/WebGL/FrameworkBridge.jslib` 同批修改；不携带业务消息词表。
5. **生成物与编码**：`node_modules/`、`dist/`、`*.tsbuildinfo` 不入库；文本 UTF-8 无 BOM、LF、中文、无 emoji；改动后运行 `node .github/scripts/check.mjs` 与 `npm run typecheck && npm test && npm run build`。
6. **验证纪律**：真实 WebGL 加载、Electron EXE、CLI 链路需在对应环境实测；未执行的项在 PR/审查记录标「未验证」，不写成通过。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
