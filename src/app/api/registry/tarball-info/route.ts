import { NextResponse } from 'next/server';
import { isEmailProviderConfigured } from '@/server/hub.ts';
import { getRequestOrigin } from '@/server/http.ts';
import { DEPRECATED_LEGACY_PKG_NAME, DEPRECATION_MESSAGE } from '@/server/npmRegistry.ts';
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
    tarballUrl: `${origin}/registry/next-depwatcher/-/next-depwatcher-${tb.version}.tgz`,
    replaces: DEPRECATED_LEGACY_PKG_NAME,
    deprecationNotice: DEPRECATION_MESSAGE,
    emailProviderConfigured: isEmailProviderConfigured(),
  });
}
