# Repository Guidelines

## Project Structure

- `plugins/zan-workflows/`: installable workflow plugin (`skills/`, `references/`, `scripts/`, `hooks/`, `assets/`, `tests/`, `.codex-plugin/plugin.json`, `.mcp.json`).
- `.agents/plugins/marketplace.json`: local/remote Codex marketplace manifest (`cfj-skills`).
- `skills/`: standalone legacy skills.
- `docs/`: generated working output (prefer the owning workflow's current docs over old examples).

## Validation & Test Commands

Run from the repository root (all automated tests use simulated services and disposable local fixtures; no company APIs or real TAPD/GitLab/Jenkins writes occur):

```bash
# Full Node test suite (core workflows + MR review)
node --test plugins/zan-workflows/tests/*.test.mjs \
  plugins/zan-workflows/skills/merge-request-review/tests/*.test.mjs

# Full Python contract/routing suite (includes PTY session input test)
python3 -m unittest discover -s plugins/zan-workflows/tests -p 'test_*.py'

# OpenAI Codex plugin validator (requires Python 3.10+ & PyYAML)
python3 -B plugins/zan-workflows/scripts/vendor/openai-plugin-validator/validate_plugin.py \
  plugins/zan-workflows

# Official Skill validator (targeted skill check)
python3 /Users/cfj/.codex/skills/.system/skill-creator/scripts/quick_validate.py \
  plugins/zan-workflows/skills/<skill-name>
```

Targeted test quick reference (all included in the full suites above):
- **Delivery & session lifecycle**: `continuous-test-submission.test.mjs`, `delivery-helpers.test.mjs`, `adaptive-delivery.test.mjs`, `workflow-session-lifecycle.test.mjs`, `submission-preflight.test.mjs`, `test-merge-containment.test.mjs`
- **Wiki & execution plans**: `story-execution-plan.test.mjs`, `story-execution-wiki.test.mjs`, `ensure-test-wiki.test.mjs`, `shared-test-wiki.test.mjs`, `pending-merge-wiki.test.mjs`
- **Bug & TAPD registration**: `bug-repair-registration.test.mjs`, `bug-repair-owner.test.mjs`, `registration-closeout.test.mjs`, `task-breakdown.test.mjs`
- **Mock & Jenkins safety**: `mock-safety.test.mjs`, `mock-revision.test.mjs`, `mock-source-boundaries.test.mjs`, `project-mock-gate.test.mjs`, `project-mock-check.test.mjs`, `frozen-jenkins-contracts.test.mjs`
- **Git / Hooks / local verification**: `git-branch-safety.test.mjs`, `cleanup-branches.test.mjs`, `branch-ref-relationship.test.mjs`, `commit-readiness.test.mjs`, `local-verification.test.mjs`, `manual-merge.test.mjs`, `change-consistency.test.mjs`
- **Plugin & feedback & logs**: `plugin-validation.test.mjs`, `execution-feedback.test.mjs`, `search-mp-logs.test.mjs`, `session-approval-compat.test.mjs`

## Authoring & Style Conventions

- Keep `SKILL.md` concise (routing, gates, core steps); put bulky schemas, examples, and edge procedures under `references/` and evaluation fixtures under `tests/scenarios/`.
- Keep each cross-cutting policy (Mock, frozen Jenkins params, confirmation reuse, execution feedback) in **one authoritative reference** and link to it instead of duplicating prose across skills.
- Name skill folders in lowercase `kebab-case`, keep entry filename `SKILL.md`, and keep scripts/tests inside their owning plugin or skill directory.

## Git & Security Guidelines

- Follow workspace `git-safety.md` for branch naming: `<feature|fixbug>/<author>.<MMDD>.<TAPD-short-ID>.<中文描述>` (omit ID segment when no TAPD item applies; validate with `git check-ref-format --branch`).
- Use short conventional commit subjects (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`).
- Never commit tokens, credentials, or real customer/TAPD case data.
