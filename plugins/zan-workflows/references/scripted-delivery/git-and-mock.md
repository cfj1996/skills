# Scripted Delivery — Git Delivery & Mock Safety

## Git delivery

`scripts/merge-reviewed-branch.mjs` owns exact MR discovery/reuse/create,
CI waiting, fresh ref/approval checks, one merge and source containment.
It uses `gitlab-mcp`; local Git only checks repository identity and fetches/
verifies ancestry. It does not commit, push, edit MR text, approve an MR,
rewrite history or delete branches. Resolve all reviewed diff/commit facts
before invoking it. If an existing MR title/body really needs an update,
include that explicit update in the plan before this executor; do not create
another MR just to update metadata.

Required plan facts: `projectId`, `repositoryPath`, exact `originUrl`, original
`sourceBranch`, `targetBranch`, `purpose`, current `reviewPassed=true`, explicit
`pipelineRequired` and new-MR title/description when applicable. Preview binds
`sourceSha`, `targetSha` and any exact `mrIid`. Execute also needs the matching
confirmation (`confirmed=true`). Test-delivery targets are the verified
`develop|dev`; default-delivery targets `master|main` must both match the
project's actual default branch during preview and again before merging.
A default-branch change invalidates the plan even when its old ref has not moved.
For test targets only, an AUTO/MANUAL call with no open MR first checks whether
the reviewed source is already contained in the current target. Equal live
tips or fetched ancestry return `state=VERIFIED`,
`operation=VERIFY_CONTAINMENT_ONLY`, `containment=true` and writes=0, without
creating an MR, waiting for CI or claiming an MR merge. `deliveredSha` and
`observedTargetSha` are the verified test-target tip. An unavailable check or
changed target blocks before writing; an evidenced non-containing target may
continue the already-authorized ordinary MR path.

When the checklist disables merging or the developer already delivered the
change, call `mergeMode=CONTAINMENT_ONLY` with `execute=false`, the exact reviewed
source SHA and dev/develop target. It needs only project/target read tools and
never falls through to an MR write if containment is absent. It can verify
the immutable source even if its remote branch is gone. It is a Git delivery
receipt for test submission, not default-branch MR/cleanup evidence, and does
not clear an outstanding exact-MR manual handoff in a workflow session.
Source remains the original
`feature/*|fixbug/*`; conflict branches use the shared
[A → C → B flow](../conflict-merge.md), reusing the main checklist's conditional
resolution authority or obtaining standalone confirmation. Temporary cleanup
requires its own exact covered resources; automatic resolution alone grants none.

```bash
node scripts/merge-reviewed-branch.mjs --json <<'PLAN'
{
  "projectId": "<verified-project-id>",
  "repositoryPath": "<exact-repository-root>",
  "originUrl": "<verified-origin>",
  "sourceBranch": "feature/<original-branch>",
  "targetBranch": "develop",
  "title": "feat: <reviewed-change>",
  "purpose": "<delivery-purpose>",
  "reviewPassed": true,
  "pipelineRequired": true
}
PLAN
```

Copy the complete preview and confirmed authority into a later stdin call
with `--execute`. For an uncommitted submission, the one `GIT_DELIVERY_BUNDLE`
validation first binds the exact local diff/file list and commit message.
Commit and push with ordinary local Git, reading back their deterministic
results. The generated source SHA goes into this same authorized merge plan;
it is not a reason to repeat review, display or confirmation. The script
still checks it against the remote branch immediately before merge.

Approval checks accept rule arrays and complete legacy counters. The connected
MCP can normalize `/approvals` and omit its counters/rules. For that recognized
summary, use a same-instance GET-only metadata check to verify the edition;
never infer zero required approvals from missing fields or a 404. Community
Edition approvals are optional, so an unapproved summary is recorded as
`COMMUNITY_OPTIONAL`, while server mergeability, CI and discussion gates remain.
Enterprise Edition reads the exact MR's raw `/approvals` to recover counters
or its satisfied-requirements boolean. Pending approvals, invalid data,
unknown editions and permission/connection failures stop. Report the actual
`approvalEvidence`; no approval write or forced merge exists. Refresh refs
and exact MR readiness after this evidence check, at the merge boundary.

The narrow GET fallback fills fields missing from MCP and reads only
`/metadata` and this project's exact MR `/approvals`, using existing credentials
without redirects. It performs no remote writes. Edition semantics follow
[GitLab approvals API](https://docs.gitlab.com/api/merge_request_approvals/)
and [metadata API](https://docs.gitlab.com/api/metadata/).

CI polls only the exact MR. It never triggers/retries CI, auto-approves,
resolves conflicts, enables source deletion, squashes or treats pending
auto-merge as completion. Ref changes, discussion/approval blockers, failed
CI, conflicts and unknown outcomes stop. `MERGED` requires merged readback
and source ancestry in the fetched target. `deliveredSha` is the actual merge
commit or fast-forward source; `observedTargetSha` may be a later branch tip.
Use the intended delivered revision for deployment and explicitly reconcile
any later target advancement rather than passing the source branch SHA as
though it were the target's merge commit.

### Developers without merge permission

Bind `mergeMode=MANUAL` in the preview when merge permission is known absent.
Execution creates/reuses the exact MR and returns `AWAITING_MERGE`, `mrUrl`,
`reason`, completed effects and a read-only `resumePlan`. `AUTO` also hands off
on explicit `user.can_merge=false` or merge-call HTTP 403 after exact readback;
it never retries a denied merge. Read/approval/creation failures, other HTTP
errors and unknown outcomes stay blocking.

Every awaiting result includes `userAction` with `type=CONTACT_MERGER`,
`message` and `resumePrompt`. Show the message to the user: contact a colleague
with permission to review and merge the named source into the exact target,
using the included MR link. Preserve this reminder even if the pending Wiki
patch fails. Manual mode describes a planned handoff; only explicit denial
claims missing permission. A still-open VERIFY_ONLY result repeats the reminder
without writes. No enterprise WeChat notification or team lookup is involved.
The resume prompt is `已合并，继续上线` for master/main and
`已合并，继续交付` for develop/dev.

Show `等待有权限人员合并` alongside that action; after the resume reply, invoke
`resumePlan` without `--execute`, or session `action=merge`, `phase=PLAN`,
`mergeMode=VERIFY_ONLY`. It uses no mutation tool and requires exact IID/source
SHA, required CI and fetched target containment before `MERGED`. A deleted
source branch is acceptable only with that proof; an open MR stays waiting.
Preserve the actual delivered revision and refresh mutable facts before
dependent actions.

The live session retains pending MR bindings in memory and blocks subsequent
`EXECUTE` actions until all exact pending MRs have verified completion. PLAN
reads remain available; this normal handoff does not poison the session as a
failed write. The caller retains completed steps and runs only unfinished
authorized actions. No durable recovery record, permission/account escalation
or automatic background monitor is added.

### 待合并 Wiki 状态

业务项目上线时，将以下 `pendingWiki` 放入完整 merge PLAN 并展示两个
条件路径的正文补丁：`未合并 → 已合并` 和 `未合并 → 待合并 → 已合并`。
一并确认后，session 的 merge EXECUTE 仅在真实 AWAITING_MERGE 时调用
`scripts/pending-merge-wiki.mjs`，不另开任意 Wiki 写入通道。

```json
{
  "pendingWiki": {
    "profile": "STANDARD",
    "serviceType": "BUSINESS",
    "workspaceId": 12345,
    "wikiId": "<existing-wiki-id>",
    "parentWikiId": "<verified-parent-id>",
    "wikiTitle": "<exact-title>",
    "entryHeading": "<exact-numbered-project-entry-heading>",
    "beforeBodySha256": "<sha256-of-approved-current-markdown>",
    "afterBodySha256": "<sha256-of-approved-pending-markdown>"
  }
}
```

预览时调用纯函数 `pendingWikiPatch(body, {entryHeading, sourceBranch, originUrl})`
取得最小补丁结果，保留全文并计算指纹，不写文件。该函数定位条目标题、
仓库和分支，允许同页其它项目共用分支，保留其它条目和原始换行。
多项目共用一页时，按已展示顺序为每个补丁计算其准确前/后正文指纹；不能
让后一个项目带旧整页指纹覆盖前一个项目的状态。未预览的组合变化重新确认。

运行时只读复核准确 MR 的打开状态、默认目标、仓库和 source SHA，再读取
准确 Wiki ID/父页/标题/正文并只修改该条目的唯一状态。成功返回
UPDATED_PENDING_MERGE，已有准确批准的待合并正文返回 ALREADY_PENDING_MERGE；
不写评论、工作项状态或工具版本。NO_WIKI、TOOLING 不进行该业务状态写入。
失败时 session 保留 AWAITING_MERGE 和 pendingWiki 的独立 BLOCKED 结果，
并阻止继续写入；未知结果不重试。普通后续 EXECUTE 仍受 pendingMerges 阻断。

独立 Git helper 不写 TAPD；调用方使用同一函数
`markPendingMergeWiki(gitlabCall, tapdCall, pendingWiki, mergeResult, {execute:true, confirmed:true})`
处理真实待合并结果，沿用完全相同的预览/授权与读回规则。原清单未授权该
补丁时先展示并确认。人工合并后仍只读 VERIFY_ONLY 核实原 MR，确认 source
包含后，以待合并读回的准确正文指纹执行已授权的最终 已合并 补丁；不能
拿最初的未合并正文指纹覆盖中间结果。
同页其它条目共用分支时，最终 update-only helper 同时传入
`entryHeading` / `entryRepoUrl`（CLI 为 `--entry-heading` / `--entry-repo-url`），
成对限定准确项目条目；旧的单条目调用保持兼容。它仍要求已确认完整正文和
原正文指纹，且不读取或写入评论/工作项。

## External dependencies and Mock safety

Apply [external dependencies](../external-data-dependencies.md) and [Mock rules](../mock-development.md)
using the same Plan/brief records. Before any selected delivery mutation, run the read-only
`scripts/mock-safety.mjs` gate, including standalone helpers, daily builds and team MR review.
NO_WIKI, SKIP, already-waiting registration or Git containment do not waive it.

The helper accepts one JSON request on stdin; do not persist a workflow input/output file.
`action=inspect` reads the exact repository/origin, base SHA, current source, complete pending
diff, untracked files and declared runtime/activation paths. Bind `repositoryPath`,
`sourceRepository`, `baseSha`, `inspectedPaths`, `runtimePaths`, `mockBindingPaths` to the
actual project. Its zero-write snapshot proves inspected revision/content, not semantic
absence of every possible Mock: current import/build/activation review evidence remains
mandatory, and unexplained explicit marker declarations block.

Carry the result with schemaVersion=1, source identity/SHA, scope/content fingerprints,
paths, evidenceRefs and the original mockModules as `mockSafety` or all `mockSafeties`.
An explicit evidenced empty inventory is valid; absent/unknown is not. `action=check`
consumes the safety collection and an exact context (operation, environmentKind,
targetEnvironment, verified sourceRepository/sourceSha, applicable branch/Job/purpose),
freshly reads evidence and fails closed. The helper is the authoritative input contract.

Active Mock requires `testAuthorization`: ALLOW, actual human confirmation source,
scope/inventory fingerprints, approved source SHA, exact test environment/branch/Job,
purpose and selected operations (git-delivery, test-deploy, test-wiki, test-registration).
The producer must verify that confirmation really came from the human; confirmed=true
is insufficient. Reuse only unchanged exact authority. Proved equivalent content and
containment may mechanically derive new commit/merge identities; content, inventory,
target or purpose changes reopen affected confirmation.

Merge/release bind to independently verified live source refs; input rows cannot replace
those SHAs. Shared Wiki/registration require original requiredRepositories and actual
Git delivery receipts covering every repository/source/test target, not self-reported
mockRepositories. Preserve unrelated changes without attributing them to this work.

For the standalone Wiki CLI, pass `--mock-safeties` (inspection object array),
`--required-repositories` (original repository URL string array), and
`--git-delivery-receipts` (verified Git receipt object array) as JSON arguments,
along with the exact `--target-branch`, `--target-environment` and `--purpose`.
Optional `--mock-repositories` cross-checks identities; it cannot replace receipts.

Production checks source exit/build exclusion before default-branch writes. Retained
isolated development artifacts need actual configuration/content-bound evidence; retired
status or disabled switches are insufficient. Official release uses the actual project
checker and versioned publishing integration through
[project-mock-gate.mjs](../../scripts/project-mock-gate.mjs). It does not require Jenkins XML,
parse Groovy, or impose one pipeline shape. Missing project checks or integration block
with that concrete gap; a config-read 403 is not a reason to install or waive a Mock gate.

`projectMockGate` binds `schemaVersion=1`, the exact `repositoryPath`,
`sourceRepository`, `sourceSha`, and:

- `checker`: project-relative `scriptPath`, `contentHash`, `configPath`, `configHash`.
  Read both files from the exact source commit, export that commit to a disposable
  snapshot and actually execute the Node checker with structured arguments for phase
  `source`. Validate its unique `MOCK_SOURCE_GATE` result. Source inspection cannot
  claim that a future artifact has already passed.
- `integration`: exact `repositoryPath`, `sourceRepository`, `sourceSha`, content-bound
  `files` (`path`, `contentHash`), `entrypoint`, actual `checkerInvocation` and
  `publishInvocation`, and `evidenceRefs`. Its `review` binds the same `sourceSha`,
  `state=VERIFIED`, `filesFingerprint=projectMockIntegrationFingerprint(files)`,
  `checkedBeforePublish`, `failClosed`, `noBypass` and actual review `evidenceRefs`.
  Inspect all listed fixed Git objects and the real call chain; the review fingerprint
  covers every path/content hash, and these flags are conclusions supported by source
  review, never standalone proof. The entry may be
  an existing npm lifecycle, a project release script or a fixed Jenkinsfile revision.
  Bind a separate integration repository/ref/SHA explicitly when the actual release
  entry lives outside the package repository; it must match the verified
  `input.pipelineSource` repository and exact `expectedSha`.

PLAN returns `projectMockGateHash` for this complete binding. Official EXECUTE must
carry that unchanged approved hash and revalidate the files before the source check;
missing or changed bindings stop before trigger. The integration checker invocation
is a direct `node|nodejs <accurate scriptPath> --phase artifact --config <accurate
configPath>` command, with supported identity options as needed. `echo`, `node --check`,
shell wrappers and `|| true` cannot prove the checker executes or fails closed. This
direct-call constraint does not constrain the overall Jenkins pipeline shape. For
`integration.kind=npm-prepublishOnly`, the exact `package.json` lifecycle must equal the
checker invocation, and the publication call must not disable lifecycle scripts.

The project performs phase `artifact` in its real Jenkins-driven release entry before
upload/deploy/publish. A failed check must stop that entry; successful post-publication
inspection cannot undo a release. After the build, the actual checker and config bytes
must still match their exact reviewed Git versions. The artifact checker must also
verify the complete inspected source file set and bytes against that commit before
publication; unchanged HEAD alone or a post-publication fingerprint mismatch cannot
enforce this gate. The integration review must establish
that every publish path stops on failure and consumes the same inspected final staging:
no modification, replacement archive or alternate content after the check. Verify the exact resulting
`MOCK_PRODUCTION_GATE` after the build against source SHA, Job URL, build number,
checker/config hashes and artifact fingerprint. Its `sourceFingerprint` must equal
the pre-trigger actual `projectMockSourceReceipt.sourceFingerprint`. Resolve queue identity through the
exact build's readback; do not require a Jenkins `QUEUE_ID` environment variable.
Never accept an invented boolean pass, keyword presence or a caller's receipt without
the source and actual build evidence. Test authorization never permits production Mock.

The self-contained [checker template](../../assets/project-mock-check/check-mock.mjs)
and [configuration example](../../assets/project-mock-check/config.example.json) can be
copied into an authorized project and adapted to its real source/production entries,
artifacts and runtime configuration. Neither a Query Contract installation nor an
installed local plugin is needed in CI. Template availability does not mean any
existing project or Job is already integrated. Onboarding modifies only the authorized
project and actual release entry; this plugin update changes no business repository or
Jenkins configuration.

Jenkins execution binds `jenkinsContractHash`, `jenkinsProfileHash`, the frozen local
`parameterDefinitionsHash` and `jenkinsParametersValueHash`. The selected local profile
owns environment/channel and exact parameter constraints; all defaults are materialized
and fixed selectors are checked after ref/project/version bindings. Missing or changed
contracts block, without an online fallback. The old caller-supplied `environmentBinding`
and mappingText mechanism is not used; a Job name or test/canary label cannot replace
the fixed profile or its actual-value checks. Any verified production signal takes precedence.
The former `preDeployMockGate` XML/pipeline interface has been removed.
Refresh an old release plan with the actual project script and publishing integration;
do not copy its `VERIFIED` flag or fabricate a future artifact result. The project
checker is executed directly with structured argv, not arbitrary caller-supplied shell.

