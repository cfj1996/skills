import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateAntigravityPreToolUse } from '../hooks/scripts/git-branch-safety-antigravity.mjs';

const adapterPath = fileURLToPath(new URL('../hooks/scripts/git-branch-safety-antigravity.mjs', import.meta.url));
const pluginRoot = path.resolve(path.dirname(adapterPath), '../..');

test('non-git run_command is allowed immediately', () => {
  const res = evaluateAntigravityPreToolUse({
    toolCall: { name: 'run_command', args: { CommandLine: 'npm test' } },
    cwd: '/tmp/workspace/app',
    workspacePaths: ['/tmp/workspace'],
  });
  assert.deepEqual(res, { decision: 'allow' });
});

test('creating a working branch from develop is denied', () => {
  const res = evaluateAntigravityPreToolUse(
    {
      toolCall: { name: 'run_command', args: { CommandLine: 'git switch --no-track -c feature/cfj.1210.测试 origin/develop' } },
      cwd: '/tmp/workspace/app',
      workspacePaths: ['/tmp/workspace'],
    },
    { mainBranch: 'master' },
  );
  assert.equal(res.decision, 'deny');
  assert.match(res.reason, /test-submission branch develop/);
});

test('force branch deletion is denied via CLI stdin/stdout contract', () => {
  const proc = spawnSync(process.execPath, [adapterPath], {
    cwd: pluginRoot,
    input: JSON.stringify({
      toolCall: { name: 'run_command', args: { CommandLine: 'git branch -D feature/cfj.1210.测试' } },
      cwd: pluginRoot,
      workspacePaths: [path.resolve(pluginRoot, '../../..')],
    }),
    encoding: 'utf8',
  });
  assert.equal(proc.status, 0, proc.stderr);
  const parsed = JSON.parse(proc.stdout.trim());
  assert.equal(parsed.decision, 'deny');
  assert.match(parsed.reason, /force branch deletion/i);
});

test('read-only git status is allowed via CLI stdin/stdout contract', () => {
  const proc = spawnSync(process.execPath, [adapterPath], {
    cwd: pluginRoot,
    input: JSON.stringify({
      toolCall: { name: 'run_command', args: { CommandLine: 'git status -sb' } },
      cwd: pluginRoot,
      workspacePaths: [path.resolve(pluginRoot, '../../..')],
    }),
    encoding: 'utf8',
  });
  assert.equal(proc.status, 0, proc.stderr);
  assert.deepEqual(JSON.parse(proc.stdout.trim()), { decision: 'allow' });
});
