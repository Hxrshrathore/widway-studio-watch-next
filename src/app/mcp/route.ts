import { NextResponse } from 'next/server';
import { askWidwayAi, generateBatchUpgradePlan, generateFixAdvice } from '@/server/ai.ts';
import {
  getDailyAiCount,
  getOwnerNotifications,
  getOwnerProjects,
  getOwnerSnapshots,
  getUserPlan,
  incrementDailyAiCount,
  markNotificationRead,
} from '@/server/hub.ts';
import { enforceRateLimit, getRequestOrigin, parseJsonBody, requireCaller } from '@/server/http.ts';
import {
  MCP_PROMPTS,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
  handleMcpRpcRequest,
  type JsonRpcRequest,
} from '@/server/mcp.ts';
import { getPlanDefinition } from '@/src/shared/plans.ts';
import type { DependencyNode } from '@/src/shared/types.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const origin = getRequestOrigin(req);
  return NextResponse.json({
    service: 'next-depwatcher MCP Server',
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
}

export async function DELETE() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'mcp', limit: 60, windowSeconds: 60 });
  if (limited) return limited;

  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  const userPlan = await getUserPlan(caller.uid);
  const planDef = getPlanDefinition(userPlan.tier);
  const body = await parseJsonBody<JsonRpcRequest | JsonRpcRequest[]>(req);

  if (!planDef.limits.mcpServerAccess) {
    const rpcErr = (id: string | number | null = null) => ({
      jsonrpc: '2.0' as const,
      id,
      error: {
        code: -32001,
        message:
          'next-depwatcher MCP Server requires a Pro plan ($14.97/month, or $11.98/month billed annually with 20% off). Upgrade in your Developer Hub to connect Claude Code, Cursor, VS Code, or Windsurf.',
        data: {
          currentTier: userPlan.tier,
          upgradeTo: 'pro',
          pricingPath: '/pricing',
          mcpPath: '/?page=mcp',
        },
      },
    });
    if (Array.isArray(body)) {
      return NextResponse.json(
        body.slice(0, 20).map((msg) => rpcErr(msg && msg.id !== undefined ? (msg.id ?? null) : null)),
        { status: 403 }
      );
    }
    const singleId = body && body.id !== undefined ? (body.id ?? null) : null;
    return NextResponse.json(rpcErr(singleId), { status: 403 });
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

  if (Array.isArray(body)) {
    const out = [];
    for (const msg of body.slice(0, 20)) {
      const r = await handleMcpRpcRequest(msg, ctx);
      if (r) out.push(r);
    }
    if (out.length === 0) return new NextResponse(null, { status: 202 });
    return NextResponse.json(out);
  }

  const response = await handleMcpRpcRequest(body, ctx);
  if (!response) return new NextResponse(null, { status: 202 });
  return NextResponse.json(response);
}
