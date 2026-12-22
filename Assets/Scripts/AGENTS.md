# Assets/Scripts/AGENTS.md

本文件是 `Assets/Scripts/` 的唯一局部手册；全局红线与双仓库流程见根 [AGENTS.md](../../AGENTS.md)。

## 当前状态（2026-12-22）

- 目录内只有 `Framework.Runtime.asmdef`（程序集名 `Framework.Runtime`），尚无 C# 源码或运行时框架。
- 没有已确认的目录分层、命名空间、管理器、单例或事件系统；不要在调研或初始化阶段顺手实现它们。

## 局部规则

1. **先有设计或明确任务，再写代码。** 不在没有任务的情况下批量生成占位脚本、管理器或公共接口。实现前先读 [docs/design/AGENTS.md](../../docs/design/AGENTS.md) 指向的已定设计；需要新程序集、asmdef 引用或公共契约时先提出并等确认。
2. **Unity 资产规则优先。** 这里的文件在 `Assets/` 内：不得手写或修改 `.meta`；新增、移动、重命名、删除后通过 Unity 编辑器或 MCP 刷新/导入，由 Unity 生成或维护 `.meta`，并保留 GUID。不要手工编辑场景、预制体等序列化资产。
3. **保留程序集边界。** 当前程序集名为 `Framework.Runtime`。未经设计决定不改名、不移动 asmdef，不靠 `Assembly-CSharp` 兜底；跨程序集引用写在 asmdef 的 `references` 中并说明依赖方向。
4. **与现有风格一致。** 先看同目录现有源码再写；C# 文件用 UTF-8 无 BOM、LF，命名清晰，避免无必要的全局状态。不要散布 `Debug.Log` 或无依据的工具类；等已定设计给出日志 / 错误处理约定后再统一。
5. **验证。** 写入 C# 后通过 MCP 请求 Unity 刷新并读取 Console，确认没有新增编译错误，再运行 `node .github/scripts/check.mjs`。未运行的测试不能写成通过。若活动编辑器或 MCP 不可用，停下来告知，不另起批处理实例、不杀编辑器。
6. **保持本目录整洁。** `Library/`、`Temp/`、`Logs/`、`obj/`、生成的 `.csproj` / `.sln` 与用户设置不入库；文档也不要写成运行时依赖。
