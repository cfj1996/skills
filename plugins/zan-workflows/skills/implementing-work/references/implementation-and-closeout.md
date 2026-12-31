# Implement TAPD Work — Implementation, Verification & Closeout

## 3. Implement and verify

The lead runs this skill and owns shared operations. For multiple implementation
steps, apply [多任务实施](parallel-execution.md): use the lead directly
for small work; dispatch independent, ready scopes to
[开发子代理](../agents/task-implementer.md), normally at most two concurrently and
never more than three. Dependency, file ownership and shared-resource checks
apply across all projects. Unavailable delegation or inseparable changes use
serial execution, without creating extra Plans, Tasks, branches or ledgers.

Keep each repository's baseline, actual diff and verification separately. The
lead verifies predecessor outputs before releasing dependent work, and retains
completed effects when a task blocks. Pause affected dependents; independent
authorized work can continue only while its scope/resources remain valid.
Before integration and final review, stop related writers and verify they have
finished; then run agreed cross-task/cross-repository acceptance on stable code.
Missing required work blocks the whole handoff. A Bug also cannot publish its
completion comment or hand out a partly eligible `ReviewedChange`.
When the precise missing predecessor is an authorized dependency-output node,
return its provider's actual diff/verification/independent-review facts and the
remaining gap under [dependency-output rules](../../../references/execution-checklist.md#前置依赖产出与整体完成).
The orchestrator may perform only that node through its original Git/release
capabilities and then resume this same scope/branch/Task/Plan. This skill still
does not submit or publish, partial progress is not an eligible REVIEWED collection,
and failed/unknown writes, missing authority or explicit IMPLEMENT restrictions
cannot use this route to continue delivery.

Use current requirement/acceptance references and confirmed amendments to
identify behaviors to preserve, change or remove. Existing code and reference implementations do not override those requirements.
For `adopted` Zan projects, apply [Zan 合规审核](../../merge-request-review/references/zan-conformance.md)
using the deepest target `AGENTS.md`, `StandardAdoption`, active `exceptions`,
and `manifests/task-routing.yaml` routes for every changed file/hunk (including
`ZAN-SCOPE-MINIMAL-001` and state/data review via `governance/state-data-review.md`).

Implement the smallest coherent change in observable behavior slices. Check
the assumption most likely to invalidate the approach first, then verify each
slice before expanding. Concrete risks such as permissions, amounts, data
consistency and shared interfaces determine failure, regression and compatibility
coverage; a small diff does not lower that coverage.
For a narrow presentation fix, reproduce the reported layout using the affected container
and its real viewport before changing shared behavior. If introducing a component or import,
first verify it resolves in the actual app. Add another viewport, data variant, or consumer
only when it can expose a different failure or is a required acceptance case.

Before verification, apply [local verification budgets](../../../references/local-verification.md):
inspect the project's runtime and actual script scope, then select the smallest
sufficient behavior tests/reproduction and affected file/package checks. Avoid
running project-level whole-repo `lint`, `build`, or heavy full-project
`typecheck` by default (do not hardcode them as automatic post-dev steps, and
only run them when explicitly requested or when a concrete uncovered risk
requires it). For `adopted` Zan projects, prioritize fast contract checks (e.g.
`contract:check`, plus `contract:release-check` when API/contract files change);
run full-project `typeCheckCommand` only on demand or defer honestly to CI/Jenkins
without claiming it passed locally or substituting Vite/build/unit tests for it.
Apply its project-check selection matrix: absent checks create no installation
work; diagnose existing configuration failures once and distinguish optional
gaps from actual required-check or delivery blockers. Do not repair an unrelated
toolchain to make a nonessential command pass. Equivalent evidence must cover
the same acceptance and risks; required gaps still block dependent work.
Broaden only for an explicit requirement or a concrete uncovered risk; retain
required checks as blockers when incomplete. Keep heavy checks serial across
repositories/workers and run them with the bounded executor. Tests should observe
public behavior rather than mirror private implementation. Reuse valid evidence;
repeat only checks invalidated by later changes. Record actual scope, results and
gaps in memory, without workflow evidence files. Never report unrun, timed-out or
resource-limited checks as passed.
Run a stable set of selected local commands together with
[`run-local-check --batch`](../../../references/local-verification.md#已选检查合批).
Share a common command across Tasks in this batch and carry its receipt to review.
Reviewers use the actual diff and outcome for the same inputs. Human edits, a changed
consumer, command, environment or acceptance condition reopen only affected evidence.

## 4. 开发收尾

Compare the final diff with the starting baseline and approved scope. Exclude
unrelated paths; check removed, moved or disconnected logic against authorized
behavior changes or a reachable equivalent replacement.
Reconcile the full pending delivery diff and the delta since the last reviewed
revision, including manual edits and conflict resolutions. Retain each material
behavior's basis, code evidence, direct/indirect impact and verification in
Change/Verification/Review. Necessary technical work may support the approved
goal; an extra behavior needs its own scope basis. Record documentation changes
needed by later delivery, without requiring a Wiki or writing it in IMPLEMENT.
For delegated work, the lead reconciles actual task/path changes and verification
coverage before review. Worker self-checks are evidence, not independent review.
Before assigning a reviewer, apply [实现评审复用](../../../references/change-consistency.md#实现评审复用).
Carry forward a current independent pass covering the selected change. Where review
is due, group the open scope into one `POST_CHANGE_REVIEW` per repository. Supply the [change-reviewer](../agents/change-reviewer.md) with the full diff,
approved Plan/brief (explicitly including the confirmed checklist and non-touch boundaries), repository/branch, behavior expectations and their sources,
risks, verification results and gaps; for `adopted` Zan scopes also pass the
verified `AGENTS.md`/`StandardAdoption` classification, matched `task-routing.yaml`
routes/resources, active `exceptions`, and lightweight contract-check (plus any
on-demand `typecheck`) receipts. Include earlier findings and the affected delta on rework. Independent
repositories still need their applicable integration acceptance.
If review identifies downstream breakage caused by this diff, fix compatibility inside the approved change scope first; if an unavoidable contract change or suggested refactor requires editing out-of-scope downstream modules or rewriting pre-existing code, stop rework and return the affected scope to the user for explicit confirmation before expanding edits.
For a specifically approved predecessor-output node, identify that exact purpose
and provider scope in this review. Obtain independent review of the provider's
current code and required pre-delivery checks while keeping later integration
acceptance and the whole-Bug final-comment review pending. That local pass only
supplies provider facts for the orchestrator; it is not a partial eligible
ReviewedChange, a completed Task/Story/Bug or an exemption from the atomic
Git/release capability's own gates. Review the actual complete Bug comment when
the required scope is all ready, reusing unchanged provider code-review evidence.
For a grouped Bug, obtain this review for every required repository, supply the
full Bug boundary and applicable cross-repository acceptance, and attribute
comment claims to the evidence each review covers. Do not infer that one
repository's review accepts another repository.
For whole-work Bug review include record authorization and the proposed complete
final comment, not a future comment ID/readback; an explicitly scoped predecessor
review uses the narrow rule above and leaves that complete-comment review pending.
One independent review covers requirement behavior and
engineering design/test coupling. Map its private line to
`REVIEW_PASSED|REVIEW_FAILED|NOT_RUN`. Keep the distinct findings in the normalized
reason and discard the private line. Address related findings together, then verify
and review the affected delta.

After all required repositories and cross-repository acceptance pass verification
and review, refresh their source/diff facts; changed evidence reopens only the
affected checks/review. Aggregate the reviewed claims into one flat Bug repair-record
draft under the same authorization. For `SUBMIT|GO_LIVE`, return that reviewed draft
without a comment write; publication/readback belongs to submission after its Git,
deployment and applicable Wiki/link gates. For `IMPLEMENT`, publish/reuse and read
back the single record only at the final implementation endpoint. A failure there
blocks final completion while retaining the actual code/review result; resume only
missing work. Same-round rework refreshes the draft and affected review, not comments.
Story/Task has no repair-record obligation.

Return `REVIEWED` only when repository, branch, scope, verification and review pass.
For Bugs also require the reviewed record draft; an IMPLEMENT endpoint additionally
requires its final record readback. Submission-bound `REVIEWED` never requires future comment evidence.
Report 本轮开发完成 for this reviewed scope. An authorized submission continues
with these receipts in the same turn. Otherwise an incomplete scope returns
`BLOCKED` with the actual gap.
Keep one in-memory `ReviewedChange`, or `reviewed_changes` for grouped work,
paired to definitions by canonical repo/origin/fixed_branch, not array position.
Each grouped result retains its selected scope and the confirmed required set;
Bug results reference the same reviewed record draft and, only when already
published at the selected endpoint, its verified comment. Until the whole scope closes, report `BLOCKED` plus actual
per-repository progress without labelling partial results `REVIEWED`. On resume,
verify completed source/review evidence and any actual published record, then only finish
missing or invalidated work. Add no report file or runtime ledger.
Do not commit, push, submit, merge, publish, or write a Wiki in this skill.

On contract arrival, resume the original branch/Task/Plan and refresh only
affected contract bindings, code/manual changes, verification and review. Pure
technical fact completion preserves business approval; new integration outside
the old Mock-only authorization or material behavior/operation changes require
the complete current checklist and affected approval. Active Mock is local-only
by default. Carry the current Mock inventory, dependency evidence and real
verification limits to delivery; ordinary implementation approval grants no
Mock test-delivery authority and no production authority.

