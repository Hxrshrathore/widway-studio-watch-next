import { NextResponse } from 'next/server';
import { listRepoBranches } from '@/server/github.ts';
import { requireGitHubSession } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, context: { params: Promise<{ owner: string; repo: string }> }) {
  const gh = await requireGitHubSession(req);
  if ('response' in gh) return gh.response;
  try {
    const { owner, repo } = await context.params;
    const branches = await listRepoBranches(gh.session.accessToken, owner, repo);
    return NextResponse.json({ branches });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch branches.' },
      { status: 400 }
    );
  }
}
