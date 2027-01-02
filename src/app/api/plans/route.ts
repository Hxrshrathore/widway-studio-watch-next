import { NextResponse } from 'next/server';
import {
  getDefaultPlanForDeployment,
  getDefaultReportingModeForDeployment,
  getDeploymentMode,
} from '@/server/config.ts';
import { getLiveFoundingOfferStatus } from '@/server/coupons.ts';
import { getEnvAdapterStatus } from '@/server/reporting.ts';
import { getBillingStatus } from '@/server/storage/billing.ts';
import {
  ANNUAL_DISCOUNT_PERCENT,
  DEFAULT_BILLING_CYCLE,
  PLAN_LIST,
  REPORTING_ADAPTER_META,
  computePlanPrice,
} from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const foundingOffer = await getLiveFoundingOfferStatus();
  return NextResponse.json({
    deploymentMode: getDeploymentMode(),
    defaultPlan: getDefaultPlanForDeployment(),
    defaultBillingCycle: DEFAULT_BILLING_CYCLE,
    defaultReportingMode: getDefaultReportingModeForDeployment(),
    annualDiscountPercent: ANNUAL_DISCOUNT_PERCENT,
    foundingOffer,
    plans: PLAN_LIST.map((p) => ({
      ...p,
      pricing: {
        monthly: computePlanPrice(p.id, 'monthly'),
        annual: computePlanPrice(p.id, 'annual'),
      },
    })),
    reportingAdapters: REPORTING_ADAPTER_META,
    envStatus: getEnvAdapterStatus(),
    billing: getBillingStatus(),
  });
}
