import crypto from 'node:crypto';
import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { getCacheHealth, runLiveDependencyScan } from './server/registry.ts';
import { askWidwayAi, generateBatchUpgradePlan, generateFixAdvice } from './server/ai.ts';
import { buildPackageTarball } from './server/tarball.ts';
import {
  buildRegistryPackument,
  countPublishedByOwner,
  deleteRegistryPackage,
  getAllPackages,
  getPackageRecord,
  getPackageTarballBuffer,
  listRegistrySummary,
  publishRegistryPackage,
  searchRegistryPackages,
} from './server/npmRegistry.ts';
import {
  getDailyReportCount,
  getEnvAdapterStatus,
  getRecentReports,
  ingestDummyReport,
} from './server/reporting.ts';
import {
  ANNUAL_DISCOUNT_PERCENT,
  DEFAULT_BILLING_CYCLE,
  DEFAULT_PLAN_TIER,
  DEFAULT_REPORTING_MODE,
  PLAN_LIST,
  REPORTING_ADAPTER_META,
  canUseFeature,
  checkQuota,
  computePlanPrice,
  getPlanDefinition,
  normalizeBillingCycle,
  normalizePlanTier,
  normalizeReportingMode,
} from './src/shared/plans.ts';
import {
  MCP_PROMPTS,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
  handleMcpRpcRequest,
  type JsonRpcRequest,
} from './server/mcp.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSession,
  getRedirectUri,
  getSession,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSession,
} from './server/oauthHelpers.ts';
import {
  commitInstallToBranch,
  fetchGitHubUser,
  generateAiInstallPlan,
  getRepoFile,
  listRepoBranches,
  listUserRepos,
} from './server/github.ts';
import {
  approveDeviceLogin,
  createApiKey,
  getDailyAiCount,
  getHubState,
  getOwnerNotifications,
  getOwnerProjects,
  getOwnerSnapshots,
  getUserPlan,
  hasOwnerProject,
  incrementDailyAiCount,
  isEmailProviderConfigured,
  listApiKeys,
  markNotificationRead,
  pollDeviceLogin,
  recordIngestedSnapshot,
  registerSseClient,
  revokeApiKey,
  sendManualAlertEmail,
  startDeviceLogin,
  updateAlertSettings,
  updateUserPlan,
  verifyCaller,
} from './server/hub.ts';
import { detectFramework, detectHiddenDependencies } from './src/shared/hiddenDeps.ts';
import { AUDIT_BENCHMARKS } from './src/shared/demoProjects.ts';
import type { DependencyNode } from './src/shared/types.ts';

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '8mb' }));
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_SCOPE = 'repo read:user user:email';

function getRequestOrigin(req: express.Request): string {
  if (process.env.APP_URL && process.env.APP_URL.startsWith('http')) {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).split(',')[0] : req.protocol;
  const host = req.headers['x-forwarded-host'] ? String(req.headers['x-forwarded-host']).split(',')[0] : req.get('host');
  return `${proto}://${host || `localhost:${PORT}`}`;
}

function parseGitHubRepoUrl(rawUrl: string): { owner: string; repo: string; branch: string } {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new Error('Enter a valid HTTPS GitHub repository URL (e.g. https://github.com/owner/repo).');
  }
  if (url.protocol !== 'https:' || (url.hostname !== 'github.com' && url.hostname !== 'www.github.com')) {
    throw new Error('Only https://github.com repository URLs are permitted.');
  }
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length < 2) {
    throw new Error('GitHub URL must include both owner and repository name.');
  }
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/, '');
  const safeName = /^[a-zA-Z0-9._-]+$/;
  if (!safeName.test(owner) || !safeName.test(repo)) {
    throw new Error('Repository owner or name contains unsupported characters.');
  }
  const branch = parts[2] === 'tree' && parts[3] && safeName.test(parts[3]) ? parts[3] : 'main';
  return { owner, repo, branch };
}

function getGitHubSessionFromReq(req: express.Request) {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  return getSession(sid);
}

async function requireCaller(req: express.Request, res: express.Response) {
  const caller = await verifyCaller(
    req.headers.authorization,
    typeof req.headers['x-widway-preview-user'] === 'string' ? req.headers['x-widway-preview-user'] : undefined
  );
  if (caller) return caller;

  const ghSession = getGitHubSessionFromReq(req);
  if (ghSession) {
    if (req.method !== 'GET' && req.method !== 'HEAD' && !isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return null;
    }
    return {
      uid: `gh:${ghSession.user.id}`,
      email: ghSession.user.email || `${ghSession.user.login}@users.noreply.github.com`,
      authType: 'github' as const,
    };
  }

  res.status(401).json({ error: 'Authentication required. Sign in or supply a valid next-watch API key.' });
  return null;
}

function requireGitHubSession(req: express.Request, res: express.Response) {
  const ghSession = getGitHubSessionFromReq(req);
  if (!ghSession) {
    res.status(401).json({ error: 'Connect your GitHub account first.' });
    return null;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD' && !isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin.' });
    return null;
  }
  return ghSession;
}

// =========================================================
// GitHub OAuth 2.0 Popup Flow (Authorization Code)
// =========================================================
app.get('/api/auth/github/url', (_req, res) => {
  const clientId = process.env['GITHUB_CLIENT_ID'];
  const clientSecret = process.env['GITHUB_CLIENT_SECRET'];
  if (!clientId || !clientSecret) {
    res.status(500).json({
      error: 'GitHub OAuth is not configured yet. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in Settings > Secrets.',
    });
    return;
  }

  const { state, nonce } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    scope: GITHUB_SCOPE,
    state,
  });
  res.json({ url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}` });
});

app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (error || !code || !consumeOAuthState(state, stateNonce)) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, error || 'Invalid or expired OAuth state'));
    return;
  }

  try {
    const tokenResp = await fetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: process.env['GITHUB_CLIENT_ID'] || '',
        client_secret: process.env['GITHUB_CLIENT_SECRET'] || '',
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
      }),
    });

    const tokenData = (await tokenResp.json()) as { access_token?: string; error?: string; error_description?: string };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
    }

    const ghUser = await fetchGitHubUser(tokenData.access_token);
    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSession(sessionId, tokenData.access_token, ghUser);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('GitHub OAuth callback error:', err);
    res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Unable to complete GitHub sign-in.'));
  }
});

app.get('/api/auth/github/status', (req, res) => {
  const ghSession = getGitHubSessionFromReq(req);
  const configured = Boolean(process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET']);
  res.json({
    connected: Boolean(ghSession),
    configured,
    user: ghSession?.user || null,
  });
});

app.post('/api/auth/github/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSession(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

// =========================================================
// npm-Compatible Package Registry (/registry/*)
// Supports ping, search, whoami, packument, version, tarball, publish & unpublish
// =========================================================
app.get(['/registry', '/registry/'], (req, res) => {
  const pkgs = getAllPackages();
  res.json({
    service: 'next-watch npm Registry',
    protocol: 'npm-v1',
    defaultPlan: DEFAULT_PLAN_TIER,
    defaultReportingMode: DEFAULT_REPORTING_MODE,
    packagesCount: pkgs.length,
    registryUrl: `${getRequestOrigin(req)}/registry/`,
    endpoints: {
      ping: '/registry/-/ping',
      search: '/registry/-/v1/search?text=next-watch',
      whoami: '/registry/-/whoami',
      report: '/api/v1/report',
    },
  });
});

app.get('/registry/-/ping', (_req, res) => {
  res.json({});
});

app.get('/registry/-/v1/search', (req, res) => {
  const text = typeof req.query.text === 'string' ? req.query.text : '';
  const size = typeof req.query.size === 'string' ? Number(req.query.size) : 20;
  const objects = searchRegistryPackages(getAllPackages(), text, size);
  res.json({
    objects,
    total: objects.length,
    time: new Date().toISOString(),
  });
});

app.get('/registry/-/whoami', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  const plan = getUserPlan(caller.uid);
  res.json({
    username: caller.email,
    uid: caller.uid,
    plan: plan.tier,
    reportingMode: plan.reportingMode,
  });
});

app.get('/api/registry/packages', (req, res) => {
  const origin = getRequestOrigin(req);
  const packages = listRegistrySummary().map((p) => ({
    ...p,
    tarballUrl: `${origin}/registry/${p.name}/-/${p.filename}`,
    packumentUrl: `${origin}/registry/${p.name}`,
  }));
  res.json({
    registryUrl: `${origin}/registry/`,
    total: packages.length,
    packages,
  });
});

function extractRegistryRelativePath(originalUrl: string): string {
  const pathname = originalUrl.split('?')[0] || '';
  const stripped = pathname.replace(/^\/registry\/?/, '');
  return stripped;
}

function decodePackageNameFromSegment(raw: string): string {
  try {
    return decodeURIComponent(raw).replace(/^\/+|\/+$/g, '');
  } catch {
    return '';
  }
}

app.all(/^\/registry\/(.+)$/, async (req, res) => {
  const rel = extractRegistryRelativePath(req.originalUrl);
  if (!rel || rel.startsWith('-/')) {
    res.status(404).json({ error: 'Not found' });
    return;
  }

  // Tarball download: /registry/<pkg>/-/<filename.tgz>
  const tarballMarker = '/-/';
  const tarballIdx = rel.indexOf(tarballMarker);
  if (tarballIdx !== -1 && (req.method === 'GET' || req.method === 'HEAD')) {
    const pkgRaw = rel.slice(0, tarballIdx);
    const tail = rel.slice(tarballIdx + tarballMarker.length);
    const pkgName = decodePackageNameFromSegment(pkgRaw);
    const filenameParts = tail.split('/');
    // Handles both /-/next-watch-1.0.0.tgz and legacy /-/ @wideway-studio/next-watch-1.0.0.tgz
    const requestedFile =
      filenameParts.length === 1
        ? decodePackageNameFromSegment(filenameParts[0])
        : decodePackageNameFromSegment(tail);
    const tb = getPackageTarballBuffer(pkgName, requestedFile);
    if (!tb) {
      res.status(404).json({ error: `Tarball not found for ${pkgName}` });
      return;
    }
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Disposition', `attachment; filename="${tb.downloadName}"`);
    res.setHeader('Content-Length', String(tb.size));
    res.setHeader('ETag', `"${tb.shasum}"`);
    res.setHeader('X-Integrity', tb.integrity);
    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }
    res.send(tb.buffer);
    return;
  }

  // Unpublish package (owner only): DELETE /registry/<pkg>/-rev/<rev>
  if (req.method === 'DELETE') {
    const caller = await requireCaller(req, res);
    if (!caller) return;
    const revIdx = rel.indexOf('/-rev/');
    const pkgRaw = revIdx !== -1 ? rel.slice(0, revIdx) : rel;
    const pkgName = decodePackageNameFromSegment(pkgRaw);
    const result = deleteRegistryPackage(pkgName, caller.uid);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, deleted: pkgName });
    return;
  }

  // Publish package: PUT /registry/<pkg>
  if (req.method === 'PUT') {
    const caller = await requireCaller(req, res);
    if (!caller) return;
    const pkgName = decodePackageNameFromSegment(rel);
    const plan = getUserPlan(caller.uid);
    const existing = getPackageRecord(pkgName);
    if (!existing) {
      const quota = checkQuota({
        tier: plan.tier,
        resource: 'publishedPackages',
        currentCount: countPublishedByOwner(caller.uid),
      });
      if (!quota.allowed) {
        res.status(429).json({
          error: `Published package limit reached (${quota.limit} on ${plan.tier} plan). Upgrade to Pro to publish up to 100 packages.`,
          quota,
        });
        return;
      }
    }
    const pub = publishRegistryPackage({
      pkgName,
      ownerId: caller.uid,
      ownerLabel: caller.email,
      payload: (req.body || {}) as Record<string, unknown>,
    });
    if (!pub.ok) {
      res.status(pub.status).json({ error: pub.error });
      return;
    }
    res.status(201).json({
      ok: true,
      id: `${pub.name}@${pub.version}`,
      name: pub.name,
      version: pub.version,
      shasum: pub.shasum,
      integrity: pub.integrity,
      size: pub.size,
      tarballUrl: `${getRequestOrigin(req)}/registry/${pub.name}/-/${pub.name.split('/').pop()}-${pub.version}.tgz`,
    });
    return;
  }

  // Packument or single-version manifest: GET/HEAD /registry/<pkg> or /registry/<pkg>/<version>
  if (req.method === 'GET' || req.method === 'HEAD') {
    const decodedFull = decodePackageNameFromSegment(rel);
    const parts = decodedFull.split('/').filter(Boolean);
    let pkgName = decodedFull;
    let requestedVersion: string | null = null;

    if (decodedFull.startsWith('@')) {
      if (parts.length >= 3) {
        pkgName = `${parts[0]}/${parts[1]}`;
        requestedVersion = parts[2];
      }
    } else if (parts.length >= 2) {
      pkgName = parts[0];
      requestedVersion = parts[1];
    }

    const pkg = getPackageRecord(pkgName);
    if (!pkg) {
      res.status(404).json({ error: `Package "${pkgName}" not found in next-watch registry.` });
      return;
    }

    const packument = buildRegistryPackument(pkg, getRequestOrigin(req));
    if (requestedVersion) {
      const resolvedVer =
        requestedVersion === 'latest'
          ? pkg.distTags.latest || Object.keys(pkg.versions)[0]
          : pkg.distTags[requestedVersion] || requestedVersion;
      const verObj = (packument.versions as Record<string, unknown>)[resolvedVer];
      if (!verObj) {
        res.status(404).json({ error: `Version "${requestedVersion}" not found for ${pkgName}.` });
        return;
      }
      if (req.method === 'HEAD') {
        res.setHeader('Content-Type', 'application/json');
        res.status(200).end();
        return;
      }
      res.json(verObj);
      return;
    }

    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }
    res.json(packument);
    return;
  }

  res.status(405).json({ error: 'Method not allowed on npm registry route.' });
});

// =========================================================
// Plans, Tiers & Dummy Reporting Endpoints
// Default: selfhost | Free tier stub: Upstash Redis | Pro tier stub: NeonDB Postgres
// =========================================================
app.get('/api/plans', (_req, res) => {
  res.json({
    defaultPlan: DEFAULT_PLAN_TIER,
    defaultBillingCycle: DEFAULT_BILLING_CYCLE,
    defaultReportingMode: DEFAULT_REPORTING_MODE,
    annualDiscountPercent: ANNUAL_DISCOUNT_PERCENT,
    plans: PLAN_LIST.map((p) => ({
      ...p,
      pricing: {
        monthly: computePlanPrice(p.id, 'monthly'),
        annual: computePlanPrice(p.id, 'annual'),
      },
    })),
    reportingAdapters: REPORTING_ADAPTER_META,
    envStatus: getEnvAdapterStatus(),
  });
});

app.get('/api/hub/plan', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  const plan = getUserPlan(caller.uid);
  const planDef = getPlanDefinition(plan.tier);
  const state = getHubState(caller.uid, caller.email);
  const activeKeyCount = listApiKeys(caller.uid).filter((k) => !k.revoked).length;
  const publishedCount = countPublishedByOwner(caller.uid);
  const dailyReports = getDailyReportCount(caller.uid);
  const dailyAiCalls = getDailyAiCount(caller.uid);
  res.json({
    plan,
    pricing: computePlanPrice(plan.tier, plan.billingCycle),
    features: {
      aiBatchPlanner: planDef.limits.aiBatchPlanner,
      aiGitHubAutoInstall: planDef.limits.aiGitHubAutoInstall,
      mcpServerAccess: planDef.limits.mcpServerAccess,
      mcpAdvancedTools: planDef.limits.mcpAdvancedTools,
    },
    usage: {
      projects: state.projects.length,
      apiKeys: activeKeyCount,
      publishedPackages: publishedCount,
      dailyReports,
      dailyAiCalls,
    },
    quotas: {
      projects: checkQuota({ tier: plan.tier, resource: 'projects', currentCount: state.projects.length }),
      apiKeys: checkQuota({ tier: plan.tier, resource: 'apiKeys', currentCount: activeKeyCount }),
      publishedPackages: checkQuota({ tier: plan.tier, resource: 'publishedPackages', currentCount: publishedCount }),
      dailyReports: checkQuota({ tier: plan.tier, resource: 'dailyReports', currentCount: dailyReports }),
      dailyAiCalls: checkQuota({ tier: plan.tier, resource: 'dailyAiCalls', currentCount: dailyAiCalls }),
    },
    envStatus: getEnvAdapterStatus(),
  });
});

app.post('/api/hub/plan', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  const nextTier = req.body?.tier !== undefined ? normalizePlanTier(req.body.tier) : undefined;
  const nextCycle =
    req.body?.billingCycle !== undefined ? normalizeBillingCycle(req.body.billingCycle) : undefined;
  const nextMode =
    req.body?.reportingMode !== undefined
      ? normalizeReportingMode(req.body.reportingMode, nextTier || getUserPlan(caller.uid).tier)
      : undefined;
  const updated = updateUserPlan(caller.uid, {
    tier: nextTier,
    billingCycle: nextCycle,
    reportingMode: nextMode,
  });
  res.json({
    ok: true,
    simulatedBilling: true,
    plan: updated,
    pricing: computePlanPrice(updated.tier, updated.billingCycle),
    envStatus: getEnvAdapterStatus(),
  });
});

// =========================================================
// Model Context Protocol (MCP) Server — Streamable HTTP JSON-RPC 2.0
// Authenticate with Authorization: Bearer wdw_live_...
// =========================================================
app.get('/mcp', (req, res) => {
  const origin = getRequestOrigin(req);
  res.json({
    service: 'next-watch MCP Server',
    transport: 'streamable-http',
    protocolVersion: MCP_PROTOCOL_VERSION,
    serverInfo: MCP_SERVER_INFO,
    endpoint: `${origin}/mcp`,
    planRequired: 'pro',
    availableOn: ['pro', 'selfhost'],
    authentication: 'Authorization: Bearer <wdw_live_api_key>',
    tools: MCP_TOOLS.map((t) => ({
      name: t.name,
      title: t.title,
      tierRequired: t.tierRequired,
      usesAi: Boolean(t.usesAi),
      description: t.description,
    })),
    resources: MCP_RESOURCES,
    prompts: MCP_PROMPTS,
  });
});

app.delete('/mcp', (_req, res) => {
  res.status(204).end();
});

app.post('/mcp', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;

  const userPlan = getUserPlan(caller.uid);
  const planDef = getPlanDefinition(userPlan.tier);
  if (!planDef.limits.mcpServerAccess) {
    const rpcErr = (id: string | number | null = null) => ({
      jsonrpc: '2.0' as const,
      id,
      error: {
        code: -32001,
        message:
          'next-watch MCP Server requires a Pro plan ($14.97/month, or $11.98/month billed annually with 20% off). Upgrade in your Developer Hub to connect Claude Code, Cursor, VS Code, or Windsurf.',
        data: {
          currentTier: userPlan.tier,
          upgradeTo: 'pro',
          pricingPath: '/?page=pricing',
          mcpPath: '/?page=mcp',
        },
      },
    });
    if (Array.isArray(req.body)) {
      res
        .status(403)
        .json(
          req.body.slice(0, 20).map((msg: JsonRpcRequest) =>
            rpcErr(msg && msg.id !== undefined ? (msg.id ?? null) : null)
          )
        );
      return;
    }
    const singleId = req.body && req.body.id !== undefined ? (req.body.id ?? null) : null;
    res.status(403).json(rpcErr(singleId));
    return;
  }

  const ctx = {
    ownerId: caller.uid,
    ownerEmail: caller.email,
    tier: userPlan.tier,
    billingCycle: userPlan.billingCycle,
    getProjects: () => getOwnerProjects(caller.uid),
    getSnapshots: () => getOwnerSnapshots(caller.uid),
    getNotifications: () => getOwnerNotifications(caller.uid),
    markAlertRead: (notificationId: string | 'all') => markNotificationRead(caller.uid, notificationId),
    getDailyAiCount: () => getDailyAiCount(caller.uid),
    incrementDailyAiCount: () => incrementDailyAiCount(caller.uid),
    explainPackage: (node: DependencyNode) => generateFixAdvice(node),
    askAdvisor: (question: string, snapshots: Parameters<typeof askWidwayAi>[1]) =>
      askWidwayAi(question, snapshots),
    buildBatchPlan: (snapshot: Parameters<typeof generateBatchUpgradePlan>[0]) =>
      generateBatchUpgradePlan(snapshot),
  };

  if (Array.isArray(req.body)) {
    const out = [];
    for (const msg of req.body.slice(0, 20)) {
      const r = await handleMcpRpcRequest(msg as JsonRpcRequest, ctx);
      if (r) out.push(r);
    }
    if (out.length === 0) {
      res.status(202).end();
      return;
    }
    res.json(out);
    return;
  }

  const response = await handleMcpRpcRequest((req.body || {}) as JsonRpcRequest, ctx);
  if (!response) {
    res.status(202).end();
    return;
  }
  res.json(response);
});

app.get('/api/v1/report/status', (_req, res) => {
  res.json({
    ok: true,
    dummy: true,
    defaultMode: DEFAULT_REPORTING_MODE,
    note: 'Reporting endpoint is currently a dummy pluggable interface. Connect NEON_DATABASE_URL (Pro) or UPSTASH_REDIS_REST_* (Free) when ready.',
    adapters: REPORTING_ADAPTER_META,
    envStatus: getEnvAdapterStatus(),
  });
});

app.get('/api/v1/report/recent', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  const plan = getUserPlan(caller.uid);
  res.json({
    dummy: true,
    plan,
    dailyCount: getDailyReportCount(caller.uid),
    reports: getRecentReports(caller.uid),
  });
});

app.post('/api/v1/report', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  const userPlan = getUserPlan(caller.uid);
  const overrideMode =
    req.body?.reportingMode !== undefined
      ? normalizeReportingMode(req.body.reportingMode, userPlan.tier)
      : userPlan.reportingMode;
  const result = ingestDummyReport({
    ownerId: caller.uid,
    tier: userPlan.tier,
    reportingMode: overrideMode,
    rawPayload: req.body,
  });
  if (!result.ok) {
    res.status(result.status).json({ error: result.error, quota: 'quota' in result ? result.quota : undefined });
    return;
  }
  res.status(result.status).json(result.response);
});

app.get('/api/registry/tarball-info', (req, res) => {
  const tb = buildPackageTarball();
  const origin = getRequestOrigin(req);
  res.json({
    name: tb.name,
    version: tb.version,
    size: tb.size,
    shasum: tb.shasum,
    integrity: tb.integrity,
    files: tb.files,
    registryUrl: `${origin}/registry/`,
    tarballUrl: `${origin}/registry/@wideway-studio/next-watch/-/@wideway-studio/next-watch-${tb.version}.tgz`,
    emailProviderConfigured: isEmailProviderConfigured(),
  });
});

app.get('/api/registry/source', async (req, res) => {
  const fs = await import('node:fs');
  const origin = getRequestOrigin(req);
  const pkgRoot = path.resolve(process.cwd(), 'packages/wid-way-next-watch');
  const allowlist = ['package.json', 'index.mjs', 'index.d.ts', 'bin/widway.mjs', 'PUBLISH.md', 'README.md', 'LICENSE'];
  const files: Array<{ path: string; content: string }> = [];
  for (const rel of allowlist) {
    const resolved = path.resolve(pkgRoot, rel);
    if (!resolved.startsWith(pkgRoot + path.sep)) continue;
    if (fs.existsSync(resolved)) {
      files.push({ path: rel, content: fs.readFileSync(resolved, 'utf8') });
    }
  }
  res.json({
    name: '@wideway-studio/next-watch',
    version: '1.0.0',
    registryUrl: `${origin}/registry/`,
    tarballUrl: `${origin}/registry/@wideway-studio/next-watch/-/@wideway-studio/next-watch-1.0.0.tgz`,
    files,
  });
});

// =========================================================
// CLI Device Login Flow (widway login)
// =========================================================
app.post('/api/cli/device/start', (_req, res) => {
  const session = startDeviceLogin();
  res.json(session);
});

app.get('/api/cli/device/poll', (req, res) => {
  const deviceCode = typeof req.query.deviceCode === 'string' ? req.query.deviceCode : '';
  if (!deviceCode) {
    res.status(400).json({ status: 'not_found' });
    return;
  }
  res.json(pollDeviceLogin(deviceCode));
});

app.post('/api/cli/device/approve', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  const userCode = typeof req.body?.userCode === 'string' ? req.body.userCode : '';
  if (!userCode.trim()) {
    res.status(400).json({ error: 'Device code is required.' });
    return;
  }
  const result = approveDeviceLogin(userCode, caller.uid, caller.email);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ ok: true, prefix: result.prefix, email: caller.email });
});

// =========================================================
// Developer Hub, API Keys, Live Alerts & Email Dispatch
// =========================================================
app.get('/api/hub/state', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  res.json(getHubState(caller.uid, caller.email));
});

app.post('/api/hub/keys', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  const plan = getUserPlan(caller.uid);
  const activeKeyCount = listApiKeys(caller.uid).filter((k) => !k.revoked).length;
  const quota = checkQuota({
    tier: plan.tier,
    resource: 'apiKeys',
    currentCount: activeKeyCount,
  });
  if (!quota.allowed) {
    res.status(429).json({
      error: `API key limit reached (${quota.limit} active keys on ${plan.tier} plan). Upgrade to Pro for up to 25 keys.`,
      quota,
    });
    return;
  }
  const label = typeof req.body?.label === 'string' ? req.body.label : 'Next.js Watcher Token';
  const created = createApiKey(caller.uid, caller.email, label);
  res.json(created);
});

app.post('/api/hub/keys/:keyId/revoke', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  const ok = revokeApiKey(caller.uid, String(req.params.keyId));
  if (!ok) {
    res.status(404).json({ error: 'API key not found.' });
    return;
  }
  res.json({ ok: true });
});

app.patch('/api/hub/settings', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  const settings = updateAlertSettings(caller.uid, req.body || {}, caller.email);
  res.json({ settings });
});

app.post('/api/hub/notifications/read', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  const notificationId = typeof req.body?.notificationId === 'string' ? req.body.notificationId : 'all';
  markNotificationRead(caller.uid, notificationId);
  res.json({ ok: true });
});

app.post('/api/hub/notifications/test-email', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  const target =
    typeof req.body?.to === 'string' && req.body.to.includes('@')
      ? req.body.to.trim().slice(0, 254)
      : caller.email;
  const notification = await sendManualAlertEmail(
    caller.uid,
    caller.email,
    target,
    '[next-watch Test] Dependency alert channel connected',
    `Hello,\n\nYour next-watch notification channel is active for ${target}.\nWhenever @wideway-studio/next-watch detects new vulnerabilities or hidden dependencies in a connected repo, alerts will be dispatched here.\n`
  );
  res.json({ notification });
});

// Server-Sent Events (SSE) for instant dashboard pop-ups
app.get('/api/events/stream', async (req, res) => {
  const queryPreview = typeof req.query.preview === 'string' ? req.query.preview : undefined;
  const queryToken = typeof req.query.token === 'string' ? `Bearer ${req.query.token}` : undefined;
  let caller = await verifyCaller(req.headers.authorization || queryToken, queryPreview);
  if (!caller) {
    const ghSession = getGitHubSessionFromReq(req);
    if (ghSession) {
      caller = {
        uid: `gh:${ghSession.user.id}`,
        email: ghSession.user.email || `${ghSession.user.login}@users.noreply.github.com`,
        authType: 'github',
      };
    }
  }
  if (!caller) {
    res.status(401).end();
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, uid: caller.uid })}\n\n`);

  registerSseClient(caller.uid, res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);
  req.on('close', () => clearInterval(heartbeat));
});

// Ingestion route called by @wideway-studio/next-watch CLI & Next.js plugin
app.post('/api/registry/ingest', async (req, res) => {
  const caller = await requireCaller(req, res);
  if (!caller) return;
  try {
    const {
      packageJsonText,
      lockfileText,
      lockfileName,
      nextConfigText,
      sourceFiles,
      label,
      sourceType,
    } = req.body || {};

    if (typeof packageJsonText !== 'string' || !packageJsonText.trim()) {
      res.status(400).json({ error: 'packageJsonText is required.' });
      return;
    }

    // Enforce plan repo limit for NEW repositories (updates to existing repos always pass)
    let incomingPkgName = '';
    try {
      const parsedPkg = JSON.parse(packageJsonText) as { name?: string };
      incomingPkgName = typeof parsedPkg.name === 'string' ? parsedPkg.name : '';
    } catch {
      // runLiveDependencyScan will report malformed JSON cleanly
    }
    if (incomingPkgName && !hasOwnerProject(caller.uid, incomingPkgName)) {
      const userPlan = getUserPlan(caller.uid);
      const repoQuota = checkQuota({
        tier: userPlan.tier,
        resource: 'projects',
        currentCount: getOwnerProjects(caller.uid).length,
      });
      if (!repoQuota.allowed) {
        res.status(429).json({
          error: `Repository limit reached (${repoQuota.limit} repos on Free plan). Upgrade to Pro ($14.97/month, or 20% off annual) for unlimited repositories.`,
          upgradeTo: repoQuota.upgradeTo,
          quota: repoQuota,
        });
        return;
      }
    }

    const baseSnapshot = await runLiveDependencyScan({
      packageJsonText,
      lockfileText: typeof lockfileText === 'string' ? lockfileText : null,
      lockfileName: typeof lockfileName === 'string' ? lockfileName : null,
      label: typeof label === 'string' ? label.slice(0, 100) : undefined,
      sourceType: sourceType === 'registry-hook' ? 'upload' : 'upload',
      sourceRef: sourceType === 'registry-hook' ? '@wideway-studio/next-watch' : 'widway-cli',
    });

    const hiddenDependencies = detectHiddenDependencies({
      packageJsonText,
      nodes: baseSnapshot.nodes,
      nextConfigText: typeof nextConfigText === 'string' ? nextConfigText : null,
      sourceFiles: sourceFiles && typeof sourceFiles === 'object' ? (sourceFiles as Record<string, string>) : undefined,
    });
    const framework = detectFramework(packageJsonText, typeof nextConfigText === 'string' ? nextConfigText : null);

    const snapshot = {
      ...baseSnapshot,
      framework,
      sourceType: sourceType === 'registry-hook' ? ('registry-hook' as const) : ('cli' as const),
      hiddenDependencies,
    };

    const { project, notification } = await recordIngestedSnapshot(caller.uid, caller.email, snapshot);
    res.json({ snapshot, project, notification });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to ingest project scan.';
    res.status(400).json({ error: message });
  }
});

// =========================================================
// Existing Scan, Benchmark, GitHub Fetch & AI Advice Routes
// =========================================================
app.get('/api/health/cache', (_req, res) => {
  res.json({
    ok: true,
    cache: getCacheHealth(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    emailProviderConfigured: isEmailProviderConfigured(),
  });
});

app.get('/api/metrics/benchmark', (_req, res) => {
  const totals = AUDIT_BENCHMARKS.reduce(
    (acc, p) => {
      acc.projects += 1;
      acc.totalPackages += p.totalPackages;
      acc.matches += p.matches;
      acc.misses += p.misses;
      acc.extras += p.extras;
      acc.npmAuditTotal += p.npmAuditTotal;
      acc.widwayTotal += p.widwayTotal;
      acc.scanTimeMs += p.scanTimeMs;
      acc.npmAuditTimeMs += p.npmAuditTimeMs;
      acc.suggestedUpgradesTotal += p.suggestedUpgradesTotal;
      acc.upgradesInstalledAndPassed += p.upgradesInstalledAndPassed;
      return acc;
    },
    {
      projects: 0,
      totalPackages: 0,
      matches: 0,
      misses: 0,
      extras: 0,
      npmAuditTotal: 0,
      widwayTotal: 0,
      scanTimeMs: 0,
      npmAuditTimeMs: 0,
      suggestedUpgradesTotal: 0,
      upgradesInstalledAndPassed: 0,
    }
  );

  const recall = totals.npmAuditTotal > 0 ? totals.matches / totals.npmAuditTotal : 1;
  const precision = totals.widwayTotal > 0 ? totals.matches / totals.widwayTotal : 1;
  const upgradePassRate =
    totals.suggestedUpgradesTotal > 0
      ? totals.upgradesInstalledAndPassed / totals.suggestedUpgradesTotal
      : 1;

  res.json({
    projects: AUDIT_BENCHMARKS,
    summary: {
      ...totals,
      recall: Number((recall * 100).toFixed(1)),
      precision: Number((precision * 100).toFixed(1)),
      avgScanTimeMs: Math.round(totals.scanTimeMs / Math.max(1, totals.projects)),
      avgNpmAuditTimeMs: Math.round(totals.npmAuditTimeMs / Math.max(1, totals.projects)),
      upgradePassRate: Number((upgradePassRate * 100).toFixed(1)),
    },
  });
});

app.post('/api/scan', async (req, res) => {
  try {
    const { packageJsonText, lockfileText, lockfileName, label, sourceType, sourceRef } = req.body || {};
    if (typeof packageJsonText !== 'string' || !packageJsonText.trim()) {
      res.status(400).json({ error: 'package.json text is required to run a scan.' });
      return;
    }

    const baseSnapshot = await runLiveDependencyScan({
      packageJsonText,
      lockfileText: typeof lockfileText === 'string' ? lockfileText : null,
      lockfileName: typeof lockfileName === 'string' ? lockfileName : null,
      label: typeof label === 'string' ? label.slice(0, 100) : undefined,
      sourceType: sourceType === 'paste' || sourceType === 'upload' || sourceType === 'github' ? sourceType : 'upload',
      sourceRef: typeof sourceRef === 'string' ? sourceRef.slice(0, 200) : 'uploaded-manifest',
    });

    const hiddenDependencies = detectHiddenDependencies({
      packageJsonText,
      nodes: baseSnapshot.nodes,
    });
    const framework = detectFramework(packageJsonText);

    const snapshot = {
      ...baseSnapshot,
      framework,
      hiddenDependencies,
    };

    res.json({ snapshot });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to scan the uploaded files.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/repo/fetch', async (req, res) => {
  try {
    const { repoUrl } = req.body || {};
    if (typeof repoUrl !== 'string' || !repoUrl.trim()) {
      res.status(400).json({ error: 'Repository URL is required.' });
      return;
    }
    const { owner, repo, branch } = parseGitHubRepoUrl(repoUrl);
    const baseRaw = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}`;

    const fetchRaw = async (filename: string) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const r = await fetch(`${baseRaw}/${filename}`, {
          headers: { 'User-Agent': 'wid-way-dependency-studio/1.0' },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!r.ok) return null;
        return await r.text();
      } catch {
        clearTimeout(timer);
        return null;
      }
    };

    const pkgText = await fetchRaw('package.json');
    if (!pkgText) {
      res.status(404).json({
        error: `Could not locate package.json on branch "${branch}" of ${owner}/${repo}. Confirm the repository is public and uses branch main or specify the tree URL.`,
      });
      return;
    }

    const lockCandidates = ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'];
    let lockfileText: string | null = null;
    let lockfileName: string | null = null;
    for (const candidate of lockCandidates) {
      const content = await fetchRaw(candidate);
      if (content) {
        lockfileText = content;
        lockfileName = candidate;
        break;
      }
    }

    const nextConfigText = (await fetchRaw('next.config.mjs')) || (await fetchRaw('next.config.ts')) || (await fetchRaw('next.config.js'));

    const baseSnapshot = await runLiveDependencyScan({
      packageJsonText: pkgText,
      lockfileText,
      lockfileName,
      label: `${owner}/${repo} (${branch})`,
      sourceType: 'github',
      sourceRef: `https://github.com/${owner}/${repo}`,
    });

    const snapshot = {
      ...baseSnapshot,
      framework: detectFramework(pkgText, nextConfigText),
      hiddenDependencies: detectHiddenDependencies({
        packageJsonText: pkgText,
        nodes: baseSnapshot.nodes,
        nextConfigText,
      }),
    };

    res.json({ snapshot });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch repository manifests.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/ai/explain', async (req, res) => {
  try {
    const caller = await verifyCaller(
      req.headers.authorization,
      typeof req.headers['x-widway-preview-user'] === 'string' ? req.headers['x-widway-preview-user'] : undefined
    );
    if (caller) {
      const plan = getUserPlan(caller.uid);
      const quota = checkQuota({
        tier: plan.tier,
        resource: 'dailyAiCalls',
        currentCount: getDailyAiCount(caller.uid),
      });
      if (!quota.allowed) {
        res.status(429).json({
          error: `Daily AI limit reached (${quota.limit}/day on Free plan). Upgrade to Pro ($14.97/month, 20% off annual) for 500 AI calls/day.`,
          upgradeTo: quota.upgradeTo,
          quota,
        });
        return;
      }
    }

    const node = req.body?.node as DependencyNode | undefined;
    if (!node || typeof node.name !== 'string' || typeof node.version !== 'string') {
      res.status(400).json({ error: 'A valid dependency node is required.' });
      return;
    }
    const advice = await generateFixAdvice(node);
    if (caller) incrementDailyAiCount(caller.uid);
    res.json({ advice });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI advisory request failed.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/ask', async (req, res) => {
  try {
    const caller = await verifyCaller(
      req.headers.authorization,
      typeof req.headers['x-widway-preview-user'] === 'string' ? req.headers['x-widway-preview-user'] : undefined
    );
    if (caller) {
      const plan = getUserPlan(caller.uid);
      const quota = checkQuota({
        tier: plan.tier,
        resource: 'dailyAiCalls',
        currentCount: getDailyAiCount(caller.uid),
      });
      if (!quota.allowed) {
        res.status(429).json({
          error: `Daily AI limit reached (${quota.limit}/day on Free plan). Upgrade to Pro ($14.97/month, 20% off annual) for 500 AI calls/day.`,
          upgradeTo: quota.upgradeTo,
          quota,
        });
        return;
      }
    }

    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const snapshots = Array.isArray(req.body?.snapshots) ? req.body.snapshots : [];
    if (!question) {
      res.status(400).json({ error: 'A question is required.' });
      return;
    }
    if (snapshots.length === 0) {
      res.status(400).json({ error: 'At least one scan snapshot is required.' });
      return;
    }
    const result = await askWidwayAi(question, snapshots);
    if (caller) incrementDailyAiCount(caller.uid);
    res.json({ result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'next-watch AI query failed.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/batch-plan', async (req, res) => {
  try {
    const caller = await verifyCaller(
      req.headers.authorization,
      typeof req.headers['x-widway-preview-user'] === 'string' ? req.headers['x-widway-preview-user'] : undefined
    );
    if (caller) {
      const plan = getUserPlan(caller.uid);
      if (!canUseFeature(plan.tier, 'aiBatchPlanner')) {
        res.status(403).json({
          error: 'AI Batch Upgrade Planner is a Pro feature ($14.97/month, or 20% off annual). Upgrade in Developer Hub to unlock.',
          upgradeTo: 'pro',
        });
        return;
      }
      const quota = checkQuota({
        tier: plan.tier,
        resource: 'dailyAiCalls',
        currentCount: getDailyAiCount(caller.uid),
      });
      if (!quota.allowed) {
        res.status(429).json({
          error: `Daily AI limit reached (${quota.limit}/day).`,
          quota,
        });
        return;
      }
    }

    const snapshot = req.body?.snapshot;
    if (!snapshot || !Array.isArray(snapshot.nodes) || !snapshot.summary) {
      res.status(400).json({ error: 'A valid scan snapshot is required.' });
      return;
    }
    const plan = await generateBatchUpgradePlan(snapshot);
    if (caller) incrementDailyAiCount(caller.uid);
    res.json({ plan });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Batch upgrade plan generation failed.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

// =========================================================
// GitHub Connected Repos Sync & AI One-Click Branch Installer
// =========================================================
app.get('/api/github/repos', async (req, res) => {
  const ghSession = requireGitHubSession(req, res);
  if (!ghSession) return;
  try {
    const repos = await listUserRepos(ghSession.accessToken);
    res.json({ repos });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to list GitHub repositories.';
    res.status(502).json({ error: message });
  }
});

app.get('/api/github/repos/:owner/:repo/branches', async (req, res) => {
  const ghSession = requireGitHubSession(req, res);
  if (!ghSession) return;
  try {
    const branches = await listRepoBranches(
      ghSession.accessToken,
      req.params.owner,
      req.params.repo
    );
    res.json({ branches });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch branches.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/github/repos/sync-all', async (req, res) => {
  const ghSession = requireGitHubSession(req, res);
  if (!ghSession) return;
  try {
    const ownerUid = `gh:${ghSession.user.id}`;
    const ownerEmail = ghSession.user.email || `${ghSession.user.login}@users.noreply.github.com`;
    const repos = await listUserRepos(ghSession.accessToken);

    const ownerPlan = getUserPlan(ownerUid);
    const repoLimit = getPlanDefinition(ownerPlan.tier).limits.maxProjects;
    const targets = repoLimit !== null ? repos.slice(0, repoLimit) : repos.slice(0, 25);
    const synced: Array<{ fullName: string; branch: string; snapshotId: string; hiddenCount: number }> = [];
    const skipped: Array<{ fullName: string; reason: string }> = [];

    for (const r of targets) {
      try {
        if (repoLimit !== null && !hasOwnerProject(ownerUid, r.name) && getOwnerProjects(ownerUid).length >= repoLimit) {
          skipped.push({ fullName: r.fullName, reason: `Free plan limit (${repoLimit} repos max). Upgrade to Pro for unlimited repos.` });
          continue;
        }
        const pkg = await getRepoFile(ghSession.accessToken, r.owner, r.name, 'package.json', r.defaultBranch);
        if (!pkg) {
          skipped.push({ fullName: r.fullName, reason: 'No root package.json' });
          continue;
        }
        const lock =
          (await getRepoFile(ghSession.accessToken, r.owner, r.name, 'package-lock.json', r.defaultBranch)) ||
          (await getRepoFile(ghSession.accessToken, r.owner, r.name, 'yarn.lock', r.defaultBranch)) ||
          (await getRepoFile(ghSession.accessToken, r.owner, r.name, 'pnpm-lock.yaml', r.defaultBranch));
        const nextCfg =
          (await getRepoFile(ghSession.accessToken, r.owner, r.name, 'next.config.mjs', r.defaultBranch)) ||
          (await getRepoFile(ghSession.accessToken, r.owner, r.name, 'next.config.ts', r.defaultBranch)) ||
          (await getRepoFile(ghSession.accessToken, r.owner, r.name, 'next.config.js', r.defaultBranch));

        const baseSnapshot = await runLiveDependencyScan({
          packageJsonText: pkg.content,
          lockfileText: lock?.content || null,
          lockfileName: lock?.path || null,
          label: `${r.fullName} (${r.defaultBranch})`,
          sourceType: 'github',
          sourceRef: r.htmlUrl,
        });

        const hiddenDependencies = detectHiddenDependencies({
          packageJsonText: pkg.content,
          nodes: baseSnapshot.nodes,
          nextConfigText: nextCfg?.content || null,
        });

        const snapshot = {
          ...baseSnapshot,
          framework: detectFramework(pkg.content, nextCfg?.content || null),
          hiddenDependencies,
        };

        await recordIngestedSnapshot(ownerUid, ownerEmail, snapshot);
        synced.push({
          fullName: r.fullName,
          branch: r.defaultBranch,
          snapshotId: snapshot.id,
          hiddenCount: hiddenDependencies.length,
        });
      } catch (innerErr) {
        skipped.push({
          fullName: r.fullName,
          reason: innerErr instanceof Error ? innerErr.message : 'Scan failed',
        });
      }
    }

    res.json({ totalRepos: repos.length, synced, skipped });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to sync repositories.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/github/repos/ai-plan', async (req, res) => {
  const ghSession = requireGitHubSession(req, res);
  if (!ghSession) return;
  try {
    const ownerUid = `gh:${ghSession.user.id}`;
    const ownerPlan = getUserPlan(ownerUid);
    if (!canUseFeature(ownerPlan.tier, 'aiGitHubAutoInstall')) {
      res.status(403).json({
        error: 'AI GitHub one-click install planner is a Pro feature ($14.97/month, or 20% off annual). Upgrade to unlock.',
        upgradeTo: 'pro',
      });
      return;
    }
    const { owner, repo, branch } = req.body || {};
    if (typeof owner !== 'string' || typeof repo !== 'string' || typeof branch !== 'string') {
      res.status(400).json({ error: 'owner, repo, and branch are required.' });
      return;
    }
    const origin = getRequestOrigin(req);
    const plan = await generateAiInstallPlan(
      ghSession.accessToken,
      owner,
      repo,
      branch,
      `${origin}/registry/`
    );
    incrementDailyAiCount(ownerUid);
    res.json({ plan });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI install plan.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 400;
    res.status(status).json({ error: message });
  }
});

app.post('/api/github/repos/install', async (req, res) => {
  const ghSession = requireGitHubSession(req, res);
  if (!ghSession) return;
  try {
    const { owner, repo, branch, files, mode, commitMessage, prTitle, prBody } = req.body || {};
    if (typeof owner !== 'string' || typeof repo !== 'string' || typeof branch !== 'string') {
      res.status(400).json({ error: 'owner, repo, and branch are required.' });
      return;
    }
    const safeMode = mode === 'direct' ? 'direct' : 'pr';
    const result = await commitInstallToBranch(
      ghSession.accessToken,
      owner,
      repo,
      branch,
      Array.isArray(files) ? files : [],
      {
        mode: safeMode,
        commitMessage: typeof commitMessage === 'string' && commitMessage.trim() ? commitMessage : 'chore: install @wideway-studio/next-watch',
        prTitle: typeof prTitle === 'string' ? prTitle : undefined,
        prBody: typeof prBody === 'string' ? prBody : undefined,
      }
    );
    res.json({ result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to install watcher on GitHub branch.';
    res.status(400).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`next-watch server (Wideway Studio) listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start next-watch server:', err);
  process.exit(1);
});
