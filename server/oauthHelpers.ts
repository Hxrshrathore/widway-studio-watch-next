import crypto from 'node:crypto';
import {
  getAppUrl,
  isAllowedRequestOrigin as configIsAllowedOrigin,
  sha256Hex,
  timingSafeStringEqual,
} from './config.ts';
import { redisDel, redisGetDelJson, redisGetJson, redisSetJson } from './storage/upstash.ts';

const STATE_TTL_SECONDS = 10 * 60; // 10 minutes
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const MAX_SESSIONS = 5000;

export interface GitHubSessionUser {
  id: number;
  login: string;
  name: string;
  email: string | null;
  emailVerified?: boolean;
  avatarUrl: string;
}

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

interface SessionEntry {
  accessToken: string;
  user: GitHubSessionUser;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __widwayOauthPendingStates?: Map<string, PendingStateEntry>;
  __widwayOauthSessions?: Map<string, SessionEntry>;
};

const pendingStates = (globalStore.__widwayOauthPendingStates ??= new Map());
const sessions = (globalStore.__widwayOauthSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export { getAppUrl };

export function isAllowedRequestOrigin(originHeader: string | null | undefined, req?: Request): boolean {
  return configIsAllowedOrigin(originHeader, req);
}

export function getRedirectUri(callbackPath = '/auth/callback', req?: Request): string {
  return `${getAppUrl(req)}${callbackPath}`;
}

export async function createOAuthState(): Promise<{ state: string; nonce: string }> {
  const now = Date.now();
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const entry: PendingStateEntry = {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_SECONDS * 1000,
  };

  const storedInRedis = await redisSetJson(`nw:oauth:state:${state}`, entry, STATE_TTL_SECONDS);
  if (!storedInRedis) {
    for (const [key, e] of pendingStates.entries()) {
      if (e.expiresAt <= now) pendingStates.delete(key);
    }
    while (pendingStates.size >= MAX_PENDING_STATES) {
      const oldestKey = pendingStates.keys().next().value;
      if (!oldestKey) break;
      pendingStates.delete(oldestKey);
    }
    pendingStates.set(state, entry);
  }
  return { state, nonce };
}

export async function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): Promise<boolean> {
  if (!incomingState || !cookieNonce) return false;

  let entry = await redisGetDelJson<PendingStateEntry>(`nw:oauth:state:${incomingState}`);
  if (!entry) {
    entry = pendingStates.get(incomingState) || null;
    if (entry) pendingStates.delete(incomingState);
  }
  if (!entry) return false;
  if (entry.expiresAt <= Date.now()) return false;

  return timingSafeStringEqual(entry.nonceHash, sha256Hex(cookieNonce));
}

export async function saveSession(
  sessionId: string,
  accessToken: string,
  user: GitHubSessionUser
): Promise<void> {
  const now = Date.now();
  const entry: SessionEntry = {
    accessToken,
    user,
    expiresAt: now + SESSION_TTL_SECONDS * 1000,
  };
  const storedInRedis = await redisSetJson(`nw:oauth:sess:${sessionId}`, entry, SESSION_TTL_SECONDS);
  if (!storedInRedis) {
    for (const [key, e] of sessions.entries()) {
      if (e.expiresAt <= now) sessions.delete(key);
    }
    while (sessions.size >= MAX_SESSIONS) {
      const oldestKey = sessions.keys().next().value;
      if (!oldestKey) break;
      sessions.delete(oldestKey);
    }
    sessions.set(sessionId, entry);
  }
}

export async function getSession(
  sessionId: string | undefined
): Promise<{ accessToken: string; user: GitHubSessionUser } | null> {
  if (!sessionId) return null;

  let entry = await redisGetJson<SessionEntry>(`nw:oauth:sess:${sessionId}`);
  if (!entry) {
    entry = sessions.get(sessionId) || null;
  }
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    await deleteSession(sessionId);
    return null;
  }
  return { accessToken: entry.accessToken, user: entry.user };
}

export async function deleteSession(sessionId: string | undefined): Promise<void> {
  if (!sessionId) return;
  await redisDel(`nw:oauth:sess:${sessionId}`);
  sessions.delete(sessionId);
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'GitHub connected successfully. This window will close automatically.'
    : 'GitHub sign-in did not complete. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>GitHub OAuth Callback</title></head>
  <body style="font-family:-apple-system,BlinkMacSystemFont,sans-serif;background:#f5f5f7;color:#1d1d1f;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <div>
      <p style="font-size:15px;font-weight:500;">${statusText}</p>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`;
}
