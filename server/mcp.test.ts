import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MCP_PROTOCOL_VERSION,
  handleMcpRpcRequest,
  type McpExecutionContext,
} from './mcp.ts';
import type { ScanSnapshot } from '../src/shared/types.ts';

function makeFixtureSnapshot(): ScanSnapshot {
  return {
    id: 'snap_demo_1',
    projectName: 'acme-next',
    projectVersion: '1.0.0',
    label: 'acme-next (main)',
    framework: 'nextjs',
    lockfileFormat: 'package-lock-v3',
    sourceType: 'cli',
    sourceRef: 'cli',
    dataSource: 'live-npm-osv',
    scannedAt: '2026-12-23T00:00:00.000Z',
    scanDurationMs: 120,
    cacheHits: 1,
    networkRequests: 1,
    warnings: [],
    summary: {
      totalDependencies: 2,
      directCount: 1,
      transitiveCount: 1,
      maxDepth: 2,
      vulnerablePackages: 1,
      totalVulnerabilities: 1,
      bySeverity: { CRITICAL: 0, HIGH: 1, MODERATE: 0, LOW: 0, NONE: 1 },
      outdatedCount: 1,
      majorOutdatedCount: 0,
      deprecatedCount: 0,
      licenseRiskCount: 0,
      avgRiskScore: 34,
      projectRiskScore: 48,
      fixableCount: 1,
    },
    nodes: [
      {
        id: 'lodash@4.17.15',
        name: 'lodash',
        version: '4.17.15',
        requestedRange: '^4.17.15',
        scope: 'prod',
        direct: false,
        depth: 2,
        paths: [['acme-next', 'express', 'lodash']],
        dependencies: [],
        dependents: ['express@4.18.0'],
        latestVersion: '4.17.21',
        outdatedKind: 'patch',
        deprecated: null,
        license: 'MIT',
        licenseCategory: 'permissive',
        description: 'Utility library',
        homepage: 'https://lodash.com',
        vulnerabilities: [
          {
            id: 'GHSA-29mw-wpgm-hmr9',
            aliases: ['CVE-2021-23337'],
            severity: 'HIGH',
            cvssScore: 7.2,
            cvssVector: null,
            summary: 'Command injection in template',
            details: '',
            affectedRange: '<4.17.21',
            fixedVersion: '4.17.21',
            publishedAt: null,
            modifiedAt: null,
            referenceUrl: null,
            source: 'OSV',
          },
        ],
        highestSeverity: 'HIGH',
        suggestedFixVersion: '4.17.21',
        fixType: 'override',
        risk: {
          baseSeverity: 72,
          exposureMultiplier: 0.85,
          scopeMultiplier: 1,
          fixabilityBoost: 1,
          outdatedPenalty: 5,
          deprecatedPenalty: 0,
          licensePenalty: 0,
          rawScore: 68,
          finalScore: 68,
          priorityTier: 'P1',
          reasons: [],
        },
      },
    ],
    edges: [],
    hiddenDependencies: [
      {
        id: 'hd_1',
        packageName: 'sharp',
        kind: 'phantom-import',
        severity: 'MODERATE',
        detectedIn: 'next.config.mjs',
        summary: 'Imported without declaration in package.json',
        remediation: 'Add sharp to dependencies',
      },
    ],
  };
}

function makeContext(tier: 'free' | 'pro' | 'selfhost'): McpExecutionContext {
  let aiCount = 0;
  const snap = makeFixtureSnapshot();
  return {
    ownerId: 'u_test',
    ownerEmail: 'dev@example.com',
    tier,
    billingCycle: 'annual',
    getProjects: () => [
      {
        id: 'proj_acme-next',
        projectName: 'acme-next',
        label: 'acme-next (main)',
        framework: 'nextjs',
        sourceType: 'cli',
        riskScore: 48,
        vulnCount: 1,
        hiddenDepCount: 1,
        totalDeps: 2,
        lastSyncedAt: '2026-12-23T00:00:00.000Z',
        snapshotId: 'snap_demo_1',
      },
    ],
    getSnapshots: () => [snap],
    getNotifications: () => [],
    markAlertRead: () => {},
    getDailyAiCount: () => aiCount,
    incrementDailyAiCount: () => ++aiCount,
    explainPackage: async (n) => ({
      packageName: n.name,
      installedVersion: n.version,
      highestSeverity: n.highestSeverity,
      advisoryIds: ['GHSA-29mw-wpgm-hmr9'],
      fixedVersion: '4.17.21',
      explanation: 'Mock explanation',
      impactSummary: 'Impact',
      upgradePath: ['Step 1'],
      breakingChangeNotes: 'None',
      cliCommand: 'npm install lodash@4.17.21',
      mitigationIfUnpatched: null,
      factsVerified: true,
      modelUsed: 'test-model',
    }),
    askAdvisor: async (question) => ({
      question,
      answer: 'lodash carries the highest risk.',
      highlights: ['Upgrade lodash to 4.17.21'],
      matchedPackages: [],
      suggestedView: 'findings',
      followUps: [],
      factsVerified: true,
      modelUsed: 'test-model',
    }),
    buildBatchPlan: async () => ({
      projectName: 'acme-next',
      strategySummary: 'Safe batch ready.',
      estimatedRiskBefore: 48,
      estimatedRiskAfterSafe: 10,
      safeBatch: [],
      majorReview: [],
      unpatchedCount: 0,
      safeInstallCommand: 'npm install',
      overridesSnippet: '{"overrides":{"lodash":"4.17.21"}}',
      verificationSteps: ['npm test'],
      batchRationale: 'Fixes HIGH advisory.',
      prTitle: 'chore(deps): patch lodash',
      factsVerified: true,
      modelUsed: 'test-model',
    }),
  };
}

test('MCP unlocks 2 basic read-only tools on Free and locks advanced tools, resources, and prompts', async () => {
  const ctx = makeContext('free');
  const init = await handleMcpRpcRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' }, ctx);
  assert.equal((init?.result as { protocolVersion: string }).protocolVersion, MCP_PROTOCOL_VERSION);

  const list = await handleMcpRpcRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, ctx);
  const tools = (list?.result as { tools: Array<{ name: string; annotations: { unlocked: boolean; tierRequired: string } }> }).tools;
  assert.equal(tools.length, 8);
  const unlockedNames = tools.filter((t) => t.annotations.unlocked).map((t) => t.name).sort();
  assert.deepEqual(unlockedNames, ['widway_get_project_findings', 'widway_list_projects']);
  assert.equal(tools.filter((t) => t.annotations.tierRequired === 'pro' && !t.annotations.unlocked).length, 6);

  const freeListCall = await handleMcpRpcRequest(
    { jsonrpc: '2.0', id: 21, method: 'tools/call', params: { name: 'widway_list_projects', arguments: {} } },
    ctx
  );
  assert.equal((freeListCall?.result as { isError: boolean }).isError, false);

  const freeFindingsCall = await handleMcpRpcRequest(
    {
      jsonrpc: '2.0',
      id: 22,
      method: 'tools/call',
      params: { name: 'widway_get_project_findings', arguments: { project: 'acme' } },
    },
    ctx
  );
  assert.equal((freeFindingsCall?.result as { isError: boolean }).isError, false);

  const fixBlocked = await handleMcpRpcRequest(
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'widway_get_fix_command', arguments: { project: 'acme', packageName: 'lodash' } },
    },
    ctx
  );
  assert.equal((fixBlocked?.result as { isError: boolean }).isError, true);

  const resBlocked = await handleMcpRpcRequest(
    { jsonrpc: '2.0', id: 4, method: 'resources/read', params: { uri: 'widway://projects' } },
    ctx
  );
  assert.equal(resBlocked?.error?.code, -32001);

  const promptBlocked = await handleMcpRpcRequest(
    { jsonrpc: '2.0', id: 5, method: 'prompts/get', params: { name: 'fix_highest_risk_repo', arguments: {} } },
    ctx
  );
  assert.equal(promptBlocked?.error?.code, -32001);
});

test('MCP unlocks deterministic and AI tools on Pro and Self-Host', async () => {
  const proCtx = makeContext('pro');
  const fixCall = await handleMcpRpcRequest(
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'widway_get_fix_command', arguments: { project: 'acme', packageName: 'lodash' } },
    },
    proCtx
  );
  assert.equal((fixCall?.result as { isError: boolean }).isError, false);
  const fixPayload = JSON.parse((fixCall?.result as { content: Array<{ text: string }> }).content[0].text);
  assert.match(fixPayload.command, /overrides/);
  assert.match(fixPayload.command, /4\.17\.21/);

  const allowed = await handleMcpRpcRequest(
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'widway_generate_batch_upgrade_plan', arguments: { project: 'acme' } },
    },
    proCtx
  );
  assert.equal((allowed?.result as { isError: boolean }).isError, false);
  const payload = JSON.parse((allowed?.result as { content: Array<{ text: string }> }).content[0].text);
  assert.equal(payload.prTitle, 'chore(deps): patch lodash');

  const selfHostCtx = makeContext('selfhost');
  const list = await handleMcpRpcRequest({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, selfHostCtx);
  const tools = (list?.result as { tools: Array<{ annotations: { unlocked: boolean } }> }).tools;
  assert.ok(tools.every((t) => t.annotations.unlocked));
});

test('MCP supports resources, prompts, notifications, and unknown method errors', async () => {
  const ctx = makeContext('pro');
  const notif = await handleMcpRpcRequest({ jsonrpc: '2.0', method: 'notifications/initialized' }, ctx);
  assert.equal(notif, null);

  const planRes = await handleMcpRpcRequest(
    { jsonrpc: '2.0', id: 4, method: 'resources/read', params: { uri: 'widway://plan' } },
    ctx
  );
  const planText = (planRes?.result as { contents: Array<{ text: string }> }).contents[0].text;
  assert.match(planText, /"effectiveMonthly": 11\.98/);

  const unknown = await handleMcpRpcRequest({ jsonrpc: '2.0', id: 5, method: 'nope/missing' }, ctx);
  assert.equal(unknown?.error?.code, -32601);
});
