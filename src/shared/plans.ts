export type PlanTier = 'selfhost' | 'free' | 'pro';
export type BillingCycle = 'monthly' | 'annual';
export type ReportingMode = 'selfhost' | 'upstash' | 'neon';

export const ANNUAL_DISCOUNT_PERCENT = 20;

export interface PlanLimits {
  /** null means unlimited */
  maxProjects: number | null;
  maxApiKeys: number | null;
  maxPublishedPackages: number | null;
  dailyReportsLimit: number | null;
  dailyAiCallsLimit: number | null;
  retentionDays: number;
  aiBatchPlanner: boolean;
  aiGitHubAutoInstall: boolean;
  mcpServerAccess: boolean;
  mcpAdvancedTools: boolean;
}

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  tagline: string;
  priceMonthly: number;
  priceLabel: string;
  annualDiscountPercent: number;
  defaultReportingMode: ReportingMode;
  reportingLabel: string;
  reportingStatus: 'active-local' | 'active-cloud';
  badge: string | null;
  limits: PlanLimits;
  features: string[];
}

export interface ComputedPlanPrice {
  billingCycle: BillingCycle;
  effectiveMonthly: number;
  effectiveMonthlyLabel: string;
  annualTotal: number;
  annualTotalLabel: string;
  annualSavings: number;
  annualSavingsLabel: string;
  discountPercent: number;
}

/** SaaS default is Free (Upstash Redis). Set DEPLOYMENT_MODE=selfhost for self-hosted default. */
export const DEFAULT_PLAN_TIER: PlanTier = 'free';
export const DEFAULT_BILLING_CYCLE: BillingCycle = 'monthly';
export const DEFAULT_REPORTING_MODE: ReportingMode = 'upstash';

export const PLAN_DEFINITIONS: Record<PlanTier, PlanDefinition> = {
  selfhost: {
    id: 'selfhost',
    name: 'Self-Host',
    tagline: 'Open-source local-first mode for your own infrastructure and CI.',
    priceMonthly: 0,
    priceLabel: '$0',
    annualDiscountPercent: 0,
    defaultReportingMode: 'selfhost',
    reportingLabel: 'Local / Self-Host store',
    reportingStatus: 'active-local',
    badge: 'Self-Host',
    limits: {
      maxProjects: null,
      maxApiKeys: null,
      maxPublishedPackages: null,
      dailyReportsLimit: null,
      dailyAiCallsLimit: null,
      retentionDays: 365,
      aiBatchPlanner: true,
      aiGitHubAutoInstall: true,
      mcpServerAccess: true,
      mcpAdvancedTools: true,
    },
    features: [
      'Full npm-compatible registry (/registry/)',
      'Unlimited local repositories & scans',
      'Full MCP server (all 8 tools) with local API keys',
      'No external database or Redis required',
      'Bring your own GEMINI_API_KEY & RESEND_API_KEY',
    ],
  },
  free: {
    id: 'free',
    name: 'Free',
    tagline: 'Try next-depwatcher on up to 3 personal repositories with essential scans.',
    priceMonthly: 0,
    priceLabel: '$0',
    annualDiscountPercent: 0,
    defaultReportingMode: 'upstash',
    reportingLabel: 'Upstash Redis (3-day TTL)',
    reportingStatus: 'active-cloud',
    badge: 'Default',
    limits: {
      maxProjects: 3,
      maxApiKeys: 1,
      maxPublishedPackages: 1,
      dailyReportsLimit: 25,
      dailyAiCallsLimit: 2,
      retentionDays: 3,
      aiBatchPlanner: false,
      aiGitHubAutoInstall: false,
      mcpServerAccess: false,
      mcpAdvancedTools: false,
    },
    features: [
      'Up to 3 connected repositories',
      '1 scoped API key & 1 published package',
      'Limited AI: 2 grounded requests / day',
      '25 dependency reports / day (3-day history)',
      'Basic email & in-app vulnerability alerts',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    tagline: 'Unlimited repos, full AI remediation, and exclusive MCP coding-agent server.',
    priceMonthly: 14.97,
    priceLabel: '$14.97',
    annualDiscountPercent: ANNUAL_DISCOUNT_PERCENT,
    defaultReportingMode: 'neon',
    reportingLabel: 'NeonDB Postgres (90-day retention)',
    reportingStatus: 'active-cloud',
    badge: 'Best Value',
    limits: {
      maxProjects: null,
      maxApiKeys: 25,
      maxPublishedPackages: 100,
      dailyReportsLimit: 10000,
      dailyAiCallsLimit: 500,
      retentionDays: 90,
      aiBatchPlanner: true,
      aiGitHubAutoInstall: true,
      mcpServerAccess: true,
      mcpAdvancedTools: true,
    },
    features: [
      'Unlimited connected repositories',
      'MCP server unlocked (all 8 coding-agent tools)',
      'Full AI suite: 500 requests / day + Batch Upgrade Planner',
      'AI GitHub one-click branch installer & PR planner',
      '25 API keys, 100 packages & 10,000 reports / day',
      '90-day durable retention in NeonDB Postgres',
    ],
  },
};

export const PLAN_LIST: readonly PlanDefinition[] = [
  PLAN_DEFINITIONS.free,
  PLAN_DEFINITIONS.pro,
  PLAN_DEFINITIONS.selfhost,
];

export const REPORTING_ADAPTER_META: Record<
  ReportingMode,
  {
    id: ReportingMode;
    label: string;
    description: string;
    envVars: string[];
  }
> = {
  selfhost: {
    id: 'selfhost',
    label: 'Self-Host (Local Store)',
    description: 'Stores reports and workspace state locally on disk without external cloud services.',
    envVars: [],
  },
  upstash: {
    id: 'upstash',
    label: 'Upstash Redis (Free Tier)',
    description: 'Low-latency Redis storage with automatic 3-day TTL and sliding-window rate limits.',
    envVars: ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
  },
  neon: {
    id: 'neon',
    label: 'NeonDB Postgres (Pro Tier)',
    description: 'Durable serverless Postgres storage with 90-day snapshot and report retention.',
    envVars: ['NEON_DATABASE_URL'],
  },
};

function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function formatMoney(n: number): string {
  return n === 0 ? '$0' : `$${n.toFixed(2)}`;
}

export function computePlanPrice(tier: PlanTier, billingCycle: BillingCycle): ComputedPlanPrice {
  const plan = getPlanDefinition(tier);
  if (plan.priceMonthly <= 0 || billingCycle === 'monthly' || plan.annualDiscountPercent <= 0) {
    const annualFull = roundMoney(plan.priceMonthly * 12);
    return {
      billingCycle,
      effectiveMonthly: plan.priceMonthly,
      effectiveMonthlyLabel: formatMoney(plan.priceMonthly),
      annualTotal: annualFull,
      annualTotalLabel: formatMoney(annualFull),
      annualSavings: 0,
      annualSavingsLabel: '$0',
      discountPercent: 0,
    };
  }
  const multiplier = 1 - plan.annualDiscountPercent / 100;
  const fullYear = roundMoney(plan.priceMonthly * 12);
  const annualTotal = roundMoney(fullYear * multiplier);
  const effectiveMonthly = roundMoney(plan.priceMonthly * multiplier);
  const annualSavings = roundMoney(fullYear - annualTotal);
  return {
    billingCycle: 'annual',
    effectiveMonthly,
    effectiveMonthlyLabel: formatMoney(effectiveMonthly),
    annualTotal,
    annualTotalLabel: formatMoney(annualTotal),
    annualSavings,
    annualSavingsLabel: formatMoney(annualSavings),
    discountPercent: plan.annualDiscountPercent,
  };
}

export function normalizePlanTier(raw: unknown, fallback: PlanTier = DEFAULT_PLAN_TIER): PlanTier {
  if (raw === 'free' || raw === 'pro' || raw === 'selfhost') return raw;
  return fallback;
}

export function normalizeBillingCycle(raw: unknown): BillingCycle {
  if (raw === 'annual' || raw === 'monthly') return raw;
  return DEFAULT_BILLING_CYCLE;
}

export function normalizeReportingMode(raw: unknown, fallbackTier: PlanTier = DEFAULT_PLAN_TIER): ReportingMode {
  if (raw === 'selfhost') return 'selfhost';
  if (raw === 'upstash' || raw === 'dummy-upstash') return 'upstash';
  if (raw === 'neon' || raw === 'dummy-neon') return 'neon';
  return PLAN_DEFINITIONS[fallbackTier].defaultReportingMode;
}

export function getPlanDefinition(tier: PlanTier): PlanDefinition {
  return PLAN_DEFINITIONS[tier] || PLAN_DEFINITIONS.free;
}

export type QuotaResource = 'projects' | 'apiKeys' | 'publishedPackages' | 'dailyReports' | 'dailyAiCalls';

export interface QuotaCheckInput {
  tier: PlanTier;
  resource: QuotaResource;
  currentCount: number;
}

export interface QuotaCheckResult {
  allowed: boolean;
  limit: number | null;
  current: number;
  remaining: number | null;
  upgradeTo: PlanTier | null;
}

export function checkQuota({ tier, resource, currentCount }: QuotaCheckInput): QuotaCheckResult {
  const plan = getPlanDefinition(tier);
  const safeCurrent = Math.max(0, Math.floor(currentCount));
  const limitMap: Record<QuotaResource, number | null> = {
    projects: plan.limits.maxProjects,
    apiKeys: plan.limits.maxApiKeys,
    publishedPackages: plan.limits.maxPublishedPackages,
    dailyReports: plan.limits.dailyReportsLimit,
    dailyAiCalls: plan.limits.dailyAiCallsLimit,
  };
  const limit = limitMap[resource];
  if (limit === null) {
    return { allowed: true, limit: null, current: safeCurrent, remaining: null, upgradeTo: null };
  }
  const allowed = safeCurrent < limit;
  return {
    allowed,
    limit,
    current: safeCurrent,
    remaining: Math.max(0, limit - safeCurrent),
    upgradeTo: allowed ? null : tier === 'free' ? 'pro' : null,
  };
}

export type GatedFeature = 'aiBatchPlanner' | 'aiGitHubAutoInstall' | 'mcpServerAccess' | 'mcpAdvancedTools';

export function canUseFeature(tier: PlanTier, feature: GatedFeature): boolean {
  return Boolean(getPlanDefinition(tier).limits[feature]);
}
