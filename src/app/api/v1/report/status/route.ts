import { NextResponse } from 'next/server';
import { getDefaultReportingModeForDeployment } from '@/server/config.ts';
import { getEnvAdapterStatus } from '@/server/reporting.ts';
import { REPORTING_ADAPTER_META } from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    ok: true,
    defaultMode: getDefaultReportingModeForDeployment(),
    adapters: REPORTING_ADAPTER_META,
    envStatus: getEnvAdapterStatus(),
  });
}
