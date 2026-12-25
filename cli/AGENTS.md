# cli/AGENTS.md

本文件是 `cli/` 的唯一局部手册；全局规则见根 [AGENTS.md](../AGENTS.md)，阶段 4 设计见 [docs/design/04-web-baseline.md](../docs/design/04-web-baseline.md) §3.4.2、§4.1、§6.2 U-2/U-6，阶段 1 契约见 [docs/design/01-foundation.md](../docs/design/01-foundation.md) §3.4.7。

## 当前状态（2026-12-25，阶段 4 Web 基线）

- `cli/` 是阶段 4 交付的 Node HTTP CLI 服务端（仅内置 `node:http`/`fetch`，零第三方依赖；进程生命周期由 `desktop/cli-proxy.cjs` 管理，本服务不启动/停止子进程）。
- 文件：

```text
cli/
  AGENTS.md            # 本文件
  package.json         # start / test 脚本
  src/protocol.mjs     # 线协议实现默认适配层（非拍板契约，待 #101；无默认端口与口令）
  src/server.mjs       # 有界队列、游标/状态、鉴权、/health、loopback 绑定
  src/client.mjs       # 供 desktop/cli-proxy 使用的客户端适配层
  tests/cli.test.mjs   # node:test 最小测试
```

## 局部规则

1. **不裁决线协议**：端口、鉴权与端点形态以 #101 拍板后写入 `01-foundation.md` §3.4.7 的契约为准；当前 `src/protocol.mjs` 只是单一隔离适配层，不是既定协议。
2. **安全边界**：仅绑定 loopback；`FRAMEWORK_CLI_PORT` 与 `FRAMEWORK_CLI_TOKEN` 必须由宿主注入，无默认值；鉴权头常量时间比较；队列有界（默认上限 256，超限淘汰最旧并计数）；单请求体上限 256 KB。
3. **无凭据入库**：任何令牌、口令、本机端口配置不得提交进仓库。
4. **验证**：`npm test`（node:test）；改动后运行 `node .github/scripts/check.mjs`。真实 CLI 链路闭环需 #101 拍板与 Unity 轮询客户端联动后补验，未验证不写成通过。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
