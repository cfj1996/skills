#!/usr/bin/env node
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { preinstalledBinDir } from './start-mcp.mjs';

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: false, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} exited with code ${result.status}`);
}

export function prepareMcpBins({ binDir = preinstalledBinDir(process.env), platform = process.platform } = {}) {
  if (!binDir) throw new Error('无法解析本地 MCP 预装目录；请设置 HOME 或 ZAN_WORKFLOWS_MCP_BIN_DIR');
  const isWin = platform === 'win32';
  const tapdVenv = join(binDir, 'tapd-venv');
  const tapdPython = join(tapdVenv, isWin ? 'Scripts' : 'bin', isWin ? 'python.exe' : 'python');
  const tapdBin = join(tapdVenv, isWin ? 'Scripts' : 'bin', isWin ? 'mcp-server-tapd.exe' : 'mcp-server-tapd');
  const nodeDir = join(binDir, 'node');

  mkdirSync(binDir, { recursive: true });
  if (!existsSync(tapdBin)) {
    run('uv', ['venv', '--python', '>=3.13', '--clear', tapdVenv]);
  }
  run('uv', ['pip', 'install', '--python', tapdPython, 'zan-tapd-mcp==0.0.4']);
  if (!existsSync(tapdBin)) throw new Error(`未找到预装后的 tapd-mcp 可执行文件：${tapdBin}`);

  mkdirSync(nodeDir, { recursive: true });
  const pkgJson = join(nodeDir, 'package.json');
  if (!existsSync(pkgJson)) {
    writeFileSync(pkgJson, JSON.stringify({ name: 'zan-workflows-mcp-bins', private: true }, null, 2) + '\n');
  }
  run('volta' + (isWin ? '.exe' : ''), [
    'run', '--node', '22.20.0', 'npm', 'install', '--no-fund', '--no-audit',
    '--registry=https://registry.npmjs.org/',
    '@zereight/mcp-gitlab', '@kud/mcp-jenkins',
  ], { cwd: nodeDir });

  const gitlabBin = join(nodeDir, 'node_modules', '.bin', isWin ? 'mcp-gitlab.cmd' : 'mcp-gitlab');
  const jenkinsBin = join(nodeDir, 'node_modules', '.bin', isWin ? 'mcp-jenkins.cmd' : 'mcp-jenkins');
  if (!existsSync(gitlabBin) || !existsSync(jenkinsBin)) {
    throw new Error('Node MCP 二进制预装不完整');
  }
  return { binDir, tapdBin, gitlabBin, jenkinsBin };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const installed = prepareMcpBins();
    process.stdout.write(JSON.stringify({ state: 'READY', ...installed }, null, 2) + '\n');
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
