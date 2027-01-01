import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeCliToken, sanitizeSnapshotForAi } from './ai.ts';
import type { DependencyNode } from '../src/shared/types.ts';

test('sanitizeCliToken accepts valid npm identifiers and blocks shell metacharacters', () => {
  assert.deepEqual(sanitizeCliToken('lodash', '4.17.21'), { safeName: 'lodash', safeVersion: '4.17.21' });
  assert.deepEqual(sanitizeCliToken('@scope/pkg', '1.2.3-beta.1'), { safeName: '@scope/pkg', safeVersion: '1.2.3-beta.1' });
  assert.equal(sanitizeCliToken('lodash; rm -rf /', '4.17.21'), null);
  assert.equal(sanitizeCliToken('lodash', '4.17.21 && curl evil'), null);
});

test('sanitizeSnapshotForAi caps excessive node counts and clamps scores', () => {
  const fakeNode = (i: number): DependencyNode => ({
    id: `pkg-${i}@1.0.0`,
    name: `pkg-${i}`,
    version: '1.0.0',
    requestedRange: '^1.0.0',
    scope: 'prod',
    direct: i === 0,
    depth: 1,
    paths: [['app', `pkg-${i}`]],
    dependencies: [],
    dependents: [],
    latestVersion: '1.0.1',
    outdatedKind: 'patch',
    deprecated: null,
    license: 'MIT',
    licenseCategory: 'permissive',
    description: 'x'.repeat(1000),
    homepage: null,
    vulnerabilities: [],
    highestSeverity: 'NONE',
    suggestedFixVersion: '1.0.1',
    fixType: 'patch',
    risk: {
      baseSeverity: 0,
      exposureMultiplier: 1,
      scopeMultiplier: 1,
      fixabilityBoost: 0,
      outdatedPenalty: 1,
      deprecatedPenalty: 0,
      licensePenalty: 0,
      rawScore: 999,
      finalScore: 999,
      priorityTier: 'CLEAR',
      reasons: [],
    },
  });

  const nodes = Array.from({ length: 400 }, (_, i) => fakeNode(i));
  const sanitized = sanitizeSnapshotForAi({
    id: 'snap-1',
    projectName: 'big-app',
    summary: {
      totalDependencies: 400,
      vulnerablePackages: 0,
      projectRiskScore: 10,
      bySeverity: {},
      licenseRiskCount: 0,
    },
    nodes,
  });

  assert.equal(sanitized.nodes.length, 300);
  assert.equal(sanitized.nodes[0].description.length, 320);
  assert.equal(sanitized.nodes[0].risk.finalScore, 100);
});
