import { NextResponse } from 'next/server';
import { getRequestOrigin } from '@/server/http.ts';
import { listRegistrySummary } from '@/server/npmRegistry.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const origin = getRequestOrigin(req);
  const packages = listRegistrySummary().map((p) => ({
    ...p,
    tarballUrl: `${origin}/registry/${p.name}/-/${p.filename}`,
    packumentUrl: `${origin}/registry/${p.name}`,
  }));
  return NextResponse.json({
    registryUrl: `${origin}/registry/`,
    total: packages.length,
    packages,
  });
}
