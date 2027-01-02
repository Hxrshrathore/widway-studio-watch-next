import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BILLING_CYCLE,
  DEFAULT_PLAN_TIER,
  DEFAULT_REPORTING_MODE,
  canUseFeature,
  checkQuota,
  computePlanPrice,
  getPlanDefinition,
  normalizeBillingCycle,
  normalizePlanTier,
  normalizeReportingMode,
} from './plans.ts';

test('defaults SaaS to free tier, monthly cycle, and upstash reporting mode (with legacy alias normalization)', () => {
  assert.equal(DEFAULT_PLAN_TIER, 'free');
  assert.equal(DEFAULT_BILLING_CYCLE, 'monthly');
  assert.equal(DEFAULT_REPORTING_MODE, 'upstash');
  assert.equal(normalizePlanTier('unknown'), 'free');
  assert.equal(normalizePlanTier('free'), 'free');
  assert.equal(normalizePlanTier('pro'), 'pro');
  assert.equal(normalizePlanTier('selfhost'), 'selfhost');
  assert.equal(normalizeBillingCycle('annual'), 'annual');
  assert.equal(normalizeBillingCycle('bogus'), 'monthly');
  assert.equal(normalizeReportingMode('invalid', 'pro'), 'neon');
  assert.equal(normalizeReportingMode('invalid', 'free'), 'upstash');
  assert.equal(normalizeReportingMode('dummy-neon'), 'neon');
  assert.equal(normalizeReportingMode('dummy-upstash'), 'upstash');
});

test('enforces zero-fixed-cost Free and Pro limits with 2 basic MCP tools on Free', () => {
  assert.equal(checkQuota({ tier: 'free', resource: 'projects', currentCount: 2 }).allowed, true);
  assert.equal(checkQuota({ tier: 'free', resource: 'projects', currentCount: 2 }).remaining, 1);

  const repoBlocked = checkQuota({ tier: 'free', resource: 'projects', currentCount: 3 });
  assert.equal(repoBlocked.allowed, false);
  assert.equal(repoBlocked.limit, 3);
  assert.equal(repoBlocked.upgradeTo, 'pro');

  assert.equal(checkQuota({ tier: 'free', resource: 'apiKeys', currentCount: 1 }).allowed, false);
  assert.equal(checkQuota({ tier: 'free', resource: 'publishedPackages', currentCount: 1 }).allowed, false);
  assert.equal(checkQuota({ tier: 'free', resource: 'dailyReports', currentCount: 25 }).allowed, false);

  const aiAllowed = checkQuota({ tier: 'free', resource: 'dailyAiCalls', currentCount: 1 });
  assert.equal(aiAllowed.allowed, true);
  const aiBlocked = checkQuota({ tier: 'free', resource: 'dailyAiCalls', currentCount: 2 });
  assert.equal(aiBlocked.allowed, false);
  assert.equal(aiBlocked.upgradeTo, 'pro');

  assert.equal(getPlanDefinition('free').limits.retentionDays, 3);
  assert.equal(getPlanDefinition('free').limits.mcpToolsLimit, 2);
  assert.equal(canUseFeature('free', 'aiBatchPlanner'), false);
  assert.equal(canUseFeature('free', 'aiGitHubAutoInstall'), false);
  assert.equal(canUseFeature('free', 'mcpServerAccess'), true);
  assert.equal(canUseFeature('free', 'mcpAdvancedTools'), false);

  const proLimits = getPlanDefinition('pro').limits;
  assert.equal(proLimits.dailyAiCallsLimit, 50);
  assert.equal(proLimits.dailyReportsLimit, 1000);
  assert.equal(proLimits.mcpToolsLimit, null);
  assert.equal(canUseFeature('pro', 'aiBatchPlanner'), true);
  assert.equal(canUseFeature('pro', 'aiGitHubAutoInstall'), true);
  assert.equal(canUseFeature('pro', 'mcpServerAccess'), true);
  assert.equal(canUseFeature('pro', 'mcpAdvancedTools'), true);
});

test('computes Pro $14.97/month and exact 20% annual discount', () => {
  const proPlan = getPlanDefinition('pro');
  assert.equal(proPlan.priceMonthly, 14.97);
  assert.equal(proPlan.annualDiscountPercent, 20);
  assert.equal(proPlan.defaultReportingMode, 'neon');

  const monthly = computePlanPrice('pro', 'monthly');
  assert.equal(monthly.effectiveMonthly, 14.97);
  assert.equal(monthly.effectiveMonthlyLabel, '$14.97');
  assert.equal(monthly.annualSavings, 0);

  const annual = computePlanPrice('pro', 'annual');
  assert.equal(annual.discountPercent, 20);
  assert.equal(annual.effectiveMonthly, 11.98);
  assert.equal(annual.effectiveMonthlyLabel, '$11.98');
  assert.equal(annual.annualTotal, 143.71);
  assert.equal(annual.annualTotalLabel, '$143.71');
  assert.equal(annual.annualSavings, 35.93);
});
