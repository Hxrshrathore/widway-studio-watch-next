import type {
  AIAskResult,
  AIBatchUpgradePlan,
  AIExplanationResult,
  DependencyNode,
  HubConnectedProject,
  HubNotification,
  ScanSnapshot,
} from '../src/shared/types.ts';
import {
  canUseFeature,
  checkQuota,
  computePlanPrice,
  getPlanDefinition,
  type BillingCycle,
  type PlanTier,
} from '../src/shared/plans.ts';

import { getPackageMeta } from './tarball.ts';

export const MCP_PROTOCOL_VERSION = '2025-03-26';

export const MCP_SERVER_INFO = {
  name: 'next-depwatcher-mcp',
  version: getPackageMeta().version,
  description: 'next-depwatcher (maintained by Hxrshrathore, https://github.com/Hxrshrathore) dependency security, hidden-dependency radar, and remediation MCP server for AI coding agents.',
};

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export interface McpToolDef {
  name: string;
  title: string;
  description: string;
  tierRequired: 'free' | 'pro';
  usesAi?: boolean;
  inputSchema: Record<string, unknown>;
}

export function isMcpToolUnlocked(tool: Pick<McpToolDef, 'tierRequired'>, tier: PlanTier): boolean {
  return tool.tierRequired === 'free' || canUseFeature(tier, 'mcpAdvancedTools');
}

export const MCP_TOOLS: readonly McpToolDef[] = [
  {
    name: 'widway_list_projects',
    title: 'List Connected Projects',
    description:
      'List repositories connected to your next-depwatcher workspace along with risk scores, vulnerability counts, hidden dependency counts, framework, and snapshot IDs.',
    tierRequired: 'free',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'widway_get_project_findings',
    title: 'Get Project Vulnerabilities & Hidden Deps',
    description:
      'Inspect vulnerabilities, hidden/phantom dependencies, risky lifecycle scripts, license flags, and shortest dependency paths for one repository.',
    tierRequired: 'free',
    inputSchema: {
      type: 'object',
      properties: {
        project: {
          type: 'string',
          description: 'Project name (partial match allowed) or exact snapshotId.',
        },
        minSeverity: {
          type: 'string',
          enum: ['CRITICAL', 'HIGH', 'MODERATE', 'LOW', 'ALL'],
          description: 'Filter findings by minimum severity level.',
        },
      },
      required: ['project'],
      additionalProperties: false,
    },
  },
  {
    name: 'widway_get_fix_command',
    title: 'Get Exact Fix Command',
    description:
      'Return the deterministic npm install or package.json overrides command to remediate a specific package vulnerability in a repository.',
    tierRequired: 'pro',
    inputSchema: {
      type: 'object',
      properties: {
        project: {
          type: 'string',
          description: 'Project name or snapshotId.',
        },
        packageName: {
          type: 'string',
          description: 'Exact npm package name to fix (e.g. lodash, axios, next).',
        },
      },
      required: ['project', 'packageName'],
      additionalProperties: false,
    },
  },
  {
    name: 'widway_list_alerts',
    title: 'List Security Alerts',
    description: 'Return recent unread or all security and hidden-dependency alerts for your workspace.',
    tierRequired: 'pro',
    inputSchema: {
      type: 'object',
      properties: {
        unreadOnly: {
          type: 'boolean',
          description: 'When true, returns only unread alerts.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'widway_mark_alert_read',
    title: 'Mark Alert Resolved / Read',
    description: 'Mark a specific alert ID (or "all") as read after fixing a bug in your repository.',
    tierRequired: 'pro',
    inputSchema: {
      type: 'object',
      properties: {
        notificationId: {
          type: 'string',
          description: 'Notification ID to mark read, or "all".',
        },
      },
      required: ['notificationId'],
      additionalProperties: false,
    },
  },
  {
    name: 'widway_generate_batch_upgrade_plan',
    title: 'Generate Batch Upgrade Plan',
    description:
      'Separate safe patch/minor/override upgrades from risky major bumps, return PR title, install command, overrides JSON, and projected risk reduction.',
    tierRequired: 'pro',
    usesAi: true,
    inputSchema: {
      type: 'object',
      properties: {
        project: {
          type: 'string',
          description: 'Project name or snapshotId.',
        },
      },
      required: ['project'],
      additionalProperties: false,
    },
  },
  {
    name: 'widway_explain_vulnerability',
    title: 'AI Vulnerability Advisor',
    description:
      'Get grounded AI security explanation, exploitability impact, semver risk notes, and step-by-step remediation instructions for a package.',
    tierRequired: 'pro',
    usesAi: true,
    inputSchema: {
      type: 'object',
      properties: {
        project: {
          type: 'string',
          description: 'Project name or snapshotId.',
        },
        packageName: {
          type: 'string',
          description: 'Exact npm package name to explain.',
        },
      },
      required: ['project', 'packageName'],
      additionalProperties: false,
    },
  },
  {
    name: 'widway_ask_advisor',
    title: 'Ask next-depwatcher AI Advisor',
    description:
      'Ask a natural-language question across all connected repositories (highest risk bugs, phantom imports, license flags, safe upgrades).',
    tierRequired: 'pro',
    usesAi: true,
    inputSchema: {
      type: 'object',
      properties: {
        question: {
          type: 'string',
          description: 'Your security or dependency question (max 300 chars).',
        },
      },
      required: ['question'],
      additionalProperties: false,
    },
  },
];

export const MCP_RESOURCES = [
  {
    uri: 'widway://projects',
    name: 'Connected Repositories',
    description: 'Live summary of connected repositories, risk scores, and advisory counts.',
    mimeType: 'application/json',
  },
  {
    uri: 'widway://alerts',
    name: 'Security Alerts',
    description: 'Recent security and hidden-dependency alerts in your workspace.',
    mimeType: 'application/json',
  },
  {
    uri: 'widway://plan',
    name: 'Plan & Quotas',
    description: 'Active next-depwatcher subscription tier, AI quota usage, and unlocked MCP tools.',
    mimeType: 'application/json',
  },
] as const;

export const MCP_PROMPTS = [
  {
    name: 'fix_highest_risk_repo',
    description: 'Inspect the highest-risk connected repository and generate a safe step-by-step remediation plan.',
    arguments: [
      {
        name: 'project',
        description: 'Optional project name to focus on.',
        required: false,
      },
    ],
  },
  {
    name: 'audit_hidden_deps',
    description: 'Find phantom imports, Next.js plugin dependencies, shadowed duplicates, and risky lifecycle scripts.',
    arguments: [
      {
        name: 'project',
        description: 'Project name or snapshotId to inspect.',
        required: true,
      },
    ],
  },
] as const;

export interface McpExecutionContext {
  ownerId: string;
  ownerEmail: string;
  tier: PlanTier;
  billingCycle: BillingCycle;
  getProjects: () => HubConnectedProject[] | Promise<HubConnectedProject[]>;
  getSnapshots: () => ScanSnapshot[] | Promise<ScanSnapshot[]>;
  getNotifications: () => HubNotification[] | Promise<HubNotification[]>;
  markAlertRead: (notificationId: string | 'all') => void | number | Promise<void | number>;
  getDailyAiCount: () => number | Promise<number>;
  incrementDailyAiCount: () => number | Promise<number>;
  explainPackage: (node: DependencyNode) => Promise<AIExplanationResult>;
  askAdvisor: (question: string, snapshots: ScanSnapshot[]) => Promise<AIAskResult>;
  buildBatchPlan: (snapshot: ScanSnapshot) => Promise<AIBatchUpgradePlan>;
}

const SEVERITY_ORDER: Record<string, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MODERATE: 2,
  LOW: 1,
  NONE: 0,
  ALL: 0,
};

function okResult(id: string | number | null, result: unknown): JsonRpcResponse {
  return { jsonrpc: '2.0', id, result };
}

function errResult(id: string | number | null, code: number, message: string, data?: unknown): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: data !== undefined ? { code, message, data } : { code, message },
  };
}

function toolText(payload: unknown, isError = false) {
  return {
    isError,
    content: [
      {
        type: 'text',
        text: typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function findSnapshot(snapshots: ScanSnapshot[], query: string): ScanSnapshot | null {
  const needle = query.trim().toLowerCase();
  if (!needle) return null;
  return (
    snapshots.find((s) => s.id.toLowerCase() === needle) ||
    snapshots.find((s) => s.projectName.toLowerCase() === needle) ||
    snapshots.find((s) => s.projectName.toLowerCase().includes(needle)) ||
    null
  );
}

function computeDeterministicFixCommand(node: DependencyNode): string {
  if (!node.suggestedFixVersion) {
    return `# No automated fixed version published yet for ${node.name}@${node.version}`;
  }
  if (node.direct) {
    const flag = node.scope === 'dev' ? ' -D' : '';
    return `npm install${flag} ${node.name}@${node.suggestedFixVersion}`;
  }
  return `# Add to package.json "overrides":\n"${node.name}": "${node.suggestedFixVersion}"\n# Then run: npm install`;
}

async function checkAiQuotaOrError(ctx: McpExecutionContext) {
  const quota = checkQuota({
    tier: ctx.tier,
    resource: 'dailyAiCalls',
    currentCount: await ctx.getDailyAiCount(),
  });
  if (!quota.allowed) {
    return {
      allowed: false as const,
      response: toolText(
        {
          error: `Daily AI request limit reached (${quota.limit}/day on ${ctx.tier} plan). Upgrade to Pro ($14.97/mo, or $9.99/mo Founding Developer offer for the first 25 subscribers) for 50 AI calls/day and all 8 MCP tools.`,
          upgradeTo: quota.upgradeTo,
          quota,
        },
        true
      ),
    };
  }
  return { allowed: true as const, quota };
}

export async function handleMcpRpcRequest(
  rawMessage: JsonRpcRequest,
  ctx: McpExecutionContext
): Promise<JsonRpcResponse | null> {
  if (!rawMessage || typeof rawMessage !== 'object') {
    return errResult(null, -32600, 'Invalid JSON-RPC request object.');
  }

  const hasId = Object.prototype.hasOwnProperty.call(rawMessage, 'id') && rawMessage.id !== undefined;
  const id = hasId ? (rawMessage.id ?? null) : null;
  const method = typeof rawMessage.method === 'string' ? rawMessage.method : '';
  const params = rawMessage.params && typeof rawMessage.params === 'object' ? rawMessage.params : {};

  // Notifications carry no id and expect no response body
  if (method.startsWith('notifications/') && !hasId) {
    return null;
  }

  if (method === 'initialize') {
    return okResult(id, {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
        prompts: { listChanged: false },
      },
      serverInfo: MCP_SERVER_INFO,
      instructions:
        'Use widway_list_projects to discover connected repositories, widway_get_project_findings to inspect CVEs and hidden dependencies, and widway_get_fix_command or widway_generate_batch_upgrade_plan to remediate safely.',
    });
  }

  if (method === 'ping') {
    return okResult(id, {});
  }

  if (method === 'tools/list') {
    return okResult(id, {
      tools: MCP_TOOLS.map((t) => {
        const unlocked = isMcpToolUnlocked(t, ctx.tier);
        return {
          name: t.name,
          title: t.title,
          description: unlocked ? t.description : `[Pro Plan Required] ${t.description}`,
          inputSchema: t.inputSchema,
          annotations: {
            tierRequired: t.tierRequired,
            unlocked,
            usesAi: Boolean(t.usesAi),
          },
        };
      }),
    });
  }

  if (method === 'resources/list') {
    return okResult(id, { resources: MCP_RESOURCES });
  }

  if (method === 'resources/read') {
    if (!canUseFeature(ctx.tier, 'mcpAdvancedTools')) {
      return errResult(
        id,
        -32001,
        'MCP resources require Pro ($14.97/month, or $9.99/month Founding Developer offer for the first 25 subscribers). Free includes 2 basic read-only tools: widway_list_projects and widway_get_project_findings.',
        { currentTier: ctx.tier, upgradeTo: 'pro', pricingPath: '/pricing', mcpPath: '/?page=mcp' }
      );
    }
    const uri = typeof params.uri === 'string' ? params.uri : '';
    if (uri === 'widway://projects') {
      return okResult(id, {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify({ projects: await ctx.getProjects() }, null, 2),
          },
        ],
      });
    }
    if (uri === 'widway://alerts') {
      return okResult(id, {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify({ alerts: await ctx.getNotifications() }, null, 2),
          },
        ],
      });
    }
    if (uri === 'widway://plan') {
      const plan = getPlanDefinition(ctx.tier);
      const pricing = computePlanPrice(ctx.tier, ctx.billingCycle);
      return okResult(id, {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                tier: ctx.tier,
                name: plan.name,
                pricing,
                limits: plan.limits,
                dailyAiUsed: await ctx.getDailyAiCount(),
                connectedProjects: (await ctx.getProjects()).length,
              },
              null,
              2
            ),
          },
        ],
      });
    }
    return errResult(id, -32002, `Resource not found: ${uri}`);
  }

  if (method === 'prompts/list') {
    return okResult(id, { prompts: MCP_PROMPTS });
  }

  if (method === 'prompts/get') {
    if (!canUseFeature(ctx.tier, 'mcpAdvancedTools')) {
      return errResult(
        id,
        -32001,
        'MCP guided prompts require Pro ($14.97/month, or $9.99/month Founding Developer offer for the first 25 subscribers). Free includes 2 basic read-only tools.',
        { currentTier: ctx.tier, upgradeTo: 'pro', pricingPath: '/pricing', mcpPath: '/?page=mcp' }
      );
    }
    const promptName = typeof params.name === 'string' ? params.name : '';
    const args = (params.arguments && typeof params.arguments === 'object'
      ? params.arguments
      : {}) as Record<string, string>;

    if (promptName === 'fix_highest_risk_repo') {
      const focus = args.project ? `Focus specifically on "${args.project}".` : 'Start by calling widway_list_projects and pick the highest-risk repository.';
      return okResult(id, {
        description: 'Generate and apply a safe dependency remediation plan.',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `${focus} Then call widway_get_project_findings and widway_get_fix_command (or widway_generate_batch_upgrade_plan on Pro) to produce a non-breaking fix plan and exact package.json changes.`,
            },
          },
        ],
      });
    }

    if (promptName === 'audit_hidden_deps') {
      const target = args.project || '';
      if (!target) {
        return errResult(id, -32602, 'Prompt argument "project" is required.');
      }
      return okResult(id, {
        description: 'Audit phantom imports, build plugins, duplicate versions, and lifecycle scripts.',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Call widway_get_project_findings for "${target}". Summarize all hiddenDependencies (phantom imports, config plugins, shadowed versions, risky install scripts) and tell me the exact fixes needed.`,
            },
          },
        ],
      });
    }

    return errResult(id, -32602, `Prompt not found: ${promptName}`);
  }

  if (method === 'tools/call') {
    const toolName = typeof params.name === 'string' ? params.name : '';
    const args = (params.arguments && typeof params.arguments === 'object'
      ? params.arguments
      : {}) as Record<string, unknown>;

    const def = MCP_TOOLS.find((t) => t.name === toolName);
    if (!def) {
      return errResult(id, -32602, `Unknown MCP tool: "${toolName}".`);
    }

    if (!isMcpToolUnlocked(def, ctx.tier)) {
      return okResult(
        id,
        toolText(
          {
            error: `Tool "${toolName}" requires Pro ($14.97/month, $11.98/month annual, or $9.99/month Founding Developer offer for the first 25 subscribers) or Self-Host mode. Your Free plan includes 2 basic read-only tools: widway_list_projects and widway_get_project_findings.`,
            currentTier: ctx.tier,
            upgradeTo: 'pro',
            pricingPath: '/pricing',
            mcpPath: '/?page=mcp',
          },
          true
        )
      );
    }

    if (toolName === 'widway_list_projects') {
      const projects = await ctx.getProjects();
      const repoQuota = checkQuota({
        tier: ctx.tier,
        resource: 'projects',
        currentCount: projects.length,
      });
      return okResult(
        id,
        toolText({
          tier: ctx.tier,
          count: projects.length,
          repoLimit: repoQuota.limit,
          projects,
        })
      );
    }

    if (toolName === 'widway_list_alerts') {
      const unreadOnly = args.unreadOnly === true;
      const all = await ctx.getNotifications();
      const filtered = unreadOnly ? all.filter((n) => !n.read) : all;
      return okResult(id, toolText({ count: filtered.length, alerts: filtered.slice(0, 25) }));
    }

    if (toolName === 'widway_mark_alert_read') {
      const notificationId = typeof args.notificationId === 'string' ? args.notificationId.trim() : '';
      if (!notificationId) {
        return errResult(id, -32602, 'Parameter "notificationId" is required.');
      }
      await ctx.markAlertRead(notificationId === 'all' ? 'all' : notificationId);
      return okResult(id, toolText({ ok: true, marked: notificationId }));
    }

    if (toolName === 'widway_get_project_findings') {
      const projectQuery = typeof args.project === 'string' ? args.project : '';
      const minSev = typeof args.minSeverity === 'string' ? args.minSeverity.toUpperCase() : 'ALL';
      const minRank = SEVERITY_ORDER[minSev] ?? 0;
      const snap = findSnapshot(await ctx.getSnapshots(), projectQuery);
      if (!snap) {
        return okResult(id, toolText({ error: `No connected snapshot found matching "${projectQuery}". Call widway_list_projects first.` }, true));
      }

      const findings = snap.nodes
        .filter((n) => n.vulnerabilities.length > 0 || n.licenseCategory === 'copyleft' || n.outdatedKind === 'major')
        .filter((n) => (SEVERITY_ORDER[n.highestSeverity] ?? 0) >= minRank)
        .sort((a, b) => b.risk.finalScore - a.risk.finalScore)
        .slice(0, 25)
        .map((n) => ({
          name: n.name,
          version: n.version,
          direct: n.direct,
          scope: n.scope,
          highestSeverity: n.highestSeverity,
          riskScore: n.risk.finalScore,
          suggestedFixVersion: n.suggestedFixVersion,
          fixType: n.fixType,
          advisories: n.vulnerabilities.slice(0, 3).map((v) => ({
            id: v.id,
            severity: v.severity,
            summary: v.summary,
            fixedVersion: v.fixedVersion,
          })),
          shortestPath: n.paths[0] || [n.name],
        }));

      return okResult(
        id,
        toolText({
          snapshotId: snap.id,
          projectName: snap.projectName,
          framework: snap.framework || 'unknown',
          projectRiskScore: snap.summary.projectRiskScore,
          bySeverity: snap.summary.bySeverity,
          findingsCount: findings.length,
          findings,
          hiddenDependencies: (snap.hiddenDependencies || []).slice(0, 20),
        })
      );
    }

    if (toolName === 'widway_get_fix_command') {
      const projectQuery = typeof args.project === 'string' ? args.project : '';
      const packageName = typeof args.packageName === 'string' ? args.packageName.trim() : '';
      if (!packageName) {
        return errResult(id, -32602, 'Parameter "packageName" is required.');
      }
      const snap = findSnapshot(await ctx.getSnapshots(), projectQuery);
      if (!snap) {
        return okResult(id, toolText({ error: `Project "${projectQuery}" not found.` }, true));
      }
      const node = snap.nodes.find((n) => n.name.toLowerCase() === packageName.toLowerCase());
      if (!node) {
        return okResult(id, toolText({ error: `Package "${packageName}" not found in "${snap.projectName}".` }, true));
      }
      return okResult(
        id,
        toolText({
          projectName: snap.projectName,
          packageName: node.name,
          installedVersion: node.version,
          suggestedFixVersion: node.suggestedFixVersion,
          fixType: node.fixType,
          direct: node.direct,
          scope: node.scope,
          command: computeDeterministicFixCommand(node),
          advisories: node.vulnerabilities.map((v) => v.id),
        })
      );
    }

    if (toolName === 'widway_explain_vulnerability') {
      const projectQuery = typeof args.project === 'string' ? args.project : '';
      const packageName = typeof args.packageName === 'string' ? args.packageName.trim() : '';
      const snap = findSnapshot(await ctx.getSnapshots(), projectQuery);
      if (!snap) return okResult(id, toolText({ error: `Project "${projectQuery}" not found.` }, true));
      const node = snap.nodes.find((n) => n.name.toLowerCase() === packageName.toLowerCase());
      if (!node) return okResult(id, toolText({ error: `Package "${packageName}" not found in "${snap.projectName}".` }, true));

      const aiCheck = await checkAiQuotaOrError(ctx);
      if (!aiCheck.allowed) return okResult(id, aiCheck.response);

      try {
        const advice = await ctx.explainPackage(node);
        await ctx.incrementDailyAiCount();
        return okResult(id, toolText(advice));
      } catch (err) {
        return okResult(
          id,
          toolText(
            {
              error: err instanceof Error ? err.message : 'Unable to generate AI vulnerability explanation.',
              deterministicFixCommand: computeDeterministicFixCommand(node),
            },
            true
          )
        );
      }
    }

    if (toolName === 'widway_generate_batch_upgrade_plan') {
      const projectQuery = typeof args.project === 'string' ? args.project : '';
      const snap = findSnapshot(await ctx.getSnapshots(), projectQuery);
      if (!snap) return okResult(id, toolText({ error: `Project "${projectQuery}" not found.` }, true));

      const aiCheck = await checkAiQuotaOrError(ctx);
      if (!aiCheck.allowed) return okResult(id, aiCheck.response);

      try {
        const plan = await ctx.buildBatchPlan(snap);
        await ctx.incrementDailyAiCount();
        return okResult(id, toolText(plan));
      } catch (err) {
        return okResult(
          id,
          toolText({ error: err instanceof Error ? err.message : 'Unable to generate batch upgrade plan.' }, true)
        );
      }
    }

    if (toolName === 'widway_ask_advisor') {
      const question = typeof args.question === 'string' ? args.question.trim().slice(0, 300) : '';
      if (!question) {
        return errResult(id, -32602, 'Parameter "question" is required.');
      }
      const snaps = await ctx.getSnapshots();
      if (snaps.length === 0) {
        return okResult(id, toolText({ error: 'No connected repository snapshots found yet. Run `npx widway scan` or sync from GitHub first.' }, true));
      }
      const aiCheck = await checkAiQuotaOrError(ctx);
      if (!aiCheck.allowed) return okResult(id, aiCheck.response);

      try {
        const answer = await ctx.askAdvisor(question, snaps);
        await ctx.incrementDailyAiCount();
        return okResult(id, toolText(answer));
      } catch (err) {
        return okResult(
          id,
          toolText({ error: err instanceof Error ? err.message : 'AI advisor request failed.' }, true)
        );
      }
    }
  }

  return errResult(id, -32601, `Method not found: "${method}".`);
}
