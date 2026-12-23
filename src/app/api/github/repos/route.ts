import { NextResponse } from 'next/server';
import { listUserRepos } from '@/server/github.ts';
import { requireGitHubSession } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const gh = await requireGitHubSession(req);
  if ('response' in gh) return gh.response;
  try {
    const repos = await listUserRepos(gh.session.accessToken);
    return NextResponse.json({ repos });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to list GitHub repositories.' },
      { status: 502 }
    );
  }
}
