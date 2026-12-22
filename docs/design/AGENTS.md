# docs/design/AGENTS.md

本文件是 `docs/design/` 的唯一局部手册；全局红线与提交流程见根 [AGENTS.md](../../AGENTS.md)。

## 当前状态

初始化阶段（2026-12-22）：本目录尚无已审定设计，仅有本占位规则。`docs/raw/requirement.md` 的模块描述和 `docs/research/` 的调研建议都不是设计决定。

## 这里放什么

- 已被负责人确认且需要长期查阅的架构、边界、数据 schema、协议、命名约定、构建 / 发布规则等正式设计；不在这里放 TODO、路线图、进度或 `DECISION.md` 式决策台账。
- 每份设计要能追溯到对应的 GitHub issue 或明确结论，并写明状态、日期、适用平台与不适用范围。
- 未定方案只在 GitHub 用 `type/decision` issue 加 `status/待拍板` 标签跟踪；结论前不要在本目录写成“事实”。备选方案与决策过程留在 issue，不在本目录另建 `DECISION.md`。

## 写法与维护

1. 一个关注点一份文档；同名概念只定义一次，其他文档链接它。
2. 稳定的设计文档只写已定结论并链接来源 issue；决策过程（问题、约束 / 证据、候选方案、选择与理由、影响、被拒绝的方案、待验证事项）记录在 GitHub `type/decision` issue。不要把调研建议当选择。
3. 改字段、契约、消息名或 schema 时，设计文档与实现同一任务交付；不能只改一端。新增或修改后更新 `docs/` 索引并运行门禁。
4. 不复制大段原始需求；引用 [requirement.md](../raw/requirement.md) 的具体章节即可。
5. 无证据不写结论；未实机验证的兼容性 / 性能标记为未验证。格式遵循 [docs/AGENTS.md](../AGENTS.md)：UTF-8 无 BOM、LF、中文。
6. TODO、待办、路线图、进度与待验证行动一律用 GitHub issue；除非负责人明确要求，不整理成长期文档。
