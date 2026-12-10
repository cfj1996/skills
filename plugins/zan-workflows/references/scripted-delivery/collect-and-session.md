# Scripted Delivery — Collection & Live MCP Session

## 开发前的只读采集

需求开发、Bug 修复和准备技能缺少同一批原始事实时，在 workflow-session 发送一次
`action=collect,phase=PLAN`。输入为 `{workspaceId,items,repositories?}`。
`items` 只列实际选择的 `{entryType,entryId}`，类型为 stories/tasks/bug，完整 ID 用字符串。
已有明确终点时可传 deliveryMode。BRANCH_ONLY 只取分支所需的工作项身份和标题。
确需评论来源的条目可加 `comments:true`。结果按原顺序去重，每个 Task 的真实父 Story
只返回一份。已选 Story 不会因为有兄弟 Task 就将其纳入开发。没有此缺口时复用原证据。

已定位的仓库才传 `repositories:[{repositoryPath,originUrl,fixedBranch}]`。
同一工作树核实一次根/远端身份，一起查询所需分支，保留各自的本地祖先关系。
`NEEDS_REF_REFRESH` 表示跟踪引用不等于实际远端，刷新该仓再判断。`COLLECTED`
是只读事实，不代表分支可创建、账号已核实、范围已授权或交接已就绪。若原会话已持有
顶层 recorder 的 runId，传给脚本会话复用。可变状态、人员和 refs 仍在对应写入前刷新。
为同一批 Bug 准备修复状态时，可在所选 Bug 上带
`repair:{workMode,repairOwner}`，repairOwner 为原规则要求的已核实账号及空间成员依据。
相同真实工作流类别共享一次状态映射查询。已待测试的 CONTINUE 保留处理人；
修复人证据不足时只返回待补项。statusProposal 是只读提案，写前仍检查真实身份、授权、状态和处理人。

历史任务需要恢复既有效果时，`action=task-readback,phase=PLAN`
接受 `{proposal,idsByKey}`，其中 proposal 为原已审 TaskBreakdownProposal，idsByKey
只映射实际已知的 key 与 ID。已知 ID 精确读回；缺 ID 的拟建项才分页检查准确父需求的
稳定标记，再按所选 ID 读回字段。输出沿用 records、proposalFingerprint 和原校验，
该命令只读恢复已有 Task 的历史结果。TAPD Plan 直接引用工作项及功能编号。
已读回项继续保留，issues 中无法核实的 ID 只补准确只读查询；发现阶段失败不报告“未创建”。
会话关闭回执的 stageTimings 分别列本会话采集、任务准备、交付请求的次数与执行毫秒，
模型调用间隔和用户等待不从这些数字推断。

Use the current [execution checklist](../execution-checklist.md#围绕同一清单编排)
and existing handoffs as scope/authority. Prepare the exact technical inputs
once, then compose a stable, already-authorized segment with the exported
helpers or `WorkflowSession.dispatch()` inside one controlled Node/tool call.
Await and check each real result before deriving the next input; e.g. use the
verified delivered target SHA for the selected build, never a guessed future
merge ID. Stop that segment on a mismatch, missing prerequisite or unknown
effect and return the actual completed effects and first gap to the caller.

Do not return to the model merely to rediscover the plan between deterministic
GETs, fields or unchanged bundles. This is composition of existing capabilities,
not a new JSON execution language or end-to-end engine. Do not blindly pipeline
future requests, bypass each helper's PLAN/confirmation/live checks, or put a
still-unapproved business choice inside the batch. Finish the session before
human/reviewer waits and after the final selected operation.

An explicitly authorized package/test-service predecessor may be executed by
its owning Git/release helpers before the complete work is REVIEWED, under the
shared dependency-output rules. Its provider code review and all exact operation
gates remain mandatory; neither formal submission nor parent completion follows
from that partial output. Verify real package/service availability before
dependent integration. An UNKNOWN write never permits replay or a new session
to bypass the original write barrier.

## Reuse one live MCP session

For successive previews/executions/helpers, start
`volta run --node 22.20.0 node scripts/workflow-session.mjs --allow-execute --json` with stdin kept open
(one terminal/exec session). Send one JSON line per request: unique string
`id`, `action=merge|release|wiki|registration|closeout|job`, `phase=PLAN|EXECUTE`
and the helper's `input` object. Read its response before sending the next
line through the same process. Input names match the exported helpers,
including the Wiki helper's parsed camelCase inputs.

> **Antigravity 宿主提示**：Antigravity 的 `run_command` 每次调用为独立新 shell。对于单次只读采集或已授权单请求连续提测，优先使用一次 `<<'JSONL'` 管道传入请求行与 `{"id":"finish","action":"finish","phase":"PLAN","input":{}}`（EOF 自动收尾退出）；仅在多步交互依赖上一步输出时，启动后台任务并用 `manage_task(send_input)` 逐行写入。

PLAN overrides input `execute=true`. EXECUTE needs the startup capability
flag plus exact current-plan `confirmed=true`; the flag is not business
authorization. Closeout and Job lookup reject EXECUTE. Requests run sequentially; a failed
or unknown execution blocks later writes while allowing read-only inspection.
Duplicate IDs are rejected, not replayed. No workflow file, effect ledger or
interruption recovery exists.

A failed PLAN with no mutation attempt can be corrected and previewed again
under a new ID. It does not poison execution or grant write authority. The
no-retry rule applies to failed/unknown mutations; never use it to forbid
collecting missing evidence or fixing a read-only decoder.

The pool starts/initializes each needed MCP once and shares its connection
and tool catalog. Ref/item/metadata/confirmation/build facts are not cached;
their checks remain fresh. Failed connections stay failed without a relaunch.
The default idle limit is 5 minutes. Reuse a session for consecutive operations;
finish it before a long human/reviewer wait or immediately after the final
selected operation, rather than leaving its MCP processes open for later prose.
Standalone helper CLIs remain available for isolated calls or after a session ended.

Send this read-only control request and require its actual close receipt:

```json
{"id":"finish","action":"finish","phase":"PLAN","input":{}}
```

`SESSION_CLOSED` with `cleanupComplete=true` confirms process cleanup, not business
delivery success. `CLEANUP_FAILED` is nonzero and cannot be reported as clean exit.
The close receipt includes MCP process-group checks, `executionSettled`, tracked
local-child exit checks, and `requestCount/busyMs/idleMs/shutdownMs/lifetimeMs`.
Unknown or uncooperative work keeps the cleanup result unverified; do not infer
success or replay any earlier mutation. Verified group cleanup applies to
macOS/Linux; other platforms report their unverified cleanup scope explicitly.
Programs deliberately escaping the owned process group are outside that proof.

Optional startup flags, in seconds:

- `--idle-timeout-seconds N`: default 300; input gaps do not consume a request's budget.
- `--request-timeout-seconds N`: override the whole-request budget. Otherwise ordinary
  requests use 180 seconds; EXECUTE merge/terminal-release requests retain the original
  CI/build wait budget plus 180 seconds for surrounding checks (default total 33 minutes).
  `TRIGGER_ACCEPTED` test submission uses the ordinary budget and never waits for a build.
- `--shutdown-timeout-seconds N`: default 2, at most 30; bounded cleanup/exit verification.

Structured stderr events identify `REQUEST_STARTED` and `REQUEST_FINISHED` by `requestId`,
action and phase, with ISO timestamps, deadline, active elapsed time and preceding
idle time. The final lifecycle event reports cleanup and totals. Stdout remains one
request/result JSON line with `id` and `result`. Diagnostics never use that top-level
`id`, so ID-based response selection also works when a PTY combines stdout/stderr.
Match the `id` plus `result` envelope, not a state-word substring from diagnostics.
Continue draining output until the close receipt/exit; waiting for a PTY process
without consuming its output can block its writer on a small terminal buffer.
Events do not log request bodies, credentials or Wiki content.
The CLI also copies whitelisted lifecycle metadata to the dedicated local
[execution feedback recorder](../execution-feedback.md), linked by an explicit
ZAN_WORKFLOWS_RUN_ID or marked DELIVERY_ONLY. Recording is best-effort and
never shares the stdout/onEvent failure gate. This narrow diagnostic exception
stores no raw plans/results, write authority, effect ledger or recovery state;
feedback upload remains explicitly user-triggered. Process lifetime includes
idle/cleanup and must not be presented as one request's execution time.

A request deadline aborts connected MCP/HTTP/polling and scoped local checks, closes
the session, and prevents late responses from starting later writes. An interrupted
EXECUTE returns `UNKNOWN`, `writes=null`; PLAN reports a blocked read-only operation.
Known public MR/queue/build/Wiki/work-item identities survive the timeout, including helper
facts settled within the same bounded close. Progress-only identifiers remain
under `observedIdentifiers`; they prove neither write completion nor readiness.
Do not treat retained identities as a successful receipt or permission to retry.
First inspect actual remote effects, never automatically retry or restart mutations.
Idle expiry only closes resources; reopening for further work must refresh actual facts
and consume the existing accurate handoff/authority, not restore hidden session state.

Wait for the single `SESSION_READY` event before sending input. On a PTY the
session switches only its own stdin to raw mode, preventing canonical-line
truncation and input echo. Long Chinese JSON is accepted up to 256 KiB;
oversized/malformed requests stop before helper calls. Ctrl-C terminates the
session; Ctrl-D ends its input after the current bounded request. EOF, finish,
signals and idle shutdown restore its original
TTY mode. Do not locate another `/dev/ttys*` or run manual `stty` commands.
The pinned helper runtime is independent of a business project's older Node
version; keep that project's own runtime for its build/install commands.

