# Development rules

## Pre-edit gate

Do not edit until all are true:

- the definition is `READY_FOR_HANDOFF` and matches the confirmed complete
  SESSION proposal and its current authorization, or the confirmed TAPD Plan
  and current START scope;
- actual canonical repository path, Git root, and origin match the definition;
- starting HEAD, current branch, and `git status --short` are known;
- the exact fixed branch is created or selected according to the definition;
- branch creation, when selected, uses the definition's exact verified base
  ref/SHA;
- branch creation/selection has a matching current-conversation confirmation
  source for repository, scope, source/base, target branch, operation and purpose;
- current branch equals that fixed branch; and
- required Bug state/account changes were displayed in Chinese and authorized in the
  current authorized startup, then checked by
  the lead/helper against actual state/owner/member evidence and exact authority
  (independent scrutiny only for a substantive ambiguity), written/read back with
  both status and verified repair-owner
  `current_owner`; or the evidence-backed status action is
  `NO_CHANGE|SKIPPED_ALREADY_WAITING_TEST|NOT_APPLICABLE_NON_BUG`;
- the concrete preview maps exactly to the internally verified payload/base;
  raw wire fields and full SHA need not be printed to the user;
- Bug `NO_CHANGE` proves both active status and the verified repair handler;
  an already-active Bug still owned by a tester needs an authorized correction.
  A waiting-test continuation preserves both state and owner;
- overlapping pre-existing changes have been reconciled or block the work; and
- for any target repository/subproject whose path or knowledge declares Zan
  adoption, read the deepest applicable `AGENTS.md` and `StandardAdoption`,
  classify it via [Zan 合规审核](../../merge-request-review/references/zan-conformance.md)
  (works uniformly across Codex, Antigravity, and other hosts even when nested
  `AGENTS.md` is not auto-loaded), route planned files/signals through
  `manifests/task-routing.yaml` to load applicable `rules/`, `bindings/`,
  `recipes/`, and active `exceptions` (including exit criteria when touching
  legacy code), and stop if adoption is `misconfigured` or `unknown`.

For one Bug spanning repositories, apply the definition/repository/scope checks
to the whole confirmed `work_definitions` set before the first write. Use one
shared status/owner operation/readback, then create/select each
repository's fixed branch at its source-work boundary. A failure in one required
repository blocks Bug completion, including when other repositories already passed.

## Direct branch rule

Use the verified project, fixed branch and approved working location.
Create a worktree only at the exact approved path under the applicable
workspace Git rules. Keep the fixed branch checked out and preserve unrelated
working changes. Multiple Bugs may share the same confirmed branch.

## Change and verification

- For multiple steps, use [多任务实施](parallel-execution.md). The lead completes
  shared branch and applicable Bug writes before delegation, assigns disjoint
  write scopes/resources and validates returned changes; workers do not run the
  whole workflow. Stop and confirm related writers have exited before changing
  ownership, shared setup or branches, or doing integration/final review.
- Use the confirmed scope, its verification requirements and any applicable
  Task scope. A brief can carry behavior, evidence and steps for that scope.
  Load scheduling guidance when the user requests it.
- Diagnose before changing code and keep the implementation within approved
  scope.
- Implement and verify observable behavior slices. Check the highest-impact
  uncertain assumption early, and observe behavior through the public boundary
  relevant to this change. Concrete risks determine exceptional, compatibility
  and preserved-behavior cases, including for a narrow change.
- Follow [本地验证范围与资源预算](../../../references/local-verification.md)
  for project-native checks: affected scope first, avoid running heavy
  project-level `lint`, `build`, or full-repo `typecheck` unless explicitly
  requested or needed for a concrete uncovered risk (never hardcode them as
  unconditional local runs, nor forbid them when genuinely needed), and run one
  heavy command at a time with bounded execution when triggered.
  For `adopted` Zan projects, fast contract checks (such as `contract:check`,
  plus `contract:release-check` when API/contract files change) remain priority
  local checks; heavy full-project `typeCheckCommand` is run on demand or
  deferred to CI/Jenkins with scope stated honestly.
  A tool wait timeout alone does not terminate a check. Preserve required-check
  blockers; do not retry OOM/timeouts with larger heaps or unchanged commands.
- Never claim an unrun check passed. Report unavailable or failing required
  checks as blockers.
- Do not create workflow-owned evidence such as `raw.md`, `raw.json`,
  `__test___/<id>`, `.zan-workflows`, or serialized input/output reports.
- Before review, compare the actual final diff/status with the starting
  baseline and exclude unrelated changes.
- After every required repository and agreed cross-repository acceptance passes
  verification/review, recheck source facts and the shared final record draft
  under [repair-record rules](bug-repair-record.md). Submission-bound handoffs
  contain the reviewed draft without a published-comment prerequisite. Only an
  IMPLEMENT endpoint writes/reuses and reads back that record before final exit.
  Per-repository progress cannot become independently eligible `REVIEWED` results.

## Review boundary

The reviewer receives current in-memory facts and the exact source diff. Its
one-line Chinese response is private. Map the response to a public review state
and discard the raw line after extracting a concise failure reason.
Every implementation requires this independent review. Supply the applicable Plan,
brief or Bug investigation summary and risk; examine both requested behavior
and engineering design/test
coupling without requiring a fixed number of reviewers.
