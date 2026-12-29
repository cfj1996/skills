# Zan Workflows

公司 TAPD 需求开发、Bug 修复、提测交付与上线发布一体化插件。核心规范各自只维护一份权威文档，避免跨文件重复描述。

## 主入口

| 工作入口 | 首次会话 | 新会话续接 |
| --- | --- | --- |
| [需求开发](skills/developing-requirement/SKILL.md) | 收集 Story 范围与验收，确认后保存为 TAPD 执行 Wiki | `执行 TAPD Plan <Wiki 链接>` |
| [Bug 修复](skills/fixing-bug/SKILL.md) | 会话展示完整修复方案，确认后就地开工（按需保存 Wiki） | 凭已保存的执行 Wiki 链接开工 |
| [直接提测](skills/submitting-for-test/SKILL.md) | 对已评审改动执行测试分支交付、构建、提测 Wiki 与 TAPD 登记 | 复用原范围与回执续接 |
| [上线发布](skills/going-live/SKILL.md) | 主线合并、工具包正式发布与上线 Wiki | 清理本地环境需单独确认 |
| [开发期本地评审](skills/local-change-review/SKILL.md) | 开发完成或提测前，按 MR Review 同口径只读预审当前分支/工作区改动（含 Zan 合规、Mock 与分支健康） | 整改后可随时复审 |
| [MR 评审](skills/merge-request-review/SKILL.md) | 指定 MR / 项目 / 本人待处理 MR 审核与受控合并 | — |

## 阶段职责（按需加载）

| 技能 | 职责 |
| --- | --- |
| [preparing-work](skills/preparing-work/SKILL.md) | 只读工作项、项目归属、范围与固定分支核验 |
| [collecting-requirements](skills/collecting-requirements/SKILL.md) | 梳理项目/模块/功能/验收与外部依赖，输出会话稿或执行 Wiki |
| [executing-tapd-plan](skills/executing-tapd-plan/SKILL.md) | 从正式执行 Wiki 恢复进度并推进已授权阶段 |
| [implementing-work](skills/implementing-work/SKILL.md) | 固定分支实施、本地验证、独立评审与 Bug 修复记录草稿 |
| [submitting-for-test](skills/submitting-for-test/SKILL.md) | 测试分支交付、所选构建、提测 Wiki 与 TAPD 状态登记 |
| [going-live](skills/going-live/SKILL.md) | 主线交付、包发布升级、上线 Wiki 与环境清理计划 |

辅助技能按需单独调用：[项目知识](skills/workspace-project-knowledge/SKILL.md)、[Wiki 起草](skills/drafting-wiki/SKILL.md)、[补 Wiki 链接](skills/linking-tapd-wiki/SKILL.md)、[构建发布](skills/running-release/SKILL.md)、[登录令牌](skills/login-token-workflow/SKILL.md)、[人员映射](skills/team-identity-map/SKILL.md)、[历史记忆](skills/project-memory-context/SKILL.md)、[mp_log 查询](skills/searching-mp-logs/SKILL.md)、[执行反馈](skills/report-execution/SKILL.md)。

## 权威规范索引（单一事实源）

- **确认复用与中文限制说明**：[references/execution-checklist.md](references/execution-checklist.md)
- **脚本化采集与交付会话**：[references/scripted-delivery.md](references/scripted-delivery.md)
- **外部系统工具路由（MCP 优先）**：[references/tool-routing.md](references/tool-routing.md)
- **外部数据与依赖**：[references/external-data-dependencies.md](references/external-data-dependencies.md)
- **跨项目 Mock 规范与发布门禁**：[references/mock-development.md](references/mock-development.md)（模板：[assets/project-mock-check/check-mock.mjs](assets/project-mock-check/check-mock.mjs)）
- **Jenkins 冻结构建参数**：[references/frozen-jenkins-parameters.md](references/frozen-jenkins-parameters.md)（在 `project-knowledge` 运行 `npm run jenkins:sync-build-contracts -- --instance ops` 维护）
- **执行诊断与反馈上报**：[references/execution-feedback.md](references/execution-feedback.md)（显式要求时由 `report-execution` 上传至 `chenfangjie/skills`，设 `ZAN_WORKFLOWS_RECORDING=off` 可关闭）

## 本机准备

- 安装 **Node.js 22**、**Volta**（MCP 固定使用 Node 22.20.0）与 **uv/uvx**。
- 在工作区初始化 `project-knowledge`（`npm run init`）。
- 参考 [凭据示例](references/credentials.example.json) 配置个人凭据（默认 `~/.config/zan-workflows/credentials.json`，可用 `ZAN_WORKFLOWS_CONFIG` 覆盖，详解见 [references/mcp-setup.md](references/mcp-setup.md)）：

| 系统 | 需要的配置 |
| --- | --- |
| TAPD | `TAPD_ACCESS_TOKEN`、`TAPD_API_BASE_URL`、`TAPD_BASE_URL` |
| GitLab | `GITLAB_API_URL`、`GITLAB_PERSONAL_ACCESS_TOKEN` |
| Jenkins | `MCP_JENKINS_URL`、`MCP_JENKINS_USER`、`MCP_JENKINS_API_TOKEN` |
| YApi | `YAPI_BASE_URL` 及项目 token 或用户名/密码 |
| 火山 TLS | `volcengineTls`（AK/SK、地域、Endpoint、Topic ID） |
| Graphify Hub | 公司内网地址；不可用时由知识入口按证据回退本地 |

校验本地配置（仅检查配置，不启动服务）：

```bash
node scripts/start-mcp.mjs tapd-mcp --check
```

可选一次性预装本地 MCP 二进制（消除 `uvx` / `npx` 冷启动耗时，未预装时自动回退默认方式）：

```bash
node scripts/prepare-mcp-bins.mjs
```

## 安装与更新（Codex / Claude Code / Antigravity）

推荐使用 `project-knowledge` 提供的交互式多端安装/更新脚本（先选动作与 Agent App，再确认执行）：

```bash
cd ${WORKSPACE_ROOT}/project-knowledge
npm run agent-plugins:install
```

也可按各平台手动执行：

```bash
# Codex（团队 Git 来源安装 / 更新）
codex plugin marketplace add cfj1996/skills --sparse .agents/plugins
codex plugin add zan-workflows@cfj-skills
codex plugin marketplace upgrade cfj-skills

# Claude Code
claude plugin marketplace add /absolute/path/to/skills
claude plugin install zan-workflows@cfj-skills

# Antigravity (agy)
agy plugin validate /absolute/path/to/skills/plugins/zan-workflows
agy plugin install /absolute/path/to/skills/plugins/zan-workflows
# 或写入全局 ~/.gemini/config/plugins.json 引用本地 skills/plugins（git pull 即更新）
```

## 常用调用示例

```text
使用 $fixing-bug 修复 <TAPD Bug URL>。先在会话展示修复点、分支、实施方案和回归用例，确认后开工。
使用 $collecting-requirements 只在会话中评审 <需求或 Bug URL> 的项目、功能点与数据缺口。
使用 $executing-tapd-plan 执行 <执行 Wiki URL>。
使用 $developing-requirement 开发这个需求：<TAPD URL>。先完成代码，我检查后再提测。
使用 $local-change-review 评审当前分支与工作区改动（开发期/提测前自检，按 MR Review 同口径检查 Zan 规范与 Mock）。
修复完成后合并到 dev，并构建项目测试环境。
```

插件问题提交到 [skills Issues](https://github.com/cfj1996/skills/issues)，项目映射与知识问题提交到 [project-knowledge](http://git.jubaozan.cn/chenfangjie/project-knowledge/issues)（提交脱敏复现，勿附凭据）。
