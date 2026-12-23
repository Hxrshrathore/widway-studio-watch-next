import { NextResponse } from 'next/server';
import { getCookieOptions, isAllowedRequestOrigin } from '@/server/config.ts';
import { getCookieValue } from '@/server/http.ts';
import { SESSION_COOKIE_NAME, deleteSession } from '@/server/oauthHelpers.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const origin = req.headers.get('origin');
  if (origin && !isAllowedRequestOrigin(origin, req)) {
    return NextResponse.json({ error: 'Forbidden origin' }, { status: 403 });
  }
  const sid = getCookieValue(req, SESSION_COOKIE_NAME);
  await deleteSession(sid);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    ...getCookieOptions(req, '/'),
    maxAge: 0,
  });
  return res;
}
