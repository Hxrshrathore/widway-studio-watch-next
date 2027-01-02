import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getAppUrl, isAllowedRequestOrigin, isNeonConfigured } from './config.ts';
import { resolveUnifiedUserId, verifyCaller, type VerifiedCaller } from './hub.ts';
import { SESSION_COOKIE_NAME, getSession, type GitHubSessionUser } from './oauthHelpers.ts';
import { evaluateRateLimit } from './rateLimit.ts';
import { neonIsUserEmailVerified } from './storage/neon.ts';

export function getRequestOrigin(req: Request): string {
  return getAppUrl(req);
}

export function getCookieValue(req: Request, name: string): string | undefined {
  const header = req.headers.get('cookie');
  if (!header) return undefined;
  const parts = header.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      const v = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    }
  }
  return undefined;
}

export function getClientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return 'unknown';
}

export async function enforceRateLimit(
  req: Request,
  options: { bucket: string; limit: number; windowSeconds: number }
): Promise<NextResponse | null> {
  const decision = await evaluateRateLimit({
    bucket: options.bucket,
    identifier: getClientIp(req),
    limit: options.limit,
    windowSeconds: options.windowSeconds,
  });
  if (!decision.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded for ${options.bucket}. Retry in ${decision.retryAfterSeconds}s.` },
      {
        status: 429,
        headers: {
          'X-RateLimit-Limit': String(decision.limit),
          'X-RateLimit-Remaining': '0',
          'Retry-After': String(decision.retryAfterSeconds),
        },
      }
    );
  }
  return null;
}

export async function getGitHubSessionFromReq(
  req: Request
): Promise<{ accessToken: string; user: GitHubSessionUser } | null> {
  const sid = getCookieValue(req, SESSION_COOKIE_NAME);
  return getSession(sid);
}

export async function buildGitHubCaller(req: Request): Promise<VerifiedCaller | null> {
  const ghSession = await getGitHubSessionFromReq(req);
  if (!ghSession) return null;
  const email = ghSession.user.email || `${ghSession.user.login}@users.noreply.github.com`;
  const uid = await resolveUnifiedUserId({
    provider: 'github',
    providerUid: String(ghSession.user.id),
    fallbackUid: `gh:${ghSession.user.id}`,
    email,
    emailVerified: Boolean(ghSession.user.emailVerified && ghSession.user.email),
    metadata: { login: ghSession.user.login, avatarUrl: ghSession.user.avatarUrl },
  });
  return {
    uid,
    email,
    emailVerified: Boolean(ghSession.user.emailVerified && ghSession.user.email),
    authType: 'github',
  };
}

export async function buildNextAuthCaller(): Promise<VerifiedCaller | null> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    const email = session?.user?.email;
    if (!userId || !email) return null;
    const emailVerified = isNeonConfigured()
      ? await neonIsUserEmailVerified(userId).catch(() => false)
      : false;
    return {
      uid: userId,
      email,
      emailVerified,
      authType: 'nextauth',
    };
  } catch {
    return null;
  }
}

export async function requireCaller(
  req: Request
): Promise<{ caller: VerifiedCaller } | { response: NextResponse }> {
  const authHeader = req.headers.get('authorization') || undefined;
  const previewHeader = req.headers.get('x-widway-preview-user') || undefined;
  const caller = await verifyCaller(authHeader, previewHeader);
  if (caller) return { caller };

  const origin = req.headers.get('origin');
  const nextAuthCaller = await buildNextAuthCaller();
  if (nextAuthCaller) {
    if (req.method !== 'GET' && req.method !== 'HEAD' && origin && !isAllowedRequestOrigin(origin, req)) {
      return { response: NextResponse.json({ error: 'Forbidden origin.' }, { status: 403 }) };
    }
    return { caller: nextAuthCaller };
  }

  const ghSession = await getGitHubSessionFromReq(req);
  if (ghSession) {
    if (req.method !== 'GET' && req.method !== 'HEAD' && origin && !isAllowedRequestOrigin(origin, req)) {
      return { response: NextResponse.json({ error: 'Forbidden origin.' }, { status: 403 }) };
    }
    const ghCaller = await buildGitHubCaller(req);
    if (ghCaller) return { caller: ghCaller };
  }

  return {
    response: NextResponse.json(
      { error: 'Authentication required. Sign in or supply a valid next-depwatcher API key.' },
      { status: 401 }
    ),
  };
}

export async function requireGitHubSession(
  req: Request
): Promise<{ session: { accessToken: string; user: GitHubSessionUser } } | { response: NextResponse }> {
  const ghSession = await getGitHubSessionFromReq(req);
  if (!ghSession) {
    return { response: NextResponse.json({ error: 'Connect your GitHub account first.' }, { status: 401 }) };
  }
  const origin = req.headers.get('origin');
  if (req.method !== 'GET' && req.method !== 'HEAD' && origin && !isAllowedRequestOrigin(origin, req)) {
    return { response: NextResponse.json({ error: 'Forbidden origin.' }, { status: 403 }) };
  }
  return { session: ghSession };
}

export async function parseJsonBody<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
