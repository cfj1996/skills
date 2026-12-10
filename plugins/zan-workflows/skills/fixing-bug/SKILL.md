---
name: fixing-bug
description: Use for TAPD Bug repairs that need a complete proposal shown in chat before authorized implementation, with optional TAPD Plan storage and later delivery.
---

# Fix TAPD Bug

Preferred lead model profile: `CRITICAL`。见[模型路由](../../references/model-routing.md)。按[工具路由](../../references/tool-routing.md)访问 TAPD、代码仓库、接口与复现页面。

## 新缺陷的默认入口

普通“修复这个 Bug”走[需求收集](../collecting-requirements/SKILL.md)的 `SESSION`。单个 Bug、小修复和批量修复均须在会话展示完整修复方案，确认后在当前会话开工。明确“只在会话看”时展示后结束。明确要求保存时才使用 `TAPD_PLAN` 写入执行 Wiki。已有正式页且用户明确按该页执行时，按下节续办。

**完整方案获确认后才开工。** 单独选择工作位置、工作树、分支或交付选项时，把选择带回完整方案。仅收到这些选择的会话仍处于只读准备阶段。未定选项可在展示整稿时一并确认。

1. **逐 Bug 查明现状。** 读取 TAPD 原文、附件和相关反馈，准确去重并保留输入顺序。用户引用已保存的方案时核对相应回链。描述复现条件/动作、实际与预期结果。按 [workspace-project-knowledge](../workspace-project-knowledge/SKILL.md) 核实每个必要项目、代码入口、现有行为及影响边界。用证据区分已定位原因与待验证假设；尚不能定位的具体疑点保留为有验证动作的调查步骤。
2. **逐项目写修复计划。** 每个 Bug 独立编制 P → M → F。P 固定仓库、基线、分支与规范。按[计划格式](../collecting-requirements/references/plan-format.md)先列修复涉及的接口和缺口。F 写原因、最小改动、步骤、前置 F 及 D 引用。UI 标出影响的交互，TC 给出复现、预期及回归验证。跨仓修复说明各项目产出和联验顺序。启动前核实 Bug 状态、处理人、修复记录时点及本轮提测与构建选择。
3. **把跨 Bug 前置写进各自正文。** 多个 Bug 共用同一仓库和分支时，在每份计划的对应 P 中按实际顺序列出前置 Bug 的完整 ID、工作项链接、已选终点和放行所需的回执。首项写“无前置”。若分支待建，所有相关方案都写明首个创建者的 Bug ID/链接、仓库、分支和基线；仅该 Bug 的动作为 `CREATE`，后项写 `USE_EXISTING` 及预期的创建读回。分支已存在则记录实际 ref/SHA，各项均复用。合并预览按真实工作项链接关联各自正文。
4. **在会话展示完整方案。** 逐个 Bug 展开复现、已知原因、受影响项目、工作位置和分支、修复步骤、回归验收及本轮实际写入和交付动作。批量合并展示并一次确认。
5. **按确认的方案开工。** `SESSION` 直接展示整稿，工作位置、分支或交付选项继续作为准备信息。用户确认按整稿修复后，把会话正文、已核实范围及实际操作授权交给 [implementing-work](../implementing-work/SKILL.md)。会话开工所需证据来自当轮正文及用户回复。默认会话修复不查执行 Wiki 目录，不运行 Wiki 的 `PLAN`、`SAVE`、`START` 或进度回填。确认前仅做只读准备，创建工作树、分支、修改源码和更新修复状态均等开工授权。

明确要求保存时，沿用同一正文进入[正式执行 Wiki](../collecting-requirements/references/wiki-storage.md)。先用只读 `PLAN` 核实并展示保存目标、确切版本及回链。确认后逐 Bug `SAVE → READ`，核对正式页及唯一回链。一 Bug 一页。仅确认保存时返回链接及新会话启动指令。确认保存并立即执行时，用刚读回的版本和当前选择进入 `START`。

## 按原执行 Wiki 开工

立即执行消费刚确认并保存的版本，新会话中用户明确“按这份计划修复”后，由 [执行 TAPD Plan](../executing-tapd-plan/SKILL.md) 按[开工、验证和交接流程](../executing-tapd-plan/references/executing.md)读取原 Bug 的确认版本、范围、已完成效果及本轮授权。每个 Bug 的全部仓库共用一次 [implementing-work](../implementing-work/SKILL.md) 实施交接，按 F/TC 执行。逐 Bug 复用原分支，各自核实状态/处理人、全部相关仓库的修复和独立评审。共享分支的后项等前项的所选终点就绪后再实施，保留各 Bug 的独立 diff 和交付证据。

## 开发收尾与交付

在已有评审结果的会话收到「提测」或「直接提测」时，按
[提测指令与结果](../submitting-for-test/SKILL.md#提测指令与结果)核对本轮范围和授权，预检通过后当轮交付。

按[开发收尾](../executing-tapd-plan/references/executing.md#开发收尾)完成实现评审，取得本轮范围的 `REVIEWED` 后报告「开发完成」。

每个 Bug 只产生一份[完整修复记录](../implementing-work/references/bug-repair-record.md)。按本轮授权核验其发表时点。已保存执行 Wiki 时另行核验执行页回链。“先完成代码，我检查后再提测”走 `IMPLEMENT`，直接提测：否，完成评审与所需的单条修复记录后停在人工检查。已选择并授权提测时，把已审变更与草稿交给 [submitting-for-test](../submitting-for-test/SKILL.md)，在适用的交付、提测 Wiki 和回链通过后发表/复用单条记录，最后登记待测试。已评审后单独要求交付则走[直接提测流程](../submitting-for-test/references/direct-submission.md)，尊重当轮构建选择。明确需要上线时再进入 [going-live](../going-live/SKILL.md)。

## 已有资料与窄范围请求

- 仅要求建分支时由 [preparing-work](../preparing-work/SKILL.md) 只读核实，再按本次分支授权办理并读回。仅请求命令时只返回命令。
- 复现、调查或查看计划只做只读核对。测试反馈、已确认的历史修复与原分支用于恢复实际进度。遇到已经待测试的 Bug 保留原处理人。本轮新增修复范围仍在会话展示完整方案，明确要求按正式执行页开工时读取对应版本。已有有效独立评审且本轮仅要求交付时，按[直接提测](../submitting-for-test/references/direct-submission.md)或[上线](../going-live/SKILL.md)核对并执行明确选定的操作。

## Execution feedback

确认前的预览只在内存保留阶段信息。获准实施会话方案、保存正式 Wiki 或按正式页开工时，按[执行反馈记录](../../references/execution-feedback.md#attach-to-a-workflow)启动本地诊断，跨能力复用 runId。按本轮使用的会话或正式页报告实际进度和回执。诊断失败不阻断业务。导出或提交反馈由用户明确提出。
