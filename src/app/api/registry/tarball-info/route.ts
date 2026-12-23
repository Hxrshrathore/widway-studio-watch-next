import { NextResponse } from 'next/server';
import { isEmailProviderConfigured } from '@/server/hub.ts';
import { getRequestOrigin } from '@/server/http.ts';
import { buildPackageTarball } from '@/server/tarball.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const tb = buildPackageTarball();
  const origin = getRequestOrigin(req);
  return NextResponse.json({
    name: tb.name,
    version: tb.version,
    size: tb.size,
    shasum: tb.shasum,
    integrity: tb.integrity,
    files: tb.files,
    registryUrl: `${origin}/registry/`,
    tarballUrl: `${origin}/registry/@wideway-studio/next-watch/-/@wideway-studio/next-watch-${tb.version}.tgz`,
    emailProviderConfigured: isEmailProviderConfigured(),
  });
}
