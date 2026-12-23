import { NextResponse } from 'next/server';
import { askWidwayAi, type SnapshotContextInput } from '@/server/ai.ts';
import { getDailyAiCount, getUserPlan, incrementDailyAiCount } from '@/server/hub.ts';
import { enforceRateLimit, parseJsonBody, requireCaller } from '@/server/http.ts';
import { checkQuota } from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'ai', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  try {
    const plan = await getUserPlan(caller.uid);
    const quota = checkQuota({
      tier: plan.tier,
      resource: 'dailyAiCalls',
      currentCount: await getDailyAiCount(caller.uid),
    });
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `Daily AI limit reached (${quota.limit}/day on Free plan). Upgrade to Pro ($14.97/month, 20% off annual) for 500 AI calls/day.`,
          upgradeTo: quota.upgradeTo,
          quota,
        },
        { status: 429 }
      );
    }

    const body = await parseJsonBody<{ question?: unknown; snapshots?: unknown }>(req);
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    const snapshots = Array.isArray(body.snapshots) ? (body.snapshots as SnapshotContextInput[]) : [];
    if (!question) {
      return NextResponse.json({ error: 'A question is required.' }, { status: 400 });
    }
    if (snapshots.length === 0) {
      return NextResponse.json({ error: 'At least one scan snapshot is required.' }, { status: 400 });
    }
    const result = await askWidwayAi(question, snapshots);
    await incrementDailyAiCount(caller.uid);
    return NextResponse.json({ result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'next-watch AI query failed.';
    return NextResponse.json({ error: message }, { status: message.includes('GEMINI_API_KEY') ? 503 : 502 });
  }
}
