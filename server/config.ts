import crypto from 'node:crypto';
import type { PlanTier, ReportingMode } from '../src/shared/plans.ts';

export type DeploymentMode = 'saas' | 'selfhost';

export function getDeploymentMode(): DeploymentMode {
  const raw = (process.env.DEPLOYMENT_MODE || '').trim().toLowerCase();
  if (raw === 'selfhost' || raw === 'self-host' || raw === 'local') return 'selfhost';
  return 'saas';
}

export function isSelfHostMode(): boolean {
  return getDeploymentMode() === 'selfhost';
}

export function getDefaultPlanForDeployment(): PlanTier {
  return isSelfHostMode() ? 'selfhost' : 'free';
}

export function getDefaultReportingModeForDeployment(): ReportingMode {
  return isSelfHostMode() ? 'selfhost' : 'upstash';
}

export function isPreviewAuthAllowed(): boolean {
  if (process.env.ALLOW_PREVIEW_AUTH === 'true') return true;
  if (process.env.ALLOW_PREVIEW_AUTH === 'false') return false;
  return isSelfHostMode();
}

export function isSimulatedBillingAllowed(): boolean {
  if (process.env.ALLOW_SIMULATED_BILLING === 'true') return true;
  if (process.env.ALLOW_SIMULATED_BILLING === 'false') return false;
  return false;
}

export function getUpstashConfig(): { url: string; token: string } | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url, token };
}

export function isUpstashConfigured(): boolean {
  return getUpstashConfig() !== null;
}

export function getNeonDatabaseUrl(): string | null {
  const url = (process.env.NEON_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  return url || null;
}

export function isNeonConfigured(): boolean {
  return getNeonDatabaseUrl() !== null;
}

export function getGeminiModelName(): string {
  return (process.env.GEMINI_MODEL || 'auto').trim() || 'auto';
}

function deriveOriginFromRequest(req?: Request): string | null {
  if (!req) return null;
  const protoHeader = req.headers.get('x-forwarded-proto');
  const hostHeader = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (hostHeader) {
    const fallbackProto = req.url.startsWith('https:') ? 'https' : 'http';
    const proto = protoHeader ? protoHeader.split(',')[0].trim() : fallbackProto;
    const host = hostHeader.split(',')[0].trim();
    try {
      return new URL(`${proto}://${host}`).origin;
    } catch {
      // fall through
    }
  }
  try {
    return new URL(req.url).origin;
  } catch {
    return null;
  }
}

function isLocalDevOrigin(origin: string | null): origin is string {
  if (!origin || process.env.NODE_ENV === 'production') return false;
  try {
    const parsed = new URL(origin);
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export function getAppUrl(req?: Request): string {
  const reqOrigin = deriveOriginFromRequest(req);
  if (isLocalDevOrigin(reqOrigin)) {
    return reqOrigin;
  }
  const configured = (process.env.APP_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  return reqOrigin || 'http://localhost:3000';
}

export function isHttpsRequest(req?: Request): boolean {
  const reqOrigin = deriveOriginFromRequest(req);
  if (isLocalDevOrigin(reqOrigin)) {
    return reqOrigin.startsWith('https:');
  }
  const configured = (process.env.APP_URL || '').trim();
  if (configured && /^https:\/\//i.test(configured)) return true;
  if (req) {
    const protoHeader = req.headers.get('x-forwarded-proto');
    if (protoHeader && protoHeader.split(',')[0].trim() === 'https') return true;
    if (req.url.startsWith('https:')) return true;
  }
  return process.env.COOKIE_SECURE === 'true';
}

export function getCookieOptions(req?: Request, cookiePath = '/') {
  const secure = isHttpsRequest(req);
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    path: cookiePath,
  };
}

export function isAllowedRequestOrigin(originHeader: string | null | undefined, req?: Request): boolean {
  if (!originHeader) return false;
  let parsedOrigin: string;
  try {
    parsedOrigin = new URL(originHeader).origin;
  } catch {
    return false;
  }

  const allowed = new Set<string>();
  const configured = (process.env.APP_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    allowed.add(new URL(configured).origin);
  }
  const reqOrigin = deriveOriginFromRequest(req);
  if (reqOrigin) allowed.add(reqOrigin);
  if (allowed.size === 0) allowed.add('http://localhost:3000');

  return allowed.has(parsedOrigin);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (!/^[a-f0-9]+$/i.test(a) || !/^[a-f0-9]+$/i.test(b) || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export function deriveProjectKey(input: { repoFullName?: string | null; projectName: string }): string {
  const raw = (input.repoFullName && input.repoFullName.trim()) || input.projectName || 'project';
  return raw.toLowerCase().replace(/[^a-z0-9._/-]+/g, '-').replace(/\//g, '__').slice(0, 100) || 'project';
}

export function deriveProjectId(input: { repoFullName?: string | null; projectName: string }): string {
  const key = deriveProjectKey(input);
  const hash = sha256Hex(key).slice(0, 10);
  const slug = key.replace(/[^a-z0-9_-]+/g, '-').slice(0, 48) || 'project';
  return `proj_${slug}_${hash}`;
}

export function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function secondsUntilNextUtcDay(): number {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 5, 0);
  return Math.max(60, Math.ceil((next - now.getTime()) / 1000));
}
