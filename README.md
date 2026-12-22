# Framework_1222

教学、展示、简单任务与漫游类应用的 Unity / 团结引擎框架工程。当前处于初始化与初步调研阶段，尚无框架运行时代码。

- 引擎：团结引擎 `2022.3.62t16`（Unity 2022.3 分支），URP `14.2.0-t1`
- 目标平台：Windows / WebGL 优先，VR 纳入适配范围
- 当前场景：`Assets/Scenes/SampleScene.scene`（默认相机、方向光、全局 Volume）

## 先读这些

- **协作入口**：[AGENTS.md](AGENTS.md) —— 全仓库唯一协作手册与路由；其他工具专用文件只是指针。
- **原始需求**：[docs/raw/requirement.md](docs/raw/requirement.md) —— 原始需求输入，不是详细设计。
- **初步调研**：[docs/research/01-initial-research.md](docs/research/01-initial-research.md) —— 当前基线、需求拆解、参考项目线索与待澄清项。
- **仓库流程**：[.github/README.md](.github/README.md) 与 [.agents/README.md](.agents/README.md)。

## 目录导览

| 路径 | 作用 | 说明 |
| --- | --- | --- |
| `docs/raw/` | 原始需求 | 只读输入 |
| `docs/research/` | 调研与证据 | 事实、判断、建议分开写 |
| `docs/design/` | 已定设计与契约 | 初始化时未定稿，见目录 AGENTS.md |
| `Assets/Scripts/` | Unity 运行时代码 | 当前仅有 `Framework.Runtime.asmdef` |
| `web/`、`cli/`、`assistant/` | 后续工程路径 | 目前仅有各自 `AGENTS.md` 占位规则 |
| `.github/` | issue / PR 模板、门禁与说明 | 所有变更走 PR |
| `.agents/` | 面向 agent 的技能索引 | 先读索引，按场景取用 |
| `Packages/`、`ProjectSettings/`、`Assets/` | 引擎工程与资产 | 由 Unity 维护的部分不要手改，见 AGENTS.md |

## 仓库与提交

- GitHub（主仓库）：<https://github.com/kuaizhongqiang/Framework_1222>
- PlasticSCM（备份仓库）：`Framework_1222@tj_kuaiprojcet@cloud.cn`，分支 `/main`
- 顺序固定：**先 GitHub PR 合并，再 PlasticSCM checkin**。`main` 不允许直推，必须关联 issue 并通过 `static-gate`。
- 许可证：[LICENSE](LICENSE)（MIT）。
