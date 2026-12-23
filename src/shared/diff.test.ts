import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_SNAPSHOTS, simulateFixedRescan } from './demoProjects';
import { compareSnapshots } from './diff';

test('compareSnapshots reports resolved vulnerabilities and negative risk delta after applying fixes', () => {
  const base = SAMPLE_SNAPSHOTS[0];
  const fixed = simulateFixedRescan(base, true);
  const diff = compareSnapshots(base, fixed);

  assert.ok(diff.resolvedVulnerabilities.length > 0, 'Expected at least one resolved vulnerability');
  assert.equal(diff.newVulnerabilities.length, 0, 'Applying fixes should not introduce new vulns');
  assert.ok(diff.projectRiskDelta < 0, 'Project risk score should decrease after fixes');
  assert.ok(diff.upgradedPackages.length > 0, 'Expected upgraded packages to be tracked');
});
