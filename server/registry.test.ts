import test from 'node:test';
import assert from 'node:assert/strict';
import { mapOsvSeverity, parseCvssV3Score } from './registry.ts';

test('parseCvssV3Score computes accurate FIRST CVSS v3.1 base scores', () => {
  assert.equal(parseCvssV3Score('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'), 9.8);
  assert.equal(parseCvssV3Score('CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N'), 6.1);
  assert.equal(parseCvssV3Score('CVSS:3.0/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N'), 0);
  assert.equal(parseCvssV3Score('7.5'), 7.5);
  assert.equal(parseCvssV3Score('not-a-vector'), null);
});

test('mapOsvSeverity derives cvssScore from vector instead of hardcoded fallback', () => {
  const high = mapOsvSeverity({
    severity: [{ type: 'CVSS_V3', score: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N' }],
  });
  assert.equal(high.cvssScore, 7.5);
  assert.equal(high.severity, 'HIGH');

  const crit = mapOsvSeverity({
    database_specific: { severity: 'CRITICAL' },
    severity: [{ type: 'CVSS_V3', score: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H' }],
  });
  assert.equal(crit.cvssScore, 9.8);
  assert.equal(crit.severity, 'CRITICAL');
});
