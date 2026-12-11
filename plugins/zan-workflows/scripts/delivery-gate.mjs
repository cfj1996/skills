#!/usr/bin/env node
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCommitReadiness } from './check-commit-readiness.mjs';
import { inspectMockSource, inspectTargetDelivery, checkMockSafetySet } from './mock-safety.mjs';
import { bindFrozenJenkinsJob, loadFrozenJenkinsContract, resolveFrozenJenkinsParameters } from './frozen-jenkins-contracts.mjs';
import { renderWikiEntries, assertWikiEntryUpdate } from './wiki-entry.mjs';
import { validateReviewedBugRecord } from './submit-bug-record.mjs';
import { semanticBody, hasBugRepairTitle } from './bug-record-content.mjs';
import { readCliPlan, sha256 } from './workflow-runtime.mjs';

/**
 * Pure local deterministic delivery gate CLI (zero MCP subprocesses, zero remote writes).
 * Intended for hosts with resident MCP servers (e.g. Antigravity) to enforce the exact same
 * commit, Mock, frozen-Jenkins, Wiki-patch, and Bug-record gates as workflow-session.mjs
 * without cold-starting duplicate child MCP processes.
 */
export async function runDeliveryGate(input, io = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('delivery-gate 输入必须是 JSON 对象');
  }
  switch (input.action) {
    case 'commit-check':
      return checkCommitReadiness(input);
    case 'mock-inspect':
      return inspectMockSource(input, io);
    case 'mock-target-inspect':
      return inspectTargetDelivery(input, io);
    case 'mock-check':
      return { state: 'VERIFIED', receipts: await checkMockSafetySet(input, input.context, io), writes: 0 };
    case 'jenkins-contract': {
      const bound = input.jenkinsProjectKey && (!input.jobName || !input.jobUrl)
        ? await bindFrozenJenkinsJob(input, io) : input;
      const contract = await loadFrozenJenkinsContract(bound, io);
      const resolved = resolveFrozenJenkinsParameters(contract, bound, io);
      return {
        state: 'READY',
        jobName: bound.jobName,
        jobUrl: bound.jobUrl,
        instance: contract.instance,
        profileId: contract.profileId,
        targetEnvironment: contract.profile.targetEnvironment,
        releaseChannel: contract.profile.releaseChannel,
        refParameter: contract.profile.refParameter || bound.refParameter || null,
        contractHash: contract.contractHash,
        profileHash: contract.profileHash,
        parameterDefinitionsHash: contract.parameterDefinitionsHash,
        parametersValueHash: resolved.parametersValueHash,
        params: resolved.params,
        redactedParams: resolved.redactedParams,
        writes: 0,
      };
    }
    case 'wiki-patch': {
      const beforeBody = typeof input.beforeBody === 'string' ? input.beforeBody : '';
      if (!Array.isArray(input.entries) || !input.entries.length) {
        throw new Error('wiki-patch 需要非空的 entries 数组');
      }
      const body = renderWikiEntries(beforeBody, input.entries);
      if (input.mode === 'update' && beforeBody) {
        const selectors = input.entries.map(row => ({
          originUrl: row.entryRepoUrl,
          sourceBranch: row.sourceBranch,
          ...(row.entryHeading ? { entryHeading: row.entryHeading } : {}),
        }));
        assertWikiEntryUpdate(beforeBody, body, selectors);
      }
      return {
        state: 'READY',
        beforeBodySha256: beforeBody ? sha256(beforeBody) : null,
        afterBodySha256: sha256(body),
        unchanged: beforeBody === body,
        body,
        writes: 0,
      };
    }
    case 'bug-record': {
      validateReviewedBugRecord(input.repairRecord, input.registration, input.merges);
      if (input.readbackDescription !== undefined) {
        if (typeof input.readbackDescription !== 'string' || !hasBugRepairTitle(input.readbackDescription)) {
          throw new Error('读回评论不是完整的 Bug 溯源与修复记录');
        }
        if (semanticBody(input.readbackDescription) !== semanticBody(input.repairRecord.body)) {
          throw new Error('读回修复记录与已评审草稿语义不一致');
        }
        return {
          state: 'VERIFIED',
          bodySha256: sha256(input.readbackDescription),
          writes: 0,
        };
      }
      return {
        state: 'VALIDATED',
        draftSha256: sha256(input.repairRecord.body),
        writes: 0,
      };
    }
    default:
      throw new Error('action 必须为 commit-check、mock-inspect、mock-target-inspect、mock-check、jenkins-contract、wiki-patch 或 bug-record');
  }
}

async function main() {
  const input = await readCliPlan();
  if (input.execute) throw new Error('delivery-gate 仅执行本地只读门禁校验，不支持 --execute');
  const result = await runDeliveryGate(input);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(error => {
    process.stdout.write(JSON.stringify({ state: 'BLOCKED', error: error.message, writes: 0 }) + '\n');
    process.exitCode = 1;
  });
}
