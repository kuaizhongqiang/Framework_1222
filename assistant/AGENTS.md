# assistant/AGENTS.md

本文件是 `assistant/` 的唯一局部手册；全局规则见根 [AGENTS.md](../AGENTS.md)。

## 当前状态（2026-12-22）

- 本目录是按仓库规划预留的路径，目前只有本规则文件。负责人尚未给出 assistant 的功能、输入输出或技术选型。
- 不要从参考工程（例如 Framework_1130 的 `assistant/`）推断本项目的必然实现；先把它当作可能的参考线索。

## 局部规则

1. 开始实现前，先通过 `type/decision` issue 或明确任务确认 assistant 的职责与边界，并写入 `docs/design/`。
2. 不提交模型密钥、令牌、会话隐私数据、运行时数据库或依赖目录。
3. 与 Unity / Web / CLI 的接口以已定设计为准；不要在本目录自行添加跨端契约。
4. 引入源码后更新本文件与根路由。
