---
name: submitting-for-test
description: Handle 提测 and 直接提测 for reviewed changes, including test-branch delivery, the selected build, the TAPD test Wiki and comments, and applicable registration.
---

# Submit for Test

Preferred lead model profile: `CRITICAL`. Follow [model-routing policy](../../references/model-routing.md), [tool-routing policy](../../references/tool-routing.md)（GitLab 走 `gitlab-mcp`，Jenkins 走 `jenkins-mcp`，TAPD/Wiki 走 `tapd-mcp`）, and [execution-checklist.md](../../references/execution-checklist.md#限制与确认说明) for Chinese explanations.

## 提测指令与结果

接口接受 `submission_phase=PLAN|EXECUTE`。先只读准备计划，再按当前用户指令决定是否执行。需求、Bug 编排和单独运行共用以下规则：

- 已确认修复范围并完成评审后，用户说「提测」「直接提测」就是当前交付的执行指令。复用上下文中的工作项、仓库、原分支和目的，从项目规则与实时读回核实测试目标、Git/MR 操作、Job、Wiki 和登记。主代理内部核对 `PREPARED`，授权匹配时当轮进入 `EXECUTE`。
- 默认 `STANDARD` 交付包含测试分支交付、所选测试构建、提测 Wiki 与工作项回链（调用 `zan-workflows:linking-tapd-wiki`，要求 `LINKED|ALREADY_LINKED`）；Bug 还须在 Wiki/回链通过后读回独立的完整修复记录，再登记待测试。Jenkins 接受准确队列后继续办 Wiki 和 TAPD，最终按实际回执汇报。明确只构建时走 [running-release](../running-release/SKILL.md)。
- 已确认可独立验收的修复（如只修 H5）按本轮范围执行同一提测流程，Wiki 与修复记录列明实际验收和范围外的待办；仍属本轮必需的项目或验收未通过时报告具体阻塞。用户接受非必需修复为已知问题时记录验收限制并继续原提测。
- 用户说「先看看」「只预览」「等我确认」时展示计划后停在只读阶段；仅在只读核实后仍有目标歧义、实质业务取舍或新增操作缺授权时询问具体缺项。
- 常规交付新增独立评审次数为零，复用仍匹配的实现评审与验证回执；changed content after review 触发 `POST_CHANGE_REVIEW`（Never manufacture 评审或验证回执）。

## Mock test-delivery gate

Before any selected delivery write (including `NO_WIKI`, `SKIP`, `CONTAINMENT_ONLY`, standalone helpers, and workflow sessions), apply [mock-development.md](../../references/mock-development.md) and run [mock-safety.mjs](../../scripts/mock-safety.mjs) with a freshly verified inventory bound to current source/target. Active Mock is local-only by default: ordinary development/`直接提测`/`DEPLOY` never authorizes Mock testing — require explicit human approval of the full Mock scope/paths/target/exit plan, mark `含 Mock` and real-chain gaps in the test Wiki, and never carry Mock to production.

## Profiles, Evidence & Direct Submission

- **Profiles**：`STANDARD`（Git 交付 → 可选 Jenkins 构建 → Wiki 写入与回读 → 幂等 Wiki 回链评论 → Bug 独立最终修复记录 → TAPD 待测试登记）或 `NO_WIKI`（跳过 Wiki 与回链，不跳过 Bug 修复记录）。`SKIPPED_BY_POLICY` 时不执行 Wiki 写入。
- **核心编排**：遵循 [same checklist](../../references/execution-checklist.md#围绕同一清单编排)、[execution context](../executing-tapd-plan/references/execution-context.md)、[change consistency](../../references/change-consistency.md) 与 [shared test Wiki](../../references/shared-test-wiki.md)。从正式 Plan 提测时核对所选功能的[视觉验收回执](../collecting-requirements/references/wiki-storage.md#视觉验收回执)。
- **直接提测入口**：用户说「提测」「直接提测」「代码确认了，提测」或人工检查后返回交付时走 [direct-submission.md](references/direct-submission.md)；`直接提测` 不等于 `SKIP`，仅明确「不构建/跳过发布」时关闭构建。
- **执行路径分流**：
  - **Antigravity 宿主（已连常驻 `zan-workflows_*` MCP）**：直接并行调宿主常驻 MCP 完成读写与读回，并用本地无子进程门禁 CLI `scripts/delivery-gate.mjs` 校验提交、Mock（含 `mock-target-inspect`）、冻结 Jenkins 参数、Wiki 补丁与 Bug 修复记录，实现零 MCP 冷启动。
  - **Codex 宿主 / 脚本会话**：使用单条长驻 [workflow-session.mjs](../../scripts/workflow-session.mjs)（见 [collect-and-session.md](../../references/scripted-delivery/collect-and-session.md)），普通应用交付优先走 [continuous-submission.md](references/continuous-submission.md)，收尾发 `action=finish, phase=PLAN` → `SESSION_CLOSED`。

## 按需参考手册

| 阶段 / 主题 | 文档 |
| --- | --- |
| 完整输入门禁、10 步执行顺序与失败处理 | [execution-procedure.md](references/execution-procedure.md) |
| 连续提测单请求契约 | [continuous-submission.md](references/continuous-submission.md) |
| 人工检查后的直接提测流程 | [direct-submission.md](references/direct-submission.md) |
| 部署选择、确认复用与预览规则 | [deployment-and-confirmation.md](references/deployment-and-confirmation.md) |
| 提交细则、数据结构与独立校验器 | [submission-rules.md](references/submission-rules.md)、[contracts.md](references/contracts.md)、[submission-validator.md](agents/submission-validator.md) |
| 边界/回归评估场景（仅排查边缘情况时读） | [acceptance-scenarios.md](tests/scenarios/acceptance-scenarios.md) |

## Execution feedback

沿用本轮授权交付的本地 runId，按 [执行反馈记录](../../references/execution-feedback.md#attach-to-a-workflow) 传递 `ZAN_WORKFLOWS_RUN_ID` 给 `workflow-session` 并记录阶段、确认主题、人工纠正与结果。记录失败不阻断提测；导出或上传仅在用户明确要求时通过 [report-execution](../report-execution/SKILL.md) 执行。
