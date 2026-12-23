# docs/design/AGENTS.md

本文件是 `docs/design/` 的唯一局部手册；全局红线与提交流程见根 [AGENTS.md](../../AGENTS.md)。

## 当前状态

首轮方案阶段（2026-12-22；阶段 1 返工/修正与输入后端接入 2026-12-23，#78、#80、#82；阶段 2 UI Mockup 样张产出 2026-12-23；阶段 2 视觉修订 #90：Lucide 开源矢量图标、主菜单伪三维卡片、指定 Unity / Three.js 实例图 2026-12-23；阶段 2 Float 折叠修订 #92：HUD 浮层、顶部栏、工具与帮助浮窗折叠样式及过渡动画 2026-12-23；阶段 3 非电业务立项固化 2026-12-23，#35、#41；阶段 3 漫游实现口径 2026-12-23，#42）：本目录收录依据 GitHub #19 与 #4–#10、#12–#18 及 #35、#41、#42、#84–#86、#90、#92 已确认口径的实施方案与设计文档，不新增技术决策。`docs/raw/requirement.md` 的模块描述和 `docs/research/` 的调研建议都不是设计决定。

| 文档 | 内容 | 状态 |
| --- | --- | --- |
| [00-overall-plan.md](00-overall-plan.md) | 总体方案：8 阶段顺序、全局口径、依赖、风险与未决 | 2026-12-22，v1.0 |
| [01-foundation.md](01-foundation.md) | 阶段 1 底座：八项底座服务契约/核心实现、泛型基类、生命周期状态机、静态服务门面、场景切换（卸载 0_Setup）/常驻结构（MainCamera/EventSystem）、新 Input System 输入适配与最小验证 | 2026-12-23，v1.3（#78 返工、#80 场景修正、#82 Input System 接入） |
| [02-ui-mockup.md](02-ui-mockup.md) | 阶段 2 UI Mockup：样式参考人体解剖、布局参考康复的静态样张；#90 增补开源图标装饰、主菜单伪三维卡片与 Unity / Three.js 实例图口径；#92 增补漫游 / 任务 / 展示 HUD 浮层（顶部左右栏、tools、侧边 / 提示 / 详情面板）与帮助浮窗折叠样式及过渡动画口径 | 2026-12-23，v1.3（#90 视觉修订、#92 Float 折叠修订） |
| [mockups/](mockups/README.md) | 阶段 2 静态样张目录：7 状态主帧 + 5 子态、令牌唯一源、来源与许可、覆盖矩阵、类清单与 1920×1080 截图；主菜单为伪三维卡片轮转；HUD 浮层（顶部栏、tools、侧边 / 提示 / 详情面板）与帮助浮窗可折叠并带过渡 | 2026-12-23，静态样张；#90 视觉修订（Lucide ISC 图标、主菜单伪三维卡片、Grand View Garden MIT 实例图）；#92 Float 折叠修订 |
| [03-non-electrical-business.md](03-non-electrical-business.md) | 阶段 3 除电相关其余业务：界面、展示、漫游、机械装配；#35 立项固化（§3.9）：七状态静态外壳、原创程序化展示资产、Noto Sans SC OFL 自托管、three.js 0.188.0 vendor、阶段 3 自验/阶段 4 补验分界；机械装配延后 #41；#42 漫游实现口径（§3.5.1）：按参考 InputController 结构适配的 InputControllerBase/FirstPersonController/StarterAssetsInputs + RoamInputFeeder、roam-scenes.json 契约、分块/素材按需加载与退出恢复 | 2026-12-23，v1.4（补充漫游实现口径） |
| [04-web-baseline.md](04-web-baseline.md) | 阶段 4 Web 基线：Vite Web、Electron Windows EXE、WebGL 加载与 CLI 开关 | 2026-12-22，v1.0 |
| [05-step-demo.md](05-step-demo.md) | 阶段 5 步骤 Demo：VRF 底本、首批 8 条件与跳转专题 | 2026-12-22，v1.0 |
| [06-electrical-business.md](06-electrical-business.md) | 阶段 6 电业务：接线、元件/端子/导线交互与数据 | 2026-12-22，v1.0 |
| [07-circuit-solver-demo.md](07-circuit-solver-demo.md) | 阶段 7 电路解算 Demo：CircuitCore 首期编译、测试与算例 | 2026-12-22，v1.0 |
| [08-lit-suite.md](08-lit-suite.md) | 阶段 8 Lit 套件：共享 HLSL、五个 Shader、Editor 脚本与皮肤迁移 | 2026-12-22，v1.0 |
| [99-review-stage-plan.md](99-review-stage-plan.md) | 审查阶段方案：R0 方案审查与 R1–R8 阶段退出审查的判据与流程 | 2026-12-22，v1.0 |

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
