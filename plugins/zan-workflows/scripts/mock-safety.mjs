#!/usr/bin/env node
import { readFile, lstat, realpath } from 'node:fs/promises';
import { resolve, relative, isAbsolute, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { coversGitScopes, readCliPlan, repositoryKey, sha256, stableJson, runScopedCommand } from './workflow-runtime.mjs';
import { createMockInspectionCache, inspectRevisionFiles, remember } from './mock-revision.mjs';
import { isMainDelivery, isTestDelivery } from './branch-roles.mjs';

const SHA = /^[a-f\d]{40}(?:[a-f\d]{24})?$/i;
const HASH = /^[a-f\d]{64}$/i;
const text = value => typeof value === 'string' && value.trim().length > 0;
const texts = value => Array.isArray(value) && value.length > 0 && value.every(text);
const covered = (path, roots) => roots.some(root => root === '.' || path === root || path.startsWith(root.replace(/\/$/, '') + '/'));
const relpath = value => text(value) && !isAbsolute(value) && value !== '..' && !value.split(/[\\/]/).includes('..') && !value.includes('\\');
function declarations(path, body) {
  const ids = [];
  let inventory = false;
  const comment = /^\s*(?:\/\/|\/\*+|\*|#|<!--)\s*(?:@mock-module\s+(MOCK-[A-Za-z0-9-]+)(?:\s+MOCK_ONLY)?|MOCK_ONLY\s+(MOCK-[A-Za-z0-9-]+))\b/gm;
  for (const match of body.matchAll(comment)) ids.push(match[1] || match[2]);
  const apiMock = /^\s*(?:\/\/|\/\*+|\*)\s*@api-mock\s+true\b/m.test(body);
  if (extname(path) === '.json') {
    const visit = value => {
      if (!value || typeof value !== 'object') return;
      if (value.marker === 'MOCK_ONLY' && /^MOCK-[A-Za-z0-9-]+$/.test(value.id || '')) ids.push(value.id);
      for (const item of Object.values(value)) visit(item);
    };
    try {
      const data = JSON.parse(body);
      inventory = Array.isArray(data?.modules) && data.modules.every(row =>
        /^MOCK-[A-Za-z0-9-]+$/.test(row?.id || '') && row.marker === 'MOCK_ONLY' &&
        texts(row.sourcePaths) && row.sourcePaths.every(relpath) && text(row.activation));
      visit(data);
    } catch { /* Non-JSON is not inferred as a declaration. */ }
  }
  return { detected: apiMock || ids.length > 0, moduleIds: unique(ids), inventory };
}
const CODE = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.vue', '.svelte', '.json', '.yaml', '.yml', '.html']);
const nonRuntime = path => /(?:^|\/)(?:tests?|__tests__|docs|node_modules|dist|\.git|\.query-contract\/cache)(?:\/|$)/.test(path) || /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path);
const unique = values => [...new Set(values)].sort();
function reviewedDocuments(input) {
  const paths = input.nonRuntimePlanPaths ?? [];
  const protectedPaths = [...input.runtimePaths, ...input.mockBindingPaths,
    ...(input.mockModules || []).flatMap(module => module.paths || []),
    ...(input.productionIsolation?.configPaths || []), ...(input.productionSourceEvidence?.configPaths || [])];
  if (!Array.isArray(paths) || paths.some(path => !relpath(path) ||
      !/(?:^|\/)docs\/stories\/item-\d+\/(?:[^/]+\/)*task-plan\.md$/.test(path) ||
      !covered(path, input.inspectedPaths) || covered(path, protectedPaths)) ||
      paths.length && !texts(input.nonRuntimePlanEvidenceRefs)) {
    throw new Error('只可声明已核实在运行、构建及 Mock 配置边界之外的准确需求 Plan');
  }
  return unique(paths);
}
function reviewedInventoryPath(input) {
  const path = input.nonRuntimeInventoryPath;
  if (path === undefined) return null;
  const runtimeInputs = [...input.runtimePaths, ...input.mockBindingPaths,
    ...(input.mockModules || []).flatMap(module => module.paths || []),
    ...(input.productionIsolation?.configPaths || []), ...(input.productionSourceEvidence?.configPaths || [])];
  if (!relpath(path) || extname(path) !== '.json' || !covered(path, input.inspectedPaths) ||
      covered(path, runtimeInputs) || !texts(input.nonRuntimeInventoryEvidenceRefs)) {
    throw new Error('库存元数据须有非运行时依据，且不能属于运行、构建、Mock 模块或启用配置');
  }
  return path;
}
const gitReader = io => async (root, args) => (await runScopedCommand('git', args,
  { cwd: root, timeout: 30000, maxBuffer: 16 * 1024 * 1024 }, io)).stdout;

// Read an already reviewed, project-owned inventory as a starting point for
// semantic review. This result cannot authorize a test or production write.
export async function inspectMockBaseline(input, io = {}) {
  const { repositoryPath, sourceRepository, baseSha, inventoryPath, inventorySha256, projectPath = '.' } = input;
  if (!text(repositoryPath) || !SHA.test(baseSha || '') || !HASH.test(inventorySha256 || '') ||
      !relpath(inventoryPath) || !relpath(projectPath) || !covered(inventoryPath, [projectPath]) ||
      !texts(input.evidenceRefs) || !texts(input.runtimePaths) || !texts(input.mockBindingPaths) ||
      ![...input.runtimePaths, ...input.mockBindingPaths].every(relpath)) throw new Error('项目库存需受审版本、文件指纹、运行/配置路径和评审依据');
  const root = await realpath(repositoryPath), git = gitReader(io);
  const [actualRoot, origin, sha] = await Promise.all([git(root, ['rev-parse', '--show-toplevel']),
    git(root, ['remote', 'get-url', 'origin']), git(root, ['rev-parse', 'HEAD'])]);
  if (await realpath(actualRoot.trim()) !== root || repositoryKey(origin.trim()) !== repositoryKey(sourceRepository)) {
    throw new Error('项目库存仓库不匹配');
  }
  const revision = input.revisionSha || sha.trim();
  if (!SHA.test(revision) || (await git(root, ['rev-parse', revision + '^{commit}'])).trim() !== revision) throw new Error('清查版本无效');
  await git(root, ['merge-base', '--is-ancestor', baseSha, revision]);
  const tree = await git(root, ['--no-replace-objects', 'ls-tree', '-lz', baseSha, '--', inventoryPath]);
  const header = tree.slice(0, tree.indexOf('\t')).trim().split(/\s+/);
  if (!['100644', '100755'].includes(header[0]) || header[1] !== 'blob' || Number(header[3]) > 1024 * 1024 ||
      tree.slice(tree.indexOf('\t') + 1) !== inventoryPath + '\0') throw new Error('项目库存必须是已核实的普通 JSON 文件');
  const data = (await runScopedCommand('git', ['--no-replace-objects', 'cat-file', 'blob', header[2]],
    { cwd: root, timeout: 30000, encoding: 'buffer', maxBuffer: 1024 * 1024 }, io)).stdout;
  if (sha256(data) !== inventorySha256) throw new Error('项目库存与已审指纹不符');
  const modules = JSON.parse(data).modules;
  if (!Array.isArray(modules) || new Set(modules.map(row => row?.id)).size !== modules.length) throw new Error('库存模块列表无效');
  const historicalModules = modules.map(row => {
    if (row?.marker !== 'MOCK_ONLY' || !/^MOCK-[A-Za-z0-9-]+$/.test(row.id) || !text(row.activation) ||
        !texts(row.sourcePaths) || !row.sourcePaths.every(relpath)) throw new Error('历史模块缺少标识、源路径或启用条件');
    return { id: row.id, activation: row.activation,
      paths: row.sourcePaths.map(path => projectPath === '.' ? path : projectPath + '/' + path) };
  });
  const roots = unique([projectPath, inventoryPath, ...input.runtimePaths, ...input.mockBindingPaths]);
  const changes = [git(root, ['diff', '--no-renames', '--name-only', '-z', baseSha, ...(input.revisionSha ? [revision] : []), '--', ...roots])];
  if (!input.revisionSha) changes.push(git(root, ['ls-files', '--others', '--exclude-standard', '-z', '--', ...roots]),
    git(root, ['ls-files', '--others', '--ignored', '--exclude-standard', '-z', '--', ...input.runtimePaths]));
  const changedPaths = unique((await Promise.all(changes)).flatMap(list => list.split('\0').filter(Boolean)));
  const configChanged = changedPaths.some(path => path === inventoryPath || covered(path, input.mockBindingPaths));
  const affectedModuleIds = historicalModules.filter(row => configChanged || changedPaths.some(path => covered(path, row.paths))).map(row => row.id);
  return { state: changedPaths.length ? 'REVIEW_DELTA' : 'BASELINE_UNCHANGED', sourceRepository, baseSha, sourceSha: revision,
    inventoryPath, inventorySha256, historicalModules, changedPaths, configChanged, affectedModuleIds, writes: 0 };
}

async function verifyRepoIdentity(root, sourceRepository, git, io) {
  const cache = io.mockInspectionCache?.repoIdentities;
  const cached = cache?.get(root);
  if (cached) {
    if (cached.root !== root || repositoryKey(cached.origin) !== repositoryKey(sourceRepository)) {
      throw new Error('Mock 清查的仓库身份与实际 Git 不一致');
    }
    return cached;
  }
  const [actualRoot, actualOrigin] = await Promise.all([
    git(root, ['rev-parse', '--show-toplevel']),
    git(root, ['remote', 'get-url', 'origin']),
  ]);
  const resolvedRoot = await realpath(resolve(actualRoot.trim()));
  const origin = actualOrigin.trim();
  if (resolvedRoot !== root || repositoryKey(origin) !== repositoryKey(sourceRepository)) {
    throw new Error('Mock 清查的仓库身份与实际 Git 不一致');
  }
  const identity = { root: resolvedRoot, origin };
  remember(cache, root, identity, 32);
  return identity;
}

async function verifyCommitAncestry(root, ancestorSha, descendantSha, git, io, errorMessage) {
  const cache = io.mockInspectionCache?.ancestry;
  const key = stableJson([root, ancestorSha, descendantSha]);
  if (cache?.has(key)) return;
  try { await git(root, ['merge-base', '--is-ancestor', ancestorSha, descendantSha]); }
  catch { throw new Error(errorMessage); }
  remember(cache, key, true, 64);
}

// This snapshot proves revision/content binding, not the semantic absence of all
// possible mocks. evidenceRefs must identify the project's inventory/import/
// activation review; marker discoveries are additionally reconciled below.
export async function inspectMockSource(input, io = {}) {
  const git = gitReader(io);
  if (!text(input.repositoryPath) || !SHA.test(input.baseSha || '') ||
      !texts(input.inspectedPaths) || !input.inspectedPaths.every(relpath) ||
      !texts(input.mockBindingPaths) || !input.mockBindingPaths.every(relpath) || !texts(input.runtimePaths) || !input.runtimePaths.every(relpath)) {
    throw new Error('Mock 清查需要准确仓库、基准 SHA、受检路径和项目 Mock/启动配置绑定路径');
  }
  const root = await realpath(resolve(input.repositoryPath));
  const inspectedPaths = unique(input.inspectedPaths), planPaths = reviewedDocuments(input);
  const inventoryPath = reviewedInventoryPath(input);
  const revision = input.revisionSha;
  const { origin } = await verifyRepoIdentity(root, input.sourceRepository, git, io);
  const cacheKey = stableJson({ root, origin, base: input.baseSha, revision, inspectedPaths,
    runtimePaths: input.runtimePaths, mockBindingPaths: input.mockBindingPaths, planPaths, inventoryPath });
  const cache = io.mockInspectionCache?.snapshots;
  if (revision && SHA.test(revision) && cache?.has(cacheKey)) return structuredClone(cache.get(cacheKey));
  const [head, base] = await Promise.all([
    git(root, ['rev-parse', 'HEAD']), git(root, ['rev-parse', `${input.baseSha}^{commit}`]),
  ]);
  if (revision && (!SHA.test(revision) || (await git(root, ['rev-parse', `${revision}^{commit}`])).trim() !== revision)) throw new Error('指定清查 revision 不是已核实的不可变提交');
  const sourceSha = revision || head.trim();
  if (base.trim() !== input.baseSha || !SHA.test(sourceSha)) throw new Error('Mock 清查基准或当前 HEAD 不可核实');
  const changed = unique((await git(root, ['diff', '--name-only', '-z', input.baseSha, ...(revision ? [revision] : []), '--'])).split('\0').filter(Boolean));
  const untracked = revision ? [] : (await git(root, ['ls-files', '--others', '--exclude-standard', '-z'])).split('\0').filter(Boolean);
  const ignoredRuntimePaths = revision ? [] : (await git(root, ['ls-files', '--others', '--ignored', '--exclude-standard', '-z', '--', ...input.runtimePaths])).split('\0').filter(Boolean);
  if ([...changed, ...untracked].some(path => !covered(path, inspectedPaths)) ||
      [...input.mockBindingPaths, ...input.runtimePaths, ...ignoredRuntimePaths].some(path => !covered(path, inspectedPaths))) {
    throw new Error('Mock 清查范围未覆盖完整待交付差异/未跟踪文件及项目 Mock 配置入口');
  }
  // The diff is always inspected. Unchanged code needs semantic review only
  // inside the declared impact/activation scope, even when inspectedPaths is broad.
  const declarationPaths = unique([...input.runtimePaths, ...input.mockBindingPaths, ...changed, ...untracked]);
  const runtimeOverrides = [...input.runtimePaths, ...input.mockBindingPaths].filter(nonRuntime);
  const parseAs = path => path === inventoryPath ||
    CODE.has(extname(path)) && (covered(path, runtimeOverrides) ||
      !nonRuntime(path) && covered(path, declarationPaths));
  const committed = revision && await inspectRevisionFiles(root, revision, inspectedPaths, parseAs, declarations, io);
  const currentNames = revision ? [...committed.keys()]
    : (await git(root, ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...inspectedPaths])).split('\0').filter(Boolean);
  const baseNames = (await git(root, ['ls-tree', '-r', '--name-only', '-z', input.baseSha, '--', ...inspectedPaths])).split('\0').filter(Boolean);
  const names = unique([...ignoredRuntimePaths, ...currentNames, ...baseNames]);
  const files = [], markedPaths = [], markerBindings = [];
  for (const path of names) {
    const absolute = resolve(root, path);
    if (!covered(path, inspectedPaths) || relative(root, absolute).startsWith('..')) throw new Error('Mock 清查路径超出仓库');
    let hash, declaration;
    if (revision) {
      if (!committed.has(path)) { files.push([path, null]); continue; }
      ({ hash, declaration } = committed.get(path));
    } else {
      let stat;
      try { stat = await lstat(absolute); } catch (error) {
        if (error.code === 'ENOENT') { files.push([path, null]); continue; }
        throw error;
      }
      if (stat.isSymbolicLink() || !(await realpath(absolute)).startsWith(root + '/')) throw new Error('Mock 清查不接受符号链接或仓库外路径');
      if (!stat.isFile()) continue;
      if (stat.size > 8 * 1024 * 1024) throw new Error('Mock 清查文件过大，需项目提供受审查的定向检查绑定');
      const data = await readFile(absolute);
      hash = sha256(data);
      declaration = parseAs(path) ? declarations(path, data.toString('utf8')) : null;
    }
    files.push([path, hash]);
    if (path === inventoryPath) {
      if (!declaration?.inventory) throw new Error('非运行时库存必须是包含稳定模块来源与启用说明的库存 JSON');
      continue;
    }
    if (declaration?.detected) {
      markedPaths.push(path);
      markerBindings.push({ path, moduleIds: declaration.moduleIds });
    }
  }
  if (input.mockBindingPaths.some(path => !names.some(name => name === path || name.startsWith(path + '/')))) {
    throw new Error('声明的项目 Mock/启动配置绑定路径不存在或未纳入版本清查');
  }
  const runtimeFiles = planPaths.length ? files.filter(([path]) => !planPaths.includes(path)) : files;
  const contentFingerprint = sha256(stableJson(runtimeFiles));
  const scopeFingerprint = sha256(stableJson({ baseSha: input.baseSha, inspectedPaths, files: runtimeFiles,
    runtimePaths: unique(input.runtimePaths), mockBindingPaths: unique(input.mockBindingPaths),
    ...(inventoryPath ? { nonRuntimeInventoryPath: inventoryPath } : {}),
    ...(planPaths.length ? { nonRuntimePlanPaths: planPaths } : {}) }));
  const snapshot = { sourceSha, inspectionKind: revision ? 'revision' : 'working-tree', baseSha: input.baseSha, inspectedPaths, contentFingerprint, scopeFingerprint,
    auditContentFingerprint: planPaths.length ? sha256(stableJson(files)) : contentFingerprint,
    changedPaths: unique([...changed, ...untracked]), ignoredRuntimePaths, fileFingerprints: Object.fromEntries(files), markedPaths: markedPaths.sort(), markerBindings, writes: 0 };
  if (revision) remember(cache, cacheKey, structuredClone(snapshot), 16);
  return snapshot;
}

async function verifyCommittedContent(safety, revision, io = {}) {
  const git = gitReader(io);
  if (!SHA.test(revision || '')) throw new Error('派生源码缺少准确 SHA');
  const root = await realpath(resolve(safety.repositoryPath));
  await verifyCommitAncestry(root, safety.sourceSha, revision, git, io, '交付版本不能验证为原已检查版本的后继；不能机械更新 Mock 授权');
  const snapshot = await inspectMockSource({ ...safety, revisionSha: revision }, io);
  if (snapshot.scopeFingerprint !== safety.scopeFingerprint || snapshot.contentFingerprint !== safety.contentFingerprint) {
    throw new Error('交付提交与已确认的工作区/Mock 清查内容不等价');
  }
}

function validateReviewedTargetOverlaps(safety, evidence, sourceSnapshot, target, driftedPaths, environmentKind) {
  const overlaps = evidence.reviewedTargetOverlaps;
  if (overlaps === undefined) {
    if (driftedPaths.length) throw new Error('目标分支改变了已批准源码或 Mock 启动配置；不能机械沿用原授权');
    return;
  }
  if (environmentKind !== 'test') {
    throw new Error('生产目标禁止以并行重叠评审放行已批准源码或 Mock 配置变化');
  }
  if (!Array.isArray(overlaps) || !overlaps.length) {
    throw new Error('目标分支重叠文件评审缺少准确路径、双端指纹、原因或评审依据');
  }
  const mockModuleRoots = (safety.mockModules || []).flatMap(module => module.paths || []);
  const markedPaths = new Set(target.markedPaths || []);
  const driftedSet = new Set(driftedPaths);
  const byPath = new Map();
  for (const row of overlaps) {
    if (!row || !relpath(row.path) || !HASH.test(row.sourceSha256 || '') || !HASH.test(row.deliveredSha256 || '') ||
        !text(row.reason) || !texts(row.evidenceRefs)) {
      throw new Error('目标分支重叠文件评审缺少准确路径、双端指纹、原因或评审依据');
    }
    if (byPath.has(row.path)) throw new Error('目标分支重叠文件评审存在重复路径');
    if (covered(row.path, mockModuleRoots) || markedPaths.has(row.path)) {
      throw new Error('目标分支改变了已批准源码或 Mock 启动配置；不能机械沿用原授权');
    }
    const sourceHash = sourceSnapshot.fileFingerprints?.[row.path];
    const targetHash = target.fileFingerprints?.[row.path];
    if (!HASH.test(sourceHash || '') || !HASH.test(targetHash || '')) {
      throw new Error('目标分支改变了已批准源码或 Mock 启动配置；不能机械沿用原授权');
    }
    if (row.sourceSha256 !== sourceHash || row.deliveredSha256 !== targetHash) {
      throw new Error('目标分支重叠文件评审指纹已过期或不一致');
    }
    if (!driftedSet.has(row.path)) {
      throw new Error('目标分支重叠文件评审包含未发生变化的过期路径');
    }
    byPath.set(row.path, row);
  }
  if (driftedPaths.some(path => !byPath.has(path))) {
    throw new Error('目标分支改变了已批准源码或 Mock 启动配置；不能机械沿用原授权');
  }
}

async function verifyDeliveredSource(safety, revision, sourceSnapshot, environmentKind, io) {
  const git = gitReader(io);
  const evidence = safety.deliverySourceEvidence;
  if (!evidence || evidence.deliveredSha !== revision || !texts(evidence.evidenceRefs)) throw new Error('目标分支包含额外内容，需要只读 revision 清查及目标依赖评审证据');
  if (evidence.inspectedPaths !== undefined && (!texts(evidence.inspectedPaths) ||
      !evidence.inspectedPaths.every(relpath) ||
      safety.inspectedPaths.some(path => !covered(path, evidence.inspectedPaths)))) {
    throw new Error('目标分支增量清查路径必须完整覆盖原清查范围');
  }
  const root = await realpath(resolve(safety.repositoryPath));
  await verifyCommitAncestry(root, safety.sourceSha, revision, git, io, '交付目标未包含原已清查的 source SHA');
  const target = await (io.inspectMockSource || inspectMockSource)({
    ...safety,
    ...(evidence.inspectedPaths ? { inspectedPaths: evidence.inspectedPaths } : {}),
    revisionSha: revision
  }, io);
  if (target.sourceSha !== revision || target.inspectionKind !== 'revision' || target.scopeFingerprint !== evidence.scopeFingerprint ||
      target.contentFingerprint !== evidence.contentFingerprint) throw new Error('交付目标 revision 清查证据已过期或不一致');
  const bindingRoots = [...safety.mockBindingPaths, ...safety.mockModules.flatMap(module => module.paths)];
  // Include both trees: a newly added file under an approved directory changes
  // that Mock/config scope even when it reuses an already registered module ID.
  const preserved = unique([...(sourceSnapshot.changedPaths || []),
    ...unique([...Object.keys(sourceSnapshot.fileFingerprints || {}), ...Object.keys(target.fileFingerprints || {})])
      .filter(path => covered(path, bindingRoots))]);
  const documents = reviewedDocuments(safety);
  const driftedPaths = preserved.filter(path => !documents.includes(path) && sourceSnapshot.fileFingerprints?.[path] !== target.fileFingerprints?.[path]);
  validateReviewedTargetOverlaps(safety, evidence, sourceSnapshot, target, driftedPaths, environmentKind);
  validateModules({ ...safety, productionSourceEvidence: evidence.productionSourceEvidence || safety.productionSourceEvidence }, target);
  return target;
}

export function mockInventoryFingerprint(safety) {
  return sha256(stableJson({ sourceRepository: repositoryKey(safety.sourceRepository), baseSha: safety.baseSha,
    scopeFingerprint: safety.scopeFingerprint, contentFingerprint: safety.contentFingerprint,
    inspectedPaths: safety.inspectedPaths, mockBindingPaths: safety.mockBindingPaths, runtimePaths: safety.runtimePaths,
    mockModules: safety.mockModules, productionIsolation: safety.productionIsolation || null }));
}

function validateModules(safety, snapshot) {
  if (!Array.isArray(safety.mockModules)) throw new Error('Mock 清单未知，不能默认无 Mock');
  const ids = new Set();
  for (const module of safety.mockModules) {
    if (!/^MOCK-[A-Za-z0-9-]+$/.test(module?.id || '') || ids.has(module.id) || module.marker !== 'MOCK_ONLY' ||
        !['active', 'retired'].includes(module.status) || !texts(module.paths) || !module.paths.every(relpath) ||
        !texts(module.featureRefs) || !['function-data', 'http-contract', 'managed-draft'].includes(module.mode) ||
        !texts(module.scenarios) || !text(module.activation) || !text(module.realRequestBoundary) ||
        !text(module.exitCondition) || !texts(module.verificationLimits)) throw new Error('Mock 模块缺少稳定标识、范围、场景、切换或退出/验证边界');
    if (module.status === 'retired' && !texts(module.exitEvidenceRefs)) throw new Error('退役 Mock 缺少真实替换/移除的退出证据');
    if (module.paths.some(path => !covered(path, snapshot.inspectedPaths))) throw new Error('Mock 模块路径不在本次完整清查范围内');
    ids.add(module.id);
  }
  const active = safety.mockModules.filter(module => module.status === 'active');
  if (active.some(module => !(snapshot.markerBindings || []).some(binding => covered(binding.path, module.paths) && binding.moduleIds.includes(module.id)))) {
    throw new Error('活动 Mock 模块缺少实际源码/配置中的明确稳定标识');
  }
  if ((snapshot.markerBindings || []).some(binding => !Array.isArray(binding.moduleIds) || !binding.moduleIds.length ||
      binding.moduleIds.some(id => !safety.mockModules.some(module => module.id === id && covered(binding.path, module.paths))))) {
    throw new Error('源码 Mock 标识未关联登记的稳定模块 ID，不能仅按路径覆盖');
  }
  if (snapshot.markedPaths.some(path => !safety.mockModules.some(module => covered(path, module.paths)))) {
    throw new Error('发现未登记的 MOCK_ONLY/@api-mock 标识');
  }
  if (safety.mockModules.some(module => module.status === 'retired')) validateSourceIsolationEvidence(safety, snapshot);
}

function validateSourceIsolationEvidence(safety, snapshot) {
  const evidence = safety.productionSourceEvidence;
  if (!evidence || evidence.scopeFingerprint !== snapshot.scopeFingerprint || !texts(evidence.evidenceRefs) ||
      !texts(evidence.configPaths) || !Array.isArray(evidence.remainingRuntimeMockPaths) || evidence.remainingRuntimeMockPaths.length ||
      evidence.configPaths.some(path => !HASH.test(evidence.configurationFingerprints?.[path] || '') ||
        snapshot.fileFingerprints?.[path] !== evidence.configurationFingerprints[path])) {
    throw new Error('缺少本次源码退出/构建隔离证据及实际配置内容指纹；retired 不等于生产制品已清除');
  }
}

function checkProductionSource(safety, snapshot) {
  const active = safety.mockModules.filter(module => module.status === 'active');
  const isolation = safety.productionIsolation;
  if (active.length && (!isolation || !texts(isolation.excludedModuleIds) ||
      active.some(module => !isolation.excludedModuleIds.includes(module.id)) ||
      !texts(isolation.configPaths) || !texts(isolation.evidenceRefs) ||
      isolation.configPaths.some(path => !snapshot.inspectedPaths.some(root => covered(path, [root]))))) {
    throw new Error('生产范围仍有 Mock；关闭开关或退役标签不能代替源码隔离证据');
  }
  if (active.length || safety.mockModules.some(module => module.status === 'retired')) validateSourceIsolationEvidence(safety, snapshot);
}

function checkTestAuthorization(safety, context, fingerprint) {
  if (!safety.mockModules.some(module => module.status === 'active')) return;
  const authorization = safety.testAuthorization;
  if (authorization?.decision !== 'ALLOW' || !text(authorization.source) ||
      !text(context.purpose) || authorization.purpose !== context.purpose ||
      authorization.scopeFingerprint !== safety.scopeFingerprint || authorization.inventoryFingerprint !== fingerprint ||
      authorization.sourceSha !== safety.sourceSha || authorization.targetEnvironment !== context.targetEnvironment ||
      !Array.isArray(authorization.operations) || !authorization.operations.includes(context.operation) ||
      context.targetBranch && authorization.targetBranch !== context.targetBranch ||
      context.jobUrl && authorization.jobUrl !== context.jobUrl) {
    throw new Error('含 Mock 的测试交付尚未针对准确范围、版本、操作和测试目标明确确认；普通提测确认不适用');
  }
}

export async function checkMockSafety(safety, context, io = {}) {
  io = { ...io, mockInspectionCache: io.mockInspectionCache || createMockInspectionCache() };
  if (!safety || safety.schemaVersion !== 1 || !text(safety.repositoryPath) ||
      !text(safety.sourceRepository) || !SHA.test(safety.sourceSha || '') || !SHA.test(safety.baseSha || '') ||
      !HASH.test(safety.scopeFingerprint || '') || !HASH.test(safety.contentFingerprint || '') ||
      !texts(safety.inspectedPaths) || !texts(safety.mockBindingPaths) || !texts(safety.runtimePaths) || !texts(safety.evidenceRefs)) {
    throw new Error('缺少当前完整范围的 Mock 清查证据；未声明不能视为无 Mock');
  }
  if (context.sourceRepository && repositoryKey(safety.sourceRepository) !== repositoryKey(context.sourceRepository)) throw new Error('Mock 清查源码身份与本次交付不一致');
  if (!['test', 'production'].includes(context.environmentKind) || !text(context.operation) || !text(context.targetEnvironment)) {
    throw new Error('Mock 门禁必须绑定明确交付类别、目标环境和操作');
  }
  const verifiedCache = safety.revisionSha && !io.inspectMockSource && !io.verifyMockCommittedContent
    ? io.mockInspectionCache?.verifiedChecks : null;
  const checkKey = verifiedCache ? stableJson([
    safety.repositoryPath, safety.sourceRepository, safety.baseSha, safety.sourceSha, safety.revisionSha,
    safety.scopeFingerprint, safety.contentFingerprint, safety.inspectedPaths, safety.runtimePaths,
    safety.mockBindingPaths, safety.nonRuntimePlanPaths || null, safety.nonRuntimeInventoryPath || null,
    safety.deliverySourceEvidence || null, context.sourceSha || safety.sourceSha, context.environmentKind,
    safety.mockModules, safety.productionIsolation || null, safety.productionSourceEvidence || null,
  ]) : null;
  let snapshot, deliveredSnapshot = null;
  if (checkKey && verifiedCache.has(checkKey)) {
    ({ snapshot, deliveredSnapshot } = verifiedCache.get(checkKey));
  } else {
    snapshot = await (io.inspectMockSource || inspectMockSource)(safety, io);
    if (snapshot.baseSha !== safety.baseSha ||
        snapshot.scopeFingerprint !== safety.scopeFingerprint || snapshot.contentFingerprint !== safety.contentFingerprint ||
        stableJson(snapshot.inspectedPaths) !== stableJson(safety.inspectedPaths)) {
      throw new Error('Mock 清查已过期：源码、未提交差异、文件内容或清查范围发生变化');
    }
    if (snapshot.sourceSha !== safety.sourceSha || context.requireCommitted || context.sourceSha && context.sourceSha !== safety.sourceSha) {
      try { await (io.verifyMockCommittedContent || verifyCommittedContent)(safety, context.sourceSha || snapshot.sourceSha, io); }
      catch (error) {
        if (!context.sourceSha || context.sourceSha === snapshot.sourceSha) throw error;
        deliveredSnapshot = await verifyDeliveredSource(safety, context.sourceSha, snapshot, context.environmentKind, io);
      }
    }
    validateModules(safety, snapshot);
    if (checkKey) remember(verifiedCache, checkKey, { snapshot, deliveredSnapshot }, 32);
  }
  const inventoryFingerprint = mockInventoryFingerprint(safety);
  if (context.environmentKind === 'production') checkProductionSource(deliveredSnapshot
    ? { ...safety, productionSourceEvidence: safety.deliverySourceEvidence?.productionSourceEvidence || safety.productionSourceEvidence } : safety, deliveredSnapshot || snapshot);
  else checkTestAuthorization(safety, context, inventoryFingerprint);
  return { state: 'VERIFIED', sourceRepository: safety.sourceRepository, sourceSha: safety.sourceSha, deliveredSha: context.sourceSha || snapshot.sourceSha,
    scopeFingerprint: safety.scopeFingerprint, inventoryFingerprint, operation: context.operation, purpose: context.purpose,
    targetEnvironment: context.targetEnvironment, mockModuleIds: safety.mockModules.filter(module => module.status === 'active').map(module => module.id),
    productionArtifactVerified: false, writes: 0 };
}

// Match the independent review inventory to the actual delivered source. In
// the local-commit flow revisionSha binds the reviewed worktree to its commit.
export function safetyForGit(receipt, safeties) {
  const repo = repositoryKey(receipt.originUrl || receipt.sourceRepository);
  const matches = safeties.filter(safety => repositoryKey(safety.sourceRepository) === repo &&
    (!safety.sourceBranch || safety.sourceBranch === receipt.sourceBranch) &&
    (!safety.targetBranch || safety.targetBranch === receipt.targetBranch) &&
    (safety.revisionSha || safety.sourceSha) === receipt.sourceSha);
  if (matches.length !== 1) throw new Error('缺少与实际交付分支和源码 SHA 对应的已审变更');
  return matches[0];
}

export async function checkMockSafetySet(input, context, io = {}) {
  const safeties = input.mockSafeties || (input.mockSafety ? [input.mockSafety] : null);
  if (!Array.isArray(safeties) || !safeties.length) throw new Error('交付前必须提供全部相关仓库的 Mock 清查集合');
  let expected;
  if (context.sourceRepository) {
    expected = [{ sourceRepository: context.sourceRepository, sourceSha: context.sourceSha }];
    if (input.mockRepositories && (input.mockRepositories.length !== 1 ||
        repositoryKey(input.mockRepositories[0]?.sourceRepository) !== repositoryKey(context.sourceRepository) ||
        input.mockRepositories[0]?.sourceSha !== context.sourceSha)) {
      throw new Error('调用方 Mock 仓库清单与已核实的交付源码身份/SHA 冲突');
    }
  } else {
    const receipts = input.gitDeliveryReceipts || input.prerequisites?.gitReceipts;
    const required = input.requiredRepositories;
    if (!Array.isArray(receipts) || !receipts.length || !texts(required)) {
      throw new Error('多仓 Mock 门禁必须绑定原交付范围及全部真实 Git 交付回执，不能使用自报仓库清单');
    }
    expected = receipts.map(receipt => {
      const sourceRepository = receipt.originUrl || receipt.sourceRepository;
      if (!['MERGED', 'VERIFIED'].includes(receipt.state) || receipt.containment !== true ||
          !(context.environmentKind === 'production' ? isMainDelivery(receipt) : isTestDelivery(receipt)) ||
          !SHA.test(receipt.deliveredSha || '') ||
          !SHA.test(receipt.sourceSha || '') || !text(sourceRepository)) {
        throw new Error('Mock 门禁的 Git 交付回执未验证准确源码包含关系');
      }
      if (context.targetBranch && context.targetBranch !== receipt.targetBranch) throw new Error('Mock 门禁测试目标分支与交付回执冲突');
      return { sourceRepository, sourceSha: receipt.deliveredSha, reviewedSha: receipt.sourceSha, sourceBranch: receipt.sourceBranch, targetBranch: receipt.targetBranch };
    });
    const requiredKeys = required.map(repositoryKey), receiptKeys = expected.map(row => repositoryKey(row.sourceRepository));
    const identitiesMatch = requiredKeys.every(key => receiptKeys.includes(key)) && receiptKeys.every(key => requiredKeys.includes(key));
    if (input.requiredGitScopes ? !identitiesMatch || !coversGitScopes(input.requiredGitScopes, expected)
      : new Set(requiredKeys).size !== requiredKeys.length || new Set(receiptKeys).size !== receiptKeys.length ||
        requiredKeys.length !== receiptKeys.length || !identitiesMatch) {
      throw new Error('Git 交付回执没有覆盖完整本轮仓库范围');
    }
    if (input.mockRepositories && stableJson(input.mockRepositories.map(row => ({ sourceRepository: repositoryKey(row.sourceRepository), sourceSha: row.sourceSha })).sort((x,y) => x.sourceRepository.localeCompare(y.sourceRepository))) !==
        stableJson(expected.map(row => ({ sourceRepository: repositoryKey(row.sourceRepository), sourceSha: row.sourceSha })).sort((x,y) => x.sourceRepository.localeCompare(y.sourceRepository)))) {
      throw new Error('Mock 仓库清单与原 Git 交付回执冲突');
    }
  }
  if (!Array.isArray(expected) || !expected.length || expected.some(row => !text(row.sourceRepository) || !SHA.test(row.sourceSha || ''))) {
    throw new Error('Mock 清查集合缺少完整交付仓库/源码版本绑定');
  }
  const remaining = new Set(expected);
  const checks = safeties.map(safety => {
    const candidates = expected.filter(row => repositoryKey(row.sourceRepository) === repositoryKey(safety.sourceRepository));
    const matches = candidates.length <= 1 ? candidates : candidates.filter(row =>
      (!safety.sourceBranch || row.sourceBranch === safety.sourceBranch) &&
      (!safety.targetBranch || row.targetBranch === safety.targetBranch) &&
      (row.reviewedSha === safety.sourceSha || row.reviewedSha === safety.revisionSha));
    if (matches.length !== 1 || !remaining.delete(matches[0])) throw new Error('Mock 清查集合没有准确覆盖全部本轮交付仓库/分支');
    return [safety, matches[0]];
  });
  if (remaining.size) throw new Error('Mock 清查集合没有准确覆盖全部本轮交付仓库');
  return Promise.all(checks.map(([safety, row]) => checkMockSafety(safety, { ...context,
    sourceRepository: row.sourceRepository, sourceSha: row.sourceSha, targetBranch: row.targetBranch || context.targetBranch }, io)));

}

export function mockSafetyPreview(input, production = false) {
  const safeties = input.mockSafeties || (input.mockSafety ? [input.mockSafety] : []);
  const unknown = !safeties.length || safeties.some(row => !Array.isArray(row.mockModules) || !texts(row.evidenceRefs));
  const active = safeties.flatMap(row => row.mockModules || []).filter(row => row.status === 'active');
  return { mockSafetyState: unknown ? 'MISSING_INSPECTION' : production ? 'SOURCE_AND_ARTIFACT_GATE_REQUIRED'
      : active.length ? 'EXPLICIT_MOCK_TEST_CONFIRMATION_REQUIRED' : 'FRESH_INSPECTION_REQUIRED',
    mockModuleIds: active.map(row => row.id),
    mockSafetyRequirements: ['Refresh the complete delivery diff and affected runtime/activation/build bindings before every write',
      ...(active.length ? ['Bind human confirmation to exact Mock scope, purpose, target and operations'] : []),
      ...(production ? ['Verify source isolation and fail-closed artifact check before deployment'] : [])] };
}

export async function inspectTargetDelivery(input, io = {}) {
  const git = gitReader(io);
  if (!text(input.repositoryPath) || !text(input.sourceRepository) ||
      !SHA.test(input.baseSha || '') || !SHA.test(input.sourceSha || '') || !SHA.test(input.deliveredSha || '') ||
      !texts(input.inspectedPaths) || !input.inspectedPaths.every(relpath) ||
      !texts(input.mockBindingPaths) || !input.mockBindingPaths.every(relpath) ||
      !texts(input.runtimePaths) || !input.runtimePaths.every(relpath)) {
    throw new Error('目标交付增量清查需要准确仓库、baseSha、sourceSha、deliveredSha 与受检路径');
  }
  const sharedIo = { ...io, mockInspectionCache: io.mockInspectionCache || createMockInspectionCache() };
  const root = await realpath(resolve(input.repositoryPath));
  await verifyRepoIdentity(root, input.sourceRepository, git, sharedIo);
  await verifyCommitAncestry(root, input.sourceSha, input.deliveredSha, git, sharedIo, '交付目标未包含原已清查的 source SHA');
  const targetChanged = unique((await git(root, ['diff', '--name-only', '-z', input.baseSha, input.deliveredSha, '--'])).split('\0').filter(Boolean));
  const targetInspectedPaths = unique([...input.inspectedPaths, ...input.runtimePaths, ...input.mockBindingPaths, ...targetChanged]);
  const [sourceSnapshot, targetSnapshot] = await Promise.all([
    inspectMockSource({ ...input, revisionSha: input.sourceSha }, sharedIo),
    inspectMockSource({ ...input, inspectedPaths: targetInspectedPaths, revisionSha: input.deliveredSha }, sharedIo),
  ]);
  const mockModules = Array.isArray(input.mockModules) ? input.mockModules : [];
  const mockModuleRoots = mockModules.flatMap(module => module.paths || []);
  const bindingRoots = [...input.mockBindingPaths, ...mockModuleRoots];
  const documents = reviewedDocuments(input);
  const markedSet = new Set(targetSnapshot.markedPaths || []);
  const preserved = unique([...(sourceSnapshot.changedPaths || []),
    ...unique([...Object.keys(sourceSnapshot.fileFingerprints || {}), ...Object.keys(targetSnapshot.fileFingerprints || {})])
      .filter(path => covered(path, bindingRoots))]);
  const overlaps = preserved
    .filter(path => !documents.includes(path) && sourceSnapshot.fileFingerprints?.[path] !== targetSnapshot.fileFingerprints?.[path])
    .map(path => {
      const sourceSha256 = sourceSnapshot.fileFingerprints?.[path] ?? null;
      const deliveredSha256 = targetSnapshot.fileFingerprints?.[path] ?? null;
      const blockedByMockPolicy = covered(path, mockModuleRoots) || markedSet.has(path) ||
        !HASH.test(sourceSha256 || '') || !HASH.test(deliveredSha256 || '');
      return { path, sourceSha256, deliveredSha256, blockedByMockPolicy };
    });
  return {
    state: 'INSPECTED',
    sourceRepository: input.sourceRepository,
    baseSha: input.baseSha,
    sourceSha: input.sourceSha,
    deliveredSha: input.deliveredSha,
    sourceSnapshot,
    targetSnapshot,
    targetInspectedPaths,
    overlaps,
    targetMarkedPaths: targetSnapshot.markedPaths,
    writes: 0,
  };
}

// Kept as a public compatibility export; production checks now use project scripts.
export { verifyProjectMockArtifact as verifyProductionMockArtifact } from './project-mock-gate.mjs';

async function main() {
  const input = await readCliPlan();
  const result = input.action === 'inspect' ? await inspectMockSource(input)
    : input.action === 'inspect-target' ? await inspectTargetDelivery(input)
    : input.action === 'baseline' ? await inspectMockBaseline(input)
    : input.action === 'check' ? await checkMockSafetySet(input, input.context) : (() => { throw new Error('action 必须为 baseline、inspect、inspect-target 或 check'); })();
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main().catch(error => {
  process.stdout.write(JSON.stringify({ state: 'BLOCKED', error: error.message, writes: 0 }) + '\n'); process.exitCode = 1;
});
