# .github — 协作流程与门禁

本文件说明 GitHub 主仓库的协作约定；全局红线以 [AGENTS.md](../AGENTS.md) 为唯一权威，具体提交命令见 [.agents/skills/dual-repo.md](../.agents/skills/dual-repo.md)。

## Issue

- 创建 issue 必须使用 `.github/ISSUE_TEMPLATE/` 下的表单；仓库已关闭空白 issue 入口。
- 必填：至少一个 `type/*` 标签（`type/task`、`type/bug`、`type/decision` 由模板自动带入；其他可用 `type/research`、`type/docs`、`type/chore`），至少一个 `area/*` 区域标签；必须挂 milestone。
- 未决方案用 `type/decision` + `status/待拍板`，结论写入 issue 后再关；阻塞用 `status/阻塞` 并说明等待条件。标签不代替正文证据。
- Milestone 描述按 [MILESTONE_TEMPLATE.md](MILESTONE_TEMPLATE.md) 的字段起草：目标、范围、验收、交付、关联与风险。

## 过程记录（唯一台账）

- 仓库不设 `TODO.md`、`DECISION.md`、`ROADMAP.md`、`RECORD.md` 等过程台账。待办、进度、路线图、待拍板与已拍板决策都记录为 GitHub issue；milestone 用作阶段 / 路线图分组，标签用于类型、区域与状态。
- 用 `gh issue create/view/list` 或 `gh api` 操作 issue。新建前先查重；有结论后更新正文、标签并关闭。历史留在 issue / PR 时间线，不复制到 docs 形成第二套真相源。
- 只有负责人明确要求把过程内容整理成文档时，才可新增相应文档。`docs/design/` 只放已定且稳定的正式设计 / 契约，并链接来源 issue。

## Pull Request

- 分支名 `<type>/<slug>`，例如 `docs/repository-initialization`；不要直接在 `main` 上提交。
- 标题与主提交使用 Conventional Commits 前缀；正文使用 [PULL_REQUEST_TEMPLATE.md](PULL_REQUEST_TEMPLATE.md)，必须用 closing keyword（如 `Closes #1`）至少关联一个 issue。
- PR 至少关联一个 issue；CI 的 `pr-policy` 步骤会检查：正文有关闭关键字链接，关联 issue 存在、至少有一个 `type/*` 标签并有 milestone。关联 issue 后请再运行 / 编辑 PR 以触发重新检查。
- `static-gate` 作业必须先通过：仓库结构 / 文档门禁在 `.github/scripts/check.mjs`，PR 关联策略在 `.github/scripts/check-pr.mjs`，工作流是 `.github/workflows/gate.yml`。
- 合并前 PR 不得有阻塞性失败；合并用 rebase merge 并删除已合并的源分支，然后切回 `main`、`git pull --ff-only`。`main` 的分支保护应保持启用，管理员也不绕过。
- 合并只是 GitHub 侧完成。若本次改动属于双仓库基线，合并后必须按双仓库技能同步 Plastic，并在 PR 下评论实际 `cs:N`。
- PR 正文末尾保留官方 dsh 徽章（模板已带，Shields.io 图片链接到 `deepseek-ai/deepseek-harness`）；由 dsh 产出或提交的文档同样在末尾保留，不改颜色、文案、项目链接与比例。

## 标签清单

| 类别 | 标签 | 用途 |
| --- | --- | --- |
| 类型 | `type/task` | 有交付物的任务 |
| 类型 | `type/bug` | 可复现的缺陷 |
| 类型 | `type/decision` | 需要负责人拍板的取舍 |
| 类型 | `type/research` | 调研或证据补充 |
| 类型 | `type/docs` | 文档与规范 |
| 类型 | `type/chore` | 仓库维护 |
| 区域 | `area/repo` | 仓库、CI、流程 |
| 区域 | `area/unity` | Unity 工程与运行时代码 |
| 区域 | `area/web` | Web UI / Web 端 |
| 区域 | `area/cli` | CLI 与宿主通道 |
| 区域 | `area/assistant` | Assistant 路径 |
| 区域 | `area/docs` | 文档、调研与设计 |
| 状态 | `status/待拍板` | 等待负责人决策 |
| 状态 | `status/阻塞` | 明确依赖阻塞 |

## 门禁与边界

- `node .github/scripts/check.mjs` 可本地运行；需要 Node.js（CI 用 Node 22，本地至少现代 LTS）。
- 静态门禁检查必需文档、指针文件、目录级 AGENTS、编码与换行、Unity `.meta` 配对、不得入库的生成物、Markdown 相对链接与基本 JSON。它不是编译、运行或性能验证。
- 静态门禁拒绝被跟踪的 `TODO.md` / `DECISION.md` / `ROADMAP.md` / `RECORD.md` / `PROGRESS.md` / `BACKLOG.md` 类过程台账文件；过程内容使用 GitHub issue，除非负责人明确例外。
- 新规则先更新本目录说明和脚本、再改分支保护要求；不得删除检查点来让失败变绿。
