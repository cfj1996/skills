# Scripted Delivery — Jenkins Deployment & Package Release

## Jenkins deployment and package release

Build definitions/defaults/choices and fixed environment profiles are owned by
project-knowledge's `data/workspace/jenkins-build-contracts.json`; see
[fixed Jenkins parameters](../frozen-jenkins-parameters.md). The maintenance-only collector
reads Jenkins and atomically refreshes this file. Deploy PLAN/EXECUTE must not call
jenkins_get_job_parameters or parameter-definition endpoints, extract parameters from
Job XML, or silently refresh a missing record. The local resolver validates actual values,
materializes frozen defaults and binds the current Job/profile/parameter-value hashes.
Unavailable or ambiguous records block before a trigger.

`resolve-jenkins-job.mjs` (or session `job` PLAN) resolves an already routed
exact Job name into an evidenced URL. It reads selected instance metadata and
searches only the root/known folder without recursion, rejects similar or
duplicate names and cross-instance/mismatched URLs, and returns writes=0.
Missing static `jenkins_job_urls` is not a blocker until this precise lookup
actually fails. STANDARD+SKIP may use it solely for the required Wiki link;
parameter/build/queue/log queries and triggers stay forbidden under SKIP.

`scripts/run-jenkins-release.mjs` owns one trigger. `completionMode` is
`BUILD_TERMINAL` by default for standalone releases and go-live, with exact
queue/build waiting and source/parameter verification. Test submission uses
`TRIGGER_ACCEPTED`: preview and execute with that mode, return `BUILD_SUBMITTED`
as soon as the exact Job/queue URL/ID is accepted, and perform no queue/build/log
read or wait. Retain submitted parameters and planned ref/SHA in the receipt;
it does not prove actual checkout, deployment or publication. Only canary test
builds may use this mode; official/production releases must wait. Unknown or
missing trigger receipts block later writes without retrying. Job lookup and
release intent stay with the producer; scripts do not guess a Job from cwd.

面向用户的 Jenkins 入口使用回执中已核实的 `jobUrl`。`BUILD_SUBMITTED` 回复写
“构建任务已提交”，测试构建链接指向该 Job 页面；`queueId`/`queueUrl` 仅作内部
触发接受证据，不作为用户访问构建的链接。只有实际读回本次构建的 `buildUrl`
后才可补充具体构建链接，不能从队列地址推导或预造。修正展示链接时复用原回执，
不重新触发构建，也不为此增加队列、构建或日志查询。

Required facts: `targetProject`, `releaseTarget` (project for a project-wide Job,
package name for a package-specific Job),
`targetEnvironment`, `jobName`, evidenced `jobUrl`, `releaseRef`, `expectedSha`,
`sourceRepository`, `version`, `releaseChannel=canary|official`,
`releaseKind=deployment|package`, `purpose`, exact `params`, `refParameter` and
any `versionParameter`/`channelParameter`. An adapter may resolve these during
preview. No version parameter means a deployment source identity equal to
the confirmed SHA. Package releases require a real version bound to a live Job
parameter or the verified `npm-tools-v1` computed-version contract; a source SHA
or a caller-provided `PIPELINE_COMPUTED` label cannot substitute for either.
Package canary binds a non-official channel; official
versions are stable, explicitly bound or read back through the computed
adapter below. Review the actual Job/channel semantics before confirmation.

Call without `--execute` to obtain `instance`, `jobBindingMode`,
`jobBindingHash`, `adapterHash` and
`parameterDefinitionsHash`; copy them and the exact confirmation into the one
execution call. The caller's existing consolidated submission authorization
is sufficient when it already displayed these exact fields/actions.

### Common Job adapters

`branch-deployment-v1` resolves the real `branch` parameter and its frozen
choices. `explicit-v1` preserves explicit bindings for other Jobs. The default
`READABLE_METADATA` mode reads/fingerprints the exact Job URL/fullName/type/
buildable state and the fixed local parameter contract without calling
`jenkins_get_job_config` or requiring that MCP tool. Include the mode in the
release plan; configuration XML permission is not required for test or official
release. Report binding changes, insufficient project-check evidence and
verification failures. Metadata does not fingerprint hidden configuration or
prove a Mock check ran. Use the actual project script/integration and precise
build result for that evidence. Refresh legacy XML-bound plans rather than retrying
config reads or treating their fingerprints as project-check proof. A binding
mode/identity or parameter change blocks execution. Queue/build/parameters
and actual target repository SHA remain mandatory for `BUILD_TERMINAL`;
`TRIGGER_ACCEPTED` verifies the source ref before triggering and returns only
the accepted queue receipt.

`npm-tools-v1` recognizes `PROJECT_NAME` and `RELEASE_TYPE`. It requires
`pipelineSource` with verified `repositoryPath`, `repositoryUrl`, `ref`, full
`expectedSha` and `scriptPath`. Read that exact Git object without checking
out/editing it; parse the maintained Jenkinsfile's literal project map,
canary/official branch rule and publication-summary contract. Unfamiliar
scripts stop. Bind its body hash, repository and release-type selection;
verify both refs before trigger and, in `BUILD_TERMINAL`, both actual SCM SHAs
afterwards. `TRIGGER_ACCEPTED` returns before checkout/publication, with null
`version`, source `versionIdentity`, and no `publishedPackages`.

This pipeline publishes the whole selected project and computes versions.
Set `releaseTarget=targetProject`. For a test canary in `TRIGGER_ACCEPTED`, the
adapter derives `releaseScope=PROJECT` from the selected Job when omitted.
Standalone releases still specify `releaseScope=PROJECT`. A package-only target
requires a package-specific Job. The adapter binds `versionStrategy=PIPELINE_COMPUTED`
and uses the source SHA as the plan's version identity. In `BUILD_TERMINAL`,
after SUCCESS parse the exact build's bounded
publication summary (at most 2 MiB), matching project/channel and stable
versus prerelease versions. Return actual `publishedPackages`, null `version`
and source `versionIdentity`. Missing publication evidence cannot return
RELEASED. Read only the maintained pipeline's registry-derived summary,
never arbitrary version-looking strings or another build's logs.

```bash
node scripts/run-jenkins-release.mjs --json <<'PLAN'
{
  "targetProject": "<verified-project>",
  "releaseTarget": "<verified-app-or-package>",
  "targetEnvironment": "test",
  "jobName": "<verified-job>",
  "jobUrl": "<evidenced-job-url>",
  "releaseRef": "<approved-ref-or-sha>",
  "expectedSha": "<full-actual-source-sha>",
  "sourceRepository": "<verified-target-source-repository>",
  "version": "<approved-version-or-sha>",
  "releaseChannel": "canary",
  "releaseKind": "deployment",
  "purpose": "<release-purpose>",
  "refParameter": "<actual-ref-parameter>",
  "versionParameter": "<actual-version-parameter>",
  "params": {"<actual-ref-parameter>": "<approved-ref-or-sha>", "<actual-version-parameter>": "<approved-version>"}
}
PLAN
```

The example above is a terminal-release plan. For test submission, also include
`"completionMode": "TRIGGER_ACCEPTED"` in both preview and execution; omitting
it selects the helper's terminal-wait default.

Prefer a fixed SHA ref when the Job supports it. Branch-only Jobs still need
the confirmed expected revision before triggering. In `BUILD_TERMINAL`, require
actual checkout evidence; a changed checkout yields `UNKNOWN`, never a false
successful release. `TRIGGER_ACCEPTED` requires neither an actual checkout nor
a build number, and returns after local validation of the exact queue receipt.
Other package
Jobs without explicit versions or a recognized computed-version contract,
or terminal-release Jobs without target-SCM BuildData, still need a specific
evidence improvement. Do not match any SHA in changes or logs as a substitute.
Before triggering, symbolic branch/tag refs get one controlled read-only Git
query; changed SHAs and branch/tag name collisions block the trigger. Annotated
tags compare their peeled commit. This is a write-boundary check, not another
project/history search.

Writes use `jenkins-mcp`. The connected MCP drops queue executables, build
queueId/parameters and Git BuildData, so `jenkins-readonly.mjs` fills only
those GET gaps using existing credentials. MCP instance URL, configured URL,
exact Job URL/path, queue ID and build number must agree; redirects and other
hosts/Jobs are rejected. No direct HTTP trigger or local publish/deploy command
exists. Queue/build polling shares one deadline (default 30 minutes), sleeps
at most 30 seconds and emits only state changes. Do not replace this with
Agent polling, console downloads or repeated Job/rule discovery.

`BUILD_SUBMITTED` is sufficient for test-submission Wiki/TAPD gates only with
its exact queue receipt. Tooling Wiki preserves an evidenced current channel,
or records `当前版本：待发布`; do not claim canary publication from a submitted Job.
`DEPLOYED|RELEASED` still requires the exact build's `SUCCESS`, planned parameters
and repository-specific actual SCM SHA. `FAILED|UNKNOWN` prevents subsequent
Wiki/TAPD/version writes. A failed/unknown trigger is never repeated. Actual
CI/build duration remains owned by GitLab/Jenkins; this flow removes Agent
overhead, not the build work.

