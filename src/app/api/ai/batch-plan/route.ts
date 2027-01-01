import { NextResponse } from 'next/server';
import { generateBatchUpgradePlan, type SnapshotContextInput } from '@/server/ai.ts';
import { getUserPlan, refundDailyAiCount, reserveDailyAiCall } from '@/server/hub.ts';
import { enforceRateLimit, parseJsonBody, requireCaller } from '@/server/http.ts';
import { canUseFeature } from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'ai', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  let reserved = false;
  try {
    const body = await parseJsonBody<{ snapshot?: SnapshotContextInput }>(req);
    const snapshot = body.snapshot;
    if (!snapshot || !Array.isArray(snapshot.nodes) || !snapshot.summary) {
      return NextResponse.json({ error: 'A valid scan snapshot is required.' }, { status: 400 });
    }
    const plan = await getUserPlan(caller.uid);
    if (!canUseFeature(plan.tier, 'aiBatchPlanner')) {
      return NextResponse.json(
        {
          error: 'AI Batch Upgrade Planner is a Pro feature ($14.97/month, or 20% off annual). Upgrade in Developer Hub to unlock.',
          upgradeTo: 'pro',
        },
        { status: 403 }
      );
    }
    const quota = await reserveDailyAiCall(caller.uid, plan.tier);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: `Daily AI limit reached (${quota.limit}/day).`, quota },
        { status: 429 }
      );
    }
    reserved = true;
    const upgradePlan = await generateBatchUpgradePlan(snapshot);
    return NextResponse.json({ plan: upgradePlan });
  } catch (err) {
    if (reserved) await refundDailyAiCount(caller.uid).catch(() => {});
    const message = err instanceof Error ? err.message : 'Batch upgrade plan generation failed.';
    return NextResponse.json({ error: message }, { status: message.includes('GEMINI_API_KEY') ? 503 : 502 });
  }
}
