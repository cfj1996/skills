---
name: workspace-project-knowledge
description: Use when a request mentions company projects, business domains, service names, Jenkins jobs, private packages, code entrypoints, cross-project relationships, or ambiguous local workspace paths.
---

# Workspace Project Knowledge

Default model profile: `BALANCED`. Read [model-routing policy](../../references/model-routing.md) and escalate only for tied project candidates, conflicting evidence, or cross-project impact.

## Overview & Unified Query Contract

Unified company knowledge gateway (replaces `company-project-routing`). Invoke before broad source search for company project routing, service/Jenkins lookup, private package ownership, code entrypoint location, or cross-project impact. Skip broad routing when an exact repo/file or valid handoff already establishes the target.

Accept `project` (canonical repo/subproject or unknown), `question`, and `purpose` (infer omitted fields), and return one `KnowledgeContext` per [knowledge-query.md](references/knowledge-query.md):

1. Resolve roots and reuse valid task context; do not scan all candidate repos upfront.
2. Prefer `graphify-hub` MCP first for knowledge retrieval (cross-project `feature_lookup` when project is unknown); verify returned identities against local mappings. Exact service, Jenkins, and governance lookups read local authoritative entries directly.
3. Fall back to centralized local knowledge only with a concrete reason; narrow via `project-relations.yaml` first. Load matched project rules/standards before source inspection, edits, or review.
4. Stop once one suitable provider supplies sufficient scoped evidence; never force a second local graph query after a sufficient Hub answer. Preserve provenance, snapshot revision limits, and gaps (empty/unavailable never proves absence).

## Root Resolution & Local Knowledge Files

Never treat `${workspace_root}` as a literal path. Resolve roots in order: explicit user path → current tool entry file (`AGENTS.md`/`CLAUDE.md`/`GEMINI.md`) `WORKSPACE_ROOT` / `PROJECT_KNOWLEDGE_ROOT` → env vars → workspace entry file in ancestor dir → directory containing `project-knowledge/data/workspace/project-relations.yaml`.

Centralized local authority/fallback paths (read only matched entries; fall back to bundled `references/{project-relations.yaml,AI_CONTEXT.md}` if missing):
- Index & Hub mappings: `${project_knowledge_root}/data/workspace/project-relations.yaml`
- Workspace context & freshness: `${project_knowledge_root}/data/workspace/AI_CONTEXT.md`, `${project_knowledge_root}/manifests/latest.tsv`
- Project context & graph: `${project_knowledge_root}/data/projects/<project-relative-path>/{AI_CONTEXT.md,graphify-out/{GRAPH_REPORT.md,graph.json}}`

## Core Runtime Map

| System / Signal | Project / Subproject | URL / Service Hint |
| --- | --- | --- |
| 大后台 / 零售批发代理综合信息系统 | `admin_menu` | `/admin_menu` |
| 中台 / 运营商管理系统 | `supplier-admin-web` (`middleManage`) | `/middleManage/#/login` |
| 供应商系统 / 供货 | `supplier-admin-web` (`suppliers`) | `/suppliers/#/login` |
| 商家平台宿主 / `siteId` | `jbz_admin` (`main_menu`) | `/main_menu?siteId=...` (iframe 宿主) |
| 商家平台子系统 | `store_admin`, `kp_admin`, `order-admin`, `zan-projects/admin/factory` | `/{storeAdmin\|kpadmin\|factory}` (`factory` 亦服务多个老系统，按路由/业务区分) |
| 商城 H5 / C 端直播 | `jbz_shop`, `Ucenter`, `instant-apps/web/live-app` | `/{mall\|ucenter\|plain-app}` |
| 商城小程序 / 直播小程序包 | `shop_mp`, `zan-mini/plugins/live/miniprogram` | 均命中时须区分 |
| 服务商后台 / 移动端 | `zan-projects/admin/facilitator`, `provider-mobile` (`supplier-mobile`) | `/facilitator`, `/provider-mobile?tenantId=...` |
| 直播后台 / 直播监控 / 客服 | `weixin-live` (`live2`), `zan-projects/admin/live-monitor`, `fronted` | 监控与客服相对独立 |

Notes: `zan-projects` must resolve to its exact subproject (`admin/{facilitator,factory,insight,live-monitor,siqian}`); `zan-atlas` is the next-gen platform (not yet in production).

## Function Map

Read [functions-and-formats.md](references/functions-and-formats.md) on demand for step-by-step procedures, `project-relations.yaml` schema, service-name exceptions, and output templates:

| # | Function | Primary Data |
| --- | --- | --- |
| 1 | Project routing | Hub `feature_lookup`, `routes`, `domains`, `projects` |
| 2 | Service name resolution | `projects.*.service_name`, `service_aliases` |
| 3 | Jenkins job lookup | `jenkins_jobs`, `jenkins-build-contracts.json`, `resolve-jenkins-job.mjs` |
| 4 | Private package ownership | `packages`, `dependencies` (`@zan/*`, `@jbz/*`, shared libs) |
| 5 | Project knowledge entry | Unified Hub-first strategy + local project rules |
| 6 | Cross-project impact analysis | Hub overview + `dependencies`, `packages`, `domains` |
| 7 | Code entrypoint location | Canonical routing + Hub/local graph + target-HEAD verification |
| 8 | Modification preflight | Target `AI_CONTEXT.md`, project constraints, repo `git status` |

## Wiki Service-Type Normalization

Wiki service-type normalization:

| Knowledge category | Normalized type | Red marker | Wiki status field |
|---|---|---|---|
| `Atlas业务模块` | `BUSINESS` | `更新服务` | `是否上线：未合并` |
| `管理后台`, `管理后台Monorepo`, `商城类`, `服务商`, `仓配系统前端`, `仓配管理系统`, `仓配作业系统`, `仓配移动端` | `BUSINESS` | `更新服务` | `是否上线：未合并` |
| `基础库`, `组件库`, `平台库`, `Atlas跨平台基座`, `文档`, `技能库`, `AI技能`, `MCP服务`, `DevOps`, `CLI工具`, `本地CLI工具` | `TOOLING` | `工具服务-无需上线` | `当前版本：canary` 或 `当前版本：latest`，由发布证据决定 |

Classify monorepos by the matched package/app (`zan-projects/admin/*` → `BUSINESS`; `zan-lib`/`zan-apps` → `TOOLING`; `zan-atlas-modules` → `BUSINESS`). Explicit `project_type`/`wiki_service_type`/`wiki_service_marker` take precedence. Channel (`canary`/`latest`) comes from release evidence per [wiki-template.md](../drafting-wiki/references/wiki-template.md), never from a master merge alone. Return `BLOCKED_UNMAPPED_WIKI_SERVICE_TYPE` for unlisted categories.

Important routing examples: see the Core Runtime Map above and [functions-and-formats.md](references/functions-and-formats.md#function-1---project-routing).

## Common Mistakes

- Guessing a repo from weak words (`支付`, `直播`, `后台`, `登录`) or treating unverified Hub nodes as canonical identity.
- Running broad `rg` or reading every candidate's `AI_CONTEXT.md` before routing; bypassing disabled Hub with temporary HTTP clients or calling Hub write tools.
- Stopping at `zan-projects` root instead of its subproject, or ignoring service-name exceptions (`jbz_admin → main_menu`, `weixin-live → live2`, `provider-mobile → supplier-mobile`).
- Querying Jenkins XML/parameters at deploy time instead of reading `jenkins-build-contracts.json`.
