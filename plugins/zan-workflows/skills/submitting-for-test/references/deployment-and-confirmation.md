# Test Deployment and Confirmation

## Wiki Choice & Deployment Mode

Default test delivery selects `STANDARD` + `DEPLOY` (including `AUTO`). Display “是否需要提测 Wiki：需要/不需要” (never raw `STANDARD`/`NO_WIKI` codes alone) together with per-project merge/build choices in the complete checklist (`确定清单` before approval → `执行清单` after).

| Mode | Trigger | Result requirement |
| --- | --- | --- |
| `DEPLOY` | “发布测试环境”“发布版本”“部署并提测” or project policy | Reuse verified matching operation, or submit exact confirmed test build and continue on `BUILD_SUBMITTED` |
| `SKIP` | “不构建”“跳过发布”“不发测试环境” | No build/deploy/parameter/poll calls; allow only missing canonical Wiki Job metadata lookup; record `SKIPPED_BY_INTENT` |
| `AUTO` | No explicit override within selected test delivery | Select `DEPLOY`; preserve an explicit `SKIP` or overall non-delivery scope |

“直接提测” follows [direct-submission.md](direct-submission.md) (defaults to `DEPLOY`; only explicit “不构建” sets `SKIP`).

## Registered Test Job

Resolve each `DEPLOY` row via [Function 3 - Jenkins Job Lookup](../../workspace-project-knowledge/references/functions-and-formats.md#function-3---jenkins-job-lookup) and [frozen-jenkins-parameters.md](../../../references/frozen-jenkins-parameters.md) (test env for apps, `canary` channel for tooling). Bind project, Job, test ref/SHA, environment/channel, frozen params, and purpose once in the submission plan.

## Consolidated Submission Authorization

沿用[执行清单的确认复用](../../../references/execution-checklist.md#执行清单的确认复用)与[提测指令与结果](../SKILL.md#提测指令与结果)。`ReviewedChange` 通过后，首次提测写入前准备一份完整 `SubmissionPlan`（`submission_phase=PLAN` 返回只读 `PREPARED`）：

- **主流程编排 / 独立提测**：原完整执行清单或当前提测指令及上下文已覆盖操作与目的时，预检通过即直接 `submission_phase=EXECUTE`，不重复询问二次确认；请求预览或缺少实质授权时停在只读并仅问缺项。
- **授权覆盖内容**：仓库/已审 diff/源分支/已核实测试目标（`dev`/`develop`）与 Git/MR 操作；`STANDARD|NO_WIKI` 与 Wiki 归属/模板；`DEPLOY|SKIP` 与 Job/参数/通道；Wiki 回链评论与独立 Bug 修复记录；`work_mode` 对应 TAPD 登记。
- **派生免二次确认**：按已授权规则派生的提交 SHA、MR ID、Wiki 及月份页/子页 ID、Jenkins 队列/构建 ID、已核实实施结果和模板补全，不要求再次确认。仅在范围、分支、操作集合、Job/环境/参数或目的发生实质变化（以及 `master` 操作或清理）时重新授权；提案调整见[清单展示规则](../../../references/execution-checklist.md#用户调整后的重新展示)。按[交付核对](submission-rules.md#common-write--whole-plan-review)由主代理一次核对，执行器在写前刷新可变事实并读回。

## Execution Order & Jenkins `TRIGGER_ACCEPTED`

```text
Each repo: Git commit/push/MR -> confirmed test-target containment
  -> DEPLOY: reuse verified predecessor (completed delivery reuse), or trigger Jenkins (BUILD_SUBMITTED)
     SKIP: no Jenkins call + SKIPPED_BY_INTENT
All required repos pass:
  -> one shared Wiki create/update/readback (STANDARD) -> idempotent Wiki-link comment
  -> one separate Bug repair record: publish/reuse + readback (also under NO_WIKI)
  -> one TAPD registration (status/owner/test-version)
```

- First check [completed delivery reuse](../../../references/execution-checklist.md#已完成交付的复用) (keep `BUILD_SUBMITTED|DEPLOYED|RELEASED` semantics; `RELEASED` is tooling-only; never replay `UNKNOWN`).
- For new builds, call [scripted delivery executors](../../../references/scripted-delivery.md) with `completionMode=TRIGGER_ACCEPTED` (refresh ref/SHA before triggering; pin merge SHA when supported). Proceed on exact `BUILD_SUBMITTED` queue receipt without polling build/logs. Report “构建任务已提交” using verified `jobUrl` (keep `queueId`/`queueUrl` internal; never claim deployment/publication success from queue acceptance; tooling Wiki uses prior channel or `当前版本：待发布`).
- States: `BUILD_SUBMITTED | DEPLOYED | RELEASED | SKIPPED_BY_INTENT | FAILED | UNKNOWN | NOT_ATTEMPTED` (`FAILED|UNKNOWN` blocks Wiki/TAPD writes).

## TAPD Status Policy

Run `register-test-submission.mjs` once after prior gates pass:
- `INITIAL` (or `CONTINUE` still in `修复中`): write & read back `待测试`, `current_owner` (non-empty `te`, else `reporter`; missing both blocks), and test-version once.
- `CONTINUE` already in `待测试`: `SKIPPED_ALREADY_WAITING_TEST` (no status/owner/version write).
- Any other status requires explicit user decision; partial/mismatch readback blocks without auto-retry or rollback.
