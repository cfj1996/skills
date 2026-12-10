---
name: going-live
description: Use only after verified test submission when explicitly asked to release to master, publish or upgrade tooling packages, maintain go-live Wiki status, and run a separately confirmed local cleanup.
---

# Go Live

Preferred lead model profile: `CRITICAL`. Follow [model-routing policy](../../references/model-routing.md), [tool-routing policy](../../references/tool-routing.md) (`gitlab-mcp` for GitLab, `tapd-mcp` for Wiki), and [execution-checklist.md](../../references/execution-checklist.md#限制与确认说明) for Chinese user explanations.

## 生产 Mock 与固定构建参数门禁

- **固定构建参数**：遵循 [frozen-jenkins-parameters.md](../../references/frozen-jenkins-parameters.md)，从 `project-knowledge/data/workspace/jenkins-build-contracts.json` 离线解析并校验实际参数值，交付时不得现场查 Jenkins 参数或 XML，配置缺失或歧义即阻断。
- **生产 Mock 禁令**：按 [mock-development.md#清查范围](../../references/mock-development.md#清查范围) 用固定 `revisionSha` 核查本轮差异及受影响边界（未修改的无关历史 Mock 仅作提示，不自动阻断）。对本轮影响范围执行 [mock-safety.mjs](../../scripts/mock-safety.mjs)；正式发布触发前通过 [project-mock-gate.mjs](../../scripts/project-mock-gate.mjs) 核实项目源码与制品检查脚本并验证发布入口失败即停，构建后须取得绑定本次构建/SHA/制品的检查回执，生产制品不得包含 Mock（测试许可不可用于生产）。

## 核心模式与门禁

Accept `operation=DELIVER|CLEANUP|CLEANUP_REMOTE`:

- **`DELIVER`**：消费已验证的 `TestSubmissionResult`（及关联工具包项目），按 [same checklist](../../references/execution-checklist.md#围绕同一清单编排) 将原始 `feature/*`/`fixbug/*` 分支直接合入已核实默认分支（`master`，仅当远端默认分支确为 `main` 时用 `main`，不得凭 `cwd` 猜测）。
  - 涉及工具包时，先只读核实 `latest` 发布是否已覆盖本次提交以及各消费项目实际解析版本（见 [tooling-latest.md](references/tooling-latest.md)），仅执行必要发包/升级后再合入消费方；主干合并本身不证明发包成功。
  - 按 [change-consistency.md](../../references/change-consistency.md) 核查默认分支完整 diff 与 Wiki，随后维护业务 Wiki `是否上线：已合并` 与工具包 Wiki `当前版本：latest`（支持 `ALREADY_LATEST` 复用；`NO_WIKI` 保留豁免）。
  - 无合并权限时进入 `AWAITING_MERGE`（人工合并交接，允许已授权的业务 Wiki「待合并」补丁并回读，其余依赖写入暂停）。
  - 交付完成后执行只读收尾检查并输出本地清理候选（不自动删除原始开发资源）。合并授权不包含清理：独立上线有可清理候选时以 `是否删除以上本地开发环境？` 或 `是否清理以上资源（含远程临时分支）？` 结束；由主修复/需求流程调用时仅作后续建议。
- **`CLEANUP`**：需针对精确 `CleanupPlan` 单独确认（generic confirmation never authorizes cleanup）；逐项复核候选后仅用常规本地 Git 命令清理（禁用 `git worktree remove --force` 与 `git branch -D`），并可清理明确列出的远程临时 `merge/*` 分支（见 [remote-cleanup.md](references/remote-cleanup.md)）。Report any cleanup failure separately without undoing verified delivery.
- **`CLEANUP_REMOTE`**：远程 `feature/*`/`fixbug/*` 开发分支仅在单独精确授权时清理。

复用长驻 [workflow-session.mjs](../../scripts/workflow-session.mjs) 执行合并、收尾与 Wiki 操作（见 [collect-and-session.md](../../references/scripted-delivery/collect-and-session.md)）。汇报「上线完成」时须区分：业务 Wiki 的 `是否上线：已合并` 仅表示已合入默认分支，不代表已部署生产。

## 按需参考手册

| 场景 | 文档 |
| --- | --- |
| 完整交付步骤、输入门禁、人工合并交接与完成回报 | [delivery-procedure.md](references/delivery-procedure.md) |
| 独立清理步骤与复核规则 | [cleanup-procedure.md](references/cleanup-procedure.md)、[local-closeout.md](references/local-closeout.md)、[remote-cleanup.md](references/remote-cleanup.md) |
| 工具包 `latest` 发布与消费方升级顺序 | [tooling-latest.md](references/tooling-latest.md) |
| 数据结构与校验契约 | [contracts.md](references/contracts.md)、[master-merge-validator.md](agents/master-merge-validator.md) |
| 边界/回归评估场景（仅排查边缘情况时读） | [acceptance-scenarios.md](tests/scenarios/acceptance-scenarios.md) |

## Execution feedback

沿用本轮授权交付的本地 runId，按 [执行反馈记录](../../references/execution-feedback.md#attach-to-a-workflow) 传递 `ZAN_WORKFLOWS_RUN_ID` 给 `workflow-session` 并记录阶段、确认主题、人工纠正与结果。记录失败不阻断上线；导出或上传仅在用户明确要求时通过 [report-execution](../report-execution/SKILL.md) 执行。
