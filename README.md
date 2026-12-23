# Framework_1222

Framework_1222 是面向教学、展示、简单任务与漫游类应用的开源团结引擎（Unity）框架工程，使用 URP，目标适配 Windows / WebGL / VR，目前主要考虑 Windows / WebGL。

文档：[原始需求](docs/raw/requirement.md) · [初步调研](docs/research/01-initial-research.md) · [参考项目复用调研](docs/research/02-reference-reuse.md) · [协作手册](AGENTS.md)

## 当前阶段

Framework_1222 处于分阶段实施中（2026-12-23）：

- 阶段 1 底座：`Assets/Scripts/Foundation/` 的八项服务、场景结构与最小验证。
- 阶段 2 UI Mockup：`docs/design/mockups/` 的七状态静态样张与令牌来源。
- 阶段 3 非电业务：`web/src/` 的界面模块、展示模块（Three.js 画中画）、共享辅助与 `web/preview/` 静态预览；`Assets/Scripts/Roam/` 的漫游模块。Web 仍为原生 ES module，尚未建立 Vite 工程。
- 阶段 4 Web 基线（Vite / Electron）、阶段 5 步骤 Demo、阶段 6/7 电业务与电路解算、阶段 8 Lit 套件尚未实施。

设计与验收口径见 [docs/design/](docs/design/AGENTS.md)；进度、决策与待办以 GitHub Issues / Milestones 为准。

## 打开工程

使用团结引擎 `2022.3.62t16` 打开仓库根目录即可。阶段 3 静态预览需要 Node.js 22+（无需安装依赖、无构建步骤）：

```powershell
node web/preview/serve.mjs --port 4173
# 打开 http://127.0.0.1:4173/ （仅阶段 3 静态预览；阶段 4 由 Vite 壳接管）
```

预览服务只读映射 `Assets/StreamingAssets/`，不进入产品构建。

## 参与贡献

协作流程与门禁见 [.github/README.md](.github/README.md)，双仓库提交步骤见 [.agents/skills/dual-repo.md](.agents/skills/dual-repo.md)。待办、决策与路线图统一记录在 GitHub Issues。

面向 agent：请遵循 [AGENTS.md](AGENTS.md)。

## 许可证

[MIT](LICENSE)

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
