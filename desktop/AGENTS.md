# desktop/AGENTS.md

本文件是 `desktop/` 的唯一局部手册；全局规则见根 [AGENTS.md](../AGENTS.md)，阶段 4 设计见 [docs/design/04-web-baseline.md](../docs/design/04-web-baseline.md) §3.4、§6.2。

## 当前状态（2026-12-25，阶段 4 Web 基线）

- `desktop/` 是 Electron 壳层，**不复制业务页面源码、样式或数据副本**：加载同一份 `web/dist` 与同源 `StreamingAssets/`，配置解析复用 `web/src/config/parser.mjs`。
- 文件：

```text
desktop/
  AGENTS.md            # 本文件
  package.json         # Electron 35.7.5 + electron-builder 25.1.8；Windows portable 打包配置
  main.cjs             # 主进程：单一加载目标常量 LOAD_MODE、单实例锁、窗口安全、配置只读、退出清理
  preload.cjs          # contextBridge 暴露 window.frameworkHostCli 最小能力面
  static-server.cjs    # 零依赖本地只读静态服务（MIME/Range/越界拒绝/no-store/端口重试）
  cli-proxy.cjs        # CLI 子进程生命周期、命令/结果/事件代理与退出清理（仅 cliEnabled=true）
  tests/desktop.test.cjs
```

- 加载目标与打包目标实现默认：`LOAD_MODE='local'`（本地静态服务服务 `web/dist`），远程模式由 `FRAMEWORK_REMOTE_URL` 提供；Windows portable 输出至被忽略的 `desktop/release/`。两项均待 #102 拍板后定稿。

## 局部规则

1. **默认不启动 CLI**：主进程先读同一 `framework-config.json`，`cliEnabled` 非 `true` 或读取/校验失败一律 `Disabled`，不调用 spawn、不监听端口；只有主进程可拉起自有 CLI 子进程，纯浏览器与渲染进程无进程能力。
2. **端口与鉴权不写死**：端口 `FRAMEWORK_CLI_PORT` 与令牌 `FRAMEWORK_CLI_TOKEN` 由宿主注入，无默认值；线协议实现默认隔离在 `cli/src/protocol.mjs`，待 #101 拍板后替换。
3. **退出清理**：`before-quit`/`will-quit`/信号/异常/`exit` 均终止本壳启动的子进程，不按端口或进程名误杀其他进程。
4. **窗口安全**：`contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`、拒绝 `window.open`、单实例锁；preload 只暴露最小 IPC。
5. **生成物与编码**：`node_modules/`、`release/`、`dist/` 不入库；文本 UTF-8 无 BOM、LF、中文、无 emoji；改动后运行 `npm run check && npm test` 与 `node .github/scripts/check.mjs`。
6. **验证纪律**：W5/W6/W7/W9 需在真实 EXE 与拍板后的 CLI 协议下实测；未执行的项标「未验证」，不写成通过。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
