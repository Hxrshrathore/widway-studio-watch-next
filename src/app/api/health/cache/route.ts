import { NextResponse } from 'next/server';
import { getDeploymentMode, isNeonConfigured, isUpstashConfigured } from '@/server/config.ts';
import { isEmailProviderConfigured } from '@/server/hub.ts';
import { getCacheHealth } from '@/server/registry.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    ok: true,
    cache: getCacheHealth(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    emailProviderConfigured: isEmailProviderConfigured(),
    upstashConfigured: isUpstashConfigured(),
    neonConfigured: isNeonConfigured(),
    deploymentMode: getDeploymentMode(),
  });
}
