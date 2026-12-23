import { NextResponse } from 'next/server';
import { generateFixAdvice } from '@/server/ai.ts';
import { getDailyAiCount, getUserPlan, incrementDailyAiCount } from '@/server/hub.ts';
import { enforceRateLimit, parseJsonBody, requireCaller } from '@/server/http.ts';
import { checkQuota } from '@/src/shared/plans.ts';
import type { DependencyNode } from '@/src/shared/types.ts';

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

    const body = await parseJsonBody<{ node?: DependencyNode }>(req);
    const node = body.node;
    if (!node || typeof node.name !== 'string' || typeof node.version !== 'string') {
      return NextResponse.json({ error: 'A valid dependency node is required.' }, { status: 400 });
    }
    const advice = await generateFixAdvice(node);
    await incrementDailyAiCount(caller.uid);
    return NextResponse.json({ advice });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI advisory request failed.';
    return NextResponse.json({ error: message }, { status: message.includes('GEMINI_API_KEY') ? 503 : 502 });
  }
}
