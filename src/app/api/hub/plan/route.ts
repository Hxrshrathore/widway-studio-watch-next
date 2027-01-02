import { NextResponse } from 'next/server';
import { isSelfHostMode, isSimulatedBillingAllowed } from '@/server/config.ts';
import { getLiveFoundingOfferStatus } from '@/server/coupons.ts';
import {
  getDailyAiCount,
  getOwnerProjects,
  getUserPlan,
  listApiKeys,
  updateUserPlan,
} from '@/server/hub.ts';
import { parseJsonBody, requireCaller } from '@/server/http.ts';
import { countPublishedByOwnerAsync } from '@/server/npmRegistry.ts';
import { getDailyReportCount, getEnvAdapterStatus } from '@/server/reporting.ts';
import { getBillingStatus } from '@/server/storage/billing.ts';
import {
  checkQuota,
  computePlanPrice,
  getPlanDefinition,
  normalizeBillingCycle,
  normalizePlanTier,
} from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  const plan = await getUserPlan(caller.uid);
  const planDef = getPlanDefinition(plan.tier);
  const [projects, keys, dailyReports, dailyAiCalls, publishedCount, foundingOffer] = await Promise.all([
    getOwnerProjects(caller.uid),
    listApiKeys(caller.uid),
    getDailyReportCount(caller.uid, plan.tier),
    getDailyAiCount(caller.uid),
    countPublishedByOwnerAsync(caller.uid),
    getLiveFoundingOfferStatus(),
  ]);
  const activeKeyCount = keys.filter((k) => !k.revoked).length;

  return NextResponse.json({
    plan,
    foundingOffer,
    pricing: computePlanPrice(plan.tier, plan.billingCycle),
    features: {
      aiBatchPlanner: planDef.limits.aiBatchPlanner,
      aiGitHubAutoInstall: planDef.limits.aiGitHubAutoInstall,
      mcpServerAccess: planDef.limits.mcpServerAccess,
      mcpAdvancedTools: planDef.limits.mcpAdvancedTools,
    },
    usage: {
      projects: projects.length,
      apiKeys: activeKeyCount,
      publishedPackages: publishedCount,
      dailyReports,
      dailyAiCalls,
    },
    quotas: {
      projects: checkQuota({ tier: plan.tier, resource: 'projects', currentCount: projects.length }),
      apiKeys: checkQuota({ tier: plan.tier, resource: 'apiKeys', currentCount: activeKeyCount }),
      publishedPackages: checkQuota({ tier: plan.tier, resource: 'publishedPackages', currentCount: publishedCount }),
      dailyReports: checkQuota({ tier: plan.tier, resource: 'dailyReports', currentCount: dailyReports }),
      dailyAiCalls: checkQuota({ tier: plan.tier, resource: 'dailyAiCalls', currentCount: dailyAiCalls }),
    },
    envStatus: getEnvAdapterStatus(),
    billing: getBillingStatus(),
  });
}

export async function POST(req: Request) {
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  const body = await parseJsonBody<{ tier?: unknown; billingCycle?: unknown }>(req);
  const curr = await getUserPlan(caller.uid);
  const nextCycle = body.billingCycle !== undefined ? normalizeBillingCycle(body.billingCycle) : curr.billingCycle;

  if (!isSelfHostMode() && body.tier !== undefined) {
    const requestedTier = normalizePlanTier(body.tier, curr.tier);
    if (requestedTier !== curr.tier && !isSimulatedBillingAllowed()) {
      return NextResponse.json(
        {
          error: 'Direct plan switching is disabled in SaaS mode. Complete checkout via Polar or Razorpay (/api/billing/checkout), or set ALLOW_SIMULATED_BILLING=true for staging.',
          billing: getBillingStatus(),
        },
        { status: 403 }
      );
    }
    const updated = await updateUserPlan(caller.uid, {
      tier: requestedTier,
      billingCycle: nextCycle,
      billingProvider: 'simulated',
      email: caller.email,
    });
    return NextResponse.json({
      ok: true,
      simulatedBilling: true,
      plan: updated,
      pricing: computePlanPrice(updated.tier, updated.billingCycle),
      envStatus: getEnvAdapterStatus(),
      billing: getBillingStatus(),
    });
  }

  const updated = await updateUserPlan(caller.uid, { billingCycle: nextCycle, email: caller.email });
  return NextResponse.json({
    ok: true,
    simulatedBilling: false,
    plan: updated,
    pricing: computePlanPrice(updated.tier, updated.billingCycle),
    envStatus: getEnvAdapterStatus(),
    billing: getBillingStatus(),
  });
}
