import { NextResponse } from 'next/server';
import { sendManualAlertEmail } from '@/server/hub.ts';
import { parseJsonBody, requireCaller } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;
  const body = await parseJsonBody<{ to?: unknown }>(req);
  const target =
    typeof body.to === 'string' && body.to.includes('@') ? body.to.trim().slice(0, 254) : caller.email;
  const notification = await sendManualAlertEmail(
    caller.uid,
    caller.email,
    target,
    '[next-watch Test] Dependency alert channel connected',
    `Hello,\n\nYour next-watch notification channel is active for ${target}.\nWhenever @wideway-studio/next-watch detects new vulnerabilities or hidden dependencies in a connected repo, alerts will be dispatched here.\n`
  );
  return NextResponse.json({ notification });
}
