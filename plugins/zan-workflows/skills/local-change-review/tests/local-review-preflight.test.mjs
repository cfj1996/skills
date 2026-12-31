import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  discoverRelatedTests,
  parseStandardAdoptionYaml,
  parseTaskRoutingYaml,
  routeChangedFiles,
  runLocalReviewPreflight,
  scanMockMarkers,
} from '../scripts/local-review-preflight.mjs';

function git(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Tester',
      GIT_AUTHOR_EMAIL: 'tester@example.com',
      GIT_COMMITTER_NAME: 'Tester',
      GIT_COMMITTER_EMAIL: 'tester@example.com',
    },
  }).trim();
}

function createKnowledgeFixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'zan-pk-fixture-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const stdRoot = path.join(root, 'standards', 'zan-system');
  mkdirSync(path.join(stdRoot, 'manifests'), { recursive: true });
  mkdirSync(path.join(stdRoot, 'rules'), { recursive: true });
  mkdirSync(path.join(stdRoot, 'governance'), { recursive: true });
  mkdirSync(path.join(stdRoot, 'recipes'), { recursive: true });

  writeFileSync(
    path.join(stdRoot, 'manifests', 'task-routing.yaml'),
    `schemaVersion: 1
routes:
  - id: business-enum-presentation
    signals: [枚举, 状态文案]
    changedFileMatch:
      pathIncludes: [const, enum, experience]
      diffSignals: [grantEvent, FALLBACK]
    read:
      - rules/business-enum-presentation.md
      - governance/state-data-review.md
  - id: mutation-feedback
    signals: [提交, 错误提示]
    changedFileMatch:
      pathIncludes: [service, view, form]
      diffSignals: [useMutation, hideErrorToast, isSubmitPending]
    read:
      - recipes/query-mutation-feedback.md
      - rules/state-data-ownership.md
`,
  );
  writeFileSync(path.join(stdRoot, 'rules', 'business-enum-presentation.md'), '# Enum\n');
  writeFileSync(path.join(stdRoot, 'governance', 'state-data-review.md'), '# State Review\n');
  writeFileSync(path.join(stdRoot, 'recipes', 'query-mutation-feedback.md'), '# Mutation Feedback\n');
  writeFileSync(path.join(stdRoot, 'rules', 'state-data-ownership.md'), '# State Ownership\n');
  return root;
}

function initGitRepo(t) {
  const repo = mkdtempSync(path.join(tmpdir(), 'zan-local-review-repo-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  git(repo, ['init', '-b', 'master']);
  return repo;
}

test('parseTaskRoutingYaml parses inline arrays and changedFileMatch blocks', () => {
  const routes = parseTaskRoutingYaml(`
schemaVersion: 1
routes:
  - id: ui-best-practices
    signals: [Zan UI, "UI 组件"]
    changedFileMatch:
      pathIncludes: [ui, form]
      diffSignals: [use-scope, validateBusy]
    read:
      - rules/state-data-ownership.md
      - governance/state-data-review.md
`);
  assert.equal(routes.length, 1);
  assert.equal(routes[0].id, 'ui-best-practices');
  assert.deepEqual(routes[0].changedFileMatch.pathIncludes, ['ui', 'form']);
  assert.deepEqual(routes[0].changedFileMatch.diffSignals, ['use-scope', 'validateBusy']);
  assert.deepEqual(routes[0].read, [
    'rules/state-data-ownership.md',
    'governance/state-data-review.md',
  ]);
});

test('parseStandardAdoptionYaml extracts standard metadata, configuration and exceptions', () => {
  const parsed = parseStandardAdoptionYaml(`
apiVersion: standards.zan.dev/v1alpha1
kind: StandardAdoption
spec:
  agentDocument: admin/factory/AGENTS.md
  standard:
    id: zan-system
    versionRange: 1.0.0-alpha.7
  profiles:
    - vue3-admin
  bindings:
    ui: ui-vue3
    dataAccess: query-adapter-vue
  configuration:
    projectDir: admin/factory
    typeCheckCommand: pnpm typecheck
  exceptions:
    - targetId: ZAN-QUERY-CONTRACT-001
      reason: 遗留接口逐步迁移
      exitCriteria: 具体接口后续修改时完成契约纳管
`);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.standardId, 'zan-system');
  assert.equal(parsed.versionRange, '1.0.0-alpha.7');
  assert.equal(parsed.bindings.ui, 'ui-vue3');
  assert.equal(parsed.configuration.typeCheckCommand, 'pnpm typecheck');
  assert.equal(parsed.exceptions.length, 1);
  assert.equal(parsed.exceptions[0].targetId, 'ZAN-QUERY-CONTRACT-001');
  assert.match(parsed.exceptions[0].exitCriteria, /契约纳管/);
});

test('runLocalReviewPreflight isolates monorepo adopted vs non-adopted subprojects and routes diff signals', (t) => {
  const pkRoot = createKnowledgeFixture(t);
  const repo = initGitRepo(t);

  mkdirSync(path.join(repo, 'admin/factory/src/views/memberExperience'), { recursive: true });
  mkdirSync(path.join(repo, 'admin/legacy/src'), { recursive: true });

  writeFileSync(
    path.join(repo, 'AGENTS.md'),
    '# Root\n- `admin/factory` 采用 `admin/factory/standard-adoption.yaml`。\n',
  );
  writeFileSync(
    path.join(repo, 'admin/factory/AGENTS.md'),
    '# Factory\n- StandardAdoption: `admin/factory/standard-adoption.yaml`\n',
  );
  writeFileSync(
    path.join(repo, 'admin/factory/standard-adoption.yaml'),
    `apiVersion: standards.zan.dev/v1alpha1
kind: StandardAdoption
spec:
  agentDocument: admin/factory/AGENTS.md
  standard:
    id: zan-system
    versionRange: 1.0.0-alpha.7
  profiles:
    - vue3-admin
  bindings:
    ui: ui-vue3
  configuration:
    projectDir: admin/factory
    typeCheckCommand: pnpm typecheck
  exceptions:
    - targetId: ZAN-QUERY-CONTRACT-001
      reason: legacy
      exitCriteria: 修改时退出豁免
`,
  );
  writeFileSync(
    path.join(repo, 'admin/factory/package.json'),
    JSON.stringify({ name: 'factory', scripts: { 'contract:check': 'query-contract check' } }),
  );
  writeFileSync(path.join(repo, 'admin/legacy/package.json'), JSON.stringify({ name: 'legacy' }));
  writeFileSync(path.join(repo, 'admin/factory/src/views/memberExperience/edit.vue'), '<template>old</template>\n');
  writeFileSync(path.join(repo, 'admin/legacy/src/index.ts'), 'export const legacy = 1;\n');

  git(repo, ['add', '.']);
  git(repo, ['commit', '-m', 'init']);
  git(repo, ['checkout', '-b', 'feature/cfj.1229.体验卡开发']);

  // Committed change in adopted factory + uncommitted change in non-adopted legacy + untracked bespoke vitest config + Mock marker
  writeFileSync(
    path.join(repo, 'admin/factory/src/views/memberExperience/edit.vue'),
    '<script setup>\nconst grantEvent = 2\nconst saving = useMutation({ hideErrorToast: true })\n</script>\n',
  );
  git(repo, ['add', 'admin/factory/src/views/memberExperience/edit.vue']);
  git(repo, ['commit', '-m', 'feat: update edit.vue']);

  writeFileSync(
    path.join(repo, 'admin/legacy/src/index.ts'),
    '// @mock-module MOCK-DEMO-001 MOCK_ONLY\nexport const legacy = 2;\n',
  );
  writeFileSync(
    path.join(repo, 'admin/factory/vitest.member-experience.config.mjs'),
    'export default {}\n',
  );

  const report = runLocalReviewPreflight({
    repoPath: repo,
    baseRef: 'master',
    projectKnowledgeRoot: pkRoot,
    targetKind: 'test',
  });

  assert.equal(report.currentBranch, 'feature/cfj.1229.体验卡开发');
  assert.equal(report.changes.totalCount, 3);
  assert.equal(report.changes.committedCount, 1);
  assert.equal(report.changes.unstagedCount, 1);
  assert.equal(report.changes.untrackedCount, 1);

  const factoryScope = report.scopes.find((s) => s.scopeDir === 'admin/factory');
  const legacyScope = report.scopes.find((s) => s.scopeDir === 'admin/legacy');
  assert.ok(factoryScope, 'factory scope should be discovered');
  assert.ok(legacyScope, 'legacy scope should be discovered');

  assert.equal(factoryScope.classification.zanStatus, 'adopted');
  assert.equal(legacyScope.classification.zanStatus, 'not-adopted');
  assert.equal(legacyScope.matchedRoutes.length, 0);

  const routeIds = factoryScope.matchedRoutes.map((r) => r.routeId);
  assert.ok(routeIds.includes('business-enum-presentation'), `expected enum route, got ${routeIds}`);
  assert.ok(routeIds.includes('mutation-feedback'), `expected mutation route, got ${routeIds}`);
  assert.ok(factoryScope.mandatoryReadFiles.some((p) => p.endsWith('rules/business-enum-presentation.md')));
  assert.ok(factoryScope.declaredCommands.some((c) => c.name === 'contract:check'));
  assert.equal(factoryScope.standard.exceptions[0].targetId, 'ZAN-QUERY-CONTRACT-001');

  assert.deepEqual(report.mockScan.markers, ['MOCK-DEMO-001', 'MOCK_ONLY']);
  assert.equal(report.mockScan.policyLevel, 'dev-or-test-warning');
  assert.ok(report.branchWarnings.some((w) => w.includes('vitest.member-experience.config.mjs')));
});

test('runLocalReviewPreflight flags production-blocker for Mock markers on main target and warns on develop pollution', (t) => {
  const pkRoot = createKnowledgeFixture(t);
  const repo = initGitRepo(t);
  writeFileSync(path.join(repo, 'app.ts'), 'export const a = 1;\n');
  git(repo, ['add', '.']);
  git(repo, ['commit', '-m', 'init']);

  git(repo, ['checkout', '-b', 'develop']);
  writeFileSync(path.join(repo, 'dev-only.ts'), 'export const d = 1;\n');
  git(repo, ['add', '.']);
  git(repo, ['commit', '-m', 'dev commit']);

  git(repo, ['checkout', 'master']);
  git(repo, ['checkout', '-b', 'feature/cfj.1229.测试污染']);
  git(repo, ['merge', '--no-ff', 'develop', '-m', "Merge branch 'develop' into feature/cfj.1229.测试污染"]);
  writeFileSync(path.join(repo, 'mock.ts'), '// @api-mock true\nexport const m = 1;\n');

  const report = runLocalReviewPreflight({
    repoPath: repo,
    baseRef: 'master',
    projectKnowledgeRoot: pkRoot,
    targetKind: 'main',
  });

  assert.equal(report.testBranchPollution.polluted, true);
  assert.ok(report.branchWarnings.some((w) => w.includes('提测分支历史污染')));
  assert.equal(report.mockScan.policyLevel, 'production-blocker');
  assert.ok(report.mockScan.markers.includes('@api-mock true'));
});

test('scanMockMarkers ignores removed lines and only flags added lines or untracked files', () => {
  const markers = scanMockMarkers({
    diffText: '-// MOCK-OLD-001\n+// normal code\n',
    untrackedSamples: [{ path: 'a.ts', content: '// MOCK-NEW-002' }],
  });
  assert.deepEqual(markers, ['MOCK-NEW-002']);
});

test('routeChangedFiles isolates per-file diffSignals so unrelated files do not cross-trigger routes', (t) => {
  const pkRoot = createKnowledgeFixture(t);
  const stdRoot = path.join(pkRoot, 'standards', 'zan-system');
  const routes = parseTaskRoutingYaml(`
schemaVersion: 1
routes:
  - id: mutation-feedback
    signals: [提交]
    changedFileMatch:
      pathIncludes: [views]
      diffSignals: [useMutation]
    read:
      - recipes/query-mutation-feedback.md
`);
  const crossFile = routeChangedFiles({
    routes,
    changedFiles: ['src/views/edit.vue', 'src/other/helper.ts'],
    perFileDiffs: new Map([
      ['src/views/edit.vue', '+const label = "title"'],
      ['src/other/helper.ts', '+const m = useMutation()'],
    ]),
    zanStandardRoot: stdRoot,
  });
  assert.equal(crossFile.matchedRoutes.length, 0);

  const sameFile = routeChangedFiles({
    routes,
    changedFiles: ['src/views/edit.vue'],
    perFileDiffs: new Map([
      ['src/views/edit.vue', '+const m = useMutation()'],
    ]),
    zanStandardRoot: stdRoot,
  });
  assert.equal(sameFile.matchedRoutes.length, 1);
  assert.equal(sameFile.matchedRoutes[0].routeId, 'mutation-feedback');
});

test('runLocalReviewPreflight supports --scope working and staged to exclude prior branch commits', (t) => {
  const pkRoot = createKnowledgeFixture(t);
  const repo = initGitRepo(t);
  writeFileSync(path.join(repo, 'a.ts'), 'export const a = 1;\n');
  writeFileSync(path.join(repo, 'b.ts'), 'export const b = 1;\n');
  git(repo, ['add', '.']);
  git(repo, ['commit', '-m', 'init']);

  git(repo, ['checkout', '-b', 'feature/cfj.1231.范围测试']);
  writeFileSync(path.join(repo, 'a.ts'), 'export const a = 2;\n');
  git(repo, ['add', 'a.ts']);
  git(repo, ['commit', '-m', 'prior commit']);

  writeFileSync(path.join(repo, 'b.ts'), 'export const b = 2;\n');
  git(repo, ['add', 'b.ts']);
  writeFileSync(path.join(repo, 'c.ts'), 'export const c = 1;\n');

  const workingReport = runLocalReviewPreflight({
    repoPath: repo,
    baseRef: 'master',
    projectKnowledgeRoot: pkRoot,
    scope: 'working',
  });
  assert.equal(workingReport.scope, 'working');
  assert.equal(workingReport.changes.committedCount, 0);
  assert.deepEqual(workingReport.changes.businessFiles, ['b.ts', 'c.ts']);

  const stagedReport = runLocalReviewPreflight({
    repoPath: repo,
    baseRef: 'master',
    projectKnowledgeRoot: pkRoot,
    scope: 'staged',
  });
  assert.equal(stagedReport.scope, 'staged');
  assert.deepEqual(stagedReport.changes.businessFiles, ['b.ts']);
});

test('discoverRelatedTests finds cross-directory tests referencing modified shared modules without false positives on index.js', (t) => {
  const repo = initGitRepo(t);
  mkdirSync(path.join(repo, 'src/request'), { recursive: true });
  mkdirSync(path.join(repo, 'src/views/doorPickup/__tests__'), { recursive: true });
  mkdirSync(path.join(repo, 'src/views/unrelated/__tests__'), { recursive: true });

  writeFileSync(path.join(repo, 'src/request/index.js'), 'export default {}\n');
  writeFileSync(path.join(repo, 'src/request/microServer.js'), 'export const api = {}\n');
  writeFileSync(
    path.join(repo, 'src/views/doorPickup/__tests__/merchantFreight.spec.js'),
    "test.each([['microServer.js'], ['index.js']])('vm', (file) => fs.readFileSync(path.resolve(__dirname, '../../../request', file)))\n",
  );
  writeFileSync(
    path.join(repo, 'src/views/unrelated/__tests__/other.spec.js'),
    "import other from '@/views/other/index.js'\nexport const x = other\n",
  );
  git(repo, ['add', '.']);
  git(repo, ['commit', '-m', 'init']);

  const related = discoverRelatedTests(repo, ['src/request/index.js', 'src/request/microServer.js']);
  assert.equal(related.length, 1);
  assert.equal(related[0].testFile, 'src/views/doorPickup/__tests__/merchantFreight.spec.js');
  assert.deepEqual(related[0].matchedSourceFiles.sort(), ['src/request/index.js', 'src/request/microServer.js']);
});
