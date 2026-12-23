import { NextResponse } from 'next/server';
import { getCookieOptions } from '@/server/config.ts';
import { enforceRateLimit } from '@/server/http.ts';
import { STATE_COOKIE_NAME, createOAuthState, getRedirectUri } from '@/server/oauthHelpers.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_SCOPE = 'repo read:user user:email';

export async function GET(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'auth', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.json(
      { error: 'GitHub OAuth is not configured yet. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in server environment.' },
      { status: 500 }
    );
  }

  const { state, nonce } = await createOAuthState();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback', req),
    response_type: 'code',
    scope: GITHUB_SCOPE,
    state,
  });

  const res = NextResponse.json({ url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}` });
  res.cookies.set(STATE_COOKIE_NAME, nonce, {
    ...getCookieOptions(req, '/auth/callback'),
    maxAge: 10 * 60,
  });
  return res;
}
