---
name: local-change-review
description: Review local uncommitted and committed branch changes during development or before test submission using the same code quality, change-consistency, Mock safety, and Zan conformance criteria as master MR review, without requiring an open master MR or TAPD plan workflow.
---

# 开发阶段本地评审（Pre-MR / Pre-Test Review）

模型配置遵循共享 [model-routing policy](../../references/model-routing.md)：常规改动与预检默认 `BALANCED`，涉及高风险改动或复杂 Zan 规范判定时升级 `CRITICAL`。

在**开发完成、提测（合 `dev`/`develop`）前，或准备发起 `master` MR 前**，对当前本地仓库改动（含相对主分支的已提交提交、已暂存/未暂存工作区修改、未跟踪新文件）执行**只读独立评审**。

本技能不要求已创建远端 MR、不要求目标分支为 `master`、不绑定 TAPD 计划流程，且**严格只读**（不修改业务代码、不执行 `git commit`/`push`/`merge`/MR/Wiki 写入）。

## 1. 运行确定性预检脚本（必须先执行）

在当前仓库运行脚本，一次性获取完整变更范围、分支健康度、受影响子项目的 `StandardAdoption` 分类（复用 `merge-request-review/scripts/review-policy.mjs`）、`manifests/task-routing.yaml` 命中必读规范清单、活跃 `exceptions` 退出条件与 Mock 静态扫描结果：

```bash
node <plugin-root>/skills/local-change-review/scripts/local-review-preflight.mjs \
  --repo <repo-path> \
  --target-kind <dev|test|main>
```

- `--target-kind` 默认 `dev`（开发期自检）；准备提测合 `dev/develop` 时用 `test`；准备提 `master/main` MR 前预审用 `main`。
- 可选 `--base <ref>` 覆盖默认基线（默认自动解析 `origin/HEAD` → `origin/master` → `origin/main` → `master` → `main`）；可选 `--project-knowledge <path>` 显式指定知识库目录。
- 若存在多仓改动，对每个仓库分别执行预检并分别汇总，不把一个仓的结论推广到另一个仓。

## 2. 加载规范与审查清单（与 MR Review 同口径）

按预检输出逐项读取并遵循以下权威参考，禁止凭记忆跳过：

1. **通用审查清单**：读取 [review-checklist.md](../merge-request-review/references/review-checklist.md)（正确性、安全、工程设计、兼容性、验证覆盖与意见分级）。
2. **变更与影响一致性**：遵循 [change-consistency.md](../../references/change-consistency.md)，核对改动与当前需求/Bug/用户说明是否一致，排查无关顺带修改或误带入文件（例如跑契约命令误改无关模块、临时新增一次性 `vitest.*.config.*`）。
3. **Zan 体系合规（仅 `adopted` 范围）**：
   - 严格按 [zan-conformance.md](../merge-request-review/references/zan-conformance.md) 执行；`not-adopted` 范围跳过 Zan 矩阵，不制造误报；`misconfigured`/`unknown` 单独报治理异常，继续普通代码审查。
   - 对 `adopted` 范围，**必须实际读取**预检脚本给出的最深层 `AGENTS.md`、`standard-adoption.yaml` 以及 `matchedRoutes` 对应的全部 `rules/`、`governance/state-data-review.md`、`recipes/` 与 `bindings/` 文档。
   - 重点拦截开发期高频返工项：
     - **UI / 表单 / 弹窗 / 表格原语**：采用 `ui-vue3` 时是否绕过规范手写裸组件或提交锁样板；
     - **状态唯一所有权（`ZAN-STATE-001`）**：是否在页面/Hook 维护重复 `loading`/`saving`/`error`/`seq`/`selectedRowKeys` 副本；
     - **写操作与反馈单通道（`ZAN-CMD-001`/`ZAN-MUTATION-001`/`ZAN-FEEDBACK-001`）**：是否绕过 `useMutation`、把保存后置副作用堆在 `submit()` 或出现双通道重复报错；
     - **契约边界与遗留退出（`ZAN-QUERY-DECLARATION-001`/`ZAN-QUERY-CONTRACT-001`）**：非 API 业务层是否直接索引 `ApiContracts.*`、修改遗留接口时是否触发 `exceptions.exitCriteria` 退出纳管条件；
     - **业务枚举展示与未知值兜底（`ZAN-ENUM-PRESENTATION-001`/`ZAN-ENUM-FALLBACK-001`）**：是否散落多份映射、是否把未知枚举值静默改写为已知业务默认值；
     - **作用域最小化（`ZAN-SCOPE-MINIMAL-001`）**：单页需求是否无必要扩散到全局 Store/样式/存储或修改无关模块。
4. **验证与轻量本地检查**：遵循 [local-verification.md](../../references/local-verification.md)。
   - `adopted` 范围改动 API/契约文件时，核对或只读运行轻量契约检查（如 `contract:check` / `contract:release-check`）；
   - 不因未跑重型全仓 `lint` / `build` / 全项目 `typecheck` 而机械判不通过，但在存在具体类型/契约风险或用户明确要求时指出缺口，绝不把未运行检查说成已通过。
5. **Mock 门禁（所有项目适用）**：遵循 [mock-development.md](../../references/mock-development.md)。
   - `target-kind=dev|test`：命中 `MOCK-*`/`MOCK_ONLY`/`@api-mock` 时核查是否局限在数据/配置层、默认关闭/可清理，并标注**提测须显式确认、合主干前必须移除**；
   - `target-kind=main`：未隔离或残留活动态 Mock 直接判**生产红线阻断**。
6. **分支健康度提前预警**：
   - 检查是否在受保护分支（`master`/`main`/`dev`/`develop`/`test`）直接开发；
   - 检查是否已混入提测分支历史污染（会在合 `master` 时硬阻断）；
   - 若明显落后主干（如落后数十个提交），提前提示风险。

## 3. 独立核验源码与 Diff

- 对预检列出的全部业务变更文件读取实际 Diff 与必要调用链源码（已提交改动看 `git diff <base>...HEAD`，未提交改动看 `git diff HEAD` 及未跟踪文件内容）。
- 仅在已确认具体缺陷或违反适用 `MUST` 规则时判为阻断；按高信噪比原则合并同根因问题，给出精确 `file:line`（或 `diff hunk`）、规则 ID / 成立条件与最小整改方案。
- 涉及高风险改动（鉴权/租户、金额/订单/结算/库存、破坏性写入、持久化迁移、公共包导出或跨模块大改动）时，按 `HIGH` 风险深度追踪完整调用链与异常恢复路径。

## 4. 输出格式

始终输出结构化中文报告，按以下顺序呈现：

1. **总体结论**：
   - 评审阶段：`开发期自检 (dev)` / `提测前预审 (test)` / `合主干前预审 (main)`
   - 代码结论：`通过` / `不通过` / `未完成`
   - 仓库/分支/基线：`repo`、`branch`、相对 `base` 变更文件数、Zan 接入状态（按受影响范围列出）
2. **必须修复（阻断，按严重度排序）**：每条注明 `[规则ID 或 缺陷类别] path:line — 问题、影响、最小改法`。
3. **Zan 合规矩阵**（仅 `adopted` 范围输出；`not-adopted` 一句话说明跳过即可）：
   `| Rule ID | Level | Changed evidence | Exception | Result | Verification |`
4. **分支健康 / Mock / 治理提醒**（含非阻断 `SHOULD` 建议与提测/合主干前注意点）。
5. **下一步建议**：明确列出最少整改步骤；若用户希望直接按清单修复，等待用户确认后再修改源码。
