import { NextResponse } from 'next/server';
import { getDefaultPlanForDeployment, getDefaultReportingModeForDeployment } from '@/server/config.ts';
import { getRequestOrigin } from '@/server/http.ts';
import { getAllPackages } from '@/server/npmRegistry.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const pkgs = getAllPackages();
  return NextResponse.json({
    service: 'next-watch npm Registry',
    protocol: 'npm-v1',
    defaultPlan: getDefaultPlanForDeployment(),
    defaultReportingMode: getDefaultReportingModeForDeployment(),
    packagesCount: pkgs.length,
    registryUrl: `${getRequestOrigin(req)}/registry/`,
    endpoints: {
      ping: '/registry/-/ping',
      search: '/registry/-/v1/search?text=next-watch',
      whoami: '/registry/-/whoami',
      report: '/api/v1/report',
    },
  });
}
