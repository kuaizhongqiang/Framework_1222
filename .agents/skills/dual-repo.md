# 双仓库提交流程（技能）

- 何时用：任何会改动主干 Git 内容并需要备份到 PlasticSCM 的工作。
- 权威：纪律见根 [AGENTS.md](../../AGENTS.md) §4；GitHub 模板约定见 [.github/README.md](../../.github/README.md)。本文件只给命令顺序与判据。
- 固定顺序：**issue → GitHub 分支 / PR / 合并 → 同步本地 main → Plastic checkin → 回读并评论 PR**。

## 0. 前置检查

```powershell
git status --short --branch
git remote -v
cm status --header
cm status --all --xml=.plan/cm-status.xml --encoding=utf-8
```

- `.plan/`、`.tmp/` 仅作本地草稿与提交说明，两个 VCS 都已忽略；不要把其中的文件加入提交。
- 不要混入 `Library/`、`Temp/`、`Logs/`、`UserSettings/`、`obj/`、`*.csproj`、`*.sln`、`.plastic/`、`.git/`、`node_modules/`、构建物或凭据。
- 不运行 `git add .`、`git add -A`、`git commit -a`、`cm add .`、`cm co .`；每条命令列显式路径。

## 1. 在 GitHub 建 issue（先于 PR）

1. 用 `.github/ISSUE_TEMPLATE/` 的对应模板（task / bug / decision）填写正文。
2. 加至少一个 `type/*` 和 `area/*` 标签，挂 milestone；milestone 描述按 `.github/MILESTONE_TEMPLATE.md`。
3. 若这是待拍板取舍，用 `type/decision` + `status/待拍板`；不要替负责人先定。
4. TODO、进度、路线图、待拍板与决策过程只记 GitHub issue（必要时 `gh issue create` / `gh issue view`）；不要在仓库新建 TODO / DECISION / ROADMAP 文档。PR 先查已有相关 issue，再在正文用 `Closes #N` 关联。

## 2. GitHub 分支、提交、PR（先）

```powershell
git switch -c <type>/<slug>
# 逐项明确路径；不要使用 . 或 -A
git add -- <path1> <path2> ...
node .github/scripts/check.mjs
git diff --cached --stat
git commit -F .plan/git-msg.txt
git push -u origin <type>/<slug>
gh pr create --base main --head <type>/<slug> --title "<Conventional Commit 标题>" --body-file .plan/pr-body.txt
gh pr checks --watch
gh pr merge --rebase --delete-branch
git switch main
git pull --ff-only
```

- `.plan/git-msg.txt` 和 PR 正文用 UTF-8 无 BOM 写入文件；PR 正文写 `Closes #<issue>`，并填好验证、双仓计划、风险。不要只写摘要。
- PR 检查包括 `static-gate`（静态检查）与 `pr-policy`（正文的 closing keyword、关联 issue 的 `type/*` 标签和 milestone）。若只改了 PR 正文，GitHub 的 `edited` 事件会重跑检查。
- 禁止直接 push main、`--admin`、force push 或跳过检查。合并后确认工作区只是预期的最终 LF 字节。

## 3. PlasticSCM 同步（后）

```powershell
cm status --header
cm status --all --xml=.plan/cm-status-after-git.xml --encoding=utf-8
# 已纳管但需要显式签出的文件：逐项 cm co <path>
# 新纳管文件 / 新目录：逐项 cm add <path>
cm checkin --commentsfile=.plan/plastic-msg.txt <path1> <path2> ...
cm log cs:<N> --xml=.plan/cm-log.xml --encoding=utf-8
cm status --all --machinereadable
```

1. 在改动 GitHub 合并后的最终工作副本里操作，不要先用旧字节签入 Plastic；Git 的统一 LF 转换可能让已纳管文件显示 `CH`，这些也应属于本次基线的最终字节。
2. `cm checkin` 之前，按 XML 状态确认每一个预期路径是 `CH`（已更改）、`AD`（已添加）或已 `cm co`；新增目录自身与其 `.meta` 也要检查。不要只看终端中文回显。
3. 提交说明包含 `PR #<number>` 与/或 GitHub commit 短 SHA，方便互查。
4. 提交后用 `cm log` 回读：确认新增或更新的完整路径列表，`.meta` 与新增的 Unity 文件 / 目录配对；`cm status --all` 应只剩明确说明的本地忽略 / 临时项。
5. 在合并后的 PR 下补一条评论记录实际 `cs:N` 和同步结果：

```powershell
gh pr comment <pr-number> --repo kuaizhongqiang/Framework_1222 --body "PlasticSCM /main 已同步，cs:<N>。"
```

## 4. 常见失败与判据

- **Plastic 漏文件**：先查 `ignore.conf` 与 `%LOCALAPPDATA%\plastic4\ignore.conf`（机器级规则不在仓库内）；不要为了通过而把源码目录命名为 `Build` 一类。不要用 `cm undo`。
- **新文件仍显示 PR（私有）**：尚未 `cm add`，或 `cm add` 没作用于实际路径；用 XML 状态确认，而不是猜。
- **Git 中文说明乱码**：不用 `-m` 直接传中文；写 UTF-8 文件后 `git commit -F` / `cm checkin --commentsfile=`，回读文件字节确认。
- **PR 的 `pr-policy` 失败**：检查正文确实有 `Closes #N`、issue 存在、有 `type/*` 标签并挂了 milestone；改完后等待重跑，不用 `--admin`。
- **门禁失败**：读 `.github/scripts/check.mjs` 的错误路径并修复；不要为了通过删除门禁或放宽断言。
- **Unity `.meta` 缺失**：回到 Unity / MCP 刷新生成；不要手写 `.meta`。
- **只改一端不算完成**：除非 issue 中明确说明临时例外，否则两侧都要提交并回读。
