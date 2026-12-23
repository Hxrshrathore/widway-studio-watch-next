import { NextResponse } from 'next/server';
import { approveDeviceLogin } from '@/server/hub.ts';
import { enforceRateLimit, parseJsonBody, requireCaller } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'cli', limit: 30, windowSeconds: 60 });
  if (limited) return limited;

  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  const body = await parseJsonBody<{ userCode?: unknown }>(req);
  const userCode = typeof body.userCode === 'string' ? body.userCode : '';
  if (!userCode.trim()) {
    return NextResponse.json({ error: 'Device code is required.' }, { status: 400 });
  }
  const result = await approveDeviceLogin(userCode, caller.uid, caller.email);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, prefix: result.prefix, email: caller.email });
}
