#!/usr/bin/env node

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateHookInput } from './git-branch-safety.mjs';

export function evaluateAntigravityPreToolUse(input, options = {}) {
  const toolName = input?.toolCall?.name;
  const command = input?.toolCall?.args?.CommandLine;
  if (toolName !== 'run_command' || typeof command !== 'string' || !/\bgit\b/.test(command)) {
    return { decision: 'allow' };
  }

  const cwd = path.resolve(input.cwd || process.cwd());
  const workspaceRoot = options.workspaceRoot
    || process.env.ZAN_WORKFLOWS_WORKSPACE_ROOT
    || (Array.isArray(input.workspacePaths) && input.workspacePaths.find(Boolean))
    || cwd;

  const result = evaluateHookInput(
    { tool_name: 'Bash', tool_input: { command }, cwd },
    { ...options, workspaceRoot },
  );

  const output = result?.hookSpecificOutput;
  if (output?.permissionDecision === 'deny') {
    return {
      decision: 'deny',
      reason: output.permissionDecisionReason || 'Blocked by git-branch-safety hook.',
    };
  }
  return { decision: 'allow' };
}

async function run() {
  let inputText = '';
  for await (const chunk of process.stdin) inputText += chunk;

  let input;
  try {
    input = JSON.parse(inputText || '{}');
  }
  catch {
    process.stdout.write(`${JSON.stringify({ decision: 'allow' })}\n`);
    return;
  }

  const result = evaluateAntigravityPreToolUse(input);
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) await run();
