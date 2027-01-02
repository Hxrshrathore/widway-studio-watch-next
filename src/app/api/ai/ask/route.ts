import { NextResponse } from 'next/server';
import { askWidwayAi, type SnapshotContextInput } from '@/server/ai.ts';
import { getUserPlan, refundDailyAiCount, reserveDailyAiCall } from '@/server/hub.ts';
import { enforceRateLimit, parseJsonBody, requireCaller } from '@/server/http.ts';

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
    const body = await parseJsonBody<{ question?: unknown; snapshots?: unknown }>(req);
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    const snapshots = Array.isArray(body.snapshots) ? (body.snapshots as SnapshotContextInput[]) : [];
    if (!question) {
      return NextResponse.json({ error: 'A question is required.' }, { status: 400 });
    }
    if (snapshots.length === 0) {
      return NextResponse.json({ error: 'At least one scan snapshot is required.' }, { status: 400 });
    }
    const plan = await getUserPlan(caller.uid);
    const quota = await reserveDailyAiCall(caller.uid, plan.tier);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: quota.globalCapHit
            ? 'AI advisory is temporarily paused because today’s global free-tier budget has been reached. Deterministic scans, risk scores, and fix commands remain available.'
            : `Daily AI limit reached (${quota.limit}/day on ${plan.tier === 'pro' ? 'Pro' : 'Free'} plan). Upgrade to Pro ($14.97/month, or $9.99/month Founding Developer offer for the first 25 subscribers) for 50 AI calls/day.`,
          upgradeTo: quota.upgradeTo,
          quota,
        },
        { status: quota.globalCapHit ? 503 : 429 }
      );
    }
    reserved = true;
    const result = await askWidwayAi(question, snapshots);
    return NextResponse.json({ result });
  } catch (err) {
    if (reserved) await refundDailyAiCount(caller.uid).catch(() => {});
    const message = err instanceof Error ? err.message : 'next-depwatcher AI query failed.';
    return NextResponse.json({ error: message }, { status: message.includes('GEMINI_API_KEY') ? 503 : 502 });
  }
}
