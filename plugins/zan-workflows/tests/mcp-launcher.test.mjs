import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { buildLaunch, configPath, readConfig, redact, servers } from '../scripts/start-mcp.mjs';

const config = { version: 1, servers: Object.fromEntries(Object.entries(servers).map(([name, spec]) =>
  [name, { env: Object.fromEntries(spec.required.map(key => [key, `fake-${key}`])) }])) };
config.servers['yapi-mcp'].env.YAPI_PROJECT_TOKEN = 'fake-yapi-token';
const script = fileURLToPath(new URL('../scripts/start-mcp.mjs', import.meta.url));

test('each service receives only its own configured credentials, never credential args', () => {
  for (const name of Object.keys(servers)) {
    const plan = buildLaunch(name, config, { PATH: '/bin', TAPD_ACCESS_TOKEN: 'stale', GITLAB_JOB_TOKEN: 'stale', NODE_OPTIONS: '' });
    for (const [other, entry] of Object.entries(config.servers)) {
      for (const [key, value] of Object.entries(entry.env)) {
        assert.equal(plan.env[key], name === other ? value : undefined);
        assert.ok(!plan.args.includes(value));
      }
    }
    assert.equal(plan.env.GITLAB_JOB_TOKEN, undefined);
    assert.equal(plan.env.PATH, '/bin');
  }
  assert.ok(buildLaunch('gitlab-mcp', config).args.includes('--tool-policy-approve=create_merge_request,merge_merge_request'));
});

test('Windows uses native executables; config path follows home or explicit override', () => {
  assert.equal(buildLaunch('gitlab-mcp', config, {}, 'win32').command, 'volta.exe');
  assert.equal(buildLaunch('tapd-mcp', config, {}, 'win32').command, 'uvx.exe');
  assert.equal(configPath({}, '/example/home'), join('/example/home', '.config/zan-workflows/credentials.json'));
  assert.equal(configPath({ ZAN_WORKFLOWS_CONFIG: '/custom/file' }), '/custom/file');
});

test('npm launch options route public dependencies and only YApi company packages before the command', () => {
  const inherited = { npm_config_registry: 'https://npm.jubaozan.cn/' };
  for (const platform of ['linux', 'darwin', 'win32']) {
    for (const name of ['gitlab-mcp', 'jenkins-mcp', 'yapi-mcp']) {
      const { args } = buildLaunch(name, config, inherited, platform);
      const commandIndex = args.findIndex(arg => arg === '@zereight/mcp-gitlab' ||
        arg === '@kud/mcp-jenkins@latest' || arg === '--package=@zan/yapi-cli@latest');
      const npmOptions = args.slice(args.indexOf('npx') + 1, commandIndex);
      assert.ok(commandIndex > args.indexOf('npx'));
      assert.deepEqual(npmOptions.filter(arg => arg.startsWith('--registry=')),
        ['--registry=https://registry.npmjs.org/']);
      assert.deepEqual(npmOptions.filter(arg => arg.startsWith('--@zan:registry=')),
        name === 'yapi-mcp' ? ['--@zan:registry=https://npm.jubaozan.cn/'] : []);
    }
  }
  assert.deepEqual(buildLaunch('tapd-mcp', config, inherited).args,
    ['--from', 'zan-tapd-mcp==0.0.4', 'mcp-server-tapd']);
});

test('missing services, invalid schema and incomplete YApi credentials fail closed', () => {
  assert.throws(() => buildLaunch('constructor', config));
  assert.throws(() => buildLaunch('gitlab-mcp', { version: 2 }));
  assert.throws(() => buildLaunch('tapd-mcp', { version: 1, servers: {} }));
  const incomplete = structuredClone(config);
  delete incomplete.servers['yapi-mcp'].env.YAPI_PROJECT_TOKEN;
  assert.throws(() => buildLaunch('yapi-mcp', incomplete), /YAPI_PROJECT_TOKEN/);
  incomplete.servers['yapi-mcp'].env.YAPI_USERNAME = 'user';
  incomplete.servers['yapi-mcp'].env.YAPI_PASSWORD = 'secret';
  assert.equal(buildLaunch('yapi-mcp', incomplete).env.YAPI_PASSWORD, 'secret');
});

test('malformed credential JSON never appears in an error', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zan-mcp-test-'));
  try {
    const path = join(dir, 'credentials.json');
    writeFileSync(path, '{"secret":"DO_NOT_LEAK" broken}');
    assert.throws(() => readConfig(path), error => !error.message.includes('DO_NOT_LEAK'));
    const child = spawnSync(process.execPath, [script, 'gitlab-mcp'], { env: { ...process.env, ZAN_WORKFLOWS_CONFIG: path }, encoding: 'utf8' });
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.ok(!child.stderr.includes('DO_NOT_LEAK'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('redaction treats punctuation literally and handles overlapping secrets', () => {
  assert.equal(redact('x a.*b-long a.*b', { TOKEN: 'a.*b', PASSWORD: 'a.*b-long' }), 'x [REDACTED] [REDACTED]');
});

test('launcher forwards stdin/stdout, redacts split stderr and propagates exit status', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'zan-mcp-process-'));
  try {
    const path = join(dir, 'credentials.json');
    writeFileSync(path, JSON.stringify(config), { mode: 0o600 });
    writeFileSync(join(dir, 'volta'), `#!${process.execPath}\nprocess.stdin.pipe(process.stdout);\nprocess.stderr.write('fake-GITLAB_');\nsetTimeout(() => { process.stderr.write('PERSONAL_ACCESS_TOKEN\\n'); process.exitCode = 7; }, 10);\n`, { mode: 0o700 });
    const result = spawnSync(process.execPath, [script, 'gitlab-mcp'], {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, ZAN_WORKFLOWS_CONFIG: path },
      input: '{"jsonrpc":"2.0","id":1}\n', encoding: 'utf8', timeout: 5000,
    });
    assert.equal(result.status, 7);
    assert.equal(result.stdout, '{"jsonrpc":"2.0","id":1}\n');
    assert.equal(result.stderr, '[REDACTED]\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('preinstalled local MCP binaries are preferred when present and skipped when disabled', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zan-mcp-bins-'));
  try {
    mkdirSync(join(dir, 'tapd-venv/bin'), { recursive: true });
    mkdirSync(join(dir, 'node/node_modules/.bin'), { recursive: true });
    const tapdBin = join(dir, 'tapd-venv/bin/mcp-server-tapd');
    const gitlabBin = join(dir, 'node/node_modules/.bin/mcp-gitlab');
    const jenkinsBin = join(dir, 'node/node_modules/.bin/mcp-jenkins');
    writeFileSync(tapdBin, '#!/bin/sh\n', { mode: 0o755 });
    writeFileSync(gitlabBin, '#!/bin/sh\n', { mode: 0o755 });
    writeFileSync(jenkinsBin, '#!/bin/sh\n', { mode: 0o755 });

    const env = { ZAN_WORKFLOWS_MCP_BIN_DIR: dir };
    const tapd = buildLaunch('tapd-mcp', config, env, 'darwin');
    assert.equal(tapd.command, tapdBin);
    assert.deepEqual(tapd.args, []);

    const gitlab = buildLaunch('gitlab-mcp', config, env, 'darwin');
    assert.equal(gitlab.command, 'volta');
    assert.equal(gitlab.args[3], gitlabBin);
    assert.ok(!gitlab.args.includes('npx'));
    assert.ok(gitlab.args.includes('--tool-policy-approve=create_merge_request,merge_merge_request'));

    const jenkins = buildLaunch('jenkins-mcp', config, env, 'darwin');
    assert.equal(jenkins.command, 'volta');
    assert.deepEqual(jenkins.args, ['run', '--node', '22.20.0', jenkinsBin]);

    const disabled = buildLaunch('tapd-mcp', config, { ...env, ZAN_WORKFLOWS_DISABLE_LOCAL_BINS: '1' }, 'darwin');
    assert.equal(disabled.command, 'uvx');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
