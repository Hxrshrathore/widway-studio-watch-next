import { NextResponse } from 'next/server';
import { updateAlertSettings } from '@/server/hub.ts';
import { parseJsonBody, requireCaller } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(req: Request) {
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const body = await parseJsonBody(req);
  const settings = await updateAlertSettings(auth.caller.uid, body, auth.caller.email);
  return NextResponse.json({ settings });
}
