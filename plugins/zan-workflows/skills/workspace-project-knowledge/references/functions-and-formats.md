# Workspace Project Knowledge — Functions & Output Formats

Detailed procedures and output templates for `workspace-project-knowledge`. All functions reuse the unified Hub-first contract in [SKILL.md](../SKILL.md) and [knowledge-query.md](knowledge-query.md); none introduces a separate provider strategy. Reuse a valid `KnowledgeContext` while project/scope/question remain unchanged, but never cache authorization, live Git state, or MR merge gates.

## `project-relations.yaml` Sections

| Section | Purpose |
| --- | --- |
| `projects` / `projects.*.subprojects` | Path, category, domain, service name, AI context, graph report, monorepo subprojects |
| `knowledge_sources.graphify_hub` | Explicit Hub project slug and repository-relative scope |
| `runtime_relationships` / `routes` / `domains` | Merchant runtime map, business term aliases, domain groupings |
| `dependencies` / `packages` | Cross-project dependencies, private package owner & consumers |
| `jenkins_jobs` / `jenkins_job_urls` | Jenkins test/release Job mapping and clickable URLs |
| `excluded_or_secondary` | Non-primary routing targets |

## Function 1 - Project Routing

1. For an unknown project, start with Hub cross-project `feature_lookup` (or `expert_answer` if its schema supports unspecified project). Do not expand category lists into local reads first.
2. Verify candidates against `${project_knowledge_root}/data/workspace/project-relations.yaml` (or bundled fallback). Exact path/service/Jenkins/governance lookups go directly to this index.
3. On Hub fallback, report the concrete reason first, then narrow via `routes`, `domains`, `packages`, `service_name`, and `jenkins_jobs`.
4. Rank signals: **Strong** (exact repo/path/package/Jenkins job/route/service name/unique term) routes directly; **Medium** (module/page folder/dependency/category) breaks ties; **Weak** (`后台`, `管理`, `登录`, `权限`, `报错`, `支付`, `直播`, `订单`) never decides alone.
5. Return canonical identities (resolving `zan-projects` subprojects) and Wiki service-type normalization when called by a Wiki workflow. If tied and a single target is required, ask for one concrete discriminator.

## Function 2 - Service Name Resolution

1. Route with Function 1, then read `projects.*.service_name` (or subproject `service_name`) and `service_aliases`.
2. Default to the project name (`defaults.service_name_rule`) when unset; never invent from a Jenkins job or package name.

Key exceptions:
- `jbz_admin` → `main_menu`
- `weixin-live` → `live2`
- `supplier-admin-web` → `suppliers` / `middleManage`
- `provider-mobile` → `supplier-mobile`
- `zan-projects/admin/{facilitator,factory,live-monitor}` → `facilitator` / `factory` / `live-monitor`

## Function 3 - Jenkins Job Lookup

1. Route with Function 1 and resolve the configured key in `jenkins_jobs` (or `release_workflows.public_libraries` for tooling packages).
2. For build/deploy consumers, resolve exact Job/instance/URL, parameters, defaults, choices, and profile from `${project_knowledge_root}/data/workspace/jenkins-build-contracts.json` per [frozen-jenkins-parameters.md](../../../references/frozen-jenkins-parameters.md). Block on missing/ambiguous contracts; never query Jenkins parameter definitions or XML at execution.
3. Resolve clickable URL from `jenkins_job_urls` or frozen contract; if absent, use read-only [resolve-jenkins-job.mjs](../../../scripts/resolve-jenkins-job.mjs) or session `job` PLAN (known folder only, no recursive scan).
4. For Wiki consumers, apply [wiki-template.md](../../drafting-wiki/references/wiki-template.md) Job heading and supplemental `instant-apps` live-app rules (Wiki-only links do not expand the build list).

## Function 4 - Private Package And Library Ownership

1. Match against `packages` for owner project, path, and `consumers`, plus `dependencies` for broader relations.
2. Confirm visibility from explicit metadata/knowledge (`@scope` alone does not prove private). Search `package.json` only after checking the index.

## Function 5 - Project Knowledge Entry

Follow [knowledge-query.md](knowledge-query.md) for Hub capability checking, matched mapping verification, and local fallback. For `zan-projects`, filter Hub evidence to the matched subproject scope before returning `KnowledgeContext`. Load project rules before source inspection or edits.

## Function 6 - Cross-Project Relationship And Impact Analysis

1. Start with unified Hub query for business-flow overview, retaining each source project/scope.
2. Confirm identities and dependencies via matched `routes`, `dependencies`, and `packages` (Function 4 for exact package ownership).
3. Inspect local context or source only for material gaps or verified current impact, limited to implicated projects.

## Function 7 - Code Entrypoint Location

1. Use unified strategy (Hub discovery first via Function 1 when project is unknown), then verify returned identities/scopes against mappings.
2. Return sourced candidate entrypoints for overviews; when current behavior must be verified, load matched project rules and inspect target files at target revision. Keep retrieval and live-source evidence separate in `KnowledgeContext`.

## Function 8 - Modification Preflight

Before modifying code:
1. Confirm target project/subproject via strong signals.
2. Read centralized `AI_CONTEXT.md` (both root and subproject for `zan-projects`) and project development constraints.
3. Check target repo `git status` without reverting unrelated user changes; use the project's own test/build/lint commands.
4. Do not modify centralized `project-knowledge` snapshots during ordinary business-project edits.

## Output Formats

Enrich the common `KnowledgeContext` fields from [knowledge-query.md](knowledge-query.md) with the task-specific fields below:

- **Project routing**: `项目`, `路径`, `项目定位`, `仓库地址`, `分类`, (`Wiki 服务类型`/`标识`/`状态字段` when Wiki workflow), `命中依据`, `置信度`, (`Jenkins Job 名称`/`地址` when relevant), `下一步应读取`.
- **Jenkins lookup**: `项目`, `路径`, `Jenkins Job 名称`, `Jenkins Job 地址` (never guessed), `命中依据`.
- **Package impact**: `包名`, `归属项目`, `包路径`, `是否私有包`及其依据, `消费者项目`, `影响范围`, `下一步应读取`.
- **Cross-project impact**: `涉及项目`, `关系类型`, `依据`, `可能影响`, `需要继续确认的代码入口`.
- **Code entrypoint**: `项目/子项目`, `依据`, `已读取知识库`, `候选入口`, `还需要搜索/验证的点`.
- **Ambiguous routing**: `候选项目`, `各自命中依据`, `缺少的判别信息` (ask for one concrete discriminator only).
