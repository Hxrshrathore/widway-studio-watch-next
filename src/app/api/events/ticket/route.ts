import { NextResponse } from 'next/server';
import { issueSseTicket } from '@/server/hub.ts';
import { requireCaller } from '@/server/http.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const ticket = await issueSseTicket(auth.caller);
  return NextResponse.json({ ticket, expiresInSeconds: 60 });
}
