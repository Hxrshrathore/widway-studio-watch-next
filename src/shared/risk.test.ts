import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRiskScore,
  classifyLicense,
  computeOutdatedKind,
  determineSuggestedFix,
} from './risk';
import type { Vulnerability } from './types';

const critVuln: Vulnerability = {
  id: 'GHSA-test-crit',
  aliases: ['CVE-2024-0001'],
  summary: 'Test critical vuln',
  details: '',
  severity: 'CRITICAL',
  cvssScore: 9.8,
  cvssVector: null,
  affectedRange: '<2.0.0',
  fixedVersion: '1.0.2',
  publishedAt: null,
  modifiedAt: null,
  referenceUrl: null,
  source: 'OSV',
};

const highVuln: Vulnerability = {
  ...critVuln,
  id: 'GHSA-test-high',
  severity: 'HIGH',
  cvssScore: 7.5,
  fixedVersion: '1.2.6',
};

test('classifyLicense distinguishes permissive, weak-copyleft, copyleft, and unknown', () => {
  assert.equal(classifyLicense('MIT'), 'permissive');
  assert.equal(classifyLicense('Apache-2.0'), 'permissive');
  assert.equal(classifyLicense('MPL-2.0'), 'weak-copyleft');
  assert.equal(classifyLicense('GPL-3.0-only'), 'copyleft');
  assert.equal(classifyLicense('AGPL-3.0'), 'copyleft');
  assert.equal(classifyLicense(''), 'unknown');
  assert.equal(classifyLicense('UNKNOWN'), 'unknown');
});

test('computeOutdatedKind identifies major, minor, patch, and up-to-date', () => {
  assert.equal(computeOutdatedKind('1.2.3', '2.0.0'), 'major');
  assert.equal(computeOutdatedKind('1.2.3', '1.4.0'), 'minor');
  assert.equal(computeOutdatedKind('1.2.3', '1.2.9'), 'patch');
  assert.equal(computeOutdatedKind('2.0.0', '2.0.0'), 'none');
  assert.equal(computeOutdatedKind('3.0.0', '2.9.9'), 'none');
});

test('direct critical prod vulnerability with patch scores higher than deep transitive dev high vulnerability', () => {
  const prodCrit = calculateRiskScore({
    vulnerabilities: [critVuln],
    direct: true,
    depth: 1,
    scope: 'prod',
    outdatedKind: 'patch',
    deprecated: null,
    licenseCategory: 'permissive',
    suggestedFixVersion: '1.0.2',
    fixType: 'patch',
  });

  const devTransitiveHigh = calculateRiskScore({
    vulnerabilities: [highVuln],
    direct: false,
    depth: 3,
    scope: 'dev',
    outdatedKind: 'patch',
    deprecated: null,
    licenseCategory: 'permissive',
    suggestedFixVersion: '1.2.6',
    fixType: 'override',
  });

  assert.equal(prodCrit.priorityTier, 'P0');
  assert.ok(prodCrit.finalScore > devTransitiveHigh.finalScore);
  assert.ok(prodCrit.finalScore <= 100);
});

test('clean package with copyleft license still produces a P2 license review risk', () => {
  const res = calculateRiskScore({
    vulnerabilities: [],
    direct: true,
    depth: 1,
    scope: 'prod',
    outdatedKind: 'none',
    deprecated: null,
    licenseCategory: 'copyleft',
    suggestedFixVersion: null,
    fixType: 'none',
  });

  assert.equal(res.licensePenalty, 8);
  assert.equal(res.priorityTier, 'P2');
  assert.equal(res.finalScore, 8);
});

test('determineSuggestedFix picks highest fixed version and marks transitive fixes as override', () => {
  const res = determineSuggestedFix(
    '1.0.0',
    '2.0.0',
    [critVuln, { ...highVuln, fixedVersion: '1.3.0' }],
    false
  );
  assert.equal(res.suggestedFixVersion, '1.3.0');
  assert.equal(res.fixType, 'override');
});
