import { NextResponse } from 'next/server';
import { getDefaultPlanForDeployment, getDefaultReportingModeForDeployment } from '@/server/config.ts';
import { getRequestOrigin } from '@/server/http.ts';
import {
  DEPRECATED_LEGACY_PKG_NAME,
  DEPRECATION_MESSAGE,
  getAllPackagesAsync,
} from '@/server/npmRegistry.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const pkgs = await getAllPackagesAsync();
  return NextResponse.json({
    service: 'next-depwatcher npm Registry',
    protocol: 'npm-v1',
    defaultPlan: getDefaultPlanForDeployment(),
    defaultReportingMode: getDefaultReportingModeForDeployment(),
    packagesCount: pkgs.length,
    registryUrl: `${getRequestOrigin(req)}/registry/`,
    deprecated: {
      package: DEPRECATED_LEGACY_PKG_NAME,
      replacedBy: 'next-depwatcher',
      message: DEPRECATION_MESSAGE,
    },
    endpoints: {
      ping: '/registry/-/ping',
      search: '/registry/-/v1/search?text=next-depwatcher',
      whoami: '/registry/-/whoami',
      report: '/api/v1/report',
    },
  });
}
