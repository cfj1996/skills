#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyAdoption } from '../../merge-request-review/scripts/review-policy.mjs';
import { COMMON_MAIN_BRANCHES, COMMON_TEST_BRANCHES } from '../../../scripts/branch-roles.mjs';

const NOISE_PATH_RE =
  /(?:^|\/)(?:pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?|\.DS_Store|dist\/|coverage\/|\.pnpm-store\/)/i;
const SOURCE_EXT_RE = /\.(?:vue|ts|tsx|js|jsx|mjs|cjs|mts|cts|scss|less|css|json|ya?ml|html)$/i;
const GENERIC_PATH_TOKENS = new Set([
  'page', 'pages', 'view', 'views', 'component', 'components',
  'module', 'feature', 'hook', 'hooks', 'app', 'ui', 'utils',
]);
const MOCK_MARKER_RE = /\b(MOCK-[A-Za-z0-9_-]+|MOCK_ONLY)\b|@api-mock\s+true\b/g;

function runGit(cwd, args, { allowFail = false, maxBuffer = 8 * 1024 * 1024 } = {}) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      timeout: 15_000,
      maxBuffer,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    if (allowFail) return null;
    const stderr = error?.stderr ? String(error.stderr).trim() : '';
    throw new Error(`git ${args.join(' ')} failed: ${stderr || error.message}`);
  }
}

function unquoteYamlScalar(raw) {
  const value = String(raw ?? '').trim();
  if (value.length >= 2 && ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"')))) {
    return value.slice(1, -1);
  }
  return value;
}

function parseInlineYamlArray(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null;
  const inner = trimmed.slice(1, -1).trim();
  if (!inner) return [];
  const items = [];
  let current = '';
  let quote = null;
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < inner.length) {
        current += inner[i + 1];
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      else current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === ',') {
      const cleaned = unquoteYamlScalar(current);
      if (cleaned) items.push(cleaned);
      current = '';
      continue;
    }
    current += ch;
  }
  const tail = unquoteYamlScalar(current);
  if (tail) items.push(tail);
  return items;
}

function stripYamlComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < line.length) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line.trimEnd();
}

/**
 * Lightweight zero-dependency parser tailored for `manifests/task-routing.yaml`.
 */
export function parseTaskRoutingYaml(yamlText) {
  const routes = [];
  const lines = String(yamlText ?? '').split(/\r?\n/);
  let inRoutes = false;
  let current = null;
  let activeSection = null; // 'signals' | 'read' | 'pathIncludes' | 'diffSignals' | 'changedFileMatch'

  for (const rawLine of lines) {
    const line = stripYamlComment(rawLine);
    if (!line.trim()) continue;
    const indent = line.length - line.trimStart().length;
    const trimmed = line.trim();

    if (indent === 0) {
      inRoutes = trimmed === 'routes:';
      current = null;
      activeSection = null;
      continue;
    }
    if (!inRoutes) continue;

    if (indent === 2 && trimmed.startsWith('- id:')) {
      current = {
        id: unquoteYamlScalar(trimmed.slice('- id:'.length)),
        signals: [],
        changedFileMatch: { pathIncludes: [], diffSignals: [] },
        read: [],
      };
      routes.push(current);
      activeSection = null;
      continue;
    }
    if (!current) continue;

    if (indent === 4) {
      if (trimmed.startsWith('signals:')) {
        const rest = trimmed.slice('signals:'.length).trim();
        const inline = parseInlineYamlArray(rest);
        if (inline) current.signals.push(...inline);
        activeSection = inline ? null : 'signals';
      } else if (trimmed === 'changedFileMatch:') {
        activeSection = 'changedFileMatch';
      } else if (trimmed.startsWith('read:')) {
        const rest = trimmed.slice('read:'.length).trim();
        const inline = parseInlineYamlArray(rest);
        if (inline) current.read.push(...inline);
        activeSection = inline ? null : 'read';
      } else {
        activeSection = null;
      }
      continue;
    }

    if (indent === 6) {
      if (trimmed.startsWith('- ') && (activeSection === 'signals' || activeSection === 'read')) {
        const val = unquoteYamlScalar(trimmed.slice(2));
        if (val) current[activeSection].push(val);
      } else if (trimmed.startsWith('pathIncludes:')) {
        const rest = trimmed.slice('pathIncludes:'.length).trim();
        const inline = parseInlineYamlArray(rest);
        if (inline) current.changedFileMatch.pathIncludes.push(...inline);
        activeSection = inline ? null : 'pathIncludes';
      } else if (trimmed.startsWith('diffSignals:')) {
        const rest = trimmed.slice('diffSignals:'.length).trim();
        const inline = parseInlineYamlArray(rest);
        if (inline) current.changedFileMatch.diffSignals.push(...inline);
        activeSection = inline ? null : 'diffSignals';
      }
      continue;
    }

    if (indent >= 8 && trimmed.startsWith('- ')) {
      const val = unquoteYamlScalar(trimmed.slice(2));
      if (!val) continue;
      if (activeSection === 'pathIncludes') current.changedFileMatch.pathIncludes.push(val);
      else if (activeSection === 'diffSignals') current.changedFileMatch.diffSignals.push(val);
    }
  }

  return routes;
}

/**
 * Lightweight zero-dependency parser for `standard-adoption.yaml`.
 */
export function parseStandardAdoptionYaml(yamlText) {
  const result = {
    valid: false,
    kind: null,
    standardId: null,
    versionRange: null,
    agentDocument: null,
    profiles: [],
    bindings: {},
    configuration: {},
    exceptions: [],
  };
  const lines = String(yamlText ?? '').split(/\r?\n/);
  let section = null;
  let subSection = null;
  let currentException = null;

  for (const rawLine of lines) {
    const line = stripYamlComment(rawLine);
    if (!line.trim()) continue;
    const indent = line.length - line.trimStart().length;
    const trimmed = line.trim();

    if (indent === 0) {
      if (trimmed.startsWith('kind:')) {
        result.kind = unquoteYamlScalar(trimmed.slice('kind:'.length));
      }
      section = trimmed.endsWith(':') ? trimmed.slice(0, -1) : null;
      subSection = null;
      currentException = null;
      continue;
    }

    if (section !== 'spec') continue;

    if (indent === 2) {
      currentException = null;
      if (trimmed.startsWith('agentDocument:')) {
        result.agentDocument = unquoteYamlScalar(trimmed.slice('agentDocument:'.length));
        subSection = null;
      } else if (trimmed.endsWith(':')) {
        subSection = trimmed.slice(0, -1);
      } else {
        subSection = null;
      }
      continue;
    }

    if (indent === 4) {
      if (subSection === 'standard') {
        if (trimmed.startsWith('id:')) result.standardId = unquoteYamlScalar(trimmed.slice('id:'.length));
        else if (trimmed.startsWith('versionRange:')) result.versionRange = unquoteYamlScalar(trimmed.slice('versionRange:'.length));
      } else if (subSection === 'profiles' && trimmed.startsWith('- ')) {
        result.profiles.push(unquoteYamlScalar(trimmed.slice(2)));
      } else if (subSection === 'bindings' && trimmed.includes(':')) {
        const idx = trimmed.indexOf(':');
        const key = trimmed.slice(0, idx).trim();
        const val = unquoteYamlScalar(trimmed.slice(idx + 1));
        if (key && val) result.bindings[key] = val;
      } else if (subSection === 'configuration' && trimmed.includes(':')) {
        const idx = trimmed.indexOf(':');
        const key = trimmed.slice(0, idx).trim();
        const val = unquoteYamlScalar(trimmed.slice(idx + 1));
        if (key && val) result.configuration[key] = val;
      } else if (subSection === 'exceptions' && trimmed.startsWith('- ')) {
        currentException = {};
        result.exceptions.push(currentException);
        const rest = trimmed.slice(2).trim();
        const idx = rest.indexOf(':');
        if (idx > 0) {
          const key = rest.slice(0, idx).trim();
          const val = unquoteYamlScalar(rest.slice(idx + 1));
          if (key) currentException[key] = val;
        }
      }
      continue;
    }

    if (indent >= 6 && subSection === 'exceptions' && currentException && trimmed.includes(':')) {
      const idx = trimmed.indexOf(':');
      const key = trimmed.slice(0, idx).trim();
      const val = unquoteYamlScalar(trimmed.slice(idx + 1));
      if (key) currentException[key] = val;
    }
  }

  result.valid = result.kind === 'StandardAdoption' && Boolean(result.standardId);
  return result;
}

export function resolveProjectKnowledgeRoot({ repoRoot, explicitRoot, env = process.env } = {}) {
  const candidates = [];
  if (explicitRoot) candidates.push(path.resolve(explicitRoot));
  if (env.PROJECT_KNOWLEDGE_ROOT) candidates.push(path.resolve(env.PROJECT_KNOWLEDGE_ROOT));

  const parentDir = path.dirname(repoRoot);
  for (const entryName of ['GEMINI.md', 'AGENTS.md', 'CLAUDE.md']) {
    const entryPath = path.join(parentDir, entryName);
    if (!existsSync(entryPath)) continue;
    try {
      const content = readFileSync(entryPath, 'utf8');
      const match = content.match(/^PROJECT_KNOWLEDGE_ROOT=(.+)$/m);
      if (match?.[1]) {
        const raw = match[1].trim();
        const resolved = raw.replace('${WORKSPACE_ROOT}', parentDir);
        if (!resolved.includes('${')) candidates.push(path.resolve(resolved));
      }
    } catch {
      // ignore unreadable entry
    }
  }

  if (env.WORKSPACE_ROOT) {
    candidates.push(path.join(path.resolve(env.WORKSPACE_ROOT), 'project-knowledge'));
  }
  candidates.push(path.join(parentDir, 'project-knowledge'));

  for (const candidate of [...new Set(candidates)]) {
    if (existsSync(path.join(candidate, 'standards', 'zan-system', 'manifests', 'task-routing.yaml'))) {
      return candidate;
    }
  }
  return null;
}

function discoverDeclaredAdoptionsInAgents(agentsPath, repoRoot) {
  if (!existsSync(agentsPath)) return { present: false, declaredPaths: [], mentionsZan: false };
  try {
    const content = readFileSync(agentsPath, 'utf8');
    const declaredPaths = [];
    for (const match of content.matchAll(/([a-zA-Z0-9._/-]*standard-adoption\.ya?ml)/gi)) {
      const rel = match[1].replace(/^\.\//, '');
      if (rel) declaredPaths.push(rel);
    }
    const mentionsZan = /zan-system|StandardAdoption|standard-adoption\.ya?ml/i.test(content);
    return {
      present: true,
      declaredPaths: [...new Set(declaredPaths)].filter((rel) => existsSync(path.join(repoRoot, rel))),
      mentionsZan,
    };
  } catch {
    return { present: false, unreadable: true, declaredPaths: [], mentionsZan: false };
  }
}

function findNearestScopeDir(repoRoot, relFilePath) {
  let dir = path.dirname(relFilePath);
  while (dir && dir !== '.' && dir !== '/') {
    const absDir = path.join(repoRoot, dir);
    if (
      existsSync(path.join(absDir, 'standard-adoption.yaml')) ||
      existsSync(path.join(absDir, 'AGENTS.md')) ||
      existsSync(path.join(absDir, 'package.json'))
    ) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return '.';
}

export function discoverAffectedScopes(repoRoot, changedFiles) {
  const rootAgents = discoverDeclaredAdoptionsInAgents(path.join(repoRoot, 'AGENTS.md'), repoRoot);
  const rootAdoptionRel = existsSync(path.join(repoRoot, 'standard-adoption.yaml'))
    ? 'standard-adoption.yaml'
    : null;

  const scopeBuckets = new Map();
  const effectiveFiles = changedFiles.length > 0 ? changedFiles : [];

  for (const relFile of effectiveFiles) {
    const scopeDir = findNearestScopeDir(repoRoot, relFile);
    if (!scopeBuckets.has(scopeDir)) scopeBuckets.set(scopeDir, []);
    scopeBuckets.get(scopeDir).push(relFile);
  }

  if (scopeBuckets.size === 0) {
    scopeBuckets.set('.', []);
  }

  const scopes = [];
  for (const [scopeDir, files] of scopeBuckets.entries()) {
    const localAdoptionRel = scopeDir === '.'
      ? rootAdoptionRel
      : (existsSync(path.join(repoRoot, scopeDir, 'standard-adoption.yaml'))
        ? path.posix.join(scopeDir.replace(/\\/g, '/'), 'standard-adoption.yaml')
        : null);
    const localAgentsRel = scopeDir === '.'
      ? (existsSync(path.join(repoRoot, 'AGENTS.md')) ? 'AGENTS.md' : null)
      : (existsSync(path.join(repoRoot, scopeDir, 'AGENTS.md'))
        ? path.posix.join(scopeDir.replace(/\\/g, '/'), 'AGENTS.md')
        : null);

    let adoptionRel = localAdoptionRel;
    let adoptionScope = 'applicable';
    const scopeEvidence = [];

    if (!adoptionRel && scopeDir !== '.' && rootAdoptionRel) {
      // Root adoption exists; check if it restricts to another directory.
      const parsedRoot = parseStandardAdoptionYaml(readFileSync(path.join(repoRoot, rootAdoptionRel), 'utf8'));
      const declaredProjectDir = parsedRoot.configuration.projectDir;
      if (declaredProjectDir && declaredProjectDir !== '.' && !scopeDir.startsWith(declaredProjectDir)) {
        adoptionRel = rootAdoptionRel;
        adoptionScope = 'not-applicable';
        scopeEvidence.push(
          `根 ${rootAdoptionRel} 声明 projectDir=${declaredProjectDir}，本次变更位于 ${scopeDir}，不在采用范围内`,
        );
      } else {
        adoptionRel = rootAdoptionRel;
      }
    }

    const agentsInfo = localAgentsRel
      ? discoverDeclaredAdoptionsInAgents(path.join(repoRoot, localAgentsRel), repoRoot)
      : rootAgents;

    let parsedAdoption = null;
    let adoptionDocument = 'missing';
    if (adoptionRel) {
      try {
        parsedAdoption = parseStandardAdoptionYaml(readFileSync(path.join(repoRoot, adoptionRel), 'utf8'));
        adoptionDocument = parsedAdoption.valid ? 'valid' : 'invalid';
      } catch {
        adoptionDocument = 'unreadable';
      }
    }

    const agentDocument = agentsInfo.unreadable
      ? 'unreadable'
      : (agentsInfo.present ? 'present' : 'missing');

    let adoptionDeclared = false;
    if (adoptionRel) {
      adoptionDeclared = Boolean(
        agentsInfo.mentionsZan ||
        rootAgents.declaredPaths.includes(adoptionRel) ||
        (parsedAdoption?.valid && localAgentsRel),
      );
    } else if (agentsInfo.mentionsZan && scopeDir !== '.' && rootAgents.declaredPaths.length > 0) {
      // Monorepo root AGENTS mentions Zan for specific declared subapps, not this unrelated subapp.
      adoptionDeclared = false;
    } else if (localAgentsRel && agentsInfo.mentionsZan) {
      adoptionDeclared = true;
    }

    const classification = classifyAdoption({
      agentDocument,
      adoptionDocument,
      adoptionDeclared,
      adoptionScope,
      scopeEvidence,
    });

    const declaredCommands = [];
    if (parsedAdoption?.valid) {
      const scopeRootAbs = scopeDir === '.' ? repoRoot : path.join(repoRoot, scopeDir);
      const pkgPath = path.join(scopeRootAbs, 'package.json');
      if (existsSync(pkgPath)) {
        try {
          const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
          const scripts = pkg.scripts ?? {};
          for (const key of ['contract:check', 'contract:release-check', 'query:check']) {
            if (scripts[key]) declaredCommands.push({ name: key, script: scripts[key], cwd: scopeDir });
          }
        } catch {
          // ignore malformed package.json
        }
      }
      if (parsedAdoption.configuration.typeCheckCommand) {
        declaredCommands.push({
          name: 'typeCheckCommand',
          script: parsedAdoption.configuration.typeCheckCommand,
          cwd: scopeDir,
          heavyOnDemand: true,
        });
      }
    }

    scopes.push({
      scopeDir,
      files,
      agentDocumentPath: localAgentsRel ?? (rootAgents.present ? 'AGENTS.md' : null),
      adoptionPath: adoptionRel,
      classification,
      standard: parsedAdoption?.valid
        ? {
            id: parsedAdoption.standardId,
            versionRange: parsedAdoption.versionRange,
            profiles: parsedAdoption.profiles,
            bindings: parsedAdoption.bindings,
            configuration: parsedAdoption.configuration,
            exceptions: parsedAdoption.exceptions,
          }
        : null,
      declaredCommands,
      scopeEvidence,
    });
  }

  return scopes;
}

export function splitUnifiedDiffByFile(diffText) {
  const map = new Map();
  let currentFile = null;
  let buffer = [];

  const flush = () => {
    if (!currentFile || buffer.length === 0) return;
    const prev = map.get(currentFile) || '';
    const chunk = buffer.join('\n');
    map.set(currentFile, prev ? `${prev}\n${chunk}` : chunk);
    buffer = [];
  };

  for (const line of String(diffText ?? '').split(/\r?\n/)) {
    const header = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
    if (header) {
      flush();
      currentFile = header[2].replace(/^"|"$/g, '');
      buffer.push(line);
      continue;
    }
    if (currentFile) buffer.push(line);
  }
  flush();
  return map;
}

export function routeChangedFiles({ routes, changedFiles, diffText, perFileDiffs, zanStandardRoot }) {
  const fileDiffLookup = perFileDiffs
    ? (perFileDiffs instanceof Map ? perFileDiffs : new Map(Object.entries(perFileDiffs)))
    : null;
  const pathsLower = changedFiles.map((f) => f.toLowerCase());
  const diffLower = String(diffText ?? '').toLowerCase();
  const matchedRoutes = [];

  for (const route of routes) {
    if (route.id === 'project-reality' || route.id === 'package-asset') continue;
    const match = route.changedFileMatch;
    if (!match) continue;

    const pathTokens = match.pathIncludes ?? [];
    const diffTokens = match.diffSignals ?? [];
    const matchedBy = [];

    if (fileDiffLookup) {
      // Match each changed file strictly against its own path and own diff hunk to prevent cross-file bleed.
      for (const relFile of changedFiles) {
        const fileLower = relFile.toLowerCase();
        const fileDiffLower = String(fileDiffLookup.get(relFile) ?? '').toLowerCase();

        const specificPathHits = pathTokens.filter(
          (tok) => !GENERIC_PATH_TOKENS.has(tok.toLowerCase()) && fileLower.includes(tok.toLowerCase()),
        );
        const anyPathHits = pathTokens.filter((tok) => fileLower.includes(tok.toLowerCase()));
        const diffHits = diffTokens.filter((sig) => sig.length >= 3 && fileDiffLower.includes(sig.toLowerCase()));

        if (diffHits.length > 0 && anyPathHits.length > 0) {
          matchedBy.push(`diff:${diffHits[0]}@${relFile}`, `path:${anyPathHits[0]}@${relFile}`);
          break;
        }
        if (specificPathHits.length > 0) {
          matchedBy.push(`path:${specificPathHits[0]}@${relFile}`);
          break;
        }
        if (diffHits.length >= 2) {
          matchedBy.push(`diff:${diffHits.slice(0, 2).join('+')}@${relFile}`);
          break;
        }
      }
    } else {
      const specificPathHits = pathTokens.filter(
        (tok) => !GENERIC_PATH_TOKENS.has(tok.toLowerCase()) && pathsLower.some((p) => p.includes(tok.toLowerCase())),
      );
      const anyPathHits = pathTokens.filter((tok) => pathsLower.some((p) => p.includes(tok.toLowerCase())));
      const diffHits = diffTokens.filter((sig) => sig.length >= 3 && diffLower.includes(sig.toLowerCase()));

      if (diffHits.length > 0 && anyPathHits.length > 0) {
        matchedBy.push(`diff:${diffHits[0]}`, `path:${anyPathHits[0]}`);
      } else if (specificPathHits.length > 0) {
        matchedBy.push(`path:${specificPathHits[0]}`);
      } else if (diffHits.length >= 2) {
        matchedBy.push(`diff:${diffHits.slice(0, 2).join('+')}`);
      }
    }

    if (matchedBy.length > 0) {
      const readFiles = route.read.map((rel) => ({
        relativePath: rel,
        absolutePath: zanStandardRoot ? path.join(zanStandardRoot, rel) : null,
        exists: zanStandardRoot ? existsSync(path.join(zanStandardRoot, rel)) : false,
      }));
      matchedRoutes.push({ routeId: route.id, matchedBy, readFiles });
    }
  }

  const mandatoryReadFiles = [];
  const seen = new Set();
  for (const route of matchedRoutes) {
    for (const file of route.readFiles) {
      if (file.absolutePath && file.exists && !seen.has(file.absolutePath)) {
        seen.add(file.absolutePath);
        mandatoryReadFiles.push(file.absolutePath);
      }
    }
  }

  return { matchedRoutes, mandatoryReadFiles };
}

export function scanMockMarkers({ diffText, untrackedSamples = [] }) {
  const markers = new Set();
  for (const line of String(diffText ?? '').split(/\r?\n/)) {
    if (!line.startsWith('+') || line.startsWith('+++')) continue;
    for (const match of line.matchAll(MOCK_MARKER_RE)) {
      markers.add(match[1] || match[0]);
    }
  }
  for (const sample of untrackedSamples) {
    for (const match of String(sample.content ?? '').matchAll(MOCK_MARKER_RE)) {
      markers.add(match[1] || match[0]);
    }
  }
  return [...markers].sort();
}

function resolveBaseRef(repoRoot, explicitBase) {
  if (explicitBase) {
    const sha = runGit(repoRoot, ['rev-parse', '--verify', `${explicitBase}^{commit}`], { allowFail: true })?.trim();
    if (!sha) throw new Error(`指定的基线引用无效或不存在: ${explicitBase}`);
    return { baseRef: explicitBase, baseSha: sha };
  }

  const originHead = runGit(repoRoot, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'], {
    allowFail: true,
  })?.trim();
  const candidates = [
    ...(originHead ? [originHead] : []),
    'origin/master',
    'origin/main',
    'master',
    'main',
  ];
  for (const ref of [...new Set(candidates)]) {
    const sha = runGit(repoRoot, ['rev-parse', '--verify', `${ref}^{commit}`], { allowFail: true })?.trim();
    if (sha) return { baseRef: ref, baseSha: sha };
  }
  return { baseRef: null, baseSha: null };
}

function checkTestBranchPollution(repoRoot, baseRef) {
  if (!baseRef) return { checked: false, polluted: false, evidence: [] };
  const log = runGit(repoRoot, ['log', '--merges', '--oneline', `${baseRef}..HEAD`], { allowFail: true }) ?? '';
  const hits = [];
  for (const line of log.split(/\r?\n/)) {
    if (/\bMerge\s+(?:remote-tracking\s+)?branch\s+['"]?(?:origin\/)?(?:dev|develop|test)['"]?/i.test(line)) {
      hits.push(line.trim());
    }
  }
  return { checked: true, polluted: hits.length > 0, evidence: hits };
}

const TEST_FILE_RE = /(?:^|\/)(?:__tests__\/.*|[^/]+\.(?:spec|test)\.[^/]+)$/i;
const GENERIC_BASENAMES = new Set(['index', 'main', 'app', 'types', 'type', 'const', 'constants', 'utils', 'util', 'helper', 'helpers', 'config']);

function buildSourceTestMatchers(relSourcePath) {
  const normalized = relSourcePath.replace(/\\/g, '/');
  const noExt = normalized.replace(/\.[^/.]+$/, '');
  const baseWithExt = path.posix.basename(normalized);
  const baseNoExt = path.posix.basename(noExt);
  const parentDir = path.posix.basename(path.posix.dirname(normalized));

  const patterns = [];
  const dirPlusBase = parentDir && parentDir !== '.' ? `${parentDir}/${baseNoExt}` : null;

  if (baseNoExt === 'index' && parentDir && parentDir !== '.') {
    // e.g. src/request/index.js -> match "@/request", "../request", "request/index", or VM loader referencing "request" + "index.js"
    patterns.push({
      label: `dir:${parentDir}/index`,
      test: (text) =>
        text.includes(`${parentDir}/index`) ||
        new RegExp(`['"\`][^'"\`]*/${parentDir}['"\`]`).test(text) ||
        (new RegExp(`['"\`][^'"\`]*/${parentDir}['"\`]|['"\`]${parentDir}['"\`]`).test(text) && text.includes(baseWithExt)),
    });
  } else {
    if (dirPlusBase) {
      patterns.push({ label: `path:${dirPlusBase}`, test: (text) => text.includes(dirPlusBase) });
    }
    if (!GENERIC_BASENAMES.has(baseNoExt.toLowerCase()) && baseNoExt.length >= 4) {
      const escapedBase = baseNoExt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?:^|[^A-Za-z0-9_])${escapedBase}(?:\\.[a-z0-9]+)?(?:$|[^A-Za-z0-9_])`);
      patterns.push({ label: `symbol:${baseNoExt}`, test: (text) => re.test(text) });
    }
  }

  return patterns;
}

export function discoverRelatedTests(repoRoot, businessFiles, { maxResults = 30 } = {}) {
  const changedSet = new Set(businessFiles);
  const changedSources = businessFiles.filter((f) => SOURCE_EXT_RE.test(f) && !TEST_FILE_RE.test(f));
  if (changedSources.length === 0) return [];

  const sourceMatchers = changedSources
    .map((sourceFile) => ({ sourceFile, matchers: buildSourceTestMatchers(sourceFile) }))
    .filter((entry) => entry.matchers.length > 0);
  if (sourceMatchers.length === 0) return [];

  const trackedFiles = (runGit(repoRoot, ['ls-files'], { allowFail: true }) ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const candidateTests = trackedFiles.filter(
    (f) => TEST_FILE_RE.test(f) && SOURCE_EXT_RE.test(f) && !changedSet.has(f),
  );

  const hits = [];
  for (const testFile of candidateTests) {
    if (hits.length >= maxResults) break;
    const abs = path.join(repoRoot, testFile);
    try {
      const st = statSync(abs);
      if (!st.isFile() || st.size > 256 * 1024) continue;
      const content = readFileSync(abs, 'utf8');
      const matchedSourceFiles = [];
      const matchedSignals = [];
      for (const { sourceFile, matchers } of sourceMatchers) {
        const hit = matchers.find((m) => m.test(content));
        if (hit) {
          matchedSourceFiles.push(sourceFile);
          matchedSignals.push(hit.label);
        }
      }
      if (matchedSourceFiles.length > 0) {
        hits.push({
          testFile,
          matchedSourceFiles,
          matchedSignals: [...new Set(matchedSignals)],
        });
      }
    } catch {
      // ignore unreadable test file
    }
  }
  return hits;
}

export function runLocalReviewPreflight({
  repoPath = process.cwd(),
  baseRef: explicitBase,
  projectKnowledgeRoot: explicitKnowledgeRoot,
  targetKind = 'dev',
  scope = 'branch',
} = {}) {
  if (!['dev', 'test', 'main'].includes(targetKind)) {
    throw new Error(`--target-kind 必须为 dev | test | main，收到: ${targetKind}`);
  }
  if (!['branch', 'working', 'staged'].includes(scope)) {
    throw new Error(`--scope 必须为 branch | working | staged，收到: ${scope}`);
  }

  const repoRoot = runGit(path.resolve(repoPath), ['rev-parse', '--show-toplevel']).trim();
  const currentBranch = runGit(repoRoot, ['branch', '--show-current'], { allowFail: true })?.trim() || '(detached HEAD)';
  const headSha = runGit(repoRoot, ['rev-parse', 'HEAD'], { allowFail: true })?.trim() || null;
  const { baseRef, baseSha } = resolveBaseRef(repoRoot, explicitBase);

  const committedFiles = scope === 'branch' && baseRef
    ? (runGit(repoRoot, ['diff', '--name-only', `${baseRef}...HEAD`], { allowFail: true }) ?? '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
    : [];
  const stagedFiles = (runGit(repoRoot, ['diff', '--cached', '--name-only'], { allowFail: true }) ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const unstagedFiles = scope !== 'staged'
    ? (runGit(repoRoot, ['diff', '--name-only'], { allowFail: true }) ?? '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
    : [];
  const untrackedFiles = scope !== 'staged'
    ? (runGit(repoRoot, ['ls-files', '--others', '--exclude-standard'], { allowFail: true }) ?? '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
    : [];

  const allChangedFiles = [...new Set([...committedFiles, ...stagedFiles, ...unstagedFiles, ...untrackedFiles])].sort();
  const businessFiles = allChangedFiles.filter((f) => !NOISE_PATH_RE.test(f));
  const noiseFiles = allChangedFiles.filter((f) => NOISE_PATH_RE.test(f));

  const diffChunks = [];
  const perFileDiffs = new Map();
  const mergePerFile = (chunk) => {
    for (const [file, text] of splitUnifiedDiffByFile(chunk).entries()) {
      const prev = perFileDiffs.get(file) || '';
      perFileDiffs.set(file, prev ? `${prev}\n${text}` : text);
    }
  };

  if (scope === 'branch' && baseRef) {
    const committedDiff = runGit(repoRoot, ['diff', '--no-ext-diff', '-U0', `${baseRef}...HEAD`], { allowFail: true });
    if (committedDiff) {
      diffChunks.push(committedDiff.slice(0, 60_000));
      mergePerFile(committedDiff);
    }
  }
  if (scope === 'staged') {
    const stagedDiff = runGit(repoRoot, ['diff', '--cached', '--no-ext-diff', '-U0'], { allowFail: true });
    if (stagedDiff) {
      diffChunks.push(stagedDiff.slice(0, 60_000));
      mergePerFile(stagedDiff);
    }
  } else {
    const workingDiff = runGit(repoRoot, ['diff', '--no-ext-diff', '-U0', 'HEAD'], { allowFail: true });
    if (workingDiff) {
      diffChunks.push(workingDiff.slice(0, 60_000));
      mergePerFile(workingDiff);
    }
  }

  const untrackedSamples = [];
  for (const rel of untrackedFiles.filter((f) => SOURCE_EXT_RE.test(f)).slice(0, 20)) {
    const abs = path.join(repoRoot, rel);
    try {
      const st = statSync(abs);
      if (!st.isFile() || st.size > 256 * 1024) continue;
      const content = readFileSync(abs, 'utf8').slice(0, 8000);
      untrackedSamples.push({ path: rel, content });
      const sampleText = `+++ ${rel}\n${content}`;
      diffChunks.push(sampleText);
      const prev = perFileDiffs.get(rel) || '';
      perFileDiffs.set(rel, prev ? `${prev}\n${sampleText}` : sampleText);
    } catch {
      // ignore unreadable untracked file
    }
  }
  const combinedDiffText = diffChunks.join('\n');

  const behindCountRaw = baseRef
    ? runGit(repoRoot, ['rev-list', '--count', `HEAD..${baseRef}`], { allowFail: true })?.trim()
    : null;
  const behindCount = behindCountRaw && /^\d+$/.test(behindCountRaw) ? Number(behindCountRaw) : null;

  const branchWarnings = [];
  if (COMMON_MAIN_BRANCHES.includes(currentBranch)) {
    branchWarnings.push(`当前正位于主分支 ${currentBranch}，请确认是否误在主分支直接改动。`);
  } else if (COMMON_TEST_BRANCHES.includes(currentBranch)) {
    branchWarnings.push(`当前正位于提测分支 ${currentBranch}，禁止以提测分支作为开发源分支合入主干。`);
  }
  const pollution = checkTestBranchPollution(repoRoot, baseRef);
  if (pollution.polluted) {
    branchWarnings.push(`检测到提测分支历史污染（${pollution.evidence[0]}），合并主干时会被安全门禁硬阻断。`);
  }
  if (behindCount !== null && behindCount >= 20) {
    branchWarnings.push(`当前分支落后基线 ${baseRef} 共 ${behindCount} 个提交，建议核查是否存在基线过旧或遗漏新规范。`);
  }
  const bespokeConfigs = businessFiles.filter((f) => /(?:^|\/)vitest\.[^/]+\.config\.[cm]?[jt]s$/i.test(f));
  if (bespokeConfigs.length > 0) {
    branchWarnings.push(`检测到新增需求专属 Vitest 配置（${bespokeConfigs.join(', ')}），请确认是否应复用项目既有测试配置。`);
  }

  const projectKnowledgeRoot = resolveProjectKnowledgeRoot({ repoRoot, explicitRoot: explicitKnowledgeRoot });
  const zanStandardRoot = projectKnowledgeRoot
    ? path.join(projectKnowledgeRoot, 'standards', 'zan-system')
    : null;
  const taskRoutingPath = zanStandardRoot ? path.join(zanStandardRoot, 'manifests', 'task-routing.yaml') : null;
  const routes = taskRoutingPath && existsSync(taskRoutingPath)
    ? parseTaskRoutingYaml(readFileSync(taskRoutingPath, 'utf8'))
    : [];

  const scopes = discoverAffectedScopes(repoRoot, businessFiles).map((affectedScope) => {
    if (affectedScope.classification.zanStatus !== 'adopted') {
      return { ...affectedScope, matchedRoutes: [], mandatoryReadFiles: [] };
    }
    const routing = routeChangedFiles({
      routes,
      changedFiles: affectedScope.files,
      perFileDiffs,
      zanStandardRoot,
    });
    return {
      ...affectedScope,
      matchedRoutes: routing.matchedRoutes,
      mandatoryReadFiles: routing.mandatoryReadFiles,
    };
  });

  const mockMarkers = scanMockMarkers({ diffText: combinedDiffText, untrackedSamples });
  const mockPolicyLevel = mockMarkers.length === 0
    ? 'clean'
    : (targetKind === 'main' ? 'production-blocker' : 'dev-or-test-warning');
  const relatedTests = discoverRelatedTests(repoRoot, businessFiles);

  return {
    repoRoot,
    currentBranch,
    headSha,
    baseRef,
    baseSha,
    behindCount,
    targetKind,
    scope,
    projectKnowledgeRoot,
    changes: {
      totalCount: allChangedFiles.length,
      committedCount: committedFiles.length,
      stagedCount: stagedFiles.length,
      unstagedCount: unstagedFiles.length,
      untrackedCount: untrackedFiles.length,
      businessFiles,
      noiseFiles,
    },
    relatedTests,
    branchWarnings,
    testBranchPollution: pollution,
    mockScan: {
      markers: mockMarkers,
      policyLevel: mockPolicyLevel,
    },
    scopes,
  };
}

function parseArgs(argv) {
  const opts = { repoPath: process.cwd(), targetKind: 'dev', scope: 'branch', json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--repo' && argv[i + 1]) opts.repoPath = argv[++i];
    else if (arg === '--base' && argv[i + 1]) opts.baseRef = argv[++i];
    else if (arg === '--project-knowledge' && argv[i + 1]) opts.projectKnowledgeRoot = argv[++i];
    else if (arg === '--target-kind' && argv[i + 1]) opts.targetKind = argv[++i];
    else if (arg === '--scope' && argv[i + 1]) opts.scope = argv[++i];
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new Error(`未知参数: ${arg}`);
  }
  return opts;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      process.stdout.write(
        '用法: node local-review-preflight.mjs [--repo <path>] [--base <ref>] [--project-knowledge <path>] [--target-kind dev|test|main] [--scope branch|working|staged] [--json]\n',
      );
      process.exit(0);
    }
    const result = runLocalReviewPreflight(opts);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`预检失败: ${error.message}\n`);
    process.exitCode = 1;
  }
}
