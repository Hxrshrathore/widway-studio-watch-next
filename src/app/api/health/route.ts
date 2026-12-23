import { NextResponse } from 'next/server';
import {
  getDefaultPlanForDeployment,
  getDefaultReportingModeForDeployment,
  getDeploymentMode,
  isNeonConfigured,
  isPreviewAuthAllowed,
  isUpstashConfigured,
} from '@/server/config.ts';
import { isEmailProviderConfigured } from '@/server/hub.ts';
import { getCacheHealth } from '@/server/registry.ts';
import { getBillingStatus } from '@/server/storage/billing.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    ok: true,
    deploymentMode: getDeploymentMode(),
    defaultPlan: getDefaultPlanForDeployment(),
    defaultReportingMode: getDefaultReportingModeForDeployment(),
    upstashConfigured: isUpstashConfigured(),
    neonConfigured: isNeonConfigured(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    emailProviderConfigured: isEmailProviderConfigured(),
    previewAuthAllowed: isPreviewAuthAllowed(),
    billing: getBillingStatus(),
    cache: getCacheHealth(),
  });
}
