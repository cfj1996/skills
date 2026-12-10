# 跨项目 Mock 开发与交付门禁

本文件是跨项目 Mock 规则的唯一入口；实现细则与交付/生产门禁拆分为两份按需子手册。

## 核心原则

1. **低耦合、可快速退出**：Mock 仅存在于数据/配置层（页面、组件、业务 hook/store 不 import Mock 夹具或携带 Mock 开关），默认只提供正常业务数据，不添加页面角标/调试面板；所有 Mock 须有稳定 `MOCK-*` / `MOCK_ONLY` 标识与退出边界。
2. **默认仅本地**：普通开发、`直接提测`、`DEPLOY` 均**不**自动授权含 Mock 测试交付；含 Mock 提测须先展示完整清单（路径、场景、真实调用边界、目标环境与用途）并获得人类明确确认，并在测试 Wiki 标注 `含 Mock` 及验收缺口。
3. **生产绝对禁止**：默认分支/生产发布禁止携带任何生产可达 Mock；发布前须通过 [mock-safety.mjs](../scripts/mock-safety.mjs) 与 [project-mock-gate.mjs](../scripts/project-mock-gate.mjs) 验证源码退出、制品排除与版本绑定的项目发布前检查脚本（测试许可不可用于生产）。

## 清查范围

核查固定 `revisionSha` 对应完整待交付 diff 及其受影响的运行时/导入/启用/构建边界：
- 本次新增、修改、重新启用或因入口/构建变化进入目标环境的 Mock 均属阻断项；
- 未修改、未被引用的无关历史 Mock 仅作背景提示，不要求本轮清理或重复确认；库存 JSON 不等同于运行时路径。

## 按需子手册

| 场景 | 文档 |
| --- | --- |
| 开发阶段：Query Contract / 仅 Query / 非 Query 项目 Mock 实现与验证 | [implementation-guide.md](mock-development/implementation-guide.md) |
| 提测/上线阶段：清查范围详解、测试授权、生产门禁、项目检查模板与退役 | [delivery-and-production-gates.md](mock-development/delivery-and-production-gates.md) |
