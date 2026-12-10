# Scripted delivery

This reference is the index for planned delivery bundles, read-only collection, and the full release flow. Standalone daily dev/test project builds use the direct MCP flow in [running-release](../skills/running-release/SKILL.md#daily-project-build); production releases and all package publications use the scripted helpers below.

## Core Contract

- Use one confirmed in-memory plan per operation bundle. Scripts read JSON from `stdin` and return JSON on `stdout`; do not save workflow plan/result files.
- `--execute` is a technical capability switch, never evidence of human authorization. Always bind real human confirmation to the exact current plan per [confirmation reuse](execution-checklist.md#执行清单的确认复用).
- Every delivery executor separates `phase=PLAN` (read-only preview) from `phase=EXECUTE` (requires `--allow-execute` + exact current-plan `confirmed=true`). A failed or `UNKNOWN` write blocks later writes while allowing read-only inspection; never blindly replay an `UNKNOWN` mutation.
- For test-submission builds, use `"completionMode": "TRIGGER_ACCEPTED"`: `TRIGGER_ACCEPTED` requires neither an actual checkout nor waiting for Jenkins build completion — proceed once the exact `BUILD_SUBMITTED` queue receipt is verified.

## Focused Sub-Manuals (Load On Demand)

| Topic | File | Covers |
| --- | --- | --- |
| Read-only collection & live MCP session | [collect-and-session.md](scripted-delivery/collect-and-session.md) | `action=collect`, `action=task-readback`, `workflow-session.mjs` JSON-Line lifecycle |
| Git delivery & Mock safety | [git-and-mock.md](scripted-delivery/git-and-mock.md) | `merge-reviewed-branch.mjs`, manual-merge handoff, pending-merge Wiki, `mock-safety.mjs`, `project-mock-gate.mjs` |
| Jenkins deployment & package release | [jenkins-release.md](scripted-delivery/jenkins-release.md) | `run-jenkins-release.mjs`, frozen parameters, `TRIGGER_ACCEPTED` vs `BUILD_TERMINAL`, Job adapters |
| Wiki, TAPD registration & closeout | [wiki-registration-closeout.md](scripted-delivery/wiki-registration-closeout.md) | Default-branch Wiki maintenance, `register-test-submission.mjs`, `submit-bug-record.mjs`, `check-local-closeout.mjs`, shared test Wiki |

## Quick Session Invocation

```bash
volta run --node 22.20.0 node scripts/workflow-session.mjs --allow-execute --json
```

Send one JSON line per request (`id`, `action=collect|task-readback|merge|release|wiki|registration|closeout|job`, `phase=PLAN|EXECUTE`, `input`) and read each response before sending the next. See [continuous submission](../skills/submitting-for-test/references/continuous-submission.md) for the single-Story/Bug continuous test-delivery bundle.
