# Model and reasoning routing

These profiles balance correctness, latency, and token cost. They are execution
preferences, not user input gates. A skill cannot replace the active parent
model: never block, ask the user to switch models, or spawn an otherwise
unneeded agent solely to emulate a profile. Apply a profile when the current
client can choose the lead model or when a skill explicitly binds a
private/subagent role to a model. `merge-request-review` reviewer agents leave
model and reasoning effort unset for the runtime's default assignment.

## Profiles

| Profile | Codex Model | Reasoning | Antigravity Subagent Model | Use |
| --- | --- | --- | --- | --- |
| `CRITICAL` | `gpt-5.6-sol` | `high` | `inherit` (or `pro`) | Ambiguous multi-step decisions, code changes/review, external writes, branch safety, and master/develop merge workflows |
| `BALANCED` | `gpt-5.6-terra` | `medium` | `inherit` (or `flash`) | Read-heavy discovery, structured synthesis, deterministic drafting, and bounded context retrieval |
| `FAST` | `gpt-5.6-luna` | `low` | `flash` (or `flash_lite`) | Narrow, repeatable identity/token lookups with explicit inputs and deterministic output |

If a configured model is unavailable, inherit the parent model and preserve the
same safety/validation gates. Never lower a required authorization or evidence
standard to compensate for model availability.

## Skill defaults

| Skill | Default profile | Reason |
| --- | --- | --- |
| `developing-requirement` | `CRITICAL` | Orchestrates project routing, remote-master scope, branch binding, Plan writes, implementation, and review |
| `fixing-bug` | `CRITICAL` | Coordinates multiple capability handoffs, confirmation state, and optional writes across one or more Bugs |
| `collecting-requirements` | Conditional | Scope review in chat uses `BALANCED`. Confirmed Wiki and backlink writes use `CRITICAL` |
| `executing-tapd-plan` | `CRITICAL` | Recovers a confirmed Wiki, implements its selected features, verifies and records actual results |
| `preparing-work` | `CRITICAL` | Resolves ambiguous project ownership, scope, repository fingerprints, and branch identity |
| `implementing-work` | `CRITICAL` | Changes code, verifies behavior, and performs independent change review |
| `submitting-for-test` | `CRITICAL` | Executes Git, Wiki, TAPD, and test-version writes with ordered readbacks |
| `going-live` | `CRITICAL` | Merges an original repair branch to `master` and maintains Wiki online state |
| `running-release` | `CRITICAL` | Runs one confirmed Jenkins deployment/package release and verifies its exact build/source |
| `linking-tapd-wiki` | `CRITICAL` | Plans or writes an exact TAPD work-item comment with conflict and readback gates |
| `merge-request-review` | Conditional | Lead discovery and routine review are `BALANCED`; high-risk review and all merge decisions are `CRITICAL`. Reviewer agents use runtime defaults |
| `drafting-wiki` | `BALANCED` | Read-only target resolution and deterministic Markdown/sequence calculation |
| `workspace-project-knowledge` | `BALANCED` | Read-heavy routing and graph/knowledge lookup |
| `project-memory-context` | `BALANCED` | Bounded retrieval and evidence-aware memory synthesis |
| report-execution | Conditional | Local diagnostics/export are BALANCED; confirmed feedback submission is CRITICAL |
| `login-token-workflow` | `FAST` | Explicit, repeatable token retrieval and URL assembly |
| `team-identity-map` | `FAST` | Bounded roster lookup and identifier translation |

## Escalation

Escalate a `BALANCED` task to `CRITICAL` only when one of these changes the
decision materially:

- project routing has tied candidates or conflicting runtime/code evidence;
- TAPD, Git, Wiki, or handoff facts conflict;
- review crosses authorization, payment, order, ledger, stock, settlement,
  security, deployment, or data-integrity boundaries;
- the task becomes write-owning or must approve/merge to `master`/`develop`;
- a large or cross-module diff requires call-chain reasoning and edge-case
  review.

Do not escalate merely because a task has many files, long tool output, or a
strict template. Prefer `BALANCED` for read-only pagination, filtering,
formatting, and deterministic validation.

## Implementation worker

The implementation worker in `implementing-work/agents/task-implementer.md`
inherits the runtime's model and effort by default. Delegation is chosen for
independent work, not to emulate a profile; workers do not spawn further agents.

## Managed MR reviewer roles

- Use `agents/mr-code-reviewer.md` for routine, bounded MRs.
- Use `agents/mr-critical-reviewer.md` for any escalation signal.
- Do not specify `model` or `reasoning_effort` when starting either reviewer.
  The runtime may inherit the lead model. Review depth follows the assigned
  risk level regardless of the model selected.
- The lead agent classifies risk from MR metadata/diff before delegation,
  resolves reviewer disagreements conservatively, and owns every approval or
  merge authorization.
