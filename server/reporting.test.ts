import test from 'node:test';
import assert from 'node:assert/strict';
import { ingestReport, validateReportPayload } from './reporting.ts';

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

test('ingestReport derives storage mode strictly from tier and enforces Free daily quota of 25', async () => {
  const neon = await ingestReport({
    ownerId: 'test-owner-neon',
    tier: 'pro',
    rawPayload: { projectName: 'pro-app', totalDeps: 120, vulnCount: 2, hiddenDepCount: 1, riskScore: 34 },
  });
  assert.equal(neon.ok, true);
  if (neon.ok) {
    assert.equal(neon.response.report.reportingMode, 'neon');
    assert.match(neon.response.report.adapter, /^neondb-postgres/);
    assert.deepEqual(neon.response.requiredEnvVars, ['NEON_DATABASE_URL']);
  }

  const upstash = await ingestReport({
    ownerId: 'test-owner-upstash',
    tier: 'free',
    // Even if a client attempts to inject reportingMode: 'neon', tier overrides it
    rawPayload: { projectName: 'free-app', reportingMode: 'neon', totalDeps: 35, vulnCount: 0, hiddenDepCount: 0, riskScore: 10 },
  });
  assert.equal(upstash.ok, true);
  if (upstash.ok) {
    assert.equal(upstash.response.report.reportingMode, 'upstash');
    assert.match(upstash.response.report.adapter, /^upstash-redis/);
    assert.equal(upstash.response.quota.limit, 25);
  }

  // Identical follow-up report within 5 min is deduplicated without incrementing quota
  const dup = await ingestReport({
    ownerId: 'test-owner-upstash',
    tier: 'free',
    rawPayload: { projectName: 'free-app', totalDeps: 35, vulnCount: 0, hiddenDepCount: 0, riskScore: 10 },
  });
  assert.equal(dup.ok, true);
  if (dup.ok) {
    assert.equal((dup.response as { deduplicated?: boolean }).deduplicated, true);
  }
});
