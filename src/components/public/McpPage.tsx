import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Copy,
  Lock,
  MessageSquareCode,
  Minus,
  PlugZap,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { Counter } from '../Counter';
import { McpClientLogos } from '../McpClientLogos';
import { ANNUAL_DISCOUNT_PERCENT, computePlanPrice } from '../../shared/plans';
import {
  EASE_APPLE,
  SPRING_SNAPPY,
  staggerContainer,
  staggerItem,
  viewSwitchVariants,
} from '../../lib/motion';
import type { PublicRoute } from '../../shared/publicPages';

interface McpPageProps {
  onNavigate?: (route: PublicRoute) => void;
  onGetStarted?: () => void;
}

type AgentClient = 'claude' | 'cursor' | 'vscode' | 'windsurf' | 'curl';

interface McpToolItem {
  name: string;
  title: string;
  description: string;
  tierRequired?: 'free' | 'pro';
  usesAi?: boolean;
}

interface McpResourceItem {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

interface McpPromptItem {
  name: string;
  description: string;
}

const FALLBACK_TOOLS: readonly McpToolItem[] = [
  {
    name: 'widway_list_projects',
    title: 'List Connected Projects',
    tierRequired: 'free',
    description:
      'List repositories connected to your next-depwatcher workspace along with risk scores, vulnerability counts, hidden dependency counts, and snapshot IDs.',
  },
  {
    name: 'widway_get_project_findings',
    title: 'Get Project Vulnerabilities & Hidden Deps',
    tierRequired: 'free',
    description:
      'Inspect vulnerabilities, hidden/phantom dependencies, risky lifecycle scripts, license flags, and shortest dependency paths for one repository.',
  },
  {
    name: 'widway_get_fix_command',
    title: 'Get Exact Fix Command',
    description:
      'Return the deterministic npm install or package.json overrides command to remediate a specific package vulnerability in a repository.',
  },
  {
    name: 'widway_list_alerts',
    title: 'List Security Alerts',
    description:
      'Return recent unread or all security and hidden-dependency alerts across your connected workspace.',
  },
  {
    name: 'widway_mark_alert_read',
    title: 'Mark Alert Resolved / Read',
    description:
      'Mark a specific alert ID (or "all") as read after applying and verifying a fix in your repository.',
  },
  {
    name: 'widway_generate_batch_upgrade_plan',
    title: 'Generate Batch Upgrade Plan',
    usesAi: true,
    description:
      'Separate safe patch/minor/override upgrades from risky major bumps, return PR title, install command, overrides JSON, and projected risk reduction.',
  },
  {
    name: 'widway_explain_vulnerability',
    title: 'AI Vulnerability Advisor',
    usesAi: true,
    description:
      'Get grounded AI security explanation, exploitability impact, semver risk notes, and step-by-step remediation instructions for a package.',
  },
  {
    name: 'widway_ask_advisor',
    title: 'Ask next-depwatcher AI Advisor',
    usesAi: true,
    description:
      'Ask a natural-language question across all connected repositories (highest risk bugs, phantom imports, license flags, safe upgrades).',
  },
];

const FALLBACK_RESOURCES: readonly McpResourceItem[] = [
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
];

const FALLBACK_PROMPTS: readonly McpPromptItem[] = [
  {
    name: 'fix_highest_risk_repo',
    description:
      'Inspect the highest-risk connected repository and generate a safe step-by-step remediation plan.',
  },
  {
    name: 'audit_hidden_deps',
    description:
      'Find phantom imports, Next.js plugin dependencies, shadowed duplicates, and risky lifecycle scripts.',
  },
];

export const McpPage: React.FC<McpPageProps> = ({ onNavigate, onGetStarted }) => {
  const [client, setClient] = useState<AgentClient>('claude');
  const [copied, setCopied] = useState(false);
  const [tools, setTools] = useState<readonly McpToolItem[]>(FALLBACK_TOOLS);
  const [resources, setResources] = useState<readonly McpResourceItem[]>(FALLBACK_RESOURCES);
  const [prompts, setPrompts] = useState<readonly McpPromptItem[]>(FALLBACK_PROMPTS);
  const [protocolVersion, setProtocolVersion] = useState('2025-03-26');

  const endpoint =
    typeof window !== 'undefined' ? `${window.location.origin}/mcp` : 'https://widway-studio-watch-next.vercel.app/mcp';
  const proAnnual = computePlanPrice('pro', 'annual');

  useEffect(() => {
    fetch('/mcp')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        if (typeof data.protocolVersion === 'string') setProtocolVersion(data.protocolVersion);
        if (Array.isArray(data.tools) && data.tools.length > 0) setTools(data.tools);
        if (Array.isArray(data.resources) && data.resources.length > 0) setResources(data.resources);
        if (Array.isArray(data.prompts) && data.prompts.length > 0) setPrompts(data.prompts);
      })
      .catch(() => {
        // Keep static fallback catalog when offline
      });
  }, []);

  const snippetByClient: Record<AgentClient, string> = {
    claude: `claude mcp add --transport http next-depwatcher "${endpoint}" \\
  --header "Authorization: Bearer <YOUR_PRO_API_KEY>"`,
    cursor: JSON.stringify(
      {
        mcpServers: {
          'next-depwatcher': {
            url: endpoint,
            headers: {
              Authorization: 'Bearer <YOUR_PRO_API_KEY>',
            },
          },
        },
      },
      null,
      2
    ),
    vscode: JSON.stringify(
      {
        servers: {
          'next-depwatcher': {
            type: 'http',
            url: endpoint,
            headers: {
              Authorization: 'Bearer <YOUR_PRO_API_KEY>',
            },
          },
        },
      },
      null,
      2
    ),
    windsurf: JSON.stringify(
      {
        mcpServers: {
          'next-depwatcher': {
            serverUrl: endpoint,
            headers: {
              Authorization: 'Bearer <YOUR_PRO_API_KEY>',
            },
          },
        },
      },
      null,
      2
    ),
    curl: `curl -X POST "${endpoint}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <YOUR_PRO_API_KEY>" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"widway_list_projects","arguments":{}}}'`,
  };

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippetByClient[client]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="mx-auto max-w-[1120px] space-y-10 px-4 py-8 sm:space-y-16 sm:px-6 sm:py-16">
      {/* Hero */}
      <header className="space-y-4 border-b border-black/[0.07] pb-8 text-center sm:space-y-5 sm:pb-12">
        <p className="inline-flex items-center gap-2 text-xs font-medium text-[#0071E3]">
          <PlugZap className="h-4 w-4" />
          <span>Model Context Protocol · Pro Plan</span>
        </p>
        <h1 className="mx-auto max-w-3xl font-display text-3xl font-semibold leading-[1.06] tracking-[-0.032em] text-[#1D1D1F] sm:text-5xl">
          Connect your AI coding agent to every connected repo.
        </h1>
        <p className="mx-auto max-w-2xl text-[15px] leading-relaxed text-[#6E6E73] sm:text-[16px]">
          next-depwatcher (by Hxrshrathore) exposes a Streamable HTTP MCP server so Claude Code, Google Antigravity, Codex, Cursor, VS Code, Windsurf, Ollama, Cline, and Zed
          can inspect vulnerabilities, trace phantom imports, and apply exact package fixes straight
          from your workspace. Available exclusively on{' '}
          <strong className="font-semibold text-[#1D1D1F]">
            Pro ($14.97/mo · {proAnnual.effectiveMonthlyLabel}/mo annual)
          </strong>{' '}
          and Self-Host mode.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => (onGetStarted ? onGetStarted() : onNavigate?.('pricing'))}
            className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-6 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-[#0077ED]"
          >
            Upgrade to Pro for MCP
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate?.('pricing')}
            className="inline-flex items-center gap-2 rounded-full border border-black/[0.1] bg-white px-5 py-2.5 text-[13px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#FBFBFD]"
          >
            Compare Free vs Pro
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-2 text-xs text-[#6E6E73]">
          <span>Protocol {protocolVersion}</span>
          <span aria-hidden="true">·</span>
          <span>
            <Counter value={tools.length} duration={0.6} /> MCP tools
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <Counter value={resources.length} duration={0.55} /> resources
          </span>
          <span aria-hidden="true">·</span>
          <span>Not included on Free plan</span>
        </div>
        <McpClientLogos variant="centered" className="mx-auto max-w-3xl pt-4" />
      </header>

      {/* Setup Workbench */}
      <section aria-labelledby="mcp-setup-heading" className="space-y-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-[#0071E3]">Quick Setup</p>
            <h2
              id="mcp-setup-heading"
              className="mt-1 font-display text-2xl font-semibold tracking-[-0.025em] text-[#1D1D1F] sm:text-3xl"
            >
              One endpoint, every editor.
            </h2>
          </div>
          <p className="break-all font-mono text-xs text-[#6E6E73]">{endpoint}</p>
        </div>

        <div className="apple-card overflow-hidden rounded-[22px] sm:rounded-[24px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] bg-[#FBFBFD] px-3.5 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
            <div className="flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0" role="tablist" aria-label="MCP client config">
              {(
                [
                  { id: 'claude', label: 'Claude Code' },
                  { id: 'cursor', label: 'Cursor' },
                  { id: 'vscode', label: 'VS Code' },
                  { id: 'windsurf', label: 'Windsurf' },
                  { id: 'curl', label: 'cURL' },
                ] as const
              ).map((opt) => {
                const active = client === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setClient(opt.id)}
                    className={`relative shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      active ? 'text-white' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="mcp-page-client-pill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-full bg-[#1D1D1F]"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={copySnippet}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[#0071E3] hover:underline"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#248A3D]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? 'Copied' : 'Copy snippet'}
            </button>
          </div>

          <div className="p-3.5 sm:p-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.pre
                key={client}
                variants={viewSwitchVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="overflow-x-auto rounded-2xl border border-black/[0.06] bg-[#1D1D1F] p-3 font-mono text-[11px] leading-relaxed text-slate-100 sm:p-4 sm:text-[12px]"
              >
                {snippetByClient[client]}
              </motion.pre>
            </AnimatePresence>
            <div className="mt-4 flex flex-col justify-between gap-2 text-xs text-[#6E6E73] sm:flex-row sm:items-center">
              <p>
                Free keys (<span className="font-mono text-[#1D1D1F]">wdw_live_…</span>) unlock the 2
                read-only discovery tools; the other 6 fix, alert &amp; AI tools require Pro or Self-Host.
              </p>
              <button
                type="button"
                onClick={() => (onGetStarted ? onGetStarted() : onNavigate?.('pricing'))}
                className="inline-flex shrink-0 items-center gap-1 font-medium text-[#0071E3] hover:underline"
              >
                Generate key in Hub
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Workflow */}
      <section aria-labelledby="mcp-flow-heading" className="space-y-8">
        <div>
          <p className="text-xs font-medium text-[#0071E3]">How It Works</p>
          <h2
            id="mcp-flow-heading"
            className="mt-1 font-display text-2xl font-semibold tracking-[-0.025em] text-[#1D1D1F] sm:text-3xl"
          >
            From bug alert to patched pull request in one chat.
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              step: '01',
              title: 'Ask your coding agent',
              body: 'Point Claude Code or Cursor at your workspace: "Inspect my highest-risk repo and find any hidden dependencies or critical CVEs."',
              icon: MessageSquareCode,
            },
            {
              step: '02',
              title: 'Agent queries verified facts',
              body: 'Your agent calls widway_list_projects and widway_get_project_findings—returning exact npm & OSV versions, never hallucinated CVEs.',
              icon: Terminal,
            },
            {
              step: '03',
              title: 'Apply fixes & resolve alerts',
              body: 'Generate a safe batch upgrade plan separating patch/minor overrides from breaking majors, run tests, and mark alerts resolved via MCP.',
              icon: ShieldCheck,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="apple-card flex flex-col justify-between rounded-[22px] p-6">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[#0071E3]">{item.step}</span>
                    <Icon className="h-4 w-4 text-[#86868B]" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-semibold text-[#1D1D1F]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#6E6E73]">{item.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Complete MCP Tools Catalog */}
      <section aria-labelledby="mcp-tools-heading" className="space-y-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-[#0071E3]">Tool Reference</p>
            <h2
              id="mcp-tools-heading"
              className="mt-1 font-display text-2xl font-semibold tracking-[-0.025em] text-[#1D1D1F] sm:text-3xl"
            >
              All <Counter value={tools.length} duration={0.6} /> MCP tools unlocked on Pro
            </h2>
          </div>
          <p className="text-xs text-[#6E6E73]">
            Scoped strictly to the authenticated API key&apos;s repositories.
          </p>
        </div>

        <motion.div
          variants={staggerContainer}
          initial="initial"
          whileInView="animate"
          viewport={{ once: true, amount: 0.1 }}
          className="grid gap-4 md:grid-cols-2"
        >
          {tools.map((tool) => (
            <motion.div
              key={tool.name}
              variants={staggerItem}
              className="apple-card min-w-0 rounded-[20px] p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-1.5 sm:gap-3">
                <code className="break-all font-mono text-[12px] font-semibold text-[#1D1D1F]">
                  {tool.name}
                </code>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#6E6E73]">
                  {tool.tierRequired === 'free' ? (
                    <span className="rounded-full bg-[#248A3D]/12 px-2 py-0.5 text-[10px] font-semibold text-[#166534]">
                      Free &amp; Pro
                    </span>
                  ) : (
                    <>
                      <Lock className="h-3 w-3 text-[#0071E3]" />
                      Pro
                      {tool.usesAi ? ' · AI' : ''}
                    </>
                  )}
                </span>
              </div>
              <h3 className="mt-2 font-display text-sm font-semibold text-[#1D1D1F]">
                {tool.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">{tool.description}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Resources & Prompts */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="apple-card overflow-hidden rounded-[22px]">
          <div className="border-b border-black/[0.06] bg-[#FBFBFD] px-5 py-3.5">
            <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
              Resources (<Counter value={resources.length} duration={0.5} />)
            </h3>
          </div>
          <ul className="divide-y divide-black/[0.05] px-5">
            {resources.map((res) => (
              <li key={res.uri} className="py-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono font-semibold text-[#0071E3]">{res.uri}</code>
                  <span className="font-mono text-[10px] text-[#86868B]">{res.mimeType}</span>
                </div>
                <p className="mt-1 text-[#6E6E73]">{res.description}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="apple-card overflow-hidden rounded-[22px]">
          <div className="border-b border-black/[0.06] bg-[#FBFBFD] px-5 py-3.5">
            <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
              Guided Prompts (<Counter value={prompts.length} duration={0.5} />)
            </h3>
          </div>
          <ul className="divide-y divide-black/[0.05] px-5">
            {prompts.map((prompt) => (
              <li key={prompt.name} className="py-3.5 text-xs">
                <code className="font-mono font-semibold text-[#1D1D1F]">{prompt.name}</code>
                <p className="mt-1 text-[#6E6E73]">{prompt.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Free vs Pro Availability Block */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.4, ease: EASE_APPLE }}
        className="apple-card overflow-hidden rounded-[22px] p-5 sm:rounded-[28px] sm:p-9"
      >
        <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#0071E3]">Paid Plan Exclusive</p>
            <h2 className="font-display text-2xl font-semibold tracking-[-0.025em] text-[#1D1D1F] sm:text-3xl">
              Free is for trying next-depwatcher. Pro connects your agents.
            </h2>
            <p className="text-sm leading-relaxed text-[#6E6E73]">
              Upgrade to Pro for{' '}
              <strong className="font-semibold text-[#1D1D1F]">$14.97/month</strong> or save{' '}
              <Counter value={ANNUAL_DISCOUNT_PERCENT} suffix="%" duration={0.5} /> on annual billing
              ({proAnnual.effectiveMonthlyLabel}/mo billed {proAnnual.annualTotalLabel}/yr).
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => (onGetStarted ? onGetStarted() : onNavigate?.('pricing'))}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#0077ED]"
              >
                Start Pro ({proAnnual.effectiveMonthlyLabel}/mo)
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('pricing')}
                className="rounded-full border border-black/[0.1] bg-white px-5 py-2.5 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-[#FBFBFD]"
              >
                View Full Pricing
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/[0.07] text-[#6E6E73]">
                  <th className="py-2.5 pr-4 font-medium">Feature</th>
                  <th className="py-2.5 px-3 font-medium">Free</th>
                  <th className="py-2.5 pl-3 font-semibold text-[#0071E3]">Pro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] text-[#1D1D1F]">
                <tr>
                  <td className="py-2.5 pr-4 text-[#6E6E73]">
                    MCP Server (<span className="font-mono text-[#1D1D1F]">/mcp</span>)
                  </td>
                  <td className="py-2.5 px-3 font-mono font-medium text-[#248A3D]">2 basic</td>
                  <td className="py-2.5 pl-3 font-semibold text-[#248A3D]">All 8 tools</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[#6E6E73]">Connected repositories</td>
                  <td className="py-2.5 px-3 font-mono">
                    <Counter value={3} suffix=" max" duration={0.5} />
                  </td>
                  <td className="py-2.5 pl-3 font-mono font-semibold text-[#0071E3]">Unlimited</td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[#6E6E73]">AI requests / day</td>
                  <td className="py-2.5 px-3 font-mono">
                    <Counter value={2} suffix=" / day" duration={0.5} />
                  </td>
                  <td className="py-2.5 pl-3 font-mono font-semibold text-[#0071E3]">
                    <Counter value={50} suffix=" / day" duration={0.65} />
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[#6E6E73]">API keys</td>
                  <td className="py-2.5 px-3 font-mono">
                    <Counter value={1} duration={0.45} />
                  </td>
                  <td className="py-2.5 pl-3 font-mono">
                    <Counter value={25} duration={0.55} />
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[#6E6E73]">History retention</td>
                  <td className="py-2.5 px-3 font-mono">3 days</td>
                  <td className="py-2.5 pl-3 font-mono">90 days</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </motion.section>
    </div>
  );
};
