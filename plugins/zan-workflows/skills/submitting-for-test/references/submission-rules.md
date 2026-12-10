# Submission Rules

Concise execution rules for `submitting-for-test`. Follow [deployment-and-confirmation.md](deployment-and-confirmation.md) for mode/authorization resolution and [tool-routing.md](../../../references/tool-routing.md) for MCP transport (never use browser automation as default).

## Common Write & Whole-Plan Review

- Prepare one consolidated plan bound to the main execution checklist or direct submission request; refresh mutable facts immediately before each write without re-prompting for authorized derivations (commit/MR/queue/Wiki IDs).
- Routine delivery adds **zero** extra independent reviews and **zero** repeat tests: the lead verifies targets/receipts once, executors enforce prerequisites and immediate readbacks, and `POST_WRITE` checks all final receipts once. Only refer unresolved material deltas, conflict resolutions, or ambiguous receipts to a private reviewer.
- Failed or `UNKNOWN` writes stop dependent steps immediately; never auto-retry or infer success without fresh readback.
- Bundle execution: `GIT_DELIVERY_BUNDLE` (local commit/push + `merge-reviewed-branch.mjs`), `JENKINS_TEST_DEPLOY` (`run-jenkins-release.mjs`), `WIKI_WRITE_AND_LINK_BUNDLE` (`ensure-test-wiki.mjs --execute`), separate `BUG_REPAIR_RECORD` (after Wiki/link, before registration; kept under `NO_WIKI`), and `TAPD_REGISTRATION_BUNDLE` (`register-test-submission.mjs`).

## Git Delivery

- Deliver from the original fixed branch to the exact verified test branch (`dev` or `develop`, never normalized across aliases). Never rebuild on the test target, substitute `merge/*`, or include unreviewed files.
- Already delivered / merge disabled: run `merge-reviewed-branch.mjs` with `mergeMode=CONTAINMENT_ONLY` on committed reviewed SHA; require `VERIFIED` / `VERIFY_CONTAINMENT_ONLY`, `containment=true`, and `writes=0` (missing containment blocks without creating an MR).
- Ordinary merge: check [commit-readiness.md](../../../references/commit-readiness.md) before first commit, commit/push reviewed payload via local Git, invoke `merge-reviewed-branch.mjs` once, and prove remote test-target containment before any Wiki/TAPD write.

## Standard Wiki (`STANDARD`)

- Follow [shared-test-wiki.md](../../../references/shared-test-wiki.md) (one page per Story/Bug) and [change-consistency.md](../../../references/change-consistency.md). Invoke `zan-workflows:drafting-wiki` (never pass a user-supplied Wiki URL) and require `terminal_state=VALIDATED` (target `REUSE_EXISTING|CREATE_CHILD|CREATE_MONTH_AND_CHILD`) or `SKIPPED_BY_POLICY` (`NON_FUNCTIONAL_CONTINUE` with retained existing page/entry readback).
- Mandatory discovery order: (1) check owner/Task details & full comment pages for existing linked Wiki; (2) query `get_wiki(name=YYYY-MM)` matching root `1150372234001008260`; (3) query deterministic child title `MM-DD: 中文简述` (same-title without owner link blocks; never pass unsupported `parent_wiki_id` or list all Wikis).
- Never write the canonical entry body into the month page. Execute once via `skills/submitting-for-test/scripts/ensure-test-wiki.mjs` (default read-only preview; `--execute` after confirmation with transient `--body-file` removed afterward):

```bash
# Create child (for CREATE_MONTH_AND_CHILD omit --expected-month-id)
node skills/submitting-for-test/scripts/ensure-test-wiki.mjs \
  --tapd-url '<full-story-url>' --source-branch '<feature-branch>' \
  --creator <tapd-user> --body-file <approved-wiki-markdown> \
  --month '<YYYY-MM>' --wiki-title '<MM-DD: 中文简述>' \
  --expected-month-id '<month-id>' --expect-target CREATE_CHILD --execute --json

# Update existing child
node skills/submitting-for-test/scripts/ensure-test-wiki.mjs \
  --tapd-url '<full-story-url>' --source-branch '<feature-branch>' \
  --expected-wiki-id '<wiki-id>' --expected-month-id '<parent-id>' \
  --wiki-title '<title>' --expected-body-sha256 '<before-sha256>' \
  --body-file '<resulting-markdown>' --comment-author '<tapd-user>' \
  --expect-target REUSE_EXISTING --execute --json
```

- Built-in root ID `1150372234001008260` applies to workspace `50372234` (supply `--root-wiki-id` for other workspaces). Read back created/updated pages immediately; require `LINKED|ALREADY_LINKED` on exact comment format:
  `提测wiki：[https://www.tapd.cn/{workspace_id}/markdown_wikis/show/#{wiki_id}](https://www.tapd.cn/{workspace_id}/markdown_wikis/show/#{wiki_id})`
  (conflicting 提测 Wiki link blocks; do not invoke `linking-tapd-wiki` again after `ensure-test-wiki.mjs` succeeds).
- Status field on child: business `是否上线：未合并`; tooling `当前版本：canary|latest|待发布` (`TRIGGER_ACCEPTED` preserves prior channel or uses `待发布` — queue acceptance never proves publication).

## No Wiki (`NO_WIKI`)

Omit all Wiki discovery, drafting, page writes, and Wiki-link comments (Bug repair record still runs).

## Test deployment and TAPD status

Follow [deployment-and-confirmation.md](deployment-and-confirmation.md) and [completed delivery reuse](../../../references/execution-checklist.md#已完成交付的复用).
- Reuse matching `BUILD_SUBMITTED|DEPLOYED|RELEASED` predecessors (`RELEASED` satisfies tooling rows only); never replay `UNKNOWN`.
- For new `DEPLOY`, use `TRIGGER_ACCEPTED`: verify target ref/SHA, require exact `BUILD_SUBMITTED` queue receipt, and continue without waiting. A queued or building task is sufficient — do not require a build number, terminal result, actual checkout, or publication readback before Wiki/TAPD. A missing, rejected or unknown trigger receipt blocks later writes.
- `SKIP` records `SKIPPED_BY_INTENT` without claiming a published test environment.
- TAPD status: `INITIAL` writes and reads `待测试`, `current_owner` (non-empty `te`, else `reporter`; missing both blocks), and test-version once; `CONTINUE` already in `待测试` records `SKIPPED_ALREADY_WAITING_TEST` with zero duplicate writes.
