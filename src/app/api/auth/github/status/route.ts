import { NextResponse } from 'next/server';
import { getGitHubSessionFromReq } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const ghSession = await getGitHubSessionFromReq(req);
  const configured = Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
  return NextResponse.json({
    connected: Boolean(ghSession),
    configured,
    user: ghSession?.user || null,
  });
}
