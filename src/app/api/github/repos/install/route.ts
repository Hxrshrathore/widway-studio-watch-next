import { NextResponse } from 'next/server';
import { commitInstallToBranch } from '@/server/github.ts';
import { getUserPlan } from '@/server/hub.ts';
import { buildGitHubCaller, enforceRateLimit, parseJsonBody, requireGitHubSession } from '@/server/http.ts';
import { canUseFeature } from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'scan', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  const gh = await requireGitHubSession(req);
  if ('response' in gh) return gh.response;

  try {
    const caller = await buildGitHubCaller(req);
    if (!caller) {
      return NextResponse.json({ error: 'Unable to resolve GitHub account identity.' }, { status: 401 });
    }
    const ownerPlan = await getUserPlan(caller.uid);
    if (!canUseFeature(ownerPlan.tier, 'aiGitHubAutoInstall')) {
      return NextResponse.json(
        {
          error: 'AI GitHub one-click branch installer is a Pro feature ($14.97/month, or 20% off annual). Upgrade to unlock.',
          upgradeTo: 'pro',
        },
        { status: 403 }
      );
    }

    const body = await parseJsonBody<{
      owner?: unknown;
      repo?: unknown;
      branch?: unknown;
      files?: unknown;
      mode?: unknown;
      commitMessage?: unknown;
      prTitle?: unknown;
      prBody?: unknown;
    }>(req);

    if (typeof body.owner !== 'string' || typeof body.repo !== 'string' || typeof body.branch !== 'string') {
      return NextResponse.json({ error: 'owner, repo, and branch are required.' }, { status: 400 });
    }
    const result = await commitInstallToBranch(
      gh.session.accessToken,
      body.owner,
      body.repo,
      body.branch,
      Array.isArray(body.files)
        ? (body.files as Array<{ path: string; content: string; existingSha?: string | null }>)
        : [],
      {
        mode: body.mode === 'direct' ? 'direct' : 'pr',
        commitMessage:
          typeof body.commitMessage === 'string' && body.commitMessage.trim()
            ? body.commitMessage
            : 'chore: install @wideway-studio/next-watch',
        prTitle: typeof body.prTitle === 'string' ? body.prTitle : undefined,
        prBody: typeof body.prBody === 'string' ? body.prBody : undefined,
      }
    );
    return NextResponse.json({ result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to install watcher on GitHub branch.' },
      { status: 400 }
    );
  }
}
