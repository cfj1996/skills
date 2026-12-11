import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { runDeliveryGate } from '../scripts/delivery-gate.mjs';
import { repairRecordBody } from './helpers/bug-repair-record-fixture.mjs';

const originUrl = 'https://git.example.test/team/delivery-gate-demo.git';

test('delivery-gate mock-target-inspect identifies overlaps and Mock policy blocks in one read-only call', async t => {
  const root = mkdtempSync(join(tmpdir(), 'zan-delivery-gate-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-b', 'master');
  git('config', 'user.name', 'fixture');
  git('config', 'user.email', 'fixture@example.test');
  git('remote', 'add', 'origin', originUrl);
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'jest.config.js'), 'module.exports = { testMatch: [\n  "a.spec.js",\n  "b.spec.js",\n  "c.spec.js"\n] };\n');
  writeFileSync(join(root, 'src/main.js'), 'export const init = () => {};\n');
  writeFileSync(join(root, 'src/page.js'), 'export const page = 1;\n');
  git('add', '.'); git('commit', '-m', 'base');
  const baseSha = git('rev-parse', 'HEAD');

  git('switch', '-c', 'develop');
  writeFileSync(join(root, 'jest.config.js'), 'module.exports = { testMatch: [\n  "logger.spec.js",\n  "a.spec.js",\n  "b.spec.js",\n  "c.spec.js"\n] };\n');
  writeFileSync(join(root, 'src/main.js'), 'import "./logger";\nexport const init = () => {};\n');
  writeFileSync(join(root, 'src/logger.js'), 'export const log = () => {};\n');
  git('add', '.'); git('commit', '-m', 'develop parallel');

  git('switch', '-c', 'fixbug/cfj.1211.demo', baseSha);
  writeFileSync(join(root, 'src/page.js'), 'export const page = 2;\n');
  writeFileSync(join(root, 'jest.config.js'), 'module.exports = { testMatch: [\n  "a.spec.js",\n  "b.spec.js",\n  "c.spec.js",\n  "page.spec.js"\n] };\n');
  git('add', '.'); git('commit', '-m', 'fix page');
  const sourceSha = git('rev-parse', 'HEAD');

  git('switch', 'develop');
  git('merge', '--no-ff', sourceSha, '-m', 'merge fixbug');
  const deliveredSha = git('rev-parse', 'HEAD');
  git('switch', 'fixbug/cfj.1211.demo');

  const inspected = await runDeliveryGate({
    action: 'mock-target-inspect',
    repositoryPath: root,
    sourceRepository: originUrl,
    baseSha,
    sourceSha,
    deliveredSha,
    inspectedPaths: ['jest.config.js', 'src/main.js', 'src/page.js'],
    runtimePaths: ['src/page.js'],
    mockBindingPaths: ['src/main.js'],
    mockModules: [],
  });
  assert.equal(inspected.state, 'INSPECTED');
  assert.equal(inspected.writes, 0);
  assert.ok(inspected.targetInspectedPaths.includes('src/logger.js'));
  assert.deepEqual(inspected.overlaps.map(o => o.path), ['jest.config.js', 'src/main.js']);
  assert.ok(inspected.overlaps.every(o => o.blockedByMockPolicy === false));

  // Feed overlaps straight into mock-check -> VERIFIED
  const checked = await runDeliveryGate({
    action: 'mock-check',
    mockSafety: {
      schemaVersion: 1,
      repositoryPath: root,
      sourceRepository: originUrl,
      baseSha,
      sourceSha,
      revisionSha: sourceSha,
      inspectedPaths: inspected.sourceSnapshot.inspectedPaths,
      runtimePaths: ['src/page.js'],
      mockBindingPaths: ['src/main.js'],
      scopeFingerprint: inspected.sourceSnapshot.scopeFingerprint,
      contentFingerprint: inspected.sourceSnapshot.contentFingerprint,
      mockModules: [],
      evidenceRefs: ['E-source'],
      deliverySourceEvidence: {
        deliveredSha,
        inspectedPaths: inspected.targetInspectedPaths,
        scopeFingerprint: inspected.targetSnapshot.scopeFingerprint,
        contentFingerprint: inspected.targetSnapshot.contentFingerprint,
        evidenceRefs: ['E-target'],
        reviewedTargetOverlaps: inspected.overlaps.map(o => ({
          path: o.path,
          sourceSha256: o.sourceSha256,
          deliveredSha256: o.deliveredSha256,
          reason: 'develop 并行非 Mock 改动已复核',
          evidenceRefs: [`git diff ${sourceSha}..${deliveredSha} -- ${o.path}`],
        })),
      },
    },
    context: {
      operation: 'test-deploy',
      environmentKind: 'test',
      targetEnvironment: 'test',
      targetBranch: 'develop',
      sourceRepository: originUrl,
      sourceSha: deliveredSha,
      purpose: '提测验证',
      requireCommitted: true,
    },
  });
  assert.equal(checked.state, 'VERIFIED');
  assert.equal(checked.receipts[0].deliveredSha, deliveredSha);
});

test('delivery-gate wiki-patch and bug-record validate Markdown patches and TAPD readback HTML locally', async () => {
  const entry = {
    entryRepoUrl: originUrl,
    sourceBranch: 'fixbug/cfj.1211.demo',
    markdown: [
      '1. Job：[front-demo](http://ops.example.test/jenkins/job/front-demo-test/) **!!#ff0000 更新服务!!**',
      `- 项目名称：[demo](${originUrl})`,
      '- 负责人：陈方杰',
      '- 开发人员：',
      '  - 前端：陈方杰',
      '- 内容：修复边界倒计时问题',
      '- 代码分支名：fixbug/cfj.1211.demo',
      '- 影响范围：',
      '  1. 邀请页',
      '- 验证结果：单测通过',
      '- 测试人员：罗怀玉',
      '- 是否上线：未合并',
    ].join('\n'),
  };
  const created = await runDeliveryGate({ action: 'wiki-patch', beforeBody: '', entries: [entry] });
  assert.equal(created.state, 'READY');
  assert.equal(created.beforeBodySha256, null);
  assert.ok(created.body.startsWith('# 前端\n\n1. Job：'));

  const updated = await runDeliveryGate({
    action: 'wiki-patch',
    mode: 'update',
    beforeBody: created.body,
    entries: [{ ...entry, markdown: entry.markdown.replace('单测通过', '单测 9/9 通过') }],
  });
  assert.equal(updated.state, 'READY');
  assert.equal(updated.beforeBodySha256, created.afterBodySha256);
  assert.notEqual(updated.afterBodySha256, updated.beforeBodySha256);

  const sha = 'a'.repeat(40);
  const contentFp = 'b'.repeat(64);
  const recordInput = {
    action: 'bug-record',
    registration: { workspaceId: 12345, entryType: 'bug', entryId: '123450001' },
    merges: { originUrl, sourceSha: sha, mockSafety: { contentFingerprint: contentFp } },
    repairRecord: {
      workspaceId: 12345,
      entryId: '123450001',
      author: '陈方杰',
      requiredRepositories: [originUrl],
      reviewedSourceSha: sha,
      contentFingerprint: contentFp,
      previousRecord: null,
      body: repairRecordBody,
    },
  };
  const draftCheck = await runDeliveryGate(recordInput);
  assert.equal(draftCheck.state, 'VALIDATED');

  const tapdReadback = repairRecordBody.replace('<a href="', '<a target="_blank" href="').replace(/><p>/g, '>\n<p>');
  const readbackCheck = await runDeliveryGate({ ...recordInput, readbackDescription: tapdReadback });
  assert.equal(readbackCheck.state, 'VERIFIED');
  assert.match(readbackCheck.bodySha256, /^[a-f0-9]{64}$/);
});

test('delivery-gate jenkins-contract resolves frozen parameters locally with zero network calls', async t => {
  const root = mkdtempSync(join(tmpdir(), 'zan-gate-jenkins-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'data/workspace'), { recursive: true });
  writeFileSync(join(root, 'data/workspace/jenkins-build-contracts.json'), JSON.stringify({
    schemaVersion: 1,
    instance: { name: 'ops', url: 'http://ops.example.test/jenkins' },
    projectJobs: { demo_app: 'front-demo-test' },
    jobs: {
      'front-demo-test': {
        jobName: 'front-demo-test',
        jobUrl: 'http://ops.example.test/jenkins/job/front-demo-test/',
        status: 'ready',
        parameters: [
          { name: 'branch', type: 'choice', defaultValue: 'develop', choices: ['develop', 'develop2'] },
        ],
        profiles: {
          test: {
            environmentKind: 'test',
            targetEnvironment: 'test',
            releaseChannel: 'canary',
            fixedParams: {},
            refParameter: 'branch',
            allowedProjects: ['demo_app'],
          },
        },
      },
    },
  }));
  const res = await runDeliveryGate({
    action: 'jenkins-contract',
    jenkinsProjectKey: 'demo_app',
    targetProject: 'demo_app',
    targetEnvironment: 'test',
    releaseChannel: 'canary',
    releaseRef: 'develop',
    projectKnowledgeRoot: root,
  });
  assert.equal(res.state, 'READY');
  assert.equal(res.jobName, 'front-demo-test');
  assert.deepEqual(res.params, { branch: 'develop' });
  assert.equal(res.writes, 0);
});
