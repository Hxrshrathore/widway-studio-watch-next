import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  PlugZap,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { MCP_COMPATIBLE_CLIENTS } from './McpClientLogos';
import {
  buildDocsLlmPrompt,
  type DocsTabId,
  type LlmAgentTarget,
} from '../lib/docsLlmPrompts';
import { SPRING_SNAPPY } from '../lib/motion';

interface DocsPageProps {
  standalone?: boolean;
  onBack?: () => void;
  onOpenHub?: () => void;
}

interface PackageSourceResponse {
  name: string;
  version: string;
  registryUrl: string;
  tarballUrl: string;
  files: Array<{ path: string; content: string }>;
}

const GUIDE_SECTIONS = [
  { id: 'quickstart', label: 'Quick Start' },
  { id: 'migration', label: 'Migrate from v1' },
  { id: 'cli', label: 'CLI Reference' },
  { id: 'hidden-deps', label: 'Hidden Dependencies' },
  { id: 'alerts', label: 'Alerts & Inbox' },
  { id: 'mcp', label: 'Connect AI (MCP)' },
  { id: 'security', label: 'Security' },
] as const;

const SELFHOST_SECTIONS = [
  { id: 'selfhost-overview', label: 'Self-Host Setup' },
  { id: 'selfhost-email', label: 'Email Server Keys' },
  { id: 'publish-npm', label: 'Publish to npmjs' },
  { id: 'source', label: 'Package Source Code' },
  { id: 'selfhost-security', label: 'Architecture & Rules' },
] as const;

const LLM_COPY_TARGETS: ReadonlyArray<{
  id: LlmAgentTarget;
  label: string;
  shortLabel: string;
  clientId?: string;
}> = [
  { id: 'claude-code', label: 'Copy for Claude Code', shortLabel: 'Claude Code', clientId: 'claude-code' },
  { id: 'cursor', label: 'Copy for Cursor', shortLabel: 'Cursor', clientId: 'cursor' },
  { id: 'codex', label: 'Copy for Codex', shortLabel: 'Codex', clientId: 'codex' },
  { id: 'google-antigravity', label: 'Copy for Antigravity', shortLabel: 'Antigravity', clientId: 'google-antigravity' },
  { id: 'generic', label: 'Copy for any LLM', shortLabel: 'Any LLM' },
];

export const DocsPage: React.FC<DocsPageProps> = ({ standalone = false, onBack, onOpenHub }) => {
  const [activeTab, setActiveTab] = useState<DocsTabId>(() => {
    if (typeof window === 'undefined') return 'guide';
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    return tabParam === 'selfhost' ? 'selfhost' : 'guide';
  });
  const sections = activeTab === 'guide' ? GUIDE_SECTIONS : SELFHOST_SECTIONS;

  const [activeSection, setActiveSection] = useState<string>(sections[0].id);
  const [pkgData, setPkgData] = useState<PackageSourceResponse | null>(null);
  const [selectedFile, setSelectedFile] = useState<string>('package.json');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const manualScrollLockUntil = useRef<number>(0);
  const mobileNavScrollRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  const switchTab = (next: DocsTabId) => {
    if (next === activeTab) return;
    setActiveTab(next);
    const firstId = (next === 'guide' ? GUIDE_SECTIONS : SELFHOST_SECTIONS)[0].id;
    setActiveSection(firstId);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (next === 'selfhost') url.searchParams.set('tab', 'selfhost');
      else url.searchParams.delete('tab');
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Keep active pill centered inside mobile horizontal bar without hijacking vertical page scroll
  useEffect(() => {
    const container = mobileNavScrollRef.current;
    const pill = pillRefs.current[activeSection];
    if (!container || !pill || container.scrollWidth <= container.clientWidth) return;
    const targetLeft = pill.offsetLeft - (container.clientWidth - pill.offsetWidth) / 2;
    container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [activeSection]);

  // Scroll-spy matched to the currently active sub-page's sections
  useEffect(() => {
    let rafId = 0;

    const updateActive = () => {
      rafId = 0;
      if (performance.now() < manualScrollLockUntil.current) return;

      const docEl = document.documentElement;
      const scrollBottom = window.scrollY + window.innerHeight;
      if (docEl.scrollHeight - scrollBottom <= 48) {
        const lastId = sections[sections.length - 1].id;
        setActiveSection((prev) => (prev === lastId ? prev : lastId));
        return;
      }

      const triggerY = 148;
      let currentId: string = sections[0].id;
      for (const s of sections) {
        const el = document.getElementById(s.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= triggerY) {
          currentId = s.id;
        } else {
          break;
        }
      }
      setActiveSection((prev) => (prev === currentId ? prev : currentId));
    };

    const schedule = () => {
      if (rafId === 0) rafId = window.requestAnimationFrame(updateActive);
    };

    updateActive();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [sections, pkgData]);

  useEffect(() => {
    if (!standalone) return;
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [standalone]);

  useEffect(() => {
    fetch('/api/registry/source')
      .then((r) => r.json())
      .then((d: PackageSourceResponse) => {
        setPkgData(d);
        if (d.files?.length) setSelectedFile(d.files[0].path);
      })
      .catch(() => setPkgData(null));
  }, []);

  const copyBlock = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const registryUrl =
    pkgData?.registryUrl ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}/registry/`
      : 'https://widway-studio-watch-next.vercel.app/registry/');
  const serverOrigin = registryUrl.replace(/\/registry\/?$/, '');
  const version = pkgData?.version || '1.1.2';
  const activeSource = pkgData?.files.find((f) => f.path === selectedFile)?.content || '';

  const copyForLlm = (target: LlmAgentTarget) => {
    const prompt = buildDocsLlmPrompt({
      tab: activeTab,
      registryUrl,
      serverOrigin,
      version,
      agent: target,
    });
    void copyBlock(`llm-${target}`, prompt);
  };

  const CodeBlock = ({ id, title, code }: { id: string; title?: string; code: string }) => (
    <div className="overflow-hidden rounded-[16px] border border-black/[0.07] bg-[#F5F5F7]">
      <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] bg-white/70 px-3 py-2 text-[11px] sm:px-4">
        <span className="min-w-0 truncate font-mono font-medium text-[#6E6E73]">
          {title || 'terminal'}
        </span>
        <button
          type="button"
          onClick={() => copyBlock(id, code)}
          className="inline-flex shrink-0 items-center gap-1 font-medium text-[#0071E3] hover:text-[#0077ED]"
        >
          {copiedKey === id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copiedKey === id ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-[#1D1D1F] sm:p-4 sm:text-xs">
        <code>{code}</code>
      </pre>
    </div>
  );

  const copyForLlmBar = (
    <div className="apple-card flex flex-col gap-3 rounded-[20px] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#0071E3]" />
          <p className="text-xs font-semibold text-[#1D1D1F]">
            Copy setup context for your AI coding agent
          </p>
        </div>
        <span className="text-[11px] text-[#86868B]">
          Feeds {activeTab === 'guide' ? 'full Free/Pro install + CLI + MCP' : 'self-host env + publishing + MCP'} specs
        </span>
      </div>

      <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {LLM_COPY_TARGETS.map((target) => {
          const client = target.clientId
            ? MCP_COMPATIBLE_CLIENTS.find((c) => c.id === target.clientId)
            : null;
          const isCopied = copiedKey === `llm-${target.id}`;
          return (
            <button
              key={target.id}
              type="button"
              onClick={() => copyForLlm(target.id)}
              title={target.label}
              aria-label={target.label}
              className={`group inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                isCopied
                  ? 'border-[#248A3D]/35 bg-[#F2FBF4] text-[#1D6B31]'
                  : 'border-black/[0.1] bg-white text-[#1D1D1F] hover:border-[#0071E3]/40 hover:bg-[#F5F9FF]'
              }`}
            >
              {isCopied ? (
                <Check className="h-3.5 w-3.5 text-[#248A3D]" />
              ) : client ? (
                <span className={`text-[#6E6E73] transition-colors ${client.accentClass}`}>
                  {client.icon}
                </span>
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#0071E3]" />
              )}
              <span>{isCopied ? `Copied for ${target.shortLabel}` : target.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const content = (
    <div className="mx-auto flex max-w-[1220px] flex-col gap-6 px-4 py-6 sm:gap-10 sm:px-6 sm:py-10 lg:flex-row">
      {/* Mobile sticky horizontal pill nav; Desktop sticky vertical sidebar */}
      <aside className="sticky top-14 z-20 -mx-4 border-b border-black/[0.06] bg-[#F5F5F7]/92 px-4 py-2.5 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#0F1013]/92 sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:w-60 lg:shrink-0 lg:border-b-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none lg:dark:bg-transparent">
        <div className="lg:sticky lg:top-20 lg:transform-gpu">
          {/* Sub-page Switcher inside Docs */}
          <div className="mb-2.5 flex items-center gap-1 rounded-full border border-black/[0.08] bg-white/80 p-1 lg:mb-4">
            {(
              [
                { id: 'guide', label: 'User & Pro' },
                { id: 'selfhost', label: 'Self-Host' },
              ] as const
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => switchTab(t.id)}
                  className={`relative flex-1 rounded-full px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                    active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="docs-subpage-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-full bg-[#F5F5F7] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                    />
                  )}
                  <span className="relative z-10 whitespace-nowrap">{t.label}</span>
                </button>
              );
            })}
          </div>

          <p className="mb-2 hidden px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] lg:block">
            {activeTab === 'guide' ? 'Setup Guide' : 'Self-Host & Maintainers'}
          </p>
          <div
            ref={mobileNavScrollRef}
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:flex-col lg:items-stretch lg:gap-1 lg:overflow-visible lg:pb-0"
          >
            {sections.map((s) => (
              <a
                key={s.id}
                ref={(el) => {
                  pillRefs.current[s.id] = el;
                }}
                href={`#${s.id}`}
                aria-current={activeSection === s.id ? 'true' : undefined}
                onClick={() => {
                  manualScrollLockUntil.current = performance.now() + 700;
                  setActiveSection(s.id);
                }}
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors duration-150 lg:rounded-xl lg:px-3 lg:py-2 lg:text-[13px] ${
                  activeSection === s.id
                    ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.06)]'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {s.label}
              </a>
            ))}
          </div>

          <div className="hidden px-3 pt-5 lg:block">
            <a
              href="/registry/next-depwatcher/-/latest.tgz"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-medium text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#FBFBFD]"
            >
              <Download className="h-3.5 w-3.5 text-[#0071E3]" />
              Download v{version} (.tgz)
            </a>
          </div>
        </div>
      </aside>

      {/* Main Editorial Reading Column */}
      <article className="min-w-0 flex-1 max-w-[820px] space-y-12">
        <header className="space-y-4 border-b border-black/[0.07] pb-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#0071E3]">
              next-depwatcher · v{version}
              {activeTab === 'selfhost' ? ' · Self-Host Sub-page' : ''}
            </p>
            <button
              type="button"
              onClick={() => switchTab(activeTab === 'guide' ? 'selfhost' : 'guide')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] transition-colors hover:text-[#0071E3]"
            >
              {activeTab === 'guide' ? (
                <>
                  <Server className="h-3.5 w-3.5" />
                  Self-Host &amp; Publishing
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to User &amp; Pro Setup
                </>
              )}
            </button>
          </div>

          <div>
            <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl">
              {activeTab === 'guide' ? 'Quick Setup Guide' : 'Self-Host & Publishing'}
            </h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-[#6E6E73]">
              {activeTab === 'guide'
                ? 'Everything Free & Pro users need to connect a Next.js repo, catch hidden dependencies, get alerts, and link AI coding agents — in under two minutes.'
                : 'Advanced guide for running your own next-depwatcher server, configuring email/database secrets, publishing to npmjs.com or GitHub Packages, and inspecting the package source code.'}
            </p>
          </div>

          {copyForLlmBar}
        </header>

        {activeTab === 'guide' ? (
          <>
            {/* Quick Start */}
            <section id="quickstart" className="scroll-mt-36 lg:scroll-mt-24 space-y-4">
              <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Quick Start
              </h2>
              <p className="text-sm leading-relaxed text-[#6E6E73]">
                The public <span className="font-mono text-[#1D1D1F]">npmjs.com</span> release of <span className="font-mono text-[#1D1D1F]">next-depwatcher</span> v2.0.0 is <strong>coming soon</strong> (shortly after the npm account security cooldown). In the meantime, install directly from this server&apos;s built-in tarball, authenticate, and run your first static scan.
              </p>
              <CodeBlock
                id="qs-install-tarball"
                title="1. Install from built-in registry (no .npmrc override needed)"
                code={`npm install --save-dev ${registryUrl}next-depwatcher/-/latest.tgz`}
              />
              <CodeBlock
                id="qs-install"
                title="2. Login & scan"
                code={`npx next-depwatcher login --server ${serverOrigin}\nnpx next-depwatcher scan`}
              />
              <CodeBlock
                id="qs-next"
                title="3. next.config.ts (or .mjs) — optional dev hook"
                code={`import { withNextDepWatcher } from 'next-depwatcher';\n\nexport default withNextDepWatcher(\n  { reactStrictMode: true },\n  { serverUrl: '${serverOrigin}', silent: false }\n);`}
              />
              <p className="text-xs text-[#6E6E73]">
                Tip: In CI or headless terminals, create a key in <strong>Hub → API Keys</strong> and pass <span className="font-mono text-[#1D1D1F]">WIDWAY_API_KEY</span> instead of interactive login. Set <span className="font-mono text-[#1D1D1F]">NEXT_DEPWATCHER_DISABLE=1</span> (or <span className="font-mono text-[#1D1D1F]">WIDWAY_DISABLE=1</span>) to pause the config hook anytime.
              </p>
            </section>

            {/* Migration from @wideway-studio/next-watch v1 */}
            <section id="migration" className="scroll-mt-36 lg:scroll-mt-24 space-y-4">
              <div className="rounded-[20px] border border-[#9A6700]/25 bg-[#FFF8E6] p-5 text-xs leading-relaxed text-[#5C3D00]">
                <p className="font-semibold text-[#7D5200]">
                  Deprecated in v2.0.0: <span className="font-mono">@wideway-studio/next-watch</span>
                </p>
                <p className="mt-1">
                  Starting with v2.0.0, this package moved from the scoped <span className="font-mono">@wideway-studio/next-watch</span> name (last release <span className="font-mono">1.1.0</span>) to unscoped <span className="font-mono font-semibold">next-depwatcher</span> maintained by Hxrshrathore.
                </p>
              </div>
              <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Migrating from v1 (<span className="font-mono text-lg">@wideway-studio/next-watch</span>)
              </h2>
              <CodeBlock
                id="mig-npm"
                title="1. Replace the package (and remove any @wideway-studio:registry line from .npmrc)"
                code={`npm uninstall @wideway-studio/next-watch\nnpm install --save-dev next-depwatcher\n# Or straight from this server's tarball:\n# npm install --save-dev ${registryUrl}next-depwatcher/-/latest.tgz`}
              />
              <CodeBlock
                id="mig-config"
                title="2. Update next.config.ts / next.config.mjs"
                code={`// Before (v1)\n// import { withWidway } from '@wideway-studio/next-watch';\n\n// After (v2)\nimport { withNextDepWatcher } from 'next-depwatcher';\n\nexport default withNextDepWatcher(\n  { reactStrictMode: true },\n  { serverUrl: '${serverOrigin}' }\n);`}
              />
              <p className="text-xs text-[#6E6E73]">
                Backwards compatibility: <span className="font-mono text-[#1D1D1F]">withWidway</span>, <span className="font-mono text-[#1D1D1F]">next-watch</span>/<span className="font-mono text-[#1D1D1F]">widway</span> CLI aliases, <span className="font-mono text-[#1D1D1F]">wdw_live_</span> API keys, and <span className="font-mono text-[#1D1D1F]">WIDWAY_*</span> env vars continue to work in v2.
              </p>
            </section>

            {/* CLI Reference */}
            <section id="cli" className="scroll-mt-36 lg:scroll-mt-24 space-y-4">
              <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                CLI Reference
              </h2>
              <div className="apple-card overflow-x-auto rounded-[20px]">
                <table className="w-full min-w-[460px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.06] bg-[#FBFBFD] text-[#6E6E73]">
                      <th className="py-3 pl-5 pr-4 font-medium">Command</th>
                      <th className="py-3 pr-5 font-medium">Behavior</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05]">
                    <tr>
                      <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-depwatcher login</td>
                      <td className="py-3 pr-5 text-[#6E6E73]">Opens browser approval and saves your key to <span className="font-mono">~/.widway/config.json</span> (mode <span className="font-mono">0600</span>).</td>
                    </tr>
                    <tr>
                      <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-depwatcher init</td>
                      <td className="py-3 pr-5 text-[#6E6E73]">Prints the <span className="font-mono">withNextDepWatcher()</span> setup snippet for your repo.</td>
                    </tr>
                    <tr>
                      <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-depwatcher scan</td>
                      <td className="py-3 pr-5 text-[#6E6E73]">Statically scans manifests, lockfiles, <span className="font-mono">next.config.*</span>, and imports, then pushes results to your Hub.</td>
                    </tr>
                    <tr>
                      <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-depwatcher watch</td>
                      <td className="py-3 pr-5 text-[#6E6E73]">Automatically re-scans whenever <span className="font-mono">package.json</span>, lockfiles, or Next config change.</td>
                    </tr>
                    <tr>
                      <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-depwatcher whoami</td>
                      <td className="py-3 pr-5 text-[#6E6E73]">Shows connected server, account email, and API key prefix.</td>
                    </tr>
                    <tr>
                      <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-depwatcher logout</td>
                      <td className="py-3 pr-5 text-[#6E6E73]">Deletes local credentials from <span className="font-mono">~/.widway/config.json</span>.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Hidden Dependencies */}
            <section id="hidden-deps" className="scroll-mt-36 lg:scroll-mt-24 space-y-4">
              <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Hidden Dependency Detection
              </h2>
              <p className="text-sm leading-relaxed text-[#6E6E73]">
                Every scan runs five static checks on top of standard CVE audits — without running a single script from your repo:
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { title: 'Phantom Imports', desc: 'Packages imported in app/, pages/, or src/ without a direct entry in package.json.' },
                  { title: 'Next.js Build Plugins', desc: 'Bundler/SWC/PostCSS integrations referenced inside next.config.* missing from direct deps.' },
                  { title: 'Shadowed Versions', desc: 'Duplicate versions of the same package resolved in your lockfile.' },
                  { title: 'Lifecycle Hooks', desc: 'preinstall, install, postinstall, and prepare scripts flagged statically before execution.' },
                  { title: 'Override Pins', desc: 'Manual overrides/resolutions pinning transitive ranges that can quietly go stale.' },
                ].map((item) => (
                  <div key={item.title} className="apple-card rounded-[18px] p-4">
                    <h3 className="text-sm font-semibold text-[#1D1D1F]">{item.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">{item.desc}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Alerts & Inbox */}
            <section id="alerts" className="scroll-mt-36 lg:scroll-mt-24 space-y-3">
              <div className="flex items-center gap-2">
                <BellRing className="h-5 w-5 text-[#C93400]" />
                <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                  Alerts &amp; Notification Inbox
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-[#6E6E73]">
                Open <strong>Hub → Pop-up &amp; Email Alerts</strong> to choose your destination email, toggle live in-app banners or browser push notifications, and set your minimum alert severity (Critical, High, Moderate, or every sync).
              </p>
            </section>

            {/* Connect AI Coding Agents (MCP — Pro Plan) */}
            <section id="mcp" className="scroll-mt-36 lg:scroll-mt-24 space-y-4">
              <div className="flex items-center gap-2">
                <PlugZap className="h-5 w-5 text-[#0071E3]" />
                <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                  Connect AI Agents (MCP · Pro Plan)
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-[#6E6E73]">
                Pro accounts unlock all 8 MCP tools at <span className="font-mono text-[#1D1D1F]">{serverOrigin}/mcp</span> so Claude Code, Cursor, VS Code, Codex, and Antigravity can read findings and plan exact safe fixes directly. Generate a key in <strong>Hub → API Keys</strong> and paste it below:
              </p>
              <CodeBlock
                id="mcp-claude"
                title="Claude Code"
                code={`claude mcp add --transport http next-depwatcher "${serverOrigin}/mcp" \\\n  --header "Authorization: Bearer <YOUR_API_KEY>"`}
              />
              <CodeBlock
                id="mcp-cursor"
                title=".cursor/mcp.json"
                code={`{\n  "mcpServers": {\n    "next-depwatcher": {\n      "url": "${serverOrigin}/mcp",\n      "headers": { "Authorization": "Bearer <YOUR_API_KEY>" }\n    }\n  }\n}`}
              />
            </section>

            {/* Security Summary + Sub-page Callout */}
            <section id="security" className="scroll-mt-36 lg:scroll-mt-24 space-y-6 pb-12">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#248A3D]" />
                  <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                    Zero-Script Security
                  </h2>
                </div>
                <ul className="space-y-2 text-sm leading-relaxed text-[#6E6E73]">
                  <li>No install scripts or untrusted repo code are ever executed during scans.</li>
                  <li>API keys are shown once and stored solely as SHA-256 hashes.</li>
                  <li>AI explanations are strictly grounded in verified npm registry and OSV data.</li>
                </ul>
              </div>

              <div className="apple-card flex flex-col items-start justify-between gap-4 rounded-[22px] p-5 sm:flex-row sm:items-center sm:p-6">
                <div>
                  <p className="text-xs font-semibold text-[#0071E3]">Advanced</p>
                  <h3 className="mt-0.5 font-display text-lg font-semibold text-[#1D1D1F]">
                    Running your own server or publishing the package?
                  </h3>
                  <p className="mt-1 text-xs text-[#6E6E73]">
                    Environment variables, email delivery secrets, npmjs/GitHub Packages publishing, and live package source viewer live in the Self-Host sub-page.
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => switchTab('selfhost')}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-medium text-white hover:bg-black"
                  >
                    Open Self-Host Docs
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  {onOpenHub && (
                    <button
                      type="button"
                      onClick={onOpenHub}
                      className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
                    >
                      Open Hub
                    </button>
                  )}
                </div>
              </div>
            </section>
          </>
        ) : (
          <>
            {/* Self-Host Overview */}
            <section id="selfhost-overview" className="scroll-mt-36 lg:scroll-mt-24 space-y-4">
              <div className="flex items-center gap-2">
                <Server className="h-5 w-5 text-[#0071E3]" />
                <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                  Self-Hosting next-depwatcher
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-[#6E6E73]">
                Run the full observatory, built-in npm registry (<span className="font-mono text-[#1D1D1F]">{registryUrl}</span>), and MCP server on your own infrastructure with zero cloud subscription required.
              </p>
              <CodeBlock
                id="sh-env"
                title=".env (local-first unlimited self-host)"
                code={`DEPLOYMENT_MODE=selfhost\nAPP_URL=${serverOrigin}\nALLOW_PREVIEW_AUTH=true\nGEMINI_API_KEY=your_optional_gemini_key`}
              />
              <CodeBlock
                id="sh-run"
                title="Install, migrate (SaaS Pro / Postgres only), and run"
                code={`npm install\n# If running SaaS mode with NeonDB Postgres:\nnpm run db:migrate\n\nnpm run build\nnpm run start`}
              />
            </section>

            {/* Email Server Keys */}
            <section id="selfhost-email" className="scroll-mt-36 lg:scroll-mt-24 space-y-4">
              <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Email Server Delivery (Resend)
              </h2>
              <p className="text-sm leading-relaxed text-[#6E6E73]">
                Add these secrets on your server to deliver real inbox emails. Without them, alerts remain queued with full previews inside the Notification Center.
              </p>
              <CodeBlock
                id="env-email"
                title="Server secrets for live inbox delivery"
                code={`RESEND_API_KEY=re_your_api_key_here\nALERT_FROM_EMAIL="next-depwatcher Alerts <alerts@yourdomain.com>"`}
              />
            </section>

            {/* How to Publish on npmjs.com / GitHub Packages */}
            <section id="publish-npm" className="scroll-mt-36 lg:scroll-mt-24 space-y-5">
              <div>
                <p className="text-xs font-medium text-[#0071E3]">Distribution Guide</p>
                <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                  Host on npmjs.com or GitHub Packages
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-[#6E6E73]">
                The publish-ready package lives at <span className="font-mono text-[#1D1D1F]">packages/wid-way-next-watch</span>. Pushes to <span className="font-mono">main</span> also run automated releases via GitHub Actions (<span className="font-mono">scripts/release.mjs</span> + <span className="font-mono">.github/workflows/release.yml</span>).
              </p>
              <CodeBlock
                id="npm-step-1"
                title="1. Authenticate & check package availability"
                code={`cd packages/wid-way-next-watch\nnpm login\nnpm whoami\nnpm view next-depwatcher name version   # 404 means the name is free to publish`}
              />
              <CodeBlock
                id="npm-step-2"
                title="2. Inspect archive & publish v2.0.0 publicly"
                code={`npm pack --dry-run\nnpm publish --access public`}
              />
              <CodeBlock
                id="npm-step-3"
                title="3. Deprecate the old scoped package on npmjs.com"
                code={`npm deprecate @wideway-studio/next-watch "Moved to unscoped next-depwatcher (v2.0.0). Run: npm uninstall @wideway-studio/next-watch && npm install -D next-depwatcher"`}
              />
              <CodeBlock
                id="gh-packages"
                title="Alternative: GitHub Packages (owner-scoped)"
                code={`# Scope must match your GitHub username/org\n@hxrshrathore:registry=https://npm.pkg.github.com\n//npm.pkg.github.com/:_authToken=\${NODE_AUTH_TOKEN}\n\nnpm publish`}
              />
              <p className="flex items-center gap-1.5 text-xs text-[#6E6E73]">
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" />
                <span>
                  Built-in registry serves the latest archive directly at{' '}
                  <span className="break-all font-mono text-[#1D1D1F]">
                    {serverOrigin}/registry/next-depwatcher/-/latest.tgz
                  </span>
                </span>
              </p>
            </section>

            {/* Live Package Source Code Viewer */}
            <section id="source" className="scroll-mt-36 lg:scroll-mt-24 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileCode2 className="h-5 w-5 text-[#0071E3]" />
                  <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                    Live Package Source Code
                  </h2>
                </div>
                <a
                  href="/registry/next-depwatcher/-/latest.tgz"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0077ED]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download v{version} (.tgz)
                </a>
              </div>
              <p className="text-sm text-[#6E6E73]">
                Read straight from <span className="font-mono text-[#1D1D1F]">packages/wid-way-next-watch/</span> on the running server.
              </p>

              {pkgData ? (
                <div className="apple-card overflow-hidden rounded-[22px]">
                  <div className="flex items-center gap-1 overflow-x-auto border-b border-black/[0.06] bg-[#FBFBFD] px-3 py-2">
                    {pkgData.files.map((f) => (
                      <button
                        key={f.path}
                        type="button"
                        onClick={() => setSelectedFile(f.path)}
                        className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 font-mono text-[11px] font-medium transition-all ${
                          selectedFile === f.path
                            ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                            : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {f.path}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => copyBlock('live-src', activeSource)}
                      className="ml-auto inline-flex shrink-0 items-center gap-1 px-3 text-[11px] font-medium text-[#0071E3]"
                    >
                      {copiedKey === 'live-src' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedKey === 'live-src' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre
                    data-lenis-prevent-vertical
                    className="max-h-[460px] overflow-auto overscroll-contain bg-[#F5F5F7] p-3 font-mono text-[11px] leading-relaxed text-[#1D1D1F] sm:p-5"
                  >
                    <code>{activeSource}</code>
                  </pre>
                </div>
              ) : (
                <div className="apple-card rounded-[20px] p-6 text-xs text-[#86868B]">
                  Loading package source files…
                </div>
              )}
            </section>

            {/* Architecture & Security Rules */}
            <section id="selfhost-security" className="scroll-mt-36 lg:scroll-mt-24 space-y-3 pb-12">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#248A3D]" />
                <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                  Architecture &amp; AI Guardrails
                </h2>
              </div>
              <ul className="space-y-2 text-sm leading-relaxed text-[#6E6E73]">
                <li>SaaS defaults to Free (Upstash Redis, 3-day TTL) and Pro (NeonDB Postgres, 90-day retention) with Polar/Razorpay HMAC webhooks.</li>
                <li>API keys use cryptographic random bytes, SHA-256 storage, and timing-safe verification.</li>
                <li>CLI device login codes expire after 10 minutes and return keys exactly once during polling.</li>
                <li>AI prompts fence untrusted npm/OSV strings as passive data and never override factual severity or version fields.</li>
              </ul>
              <div className="flex flex-wrap gap-2.5 pt-4">
                <button
                  type="button"
                  onClick={() => switchTab('guide')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to User &amp; Pro Setup
                </button>
                {onOpenHub && (
                  <button
                    type="button"
                    onClick={onOpenHub}
                    className="rounded-full bg-[#1D1D1F] px-5 py-2 text-xs font-medium text-white hover:bg-black"
                  >
                    Open Developer Hub
                  </button>
                )}
              </div>
            </section>
          </>
        )}
      </article>
    </div>
  );

  if (!standalone) {
    return content;
  }

  return (
    <div className="min-h-dvh bg-[#F5F5F7] text-[#1D1D1F]">
      <header
        data-scrolled={scrolled ? 'true' : 'false'}
        data-surface={scrolled ? 'frosted' : 'transparent'}
        className="glass-header-surface sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b px-4 sm:gap-6 sm:px-6"
      >
        <button
          type="button"
          onClick={onBack}
          className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <span className="inline-flex min-w-0 items-center gap-2 truncate font-display text-[15px] font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white sm:text-[17px]">
          <BrandLogo size={22} title="next-depwatcher logo" />
          <span className="truncate">next-depwatcher Docs</span>
        </span>
        <div className="w-10 shrink-0 sm:w-16" aria-hidden="true" />
      </header>
      <main>{content}</main>
    </div>
  );
};
