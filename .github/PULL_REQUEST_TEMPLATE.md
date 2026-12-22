## 关联 Issue

Closes #<!-- 填写 issue 编号；CI 的 pr-policy 步骤会检查。 -->

## 变更摘要

- <!-- 这个 PR 改了什么，为什么改。 -->

## 验证

- [ ] 本地 `node .github/scripts/check.mjs` 通过
- [ ] PR 已关联至少一个使用模板并带 `type/*` 标签、milestone 的 issue
- [ ] 若涉及 Unity：已用 MCP 刷新并确认 Console 无新增编译错误；未运行的测试没有写成通过
- [ ] 涉及字段 / 接口 / 消息 / schema 时，设计与实现同批更新

## 双仓库与后续

- [ ] GitHub 合并后按 `.agents/skills/dual-repo.md` 同步 PlasticSCM /main，并回读确认
- [ ] 在合并后的 PR 评论中记录 Plastic `cs:N`（不适用时说明原因）

## 风险、未决项与回滚

- <!-- 风险、未覆盖项、关联 issue；没有就写“无”。 -->

---

<!-- 由 dsh 生成或提交的 PR 保留官方徽章；不要改色、文案或链接。 -->

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
