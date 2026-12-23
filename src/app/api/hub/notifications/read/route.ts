import { NextResponse } from 'next/server';
import { markNotificationRead } from '@/server/hub.ts';
import { parseJsonBody, requireCaller } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const body = await parseJsonBody<{ notificationId?: unknown }>(req);
  const notificationId = typeof body.notificationId === 'string' ? body.notificationId : 'all';
  const updated = await markNotificationRead(auth.caller.uid, notificationId);
  return NextResponse.json({ ok: true, updated });
}
