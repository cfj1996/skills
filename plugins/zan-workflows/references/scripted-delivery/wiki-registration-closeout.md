# Scripted Delivery — Wiki, Registration & Local Closeout

## Default-branch delivery and Wiki maintenance

Show the direct merge and exact minimal Wiki status patch together, identifying
their separate authority scopes. One explicit confirmation can cover both
unchanged scopes; do not ask again after merge. Cleanup/deletion still requires
its separate exact resource confirmation. After verified containment, invoke
the Wiki helper in `--mode update` with its exact ID/parent/title and original
body hash. This mode updates/reads only that Wiki and returns
`UPDATED|UNCHANGED` with `commentState=SKIPPED`; it neither reads nor writes
TAPD item/comments. A changed body/patch is a real new authorization boundary.
The temporary Markdown file carries only the approved request body and is
removed after invocation, never retained as workflow state.

## Final TAPD registration

`scripts/register-test-submission.mjs` uses `tapd-mcp` only. The plan binds
`workspaceId`, `entryType=bug|stories|tasks`, `entryId`, `workMode`, purpose,
`statusAction=WAITING_TEST|NONE` and `versionAction=WRITE|NONE`. Bug automatic
registration uses WAITING_TEST; Story/Task does not receive that status. An
applicable version uses the exact native `version_test` (Bug), `version`
(Story/Task), or a semantically verified `custom_field_*` with the complete
approved string payload in `testVersion`.

Decode actual MCP list wrappers (`base_url/data/count`), direct entity arrays,
status/data API envelopes, structured results and nested JSON strings. Explicit
API failures and ambiguous MCP text blocks still stop; successful acknowledgments
do not replace the required item readback. A pure preview never calls update tools.

Preview reads the item's workflow category when needed, resolves exact
`修复中`/`待测试` labels, verifies an allowed transition (including actual
`StepPrevious`/`StepNext` rows), and checks required fields' existing values.
It never adds unapproved required-field writes. Explicit actual labels are
supported; duplicate labels, unfamiliar shapes or invalid transitions stop.

For a Bug transition, read `te` (测试人员), `reporter` (创建人) and
`current_owner`. Write `current_owner` from non-empty `te`, otherwise
`reporter`, in the same update as the status and applicable version. Missing
both blocks. Preview exposes `assigneeSource`, the selected owner in
`payload.current_owner`, and `expectedAssignee` with the three old field
values. Execution rejects changes to these facts. The resolved owner can
satisfy a required `current_owner`; other required fields still need existing
values. Readback verifies all selected account names, tolerating TAPD's
semicolon separators/order, and reports `ownerState` plus `actualOwner`.

Version mapping uses native fields or enabled writable text/textarea custom
fields with exact `测试版本|提测版本` labels, or an explicit actual label.
Custom codes support numeric and word suffixes (`custom_field_one`);
configuration precedes custom-field use. Caller flags/codes cannot bypass
semantic checks. Preview returns resolved mapping, raw metadata/hashes, old
values and exact payload. Validate that preview once without another Agent
interpretation. Execution refreshes those facts before one update/readback;
native fallback retains any collected custom metadata fingerprint.

Execution also carries the existing consolidated confirmation and
`prerequisites`: `git=VERIFIED`,
`deployment=BUILD_SUBMITTED|DEPLOYED|RELEASED|SKIPPED_BY_INTENT`,
plus the helper's full `deploymentReceipt` for `BUILD_SUBMITTED` (state,
completionMode, Job/queue URL/ID, source repository/SHA, submitted params, writes=1),
or its original `RELEASED` package receipt (`BUILD_TERMINAL`, verified source,
positive queue/build identities, Job/build URL, original writes=1) plus matching
current test-target Git delivery. The whole-plan/lead checks still require the
same Job/environment/channel/parameters and actual package/version/content
availability; this receipt only satisfies its own tooling row. Reuse completed
operations under [delivery reuse](../execution-checklist.md#已完成交付的复用), never
fabricate another trigger or treat a package as a consumer deployment.
`profile=STANDARD|NO_WIKI`, with `wiki=VERIFIED|SKIPPED_NON_FUNCTIONAL` for
STANDARD or `SKIPPED_NO_WIKI` for NO_WIKI. This helper never calls Wiki tools.
For a Bug, EXECUTE additionally requires
`prerequisites.repairRecord={commentId, author, bodySha256}`. Use the exact string
comment ID/account and SHA-256 of the verified comment readback's raw
`description`, including TAPD's HTML normalization. The helper reads that comment
by ID in the exact workspace/Bug, requires one matching Bug record with the
expected author/title/body fingerprint, then refreshes current Bug state and
assignment before updating. Missing, conflicting or unreadable evidence blocks
without a write; a true/VERIFIED flag cannot substitute for a comment. PLAN may
omit this future evidence and fill it after the authorized late publication.
Story/Task needs no repair record and performs no comment read. The executor
returns the verified record identity for successful or skipped Bug registration.
Continue already waiting skips status, owner and version writes; a completely matching final
state is read-only. Unknown writes are never repeated. Partial readback
reports actual status/owner/version effects and blocks the submission result.

## Batched local closeout

`scripts/check-local-closeout.mjs` accepts the verified default delivery,
repository/origin, current task path and exact related branches. The delivery
needs `state=MERGED`, merged readback, containment, actual default verification,
original source branch and actual `master|main` target. The merge helper
returns `defaultBranch`/`defaultTargetVerified` for this handoff. Temporary
branches need their own explicit merged-MR source/target association.

By default `collect-local-occupancy.mjs` collects one scoped snapshot. It
queries related Codex SQLite task metadata with read-only SQLite and checks
process cwd/open-file paths through ps/lsof. It reads no chat/body, process
arguments/environment or file content. Nonarchived associated tasks remain
needed; no task is archived. Symlink aliases and files opened from an outside
cwd are considered. Unobservable processes, unsupported schemas/tools/platforms
and capped inventories remain unknown. Native support is Codex on macOS/Linux;
other tools can provide an explicit supported collector snapshot.

If such a fresh snapshot already exists, pass it without collecting twice.
Each resource has branch, exact path,
task/process state, whether later work needs it, evidence source, completeness
and checkedAt. Unknown, incomplete or older-than-60-second evidence does not
prove idle. Disposable ignored directories must come from explicit project or
human evidence; their names are listed compactly without reading content.

The helper reads worktrees once, batches fetch and exact ref snapshots,
checks full local-tip ancestry and inspects status/ignored data in parallel.
It returns `CHECKED|PARTIAL|UNAVAILABLE|NOT_TRIGGERED` with separate
`CANDIDATE|RETAIN|VERIFY|ABSENT` rows. Candidate means a proposal, not deletion
authority. `--execute` is rejected; no deletion/switch/prune/process-stop code
exists. Keep merge/Wiki outcomes separate, and recheck before any later exact
confirmed cleanup under the existing rules.

API references: [GitLab merge requests](https://docs.gitlab.com/api/merge_requests/)
and [Jenkins remote API](https://www.jenkins.io/doc/book/using/remote-access-api/).

## Shared test Wiki ownership

Follow [shared-test-wiki.md](../shared-test-wiki.md). `action=wiki` / `mode=ensure`
resolves a Task's parent Story as `wikiOwner`; Story/Bug owns itself. A new
Task submission uses its parent's title, never a project-prefixed Task title.
When the Story has no anchor, exact sibling Tasks/comments are checked for an
older linked page. Different linked page IDs block.

PLAN returns `wikiOwner`, `ownershipEvidence`, `commentOperations`,
`entryOperation=NEW_PAGE|APPEND_ENTRY|REUSE_ENTRY` and the exact body/hash.
For APPEND_ENTRY, no body is needed for discovery, but execution needs the
approved complete resulting body. Pass `entryRepoUrl` (`--entry-repo-url`) to
select a repository/branch entry, allowing the same branch name across repos.
For Task ensure EXECUTE copy `wikiOwner.entryType/entryId` into
`expectedOwnerType/expectedOwnerId` (`--expected-owner-type/--expected-owner-id`).
Include both owner anchor and current Task comment targets in confirmation;
helper writes/readbacks the owner first. `mode=link` remains current-item only;
`mode=update` remains exact-page/body only. Neither mode creates Wiki pages.

For one multi-project batch, carry one combined body/target in sharedWikiPlan,
complete all included Git/deployment gates before writing it once, then link
all delivered items to that page and finish registration. Same-owner Wiki
writes are serial; later plans use the actual resulting body hash. Repeated
calls do not duplicate the page/comments. An old CREATE_CHILD plan cannot be
executed after the common owner already links a page.

For a canonical REUSE_ENTRY update, `entryRepoUrl` is required. The helper
allows corrections inside the selected existing entry and rejects changes to
other entries or surrounding text. A confirmed multi-project update may pass
`entryUpdates` (`--entry-updates` JSON array), listing each existing entry's
`entryRepoUrl`, `sourceBranch` and optional `entryHeading`, including the primary
entry. Complete every included project's delivery gates before the one write.
The full body hash still guards write/readback; `wiki-entry.mjs`'s
`wikiReviewHash` is only for scoped review freshness, not write authorization.

Managed MR review calls `review-policy.mjs evaluate-merge` with `changeReview`
and freshly collected `currentChange` under [change consistency](../change-consistency.md).
It also requires `mergePermission=allowed` from the current execution account's
verified capability on the exact MR/protected target; missing, denied or unknown
permission blocks readiness. See the [MR contracts](../../skills/merge-request-review/references/contracts.md).
Readiness does not grant approval/merge authorization.
Omitting these new inputs fails closed; migrate callers instead of treating an
old code-only pass as a complete review. No new local evidence files are needed.
