import { NextResponse } from 'next/server';
import { getRequestOrigin } from '@/server/http.ts';
import { listDeprecatedAliases, listRegistrySummaryAsync } from '@/server/npmRegistry.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const origin = getRequestOrigin(req);
  const packages = (await listRegistrySummaryAsync()).map((p) => ({
    ...p,
    tarballUrl: `${origin}/registry/${p.name}/-/${p.filename}`,
    packumentUrl: `${origin}/registry/${p.name}`,
  }));
  const deprecatedPackages = listDeprecatedAliases().map((p) => ({
    ...p,
    tarballUrl: `${origin}/registry/${p.name}/-/${p.filename}`,
    packumentUrl: `${origin}/registry/${p.name}`,
  }));
  return NextResponse.json({
    registryUrl: `${origin}/registry/`,
    total: packages.length,
    packages,
    deprecatedPackages,
  });
}
