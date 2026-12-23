import { NextResponse } from 'next/server';
import { createApiKey, getUserPlan, listApiKeys } from '@/server/hub.ts';
import { parseJsonBody, requireCaller } from '@/server/http.ts';
import { checkQuota } from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  const plan = await getUserPlan(caller.uid);
  const existingKeys = await listApiKeys(caller.uid);
  const activeKeyCount = existingKeys.filter((k) => !k.revoked).length;
  const quota = checkQuota({
    tier: plan.tier,
    resource: 'apiKeys',
    currentCount: activeKeyCount,
  });
  if (!quota.allowed) {
    return NextResponse.json(
      {
        error: `API key limit reached (${quota.limit} active keys on ${plan.tier} plan). Upgrade to Pro for up to 25 keys.`,
        quota,
      },
      { status: 429 }
    );
  }

  const body = await parseJsonBody<{ label?: unknown }>(req);
  const label = typeof body.label === 'string' ? body.label : 'Next.js Watcher Token';
  const created = await createApiKey(caller.uid, caller.email, label);
  return NextResponse.json(created);
}
