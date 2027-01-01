import { NextResponse } from 'next/server';
import { generateAiInstallPlan } from '@/server/github.ts';
import { getUserPlan, refundDailyAiCount, reserveDailyAiCall } from '@/server/hub.ts';
import { buildGitHubCaller, enforceRateLimit, getRequestOrigin, parseJsonBody, requireGitHubSession } from '@/server/http.ts';
import { canUseFeature } from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'ai', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  const gh = await requireGitHubSession(req);
  if ('response' in gh) return gh.response;

  let reserved = false;
  let ownerUid: string | null = null;
  try {
    const caller = await buildGitHubCaller(req);
    if (!caller) {
      return NextResponse.json({ error: 'Unable to resolve GitHub account identity.' }, { status: 401 });
    }
    ownerUid = caller.uid;
    const body = await parseJsonBody<{ owner?: unknown; repo?: unknown; branch?: unknown }>(req);
    if (typeof body.owner !== 'string' || typeof body.repo !== 'string' || typeof body.branch !== 'string') {
      return NextResponse.json({ error: 'owner, repo, and branch are required.' }, { status: 400 });
    }
    const ownerPlan = await getUserPlan(caller.uid);
    if (!canUseFeature(ownerPlan.tier, 'aiGitHubAutoInstall')) {
      return NextResponse.json(
        {
          error: 'AI GitHub one-click install planner is a Pro feature ($14.97/month, or 20% off annual). Upgrade to unlock.',
          upgradeTo: 'pro',
        },
        { status: 403 }
      );
    }
    const aiQuota = await reserveDailyAiCall(caller.uid, ownerPlan.tier);
    if (!aiQuota.allowed) {
      return NextResponse.json(
        { error: `Daily AI limit reached (${aiQuota.limit}/day).`, quota: aiQuota },
        { status: 429 }
      );
    }
    reserved = true;
    const origin = getRequestOrigin(req);
    const plan = await generateAiInstallPlan(
      gh.session.accessToken,
      body.owner,
      body.repo,
      body.branch,
      `${origin}/registry/`
    );
    return NextResponse.json({ plan });
  } catch (err) {
    if (reserved && ownerUid) await refundDailyAiCount(ownerUid).catch(() => {});
    const message = err instanceof Error ? err.message : 'Failed to generate AI install plan.';
    return NextResponse.json({ error: message }, { status: message.includes('GEMINI_API_KEY') ? 503 : 400 });
  }
}
