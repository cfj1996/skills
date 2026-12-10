# Go Live — Cleanup Procedure

## Cleanup procedure

Run only for `operation=CLEANUP` after its exact confirmation:

1. Re-read the repository, current task path and branch, `git worktree list`,
   every planned worktree status/ignored/lock/occupancy fact, local branch tips,
   and refreshed target refs. Re-prove full-tip containment and association.
2. If any path, branch, SHA, dirty state, lock, occupancy, or candidate set
   differs from the confirmed plan, perform no deletion. Return the refreshed
   plan with `AWAITING_CONFIRMATION` or classify the resource
   `RETAIN|VERIFY`; never silently narrow or expand the confirmed target set.
3. Reject protected/baseline branches (`main|master|develop|dev`), the current
   checked-out branch, the current task's worktree, active or locked worktrees,
   dirty/untracked worktrees, unpreserved ignored data, undelivered tips, and
   uncertain occupancy. Local candidacy never proves remote candidacy; a
   combined plan's remoteTemporary rows require the independent remote checks.
4. For each unchanged confirmed candidate, remove its associated worktree first
   with ordinary `git worktree remove <exact-absolute-path>` and no force flag;
   read back that the path and worktree registration are gone. Then delete the
   exact local branch from a safe remaining worktree with
   `git branch -d -- <exact-branch>` and read back that the local ref is absent.
   A branch without an associated worktree skips the first operation.
   For a test-merge branch whose verified target is dev/develop, use the
   verified upstream handling in
   [local-closeout.md](local-closeout.md#confirmed-cleanup) so `-d`
   checks that exact fetched target even when HEAD is master. Keep the fresh
   full-tip proof; do not force-delete or switch branches to make it succeed.
5. Never use `rm -rf`, `git branch -D`, `git worktree remove --force`, broad
   pruning, branch switching, or process termination. The local stage never
   deletes remote refs; the explicitly confirmed remoteTemporary stage uses
   [remote-cleanup.md](remote-cleanup.md) after local success.
   Stop on the first failure and preserve every unprocessed resource.
6. Return cleanup state `CLEANED` only when every confirmed operation and
   readback succeeds. Otherwise return `PARTIAL|BLOCKED` with completed and
   retained resources separately. Cleanup failure never reverses or disguises
   an already verified `MERGED` delivery.

Do not deploy a business application to production, run smoke tests, update
TAPD status or comments, publish a test version, or write local workflow state.
Involved tooling packages require verified official latest publication. Check
existing latest first; only an evidenced `NEEDS_RELEASE` permits a new Jenkins
trigger through `running-release` under the complete delivery plan. No retry or
interruption recovery is built into this skill.
Remove the transient approved Wiki-body Markdown file after its helper call;
it is only a request carrier, never a workflow record. Other explicit version or
environment publications use `running-release` with their exact release plans.

`是否上线：已合并` means that the approved current-round commits are verified
in `origin/master`; it does not claim that a production version was published.
Tooling `当前版本` denotes the latest verified publication channel:
`canary` for `canary`, `latest` for `official`. Latest delivery completion
requires registry, consumer-version and Wiki readbacks as well as merge proof.

