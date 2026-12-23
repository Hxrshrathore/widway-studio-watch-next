import test from 'node:test';
import assert from 'node:assert/strict';
import { ingestDummyReport, validateReportPayload } from './reporting.ts';

test('validateReportPayload strips invalid inputs and clamps numeric ranges', () => {
  const bad = validateReportPayload({});
  assert.equal(bad.ok, false);

  const good = validateReportPayload({
    projectName: 'demo-next-app',
    packageVersion: '1.2.3',
    totalDeps: 42.9,
    vulnCount: -5,
    hiddenDepCount: 3,
    riskScore: 150,
    framework: 'nextjs',
  });
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.data.totalDeps, 42);
    assert.equal(good.data.vulnCount, 0);
    assert.equal(good.data.riskScore, 100);
    assert.equal(good.data.framework, 'nextjs');
  }
});

test('ingestDummyReport tags adapters accurately and returns dummy: true', () => {
  const neon = ingestDummyReport({
    ownerId: 'test-owner-neon',
    tier: 'pro',
    reportingMode: 'dummy-neon',
    rawPayload: { projectName: 'pro-app', totalDeps: 120, vulnCount: 2, hiddenDepCount: 1, riskScore: 34 },
  });
  assert.equal(neon.ok, true);
  if (neon.ok) {
    assert.equal(neon.response.dummy, true);
    assert.equal(neon.response.report.adapter, 'neondb-postgres-dummy');
    assert.deepEqual(neon.response.requiredEnvVars, ['NEON_DATABASE_URL']);
  }

  const upstash = ingestDummyReport({
    ownerId: 'test-owner-upstash',
    tier: 'free',
    reportingMode: 'dummy-upstash',
    rawPayload: { projectName: 'free-app', totalDeps: 35, vulnCount: 0, hiddenDepCount: 0, riskScore: 10 },
  });
  assert.equal(upstash.ok, true);
  if (upstash.ok) {
    assert.equal(upstash.response.report.adapter, 'upstash-redis-dummy');
    assert.equal(upstash.response.quota.limit, 100);
  }
});
