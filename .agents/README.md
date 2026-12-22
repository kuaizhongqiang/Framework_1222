# .agents — 项目 agent 资源索引

本目录保存本项目 agent 会用到的技能与工具笔记，是操作手册；纪律与路由以根 [AGENTS.md](../AGENTS.md) 为唯一权威。

## 何时读什么

| 场景 | 先读 | 说明 |
| --- | --- | --- |
| 要把改动同步到 GitHub 与 PlasticSCM | [skills/dual-repo.md](skills/dual-repo.md) | 分支、PR、issue 关联、Plastic checkin 与回读步骤 |
| 一般代码 / 文档改动 | [AGENTS.md](../AGENTS.md) → 相关目录 `AGENTS.md` | 本目录不重复纪律 |
| 原始需求与初步调研 | [docs/raw/requirement.md](../docs/raw/requirement.md)、[docs/research/01-initial-research.md](../docs/research/01-initial-research.md) | 调研不是设计决定 |

## 现有内容

- `skills/dual-repo.md`：双仓库提交的执行版 SOP。
- 当前没有项目专属的 plugins 或其他 skill；需要时优先在 issue 中说明用途与来源，不要直接放入未知可执行物。

## 约定

1. 技能只写“何时用、怎么做、如何判成功”，不替代需求、设计或根纪律；冲突时按根手册的事实 / 决策层级处理。
2. 新增技能要在本索引登记，并保证引用路径有效；不要复制整个参考项目文档。
3. 不把令牌、Cookie、个人配置、绝对路径或运行产物放进本目录。
4. 文件使用 UTF-8 无 BOM、LF。
