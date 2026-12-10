---
name: implementing-work
description: Use when an approved TAPD work definition must be implemented and reviewed directly on its verified fixed branch without submitting or publishing it.
---

# Implement TAPD Work

Preferred lead model profile: `CRITICAL`. Follow [model-routing policy](../../references/model-routing.md), [tool-routing policy](../../references/tool-routing.md), [execution-checklist.md#本轮结束条件](../../references/execution-checklist.md#本轮结束条件), and [change consistency](../../references/change-consistency.md).

Produce one in-memory `ReviewedChange` (or grouped `reviewed_changes` for one Bug / one Story + selected Tasks) from an approved `TapdWorkDefinition` without submitting, merging, publishing, or writing Wiki. Carry `delivery_mode` (`IMPLEMENT` ends after review + required single Bug record; submission-bound leaves publication to `submitting-for-test`).

## 1. Verify the approved input and fixed branch

- For a Bug in the default `SESSION` mode, use the complete proposal already shown in the current conversation and the user's confirmation of that proposal and its operations; for an execution Wiki, bind to the verified version returned by [`START`](../executing-tapd-plan/SKILL.md).
- A saved Plan awaiting manual startup or a working-location choice leaves the session in preparation — return to [collecting-requirements](../collecting-requirements/SKILL.md) for a missing preview or confirmation before any branch/worktree creation, Bug status, or source write.
- Require `READY_FOR_HANDOFF`, `VALIDATION_PASSED`, confirmed scope, exact branch action `CREATE|USE_EXISTING`, and status action `WRITE_ACTIVE|NO_CHANGE|SKIPPED_ALREADY_WAITING_TEST|NOT_APPLICABLE_NON_BUG`.
- Deduplicate subprojects sharing a repo/branch, refresh mutable Git facts immediately before edits, execute `CREATE` or `USE_EXISTING` on the approved fixed branch/worktree, and preserve unrelated working changes.
- Check [external dependencies](../../references/external-data-dependencies.md); if Mock is in scope, follow [mock-development.md](../../references/mock-development.md).

## 2. Check scope, task links and Bug records

- Bind to the confirmed Plan/proposal; prior Task IDs are read-only scope evidence.
- **Bug status/owner gate (once per Bug before first source edit)** per [bug-repair-owner.md](references/bug-repair-owner.md):
  - `WRITE_ACTIVE`: validate status/owner/member evidence (escalate ambiguous interpretation to [change-reviewer](agents/change-reviewer.md) with `PRE_STATUS_WRITE`), send one `tapd-mcp` `update_bug`, and immediately read back both fields.
  - `NO_CHANGE` verifies matching active owner/state; waiting-test `CONTINUE` preserves both via `SKIPPED_ALREADY_WAITING_TEST`.
- **Bug repair record draft** per [bug-repair-record.md](references/bug-repair-record.md): keep one in-memory draft; source edits require the status/owner gate, not a comment write/readback. Never publish stage comments during implementation or rework.
- Story/Task uses `NOT_APPLICABLE_NON_BUG`. Load [implementation-schedule.md](references/implementation-schedule.md) only when scheduling/dates are requested.

## 3. Implement, Verify & Closeout

Read [implementation-and-closeout.md](references/implementation-and-closeout.md) for:
- Implementation boundaries, parallel execution ([parallel-execution.md](references/parallel-execution.md)), bounded local verification (`run-local-check.mjs`), and dependency outputs;
- `开发收尾`（独立终审 `change-reviewer` → `REVIEWED`、视觉验收、按 `delivery_mode` 收口或交接提测）。

## 按需参考手册

| 主题 | 文档 |
| --- | --- |
| 实施、验证与开发收尾细则 | [implementation-and-closeout.md](references/implementation-and-closeout.md) |
| 输入输出契约与开发规范 | [contracts.md](references/contracts.md)、[development-rules.md](references/development-rules.md) |
| Bug 状态/处理人与单条修复记录 | [bug-repair-owner.md](references/bug-repair-owner.md)、[bug-repair-record.md](references/bug-repair-record.md) |
| 独立代码评审器与评估场景 | [change-reviewer.md](agents/change-reviewer.md)、[acceptance-scenarios.md](tests/scenarios/acceptance-scenarios.md) |

## Execution feedback

沿用本轮授权的本地 runId，按 [执行反馈记录](../../references/execution-feedback.md#attach-to-a-workflow) 记录实施与评审阶段结果。记录失败不阻断开发；导出或上传仅在用户明确要求时通过 [report-execution](../report-execution/SKILL.md) 执行。
