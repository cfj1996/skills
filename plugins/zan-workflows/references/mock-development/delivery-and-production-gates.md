# 跨项目 Mock 测试交付、清查范围与生产门禁

## 测试交付：默认禁止，精确确认后才允许

Mock 默认仅本地使用。普通“开发”“直接提测”和测试构建默认项不能授权
把 Mock 带到测试分支或测试环境。首次 Git 交付写入前，确定清单必须列出：

- 准确 Mock 编号、功能/路径/操作和源版本或待交付差异。
- 实际目标测试分支、测试环境及本轮交付操作。
- 是否明确允许这些 Mock 进入该测试环境；默认否。
- 测试用途、真实请求边界、尚未覆盖的验收和退出条件。

取得人类对完整当前内容的明确确认后，才可执行该含 Mock 测试交付；没有
回复、普通确认布尔值或实现通过都不能代替。已获确认且范围、版本绑定、
环境和操作仍匹配时复用授权，不按技能重复询问。实质变化刷新清单确认；
如拟携带，预览应明确写出“拟允许本次所列 Mock 测试交付，待确认”；清单仍写
“否”时的普通“确认”不能变成 ALLOW，明确拒绝也不能被默认提测覆盖。
机械派生提交/合并 SHA 必须有原已批准差异到新版本的等价/包含关系证据，
不能把所有 SHA 变化都视为自动获准。

测试环境通过配置、命中日志、测试记录与所选 Wiki 标明“含 Mock”、对应
范围和真实链路未覆盖项，业务页面仍遵守默认不展示 Mock 工程信息的约定。
只报告本轮获准的模拟验证，不把整条需求、Task
或真实集成登记为已验收。明确拒绝或无法核实授权时，停止含 Mock 的 Git、
构建/部署和登记，不擅自切换默认选择继续。

运行时通过共享 [Mock 安全检查](../../scripts/mock-safety.mjs)核实清单、受检
路径与当前来源版本/内容，并在各写入边界重新读取；会话不能缓存旧检查
作为永久授权。输入结构和错误结果以该检查器为准，不用 Plan 中的状态或
手填 `confirmed=true` 代替实际检查与人类确认来源。

### 清查范围

从当前交付目标到准确源码版本的完整差异确定范围，包含人工修改、实际受影响的
调用/依赖、公共能力、启动与打包配置。核对本次引入的 Mock 及已有 Mock 的数据、调用、
可达性或启用方式是否因该差异改变。仅有同仓库、同应用或出现在历史库存里，不构成关联。
全量历史治理需有单独请求或明确项目规则。未关联的历史发现可简短提示，不阻断当前交付。

`runtimePaths` 是本次受影响运行代码及依赖的边界，`mockBindingPaths` 是与它有关的真实启用、
装配及构建入口，按实际证据选取。公共入口或全局配置变化确有跨模块影响时扩大到其使用方。
`inspectedPaths` 覆盖这些边界及全部待交付差异。源码标识扫描覆盖完整差异与所选影响范围，
并以文件指纹绑定证据。它不替代导入/启用语义查证，也不要求首次清查整个应用的所有旧页面。
实际被生产入口使用的测试/文档路径须明确列入 `runtimePaths` 或启用配置边界，
显式运行路径优先于目录名的非运行时推断。

已提交的提测/上线使用 `revisionSha` 检查该不可变版本。实施中的工作树检查才纳入其未跟踪文件，
以及所选运行目录内可能加载的忽略文件。不要把另一个任务的未提交改动带入本次上线。
无 Mock 的结论仍须有本轮范围及入口依据。

已有项目库存时，先用 helper 的 `action=baseline` 读取已评审提交中的库存文件。
传 `repositoryPath/sourceRepository/baseSha`、库存的准确 `inventoryPath/inventorySha256`、
`projectPath`（子应用目录，默认仓库根）、`runtimePaths/mockBindingPaths` 和 `evidenceRefs`，
比对已知版本可传 `revisionSha`，否则检查当前工作树。复用既有项目的
`modules[].{id,marker,sourcePaths,activation}`，sourcePaths 相对 projectPath。
结果列出历史模块、实际变化路径和候选 ID，只作为增量审查起点。配置变化可能提示多个候选，
仍按实际启用/依赖影响收敛，测试依赖变更或库存记录更新不自动激活全部历史模块。
缺可信库存时从本次差异及关联入口首次核查，不因此升级为全应用治理。
库存记录不自动转换为本轮 `active` 模块，也不授予 Mock 测试权限。

只作审查记录且已证明不被运行或构建消费的库存 JSON，可传准确
`nonRuntimeInventoryPath` 和 `nonRuntimeInventoryEvidenceRefs`。该文件仍纳入内容指纹，
其中 `modules[].{id,marker,sourcePaths,activation}` 仅作元数据，不作为运行 Mock 声明。
此路径必须在受检范围内，并在实际运行、启用配置及模块路径之外。运行时实际消费的配置不能使用该声明。

同一会话按仓库、不可变版本和范围复用已读 Git 对象，工作树、目标 ref 和操作授权仍在写前核对。
仅当有证据证明准确的生成 Plan 不属于运行、构建或 Mock 入口时，可在 inspect 和之后的
mockSafety 中携带 `nonRuntimePlanPaths` 和 `nonRuntimePlanEvidenceRefs`。
目前支持需求目录 `docs/stories/item-<id>/…/task-plan.md`；改变目录中其他文件不会获得例外。
`auditContentFingerprint` 和完整文件差异仍记录 Plan 内容，Mock 指纹只排除这些明确路径。
使用项目真实运行、配置和本轮差异选择 inspectedPaths，避免把未参与交付的图谱缓存当成运行输入。

源版本提交/合并后若目标带有额外内容，须针对准确不可变目标 revision 重做
清查并绑定 Git 交付回执；核对已批准源码和 Mock 配置未被改变，以及目标新增
内容的依赖/Mock 影响。仅有祖先包含关系不等于内容等价或授权仍有效。

仅限测试目标（`environmentKind=test`）下，若目标测试分支（如 `develop`）因并行
开发先合入了与本分支 `changedPaths` 或 `mockBindingPaths` 重叠的非 Mock 改动
（例如共享测试配置、全局日志初始化），可在 `deliverySourceEvidence` 中提供覆盖
目标增量文件的超集 `inspectedPaths` 及逐文件双端哈希绑定的
`reviewedTargetOverlaps: [{path, sourceSha256, deliveredSha256, reason, evidenceRefs}]`。
每个重叠文件均须与源提交和目标提交的真实 SHA-256 一致且不遗漏、不冗余；任何
`mockModules` 路径、新增进 `mockBindingPaths` 目录的文件、含 Mock 标识的文件及
所有生产目标均不得通过 `reviewedTargetOverlaps` 放行。

## 生产门禁：不得携带或启用 Mock

源码评审的阻断范围遵循上节。本次确实引入或改变生产 Mock 时，旧文件即使未修改也要检查。
未关联的历史问题不要求在本轮搭车整改。项目已有独立 CI 门禁按其实际规则执行，
与本轮范围审查分别报告，不将新增的历史治理当成通用上线前置条件。

生产制品和业务运行链路禁止 Mock 模块、fixture、handler、示例数据、Mock
服务启动入口及启用机制。关闭默认开关、隐藏入口、删除标识或“开发者已
确认”不能证明清理完成；生产也不能经参数或浏览器存储重新开启 Mock。
开发工件可在仓库的明确隔离位置保留，但不得进入生产制品或运行依赖。

正式分支 MR/合并和正式发布分别检查，独立 helper 与会话入口都须执行：

1. **源码与构建路径检查**：核实当前范围的 Mock 清单、代码引用、构建配置、
   真实替换及必要验收。本轮涉及的 Mock 仍有生产可达路径，或对应隔离证据缺失/过期时拦截。
2. **最终制品检查**：对准确构建版本的制品与运行入口验证，不得携带上述
   工件或可激活路径。只搜 `mock` 字符串不足以证明不存在 Mock。
3. **先检查后发布**：项目的实际发布入口须在部署/上传/发包前执行制品
   检查，检查非零退出时停止后续发布。构建前核实项目脚本、配置和接入
   源码；构建后核对本次真实制品回执，不能提前声称未来制品已通过。

Mock 检查由项目脚本执行。可沿用已有的有效检查器，或将
[项目检查模板](../../assets/project-mock-check/check-mock.mjs)和
[配置示例](../../assets/project-mock-check/config.example.json)复制到项目后，按
实际源码、产物、运行入口和 Mock 隔离方式补齐并评审。模板不依赖 Query
Contract 或本机插件，不自动为业务项目安装脚本，也不修改 Jenkins Job。
不能只复制空配置或检查 `mock` 字符串就声称已接入。

模板配置须显式记录 `sourcePaths`、`artifactPaths`、`mockModuleIds`、
`forbiddenPaths`、`forbiddenContent` 和 `runtimeRules`。各阶段受检根必须
非空、存在并完整递归扫描，不提供任意排除目录；禁止路径是项目相对字面
路径/目录，禁止内容是项目专属精确字符串，不把常见单词作为通用判据。
运行配置规则按 `source|artifact` 阶段指定 JSON 路径和禁止保留的配置键；
键即使值为 false 也可能保留重新开启机制，不能仅以默认关闭放行。
导入链、生产入口、打包隔离和实际配置覆盖仍须项目评审，模板扫描不替代
这些事实。归档格式不在模板适配范围，应检查打包前最终 staging，并证明
实际上传/发包/部署使用同一内容；不能只扫描压缩文件的外壳。

例如将文件纳入项目的 `scripts/check-mock.mjs` 和
`scripts/mock-check.config.json` 后，将 `MOCK_CHECK_SOURCE_SHA` 设为已核实的
准确提交 SHA，源码检查的直接调用是：

```sh
node scripts/check-mock.mjs --phase source --config scripts/mock-check.config.json --source-sha "$MOCK_CHECK_SOURCE_SHA"
```

项目真实 CI 发布入口在产物生成后、发布前执行：

```sh
node scripts/check-mock.mjs --phase artifact --config scripts/mock-check.config.json --source-sha "$MOCK_CHECK_SOURCE_SHA" --job-url "$JOB_URL" --build-number "$BUILD_NUMBER"
```

入口必须检查退出码，失败立即停止后续发布。命令示例本身不证明已接入；
本地可执行源码/制品验证，发包或部署仍通过 Jenkins。制品阶段核对实际 Git
HEAD、受检源码的完整文件集合和字节必须与准确提交一致，并核实 Job 和构建
身份。构建改写源码、新增或删除受检文件时，在发布前失败停止；不能等发布
结束后才发现指纹不符。回执的源码内容指纹还须与触发前源码检查一致。

正式发布使用 [project-mock-gate.mjs](../../scripts/project-mock-gate.mjs) 的
`projectMockGate` 契约，详见[脚本交付规范](../scripted-delivery.md)：

- **源码阶段**：从准确 Git 提交导出临时快照，实际运行受审项目脚本的
  `source` 检查；校验脚本、配置指纹和 `MOCK_SOURCE_GATE` 结果。失败、版本
  不符或缺检查时，在 Jenkins 触发前停止；源码通过不表示制品已通过。
- **发布接入**：核实项目发布入口的固定版本源码和内容指纹，证明制品检查
  位于实际发布前、失败停止且没有绕过路径。接入可以位于已核实的 npm
  lifecycle、项目发布脚本或固定版本 Jenkinsfile；须审查真实调用关系，不能
  以自报布尔值、日志标识或命令文本中出现脚本名代替。评审的
  `filesFingerprint` 绑定全部入口文件的路径和内容指纹；PLAN 返回的
  `projectMockGateHash` 必须原样带入正式 EXECUTE。构建后检查器/配置的
  实际字节仍须与准确 Git 版本一致。评审须证明检查后发布同一份 staging，
  不得再修改内容、换包或走绕过路径；版本或接入变化后刷新受影响证据。
- **制品阶段**：Jenkins 沿用项目现有发布入口，对本次准确制品和运行配置
  执行 `artifact` 检查；非零退出必须阻止发布。成功后回读唯一
  `MOCK_PRODUCTION_GATE`，核对准确源码 SHA、Job、构建号、脚本/配置与制品
  指纹；其 `sourceFingerprint` 必须等于触发前实际源码检查回执的同名字段。
  队列身份来自本次准确构建读回，不假定 Jenkins 提供 `QUEUE_ID`
  环境变量。只有准确构建、源码和回执全部匹配才可报告发布成功。

发布流程不要求读取 Jenkins XML，也不解析 Groovy 或限制流水线必须是内联
单 stage。XML 读取权限不是 Mock 接入条件。项目尚无脚本、制品检查或有效
发布接入时，准确报告所缺项目能力并停止正式发布；不能将其报成配置读取
403，也不能因去掉 XML 校验而假定该项目已经具备检查能力。

现有 `release-check` 是补充检查，不能替代以上门禁。任何“测试确认”均不
授予生产豁免，测试环境可用或 Mock 验证成功也不能放行上线。

项目检查器、配置及发布接入证据均绑定准确仓库、不可变源码版本与内容指纹；
不能用旧版本的正确脚本为当前版本背书。插件通过结构化参数直接启动项目
检查器，不执行调用方拼接的 shell。配置、依赖和实际发布入口变化后刷新
受影响评审，保留其他仍有效的业务确认。

## 替换、退役与续接

接口就绪后恢复原分支、Task 和 Plan，对比正式契约与业务约定，按低耦合边界
逐操作替换数据源并拆除独立 Mock 绑定，更新数据适配层的真实映射及异常路径，
清理/隔离缓存并补受影响真实验证；不把 Mock 拆除扩成业务层重写。
其他操作可继续 Mock，但不得宣称全部真实接入。

退役记录保留原 `MOCK-*` 身份及 `exitEvidenceRefs` 中真实替换、运行引用与
开启入口清理的证据；
`retired` 不能仅靠修改状态声明，也不能代替后续准确生产制品检查。尚未
构建时保留制品门禁待执行，不能因等待未来证据而伪造通过。技术事实补齐
不重开未变化业务结论；原授权仅含 Mock，现在新增真实接入或交付终点变化，
仍按[确定清单](../execution-checklist.md)为变化补充授权，不重跑整个需求流程。
