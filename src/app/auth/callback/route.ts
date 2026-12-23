import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCookieOptions } from '@/server/config.ts';
import { fetchGitHubUser } from '@/server/github.ts';
import { enforceRateLimit, getCookieValue } from '@/server/http.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  getRedirectUri,
  renderOAuthCallbackHtml,
  saveSession,
} from '@/server/oauthHelpers.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';

function htmlResponse(html: string, status: number, req: Request) {
  const res = new NextResponse(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
  res.cookies.set(STATE_COOKIE_NAME, '', {
    ...getCookieOptions(req, '/auth/callback'),
    maxAge: 0,
  });
  return res;
}

export async function GET(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'auth', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  const url = new URL(req.url);
  const error = url.searchParams.get('error') || undefined;
  const code = url.searchParams.get('code') || undefined;
  const state = url.searchParams.get('state') || undefined;
  const stateNonce = getCookieValue(req, STATE_COOKIE_NAME);

  if (error || !code || !(await consumeOAuthState(state, stateNonce))) {
    return htmlResponse(renderOAuthCallbackHtml(false, error || 'Invalid or expired OAuth state'), 400, req);
  }

  try {
    const tokenResp = await fetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: process.env.GITHUB_CLIENT_ID || '',
        client_secret: process.env.GITHUB_CLIENT_SECRET || '',
        code,
        redirect_uri: getRedirectUri('/auth/callback', req),
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
    }

    const ghUser = await fetchGitHubUser(tokenData.access_token);
    const sessionId = crypto.randomBytes(32).toString('hex');
    await saveSession(sessionId, tokenData.access_token, ghUser);

    const res = htmlResponse(renderOAuthCallbackHtml(true), 200, req);
    res.cookies.set(SESSION_COOKIE_NAME, sessionId, {
      ...getCookieOptions(req, '/'),
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    console.error('GitHub OAuth callback error:', err);
    return htmlResponse(renderOAuthCallbackHtml(false, 'Unable to complete GitHub sign-in.'), 500, req);
  }
}
