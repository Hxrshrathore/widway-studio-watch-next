import { NextResponse } from 'next/server';
import { getUserPlan } from '@/server/hub.ts';
import { enforceRateLimit, parseJsonBody, requireCaller } from '@/server/http.ts';
import { ingestReport } from '@/server/reporting.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'report', limit: 60, windowSeconds: 60 });
  if (limited) return limited;

  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  const userPlan = await getUserPlan(caller.uid);
  const rawPayload = await parseJsonBody(req);
  const result = await ingestReport({ ownerId: caller.uid, tier: userPlan.tier, rawPayload });
  if ('error' in result) {
    return NextResponse.json(
      { error: result.error, quota: 'quota' in result ? result.quota : undefined },
      { status: result.status }
    );
  }
  return NextResponse.json(result.response, { status: result.status });
}
