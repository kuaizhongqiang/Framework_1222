# AGENTS.md — Framework_1222 协作手册

本文件是 Framework_1222 的根级唯一协作手册。任何在本仓库工作的 agent 或维护者，动手前先读本文件；再按 §1 的路由只读所需目录手册与事实文件。

- 指针文件：`CLAUDE.md`、`CODEBUDDY.md` 只指向本文件，不承载规则。
- 局部权威：`docs/`、`Assets/Scripts/`、`web/`、`cli/`、`assistant/`、`docs/design/` 各有一份 `AGENTS.md`，是该目录唯一局部手册。局部规则细化本文件，不得放宽全局红线。
- 单一来源：同一主题只在一处维护。本文件只写纪律、路由、流程；版本、包、目录现状、调研判断放 `docs/`；工程事实以实际代码、配置和命令输出为准。

## 1. 先读与路由

首次接手依次读：本文件 → [初步调研报告](docs/research/01-initial-research.md) → [参考项目复用调研](docs/research/02-reference-reuse.md) → [原始需求](docs/raw/requirement.md) → 本次任务相关的目录 `AGENTS.md` 与事实文件。不要通读所有参考项目。

| 要回答的问题 | 入口 |
| --- | --- |
| 原始要求、范围、目标平台 | [docs/raw/requirement.md](docs/raw/requirement.md)，只读输入 |
| 当前基线、已知缺口、参考项目线索 | [docs/research/01-initial-research.md](docs/research/01-initial-research.md) |
| 参考项目中可直接复用的候选 | [docs/research/02-reference-reuse.md](docs/research/02-reference-reuse.md) |
| 文档分工与写作约定 | [docs/AGENTS.md](docs/AGENTS.md) |
| 已审定设计、接口与契约 | [docs/design/AGENTS.md](docs/design/AGENTS.md)（收录依据 #19 的首轮实施方案与审查阶段方案，索引见该目录手册） |
| 待办、待拍板、路线图、进度 | GitHub Issues 与 Milestones（用 `gh` 操作；不要新建 TODO / DECISION / ROADMAP 文档） |
| 如何开 issue、提 PR、跑门禁 | [.github/README.md](.github/README.md) |
| 双仓库提交的操作步骤 | [.agents/skills/dual-repo.md](.agents/skills/dual-repo.md) |
| 运行时代码边界 | [Assets/Scripts/AGENTS.md](Assets/Scripts/AGENTS.md) |
| 阶段 3 Web 源码与静态预览 | [web/AGENTS.md](web/AGENTS.md)；[docs/design/03-non-electrical-business.md](docs/design/03-non-electrical-business.md) §3.8、§3.9 |
| 阶段 4 Electron 桌面壳 | [desktop/AGENTS.md](desktop/AGENTS.md) |
| CLI 服务端与 Assistant 路径 | [cli/AGENTS.md](cli/AGENTS.md)、`assistant/AGENTS.md` |
| 版本与包事实 | `ProjectSettings/ProjectVersion.txt`、`Packages/manifest.json`、`Packages/packages-lock.json` |
| Unity 场景与资产的当前事实 | Unity 编辑器 / MCP 的只读查询、`Assets/` 与配对 `.meta` |
| 历史调研原文与证据快照 | `docs/research/` |

定位、技术栈和版本等易变事实不写进本文件：看报告和源文件；不要拿旧报告冒充当前状态。

## 2. 项目定位与当前阶段

- Framework_1222 是教学、展示、简单任务、漫游类应用的通用框架工程，渲染管线为 URP，目标适配 Windows / WebGL / VR，当前产品口径优先 Windows / WebGL。
- 当前基线（2026-12-23）：阶段 1 底座、阶段 2 UI Mockup 与阶段 3 非电业务的模块实现已落地；Web 仍是原生 ESM 模块与静态预览，Vite/Electron 壳归阶段 4，步骤 Demo、电业务与 Lit 套件尚未实施。进度以 GitHub Issues / Milestones 为准；没有定案的架构不要从参考项目直接搬进来。
- `docs/raw/requirement.md` 是原始需求的原文快照，其中包含目标、模块清单和待澄清项，不等于已审定的字段、接口或里程碑。
- 参考项目只读，只提供经验与对照证据；它们的历史架构、命名和插件授权不能自动成为本项目的决定。

## 3. 红线

1. **只做被要求的事**。不顺手重构无关文件，不擅自添加依赖、目录结构、接口、配置或业务规则。范围不清先记 issue / 问负责人，不把猜测写成既定事实。
2. **事实与决策分开**。需求原文是输入，调研报告是分析与建议；只有写入 `docs/design/` 或明确结论的才是已定设计。事实冲突时以当前代码、配置与可复现输出为准，并记录冲突。
3. **不手改生成物**。不手工编辑或提交 `Library/`、`Temp/`、`Logs/`、`obj/`、`UserSettings/`、生成的 `*.csproj` / `*.sln`、`Packages/packages-lock.json`、构建产物、依赖目录、`.plastic/`、`.git/`。`packages-lock.json` 只由 Unity 更新，并与 `manifest.json` 同批提交。
4. **Unity 资产由 Unity 管**。不手写或伪造 `.meta`，不擅自改 GUID；在 `Assets/` 中新增、移动、重命名或删除文件 / 目录后，通过编辑器或 MCP 刷新导入并取回生成的 `.meta`。`.scene`、`.prefab`、`.asset` 等优先用 Unity 编辑器 / MCP 修改，不绕过序列化规则。
5. **编辑器与 MCP**。同一工程同时只保留一个编辑器实例；不得为刷新而杀死活动编辑器；同一时刻只让一个 agent 独占 Unity MCP，包括只读调用。活动编辑器未关闭时不对同一工程启动第二个批处理实例。
6. **不预设运行时架构**。新增管理器、单例、事件总线、程序集或公共接口前，先有对应的已定设计或明确任务。保留现有程序集名 `Framework.Runtime`，不得随意改 asmdef 或目录语义。
7. **文本与编码**。新增或修改的文档、脚本、配置统一 UTF-8 无 BOM、LF；Markdown 用中文，路径用 `/`；引用文件或目录相对链接。仓库内容不使用 emoji。PowerShell 输出受代码页影响时以 UTF-8 文件字节为准；含中文的提交说明写入 UTF-8 文件再传入，不依赖命令行 `-m` 回显。
8. **只读参考与秘密**。不修改参考工程。不把密钥、令牌、口令、签名、本机凭证提交进代码、issue、PR 或日志；`.env*` 只可提交脱敏示例。复制参考代码或第三方资产前先确认来源与许可。
9. **不要用 `Build` / `build` / `Builds` / `builds` 命名项目目录**。根 `ignore.conf` 中这些无前导斜杠的规则会在任意深度静默排除，导致 Plastic 漏管。
10. **禁止绕过门禁或分支保护**。不以 `--admin`、force push、直接在 `main` 提交等方式跳过检查；门禁失败先修复再重跑，不通过就如实报告。
11. **过程记录只进 GitHub issue**。TODO、DECISION、ROADMAP、进度、待办、待拍板等过程性内容一律用 GitHub issue 记录（套模板，加 `type/*` / `area/*` 标签与 milestone）；必要时用 `gh` CLI 创建、查询、更新。除非负责人明确要求整理成文档，不在仓库新建或维护 `TODO.md`、`DECISION.md`、`ROADMAP.md`、`RECORD.md` 等过程台账。稳定的正式设计可写 `docs/design/`，但其决策过程与后续行动仍指向 issue，不复制第二份。
12. **dsh 徽章**。由 dsh 产出或提交的文档与 PR 正文，末尾保留官方 dsh 徽章及其指向 `https://github.com/deepseek-ai/deepseek-harness` 的链接；不得改色、文案或项目链接。PR 模板与 README 已内置，代码、日志与 commit message 不塞徽章。官方 Markdown：`[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)`。

## 4. GitHub 与双仓库流程

GitHub `kuaizhongqiang/Framework_1222` 是主仓库；PlasticSCM 的 `Framework_1222@tj_kuaiprojcet@cloud.cn` `/main` 是备份仓库。两者以同一工程 / 文档基线为目标，只排除各自 VCS 元数据与生成物（以 `.gitignore` 和 `ignore.conf` 为准）。

### 4.1 GitHub（先）

- 禁止直接向 `main` 提交或推送。流程：先建 issue（使用 `.github/ISSUE_TEMPLATE/` 模板，带 `type/*` 标签和 milestone）→ 建分支 → 提交 → 推送分支 → 用 PR 模板创建 PR，并在正文写 `Closes #<issue>` → `static-gate` 通过 → merge → 本地切回 `main` 并 `git pull --ff-only`。
- 每个 PR 至少关联一个 issue；issue 必须有正确的 `type/*` 标签、区域标签和 milestone。模板与标签约定见 [.github/README.md](.github/README.md)。
- 分支名 `<type>/<slug>`；提交与 PR 标题用 Conventional Commits 前缀（`feat|fix|docs|chore|refactor|test|build|ci`），例如 `docs(research): 增加初步调研报告`。标题保持一个逻辑变更。
- 只按显式路径 `git add -- <路径...>`；禁止 `git add .`、`git add -A`、`git commit -a`。提交前运行 `node .github/scripts/check.mjs`。
- `main` 要求 PR 和 `static-gate`；默认用 rebase merge 并删除已合并的源分支。
- 过程管理的唯一台账是 GitHub Issues / Milestones：待办与进度记作 issue，路线图用 milestone 分组，待拍板与结论用 `type/decision` issue；需要时用 `gh issue` / `gh issue view` / `gh api` 操作。不要在 docs 另立清单。

### 4.2 PlasticSCM（后）

- 先完成 GitHub PR 合并并同步 `main`，再在同一工作副本做 Plastic checkin；GitHub 合并会统一 LF 字节，Plastic 应签入同一份最终内容。
- 用 `cm status --all --xml=<文件> --encoding=utf-8` 或 `cm status --header` 读取状态，不依赖本地化终端回显。修改已纳管文件前按需 `cm co <显式路径>`；新文件用 `cm add <显式路径>`；禁止 `cm add .`、`cm co .`、`cm undo`、强制合并或历史改写。
- `cm checkin --commentsfile=<UTF-8 说明文件> <显式路径...>`；说明包含本次 GitHub PR 或 commit 线索。禁止不带说明的单个 `cm ci`。
- 提交后读回新 changeset（`cm log` / `cm log cs:<N> --xml=...`），核对路径、`.meta` 配对和最终状态；在 GitHub PR 下补评论记录该 `cs:N`。
- 不能在 Plastic 绕过评审：GitHub 的 PR 与 diff 是评审记录，Plastic 只是最终同步的备份通道；只有明确说明的临时例外才可单独变更一端，并应补记。

完整命令与排错见 [.agents/skills/dual-repo.md](.agents/skills/dual-repo.md)。

## 5. 验证与完成标准

至少满足以下条件才可声称完成：

- 静态门禁 `node .github/scripts/check.mjs` 通过；PR 上的 `static-gate` 为绿色。
- 涉及 Unity/C# 时，编辑器刷新并编译后通过 MCP 读取 Console，无新增编译错误；未实际运行的测试不写成通过。
- 文档改动与相关索引、链接同批更新；新增事实有证据，建议与决定分开标注。
- GitHub PR 已合并且本地在最新 `main`；Plastic `/main` 已 checkin 同一批基线且状态已回读；PR 下有 `cs:N` 记录。
- 未提交的只剩明确说明的本地临时文件或生成物；没有把秘密、构建产物、`Library/` 等带入仓库。

## 6. 维护本手册

- 只把长期有效的纪律、路由和稳定命令写进 AGENTS.md；调查过程、参考项目细节、版本号与临时状态写到 docs 对应位置。
- 过程性台账（TODO / DECISION / ROADMAP / 进度）不写入仓库文档；按 §3 第 11 条放 GitHub issue。
- 每新增一个有独立规则的目录，补该目录的 `AGENTS.md`，并更新本文件 §1 的路由表。
- 规则变更必须与使用该规则的改动同批评审；发生冲突时先停下说明，不静默覆盖。
