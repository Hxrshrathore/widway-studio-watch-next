import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Loader2, Lock, Play, PlugZap, Terminal } from 'lucide-react';
import { Counter } from './Counter';
import { EASE_APPLE, SPRING_SNAPPY, viewSwitchVariants } from '../lib/motion';
import type { PlanTier } from '../shared/plans';

interface McpToolSummary {
  name: string;
  title: string;
  tierRequired: 'free' | 'pro';
  usesAi?: boolean;
  description: string;
}

interface McpConnectPanelProps {
  getAuthHeaders: () => Promise<Record<string, string>>;
  planTier?: PlanTier;
  onUpgradeToPro?: () => void;
}

type AgentClient = 'claude' | 'cursor' | 'vscode' | 'curl';

export const McpConnectPanel: React.FC<McpConnectPanelProps> = ({
  getAuthHeaders,
  planTier = 'selfhost',
  onUpgradeToPro,
}) => {
  const [client, setClient] = useState<AgentClient>('claude');
  const [tools, setTools] = useState<McpToolSummary[]>([]);
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [testOk, setTestOk] = useState<boolean>(true);
  const isLocked = planTier === 'free';

  const endpoint =
    typeof window !== 'undefined' ? `${window.location.origin}/mcp` : 'https://widway-studio-watch-next.vercel.app/mcp';

  useEffect(() => {
    fetch('/mcp')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.tools)) {
          setTools(data.tools as McpToolSummary[]);
        }
      })
      .catch(() => {
        // Ignore offline discovery fetch
      });
  }, []);

  const snippetByClient: Record<AgentClient, string> = {
    claude: `claude mcp add --transport http next-depwatcher "${endpoint}" \\
  --header "Authorization: Bearer <YOUR_API_KEY>"`,
    cursor: JSON.stringify(
      {
        mcpServers: {
          'next-depwatcher': {
            url: endpoint,
            headers: {
              Authorization: 'Bearer <YOUR_API_KEY>',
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
              Authorization: 'Bearer <YOUR_API_KEY>',
            },
          },
        },
      },
      null,
      2
    ),
    curl: `curl -X POST "${endpoint}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <YOUR_API_KEY>" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"widway_list_projects","arguments":{}}}'`,
  };

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippetByClient[client]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const runLiveSmokeTest = async () => {
    setTesting(true);
    setTestOutput(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/mcp', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify([
          { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
          { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
          {
            jsonrpc: '2.0',
            id: 3,
            method: 'tools/call',
            params: { name: 'widway_list_projects', arguments: {} },
          },
        ]),
      });
      const data = await res.json();
      setTestOk(res.ok);
      setTestOutput(JSON.stringify(data, null, 2));
    } catch (err) {
      setTestOk(false);
      setTestOutput(err instanceof Error ? err.message : 'Unable to reach /mcp endpoint.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <section className="apple-card space-y-5 rounded-[22px] p-4 sm:space-y-6 sm:rounded-[26px] sm:p-7">
      <div className="flex flex-col justify-between gap-3 border-b border-black/[0.06] pb-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#0071E3]">
            <PlugZap className="h-3.5 w-3.5 shrink-0" />
            MCP Server · 2 Basic on Free, All 8 on Pro
          </p>
          <h2 className="mt-1 font-display text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F] sm:text-xl">
            Connect Claude Code, Cursor, or VS Code
          </h2>
          <p className="mt-0.5 text-xs text-[#6E6E73]">
            Streamable HTTP JSON-RPC 2.0 endpoint at{' '}
            <span className="break-all font-mono text-[#1D1D1F]">{endpoint}</span>. Authenticated strictly via
            your scoped <span className="font-mono">wdw_live_</span> API key.
          </p>
        </div>

        <button
          type="button"
          disabled={testing}
          onClick={runLiveSmokeTest}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0077ED] disabled:opacity-60"
        >
          {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
          {isLocked ? 'Test 2 Free Tools' : 'Test Live MCP'}
        </button>
      </div>

      {isLocked && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#0071E3]/25 bg-[#F5F9FF] p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-xs text-[#1D1D1F]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#0071E3]" />
            <div>
              <p className="font-semibold">2 basic read-only MCP tools are unlocked on Free</p>
              <p className="mt-0.5 text-[11px] text-[#6E6E73]">
                Try <span className="font-mono">widway_list_projects</span> and{' '}
                <span className="font-mono">widway_get_project_findings</span> free. Upgrade to Pro
                ($14.97/mo · $9.99/mo Founding Developer offer for the first 25 subscribers) to unlock
                all 8 agentic tools, resources, and prompts.
              </p>
            </div>
          </div>
          {onUpgradeToPro && (
            <button
              type="button"
              onClick={onUpgradeToPro}
              className="shrink-0 rounded-full bg-[#0071E3] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0077ED]"
            >
              Upgrade to Pro
            </button>
          )}
        </div>
      )}

      {/* Client Selector + Config Snippet */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            {(
              [
                { id: 'claude', label: 'Claude Code' },
                { id: 'cursor', label: 'Cursor (.cursor/mcp.json)' },
                { id: 'vscode', label: 'VS Code (.vscode/mcp.json)' },
                { id: 'curl', label: 'cURL / JSON-RPC' },
              ] as const
            ).map((opt) => {
              const active = client === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setClient(opt.id)}
                  className={`relative shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'text-white'
                      : 'border border-black/[0.08] bg-white text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mcp-client-pill"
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
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0071E3] hover:underline"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#248A3D]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy config'}
          </button>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.pre
            key={client}
            variants={viewSwitchVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="overflow-x-auto rounded-2xl border border-black/[0.06] bg-[#0B1020] p-3 font-mono text-[11px] leading-relaxed text-slate-100 sm:p-4"
          >
            {snippetByClient[client]}
          </motion.pre>
        </AnimatePresence>
        <p className="text-[11px] text-[#86868B]">
          Replace <span className="font-mono">&lt;YOUR_API_KEY&gt;</span> with an active key
          generated in the API Keys section above. Keys are stored only as SHA-256 hashes.
        </p>
      </div>

      {/* Live Smoke Test Output */}
      <AnimatePresence initial={false}>
        {testOutput && (
          <motion.div
            key="mcp-test-output"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto', transition: { duration: 0.28, ease: EASE_APPLE } }}
            exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }}
            className="space-y-1.5 overflow-hidden"
          >
            <p
              className={`text-[11px] font-semibold ${testOk ? 'text-[#166534]' : 'text-[#A30010]'}`}
            >
              {testOk
                ? 'Live /mcp batch handshake succeeded (initialize + tools/list + widway_list_projects):'
                : 'Live /mcp test returned an error:'}
            </p>
            <pre className="max-h-64 overflow-auto rounded-2xl border border-black/[0.06] bg-[#F5F5F7] p-4 font-mono text-[11px] leading-relaxed text-[#1D1D1F]">
              {testOutput}
            </pre>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Available MCP Tools Grid */}
      {tools.length > 0 && (
        <div className="space-y-2.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
            <Terminal className="h-3.5 w-3.5 text-[#0071E3]" />
            Exposed MCP Tools (<Counter value={tools.length} duration={0.6} />)
          </p>
          <div className="grid gap-2.5 md:grid-cols-2">
            {tools.map((t) => {
              const toolLocked = isLocked && t.tierRequired !== 'free';
              return (
              <div
                key={t.name}
                className="min-w-0 rounded-xl border border-black/[0.06] bg-[#FBFBFD] p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <code className="break-all font-mono text-[11px] font-semibold text-[#1D1D1F]">
                    {t.name}
                  </code>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      toolLocked
                        ? 'bg-[#0071E3]/10 text-[#0071E3]'
                        : 'bg-[#248A3D]/10 text-[#166534]'
                    }`}
                  >
                    {toolLocked && <Lock className="h-2.5 w-2.5" />}
                    {toolLocked ? 'PRO ONLY' : 'UNLOCKED'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#6E6E73]">{t.description}</p>
              </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
