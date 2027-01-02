import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BellRing,
  Check,
  ChevronDown,
  Copy,
  Layers3,
  Minus,
  PlugZap,
  Radar,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { LandingHero3D } from './LandingHero3D';
import { ScrollSection } from './ScrollSection';
import { Counter } from './Counter';
import { McpCardBackdrop } from './McpClientLogos';
import { CapabilityCard3DBackdrop, type Capability3DKind } from './CapabilityCard3D';
import Topography from './Topography';
import { useTheme } from '../lib/theme';
import { useHoverAccordion } from '../lib/useHoverAccordion';
import {
  ANNUAL_DISCOUNT_PERCENT,
  FOUNDING_DEVELOPER_OFFER,
  computePlanPrice,
  type BillingCycle,
} from '../shared/plans';
import { accordionPanelVariants, EASE_APPLE, SPRING_SNAPPY } from '../lib/motion';
import type { PublicRoute } from '../shared/publicPages';

interface LandingPageProps {
  onGetStarted: () => void;
  onExploreDemo: () => void;
  onNavigate?: (route: PublicRoute) => void;
}

const MINI_FAQ = [
  {
    id: 'no-scripts',
    q: 'Does next-depwatcher run install or postinstall scripts from my repo?',
    a: 'Never. Both the CLI and server analyze manifests, lockfiles, next.config.*, and static imports without executing preinstall, install, postinstall, or build code.',
  },
  {
    id: 'mcp-pro',
    q: 'What MCP coding-agent tools are included on Free vs Pro?',
    a: 'Free includes 2 basic read-only MCP tools (widway_list_projects and widway_get_project_findings) on up to 3 repos so you can test Claude Code, Cursor, VS Code, or Windsurf right away. Pro ($14.97/mo · 20% off annual, or $9.99/mo Founding Developer for the first 25 subscribers) unlocks unlimited repos, 50 daily AI requests, and all 8 MCP tools.',
  },
  {
    id: 'selfhost',
    q: 'Can I self-host next-depwatcher without a cloud plan?',
    a: 'Yes. This server already includes a built-in npm-compatible registry (/registry/), downloadable .tgz tarball, and local-first Self-Host mode with zero external database required.',
  },
] as const;

export const LandingPage: React.FC<LandingPageProps> = ({
  onGetStarted,
  onExploreDemo,
  onNavigate,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [copied, setCopied] = useState(false);
  const [mcpCopied, setMcpCopied] = useState(false);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');
  const [hoveredCap, setHoveredCap] = useState<Capability3DKind | null>(null);
  const { openId: openFaqId, getItemProps: getFaqItemProps, toggle: toggleFaq } = useHoverAccordion('');

  const [origin, setOrigin] = useState('https://widway-studio-watch-next.vercel.app');
  const [founding, setFounding] = useState<{
    claimed: number;
    remaining: number;
    maxSubscribers: number;
    available: boolean;
  }>({
    claimed: 0,
    remaining: FOUNDING_DEVELOPER_OFFER.maxSubscribers,
    maxSubscribers: FOUNDING_DEVELOPER_OFFER.maxSubscribers,
    available: true,
  });
  useEffect(() => {
    setOrigin(window.location.origin);
    let active = true;
    fetch('/api/plans', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.foundingOffer) return;
        const f = data.foundingOffer;
        setFounding({
          claimed: Number(f.claimed ?? 0),
          remaining: Number(f.remaining ?? FOUNDING_DEVELOPER_OFFER.maxSubscribers),
          maxSubscribers: Number(f.maxSubscribers ?? FOUNDING_DEVELOPER_OFFER.maxSubscribers),
          available: Boolean(f.available),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const installCmd = `npm install -D ${origin}/registry/next-depwatcher/-/latest.tgz`;
  const endpoint = `${origin}/mcp`;
  const mcpCmd = `claude mcp add --transport http next-depwatcher "${endpoint}" --header "Authorization: Bearer <KEY>"`;

  const proPrice = computePlanPrice('pro', billingCycle);
  const proMonthlyDisplay = Number(proPrice.effectiveMonthlyLabel.replace(/[^0-9.]/g, '')) || 14.97;

  const copyInstall = async () => {
    try {
      await navigator.clipboard.writeText(installCmd);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const copyMcp = async () => {
    try {
      await navigator.clipboard.writeText(mcpCmd);
      setMcpCopied(true);
      setTimeout(() => setMcpCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="overflow-x-clip">
      {/* 1. Full-bleed Topography Hero tucked cleanly under the transparent scroll-0 navbar */}
      <div
        className={`relative -mt-14 overflow-hidden pt-14 transition-colors duration-300 ${
          isDark ? 'bg-[#0B0C10]' : 'bg-white'
        }`}
      >
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <Topography
            color="#4f7cff"
            lineCount={22}
            lineWidth={1.2}
            elevation={1}
            foreground={0.2}
            tilt={32}
            speed={0.25}
            direction="forward"
            glow={0.6}
            depthOfField={0.4}
            fog={0.35}
            hoverEffect="lift"
            clickEffect="pulse"
            majorLines
            scale={1}
            detail={0.35}
            morph={0.2}
            brightness={1}
            markers="none"
            glitch={0}
            opacity={1}
            mouseInteraction
            mouseRadius={1}
            mouseStrength={0.6}
            trail={0.3}
            parallax={0.5}
            intro
            lightMode={!isDark}
          />
        </div>

        {/* Theme-matched legibility scrims preserving glowing blue topography */}
        {isDark ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B0C10]/55 via-[#0B0C10]/20 to-[#0B0C10]/88"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_48%_at_50%_38%,rgba(11,12,16,0.62)_0%,rgba(11,12,16,0)_100%)]"
            />
          </>
        ) : (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/55 via-white/15 to-[#F5F5F7]/92"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_48%_at_50%_38%,rgba(255,255,255,0.72)_0%,rgba(255,255,255,0)_100%)]"
            />
          </>
        )}

        <ScrollSection
          id="hero"
          sectionKey="hero"
          isHero
          className="relative z-10 mx-auto max-w-[1080px] px-4 pb-20 pt-12 text-center sm:px-6 sm:pb-36 sm:pt-24"
        >
          <motion.a
            href="/docs#migration"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE_APPLE }}
            className={`mb-4 inline-flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11px] font-medium backdrop-blur-md transition-colors sm:text-xs ${
              isDark
                ? 'border-amber-400/25 bg-amber-400/10 text-amber-200 hover:bg-amber-400/15'
                : 'border-[#9A6700]/20 bg-[#FFF8E6]/90 text-[#7D5200] hover:bg-[#FFF3D1]'
            }`}
          >
            <span className="rounded-full bg-[#0071E3] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-white">
              Coming Soon on npm
            </span>
            <span className="font-mono">next-depwatcher.website</span>
            <span>·</span>
            <span className="font-mono">@wideway-studio/next-watch</span>
            <span>→</span>
            <span className="font-mono font-semibold">next-depwatcher</span>
            <ArrowRight className="h-3 w-3 shrink-0" />
          </motion.a>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: EASE_APPLE }}
            className={`text-xs font-medium tracking-[0.06em] ${
              isDark ? 'text-[#8CB0FF]' : 'text-[#0071E3]'
            }`}
          >
            next-depwatcher by Hxrshrathore · GitHub
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, delay: 0.06, ease: EASE_APPLE }}
            className={`mx-auto mt-3 max-w-3xl font-display text-[34px] font-semibold leading-[1.06] tracking-[-0.035em] sm:text-6xl ${
              isDark ? 'text-white' : 'text-[#1D1D1F]'
            }`}
          >
            Every dependency.
            <br />
            Even the hidden ones.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.14, ease: EASE_APPLE }}
            className={`mx-auto mt-4 max-w-xl text-[15px] leading-relaxed sm:mt-5 sm:text-[18px] ${
              isDark ? 'text-slate-300' : 'text-[#55555C]'
            }`}
          >
            Install <span className="font-mono">next-depwatcher</span> in any Next.js repo, link via CLI
            or API key, and spot every direct, transitive, and phantom package with live alerts and
            AI-agent fixes.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.22, ease: EASE_APPLE }}
            className="mt-7 flex flex-col items-stretch justify-center gap-2.5 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3"
          >
            <button
              type="button"
              onClick={onGetStarted}
              className={`inline-flex items-center justify-center gap-2 rounded-full bg-[#0071E3] px-6 py-3 text-[14px] font-medium text-white transition-colors hover:bg-[#1A82EC] ${
                isDark
                  ? 'shadow-[0_6px_24px_rgba(79,124,255,0.35)]'
                  : 'shadow-[0_6px_20px_rgba(0,113,227,0.22)]'
              }`}
            >
              Start Free — 3 Repos
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onExploreDemo}
              className={`inline-flex items-center justify-center gap-2 rounded-full border px-6 py-3 text-[14px] font-medium backdrop-blur-md transition-colors ${
                isDark
                  ? 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                  : 'border-black/[0.12] bg-white/85 text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-white'
              }`}
            >
              Explore Live Studio
            </button>
          </motion.div>

          {/* Copyable CLI Install Strip */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.46, delay: 0.3, ease: EASE_APPLE }}
            className="mt-6 flex flex-col items-center gap-3"
          >
            <button
              type="button"
              onClick={copyInstall}
              className={`inline-flex max-w-full items-center gap-2 whitespace-nowrap rounded-full border px-3 py-2 font-mono text-[10.5px] backdrop-blur-md transition-colors sm:gap-3 sm:px-4 sm:text-xs ${
                isDark
                  ? 'border-white/15 bg-[#121318]/80 text-slate-100 hover:border-[#4f7cff]/60'
                  : 'border-black/[0.09] bg-white/90 text-[#1D1D1F] shadow-[0_2px_8px_rgba(0,0,0,0.05)] hover:border-[#0071E3]/40'
              }`}
            >
              <Terminal
                className={`h-3.5 w-3.5 shrink-0 ${isDark ? 'text-[#7AA2FF]' : 'text-[#0071E3]'}`}
              />
              <span className="truncate">{installCmd}</span>
              {copied ? (
                <Check
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isDark ? 'text-emerald-400' : 'text-[#248A3D]'
                  }`}
                />
              ) : (
                <Copy
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isDark ? 'text-slate-400' : 'text-[#86868B]'
                  }`}
                />
              )}
            </button>
            <p className={`text-[12px] ${isDark ? 'text-slate-400' : 'text-[#6E6E73]'}`}>
              npmjs.com release coming soon (direct <span className="font-mono">.tgz</span> works today) · 0 install scripts executed ·{' '}
              <a
                href="https://next-depwatcher.website/"
                className={`underline underline-offset-2 ${isDark ? 'text-[#8CB0FF] hover:text-white' : 'text-[#0071E3] hover:text-[#0077ED]'}`}
              >
                next-depwatcher.website
              </a>
            </p>
          </motion.div>
        </ScrollSection>
      </div>

      {/* 2. Interactive 3D Optical Orb */}
      <div className="relative z-20 mx-auto -mt-14 max-w-[1080px] px-3 pb-6 sm:-mt-24 sm:px-6 sm:pb-8">
        <LandingHero3D />
      </div>

      {/* 3. High-Trust Metrics Proof Strip */}
      <ScrollSection
        id="proof"
        sectionKey="proof"
        className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 sm:py-10"
      >
        <div className="apple-card grid grid-cols-2 divide-y divide-black/[0.06] rounded-[20px] dark:divide-white/[0.08] sm:rounded-[24px] md:grid-cols-4 md:divide-x md:divide-y-0">
          {[
            { value: 5, suffix: '', label: 'Static hidden-dep checks' },
            { value: 0, suffix: '', label: 'Install scripts executed' },
            { value: 8, suffix: '', label: 'Pro MCP coding-agent tools' },
            { value: 20, suffix: '%', label: 'Off Pro annual plans' },
          ].map((stat) => (
            <div key={stat.label} className="px-3 py-5 text-center sm:px-6 sm:py-6">
              <p className="font-mono text-2xl font-semibold tracking-tight text-[#1D1D1F] dark:text-white sm:text-4xl">
                <Counter value={stat.value} suffix={stat.suffix} duration={0.7} bounce={0.2} tabular />
              </p>
              <p className="mt-1.5 text-xs text-[#6E6E73] dark:text-[#A1A6B0]">{stat.label}</p>
            </div>
          ))}
        </div>
      </ScrollSection>

      {/* 4. 3-Step Workflow */}
      <ScrollSection
        id="workflow"
        sectionKey="workflow"
        className="mx-auto max-w-[1120px] px-4 py-10 sm:px-6 sm:py-14"
      >
        <div className="text-center">
          <p className="text-xs font-medium text-[#0071E3] dark:text-[#7AA2FF]">How It Works</p>
          <h2 className="mt-1.5 font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F2F3F5] sm:text-4xl">
            From terminal to fix in three steps.
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
            Zero install scripts executed. Zero config sprawl. Every connected repo streams into
            your single developer workspace.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            {
              num: '01',
              title: 'Sign in & link CLI',
              desc: 'Authenticate with GitHub or email, run next-depwatcher login, and approve the device code once—or issue a scoped API key for CI.',
              code: 'npx next-depwatcher login',
            },
            {
              num: '02',
              title: 'Install in Next.js',
              desc: 'Pull next-depwatcher directly from the built-in npm registry and wrap your next.config.mjs with withNextDepWatcher().',
              code: 'export default withNextDepWatcher(config)',
            },
            {
              num: '03',
              title: 'Fix via Alerts or MCP',
              desc: 'Every sync surfaces CVEs, phantom imports, and shadowed versions with pop-up alerts, emails, and exact agent-ready patch commands.',
              code: (
                <span className="inline-flex items-center gap-1.5">
                  Risk <Counter value={56} fontWeight={600} duration={0.7} /> →{' '}
                  <Counter
                    value={12}
                    fontWeight={600}
                    duration={0.9}
                    className="text-[#248A3D] dark:text-[#4ADE80]"
                  />{' '}
                  after patch
                </span>
              ),
            },
          ].map((step) => (
            <motion.div
              key={step.num}
              whileHover={{ y: -3 }}
              transition={{ duration: 0.2, ease: EASE_APPLE }}
              className="apple-card flex flex-col justify-between rounded-[24px] p-7"
            >
              <div>
                <span className="font-mono text-xs font-semibold text-[#0071E3] dark:text-[#7AA2FF]">
                  {step.num}
                </span>
                <h3 className="mt-3 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
                  {step.desc}
                </p>
              </div>
              <div className="mt-6 rounded-xl border border-black/[0.06] bg-[#F5F5F7] px-3.5 py-2.5 font-mono text-xs text-[#1D1D1F] dark:border-white/[0.08] dark:bg-[#0F1013] dark:text-[#E5E7EB]">
                {step.code}
              </div>
            </motion.div>
          ))}
        </div>
      </ScrollSection>

      {/* 5. Bento Capabilities Grid with on-hover Three.js 3D hardware sculptures */}
      <ScrollSection
        id="capabilities"
        sectionKey="capabilities"
        className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 sm:py-10"
      >
        <div className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
          <div
            onPointerEnter={() => setHoveredCap('radar')}
            onPointerLeave={() => setHoveredCap((c) => (c === 'radar' ? null : c))}
            onFocus={() => setHoveredCap('radar')}
            onBlur={() => setHoveredCap((c) => (c === 'radar' ? null : c))}
            className="apple-card group relative min-h-[220px] overflow-hidden rounded-[22px] p-5 sm:min-h-[240px] sm:rounded-[24px] sm:p-7 md:col-span-2"
          >
            <CapabilityCard3DBackdrop
              kind="radar"
              hovered={hoveredCap === 'radar'}
              positionClass="-left-24 -top-24 h-[330px] w-[330px] sm:-left-20 sm:-top-24 sm:h-[390px] sm:w-[390px]"
            />
            <div className="relative z-10">
              <Radar className="h-6 w-6 text-[#0071E3] dark:text-[#7AA2FF]" />
              <h3 className="mt-4 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
                Hidden Dependency Radar
              </h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
                Standard lockfile audits miss phantom imports hoisted from sub-dependencies, Next.js
                build plugins in next.config.*, duplicate shadowed versions, and risky lifecycle
                scripts. next-depwatcher catches all five statically—without running a single line of
                untrusted code.
              </p>
            </div>
          </div>

          <div
            onPointerEnter={() => setHoveredCap('alerts')}
            onPointerLeave={() => setHoveredCap((c) => (c === 'alerts' ? null : c))}
            onFocus={() => setHoveredCap('alerts')}
            onBlur={() => setHoveredCap((c) => (c === 'alerts' ? null : c))}
            className="apple-card group relative min-h-[220px] overflow-hidden rounded-[22px] p-5 sm:min-h-[240px] sm:rounded-[24px] sm:p-7"
          >
            <CapabilityCard3DBackdrop kind="alerts" hovered={hoveredCap === 'alerts'} />
            <div className="relative z-10">
              <BellRing className="h-6 w-6 text-[#C93400] dark:text-[#FB923C]" />
              <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
                Pop-up &amp; Email Alerts
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
                Real-time in-app banners, browser push notifications, and formatted email alerts
                whenever a repo introduces Critical, High, or hidden-dependency risk.
              </p>
            </div>
          </div>

          <div
            onPointerEnter={() => setHoveredCap('observatory')}
            onPointerLeave={() => setHoveredCap((c) => (c === 'observatory' ? null : c))}
            onFocus={() => setHoveredCap('observatory')}
            onBlur={() => setHoveredCap((c) => (c === 'observatory' ? null : c))}
            className="apple-card group relative min-h-[220px] overflow-hidden rounded-[22px] p-5 sm:min-h-[240px] sm:rounded-[24px] sm:p-7"
          >
            <CapabilityCard3DBackdrop kind="observatory" hovered={hoveredCap === 'observatory'} />
            <div className="relative z-10">
              <Layers3 className="h-6 w-6 text-[#248A3D] dark:text-[#4ADE80]" />
              <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
                Interactive 3D Observatory
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
                Explore every direct and transitive chain inside a tactile hardware-inspired 3D
                dependency map with severity filters and snapshot diffs.
              </p>
            </div>
          </div>

          <div
            onPointerEnter={() => setHoveredCap('ai')}
            onPointerLeave={() => setHoveredCap((c) => (c === 'ai' ? null : c))}
            onFocus={() => setHoveredCap('ai')}
            onBlur={() => setHoveredCap((c) => (c === 'ai' ? null : c))}
            className="apple-card group relative min-h-[220px] overflow-hidden rounded-[22px] p-5 sm:min-h-[240px] sm:rounded-[24px] sm:p-7"
          >
            <CapabilityCard3DBackdrop kind="ai" hovered={hoveredCap === 'ai'} />
            <div className="relative z-10">
              <Sparkles className="h-6 w-6 text-[#0071E3] dark:text-[#7AA2FF]" />
              <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
                Grounded AI Upgrade Paths
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
                AI explains real impact and safe semver upgrade paths—strictly grounded in verified
                npm registry and OSV facts, never inventing versions or CVEs.
              </p>
            </div>
          </div>

          <div
            onPointerEnter={() => setHoveredCap('zerotrust')}
            onPointerLeave={() => setHoveredCap((c) => (c === 'zerotrust' ? null : c))}
            onFocus={() => setHoveredCap('zerotrust')}
            onBlur={() => setHoveredCap((c) => (c === 'zerotrust' ? null : c))}
            className="apple-card group relative min-h-[220px] overflow-hidden rounded-[22px] p-5 sm:min-h-[240px] sm:rounded-[24px] sm:p-7"
          >
            <CapabilityCard3DBackdrop kind="zerotrust" hovered={hoveredCap === 'zerotrust'} />
            <div className="relative z-10">
              <ShieldCheck className="h-6 w-6 text-[#1D1D1F] dark:text-white" />
              <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
                Zero-Trust by Design
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
                API keys are stored solely as SHA-256 hashes, raw secrets are shown once, and
                untrusted package text is fenced before AI analysis.
              </p>
            </div>
          </div>
        </div>
      </ScrollSection>

      {/* 6. MCP Server Spotlight (Pro Plan Differentiator) */}
      <ScrollSection
        id="mcp-server"
        sectionKey="mcp-server"
        className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 sm:py-10"
      >
        <div className="apple-card group relative overflow-hidden rounded-[22px] p-5 sm:rounded-[28px] sm:p-10">
          <McpCardBackdrop />
          <div className="relative z-10 space-y-6">
            <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-xl">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0071E3] dark:text-[#7AA2FF]">
                  <PlugZap className="h-3.5 w-3.5" />
                  Model Context Protocol · 2 Free Tools, All 8 on Pro
                </p>
                <h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white sm:text-3xl">
                  Let Claude Code, Cursor &amp; VS Code fix bugs for you.
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
                  Connect your AI coding agent to next-depwatcher&apos;s{' '}
                  <span className="font-mono text-[#1D1D1F] dark:text-white">/mcp</span> endpoint.
                  Free includes 2 read-only tools to try it out; Pro ($14.97/mo · $9.99/mo Founding
                  Developer offer for the first 25) and Self-Host unlock all 8.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate?.('mcp')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-6 py-3 text-[13px] font-medium text-white transition-colors hover:bg-[#0077ED]"
                >
                  Explore MCP Page
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="rounded-full border border-black/[0.12] bg-white px-5 py-3 text-[13px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.14] dark:bg-[#1C1F26] dark:text-white dark:hover:bg-[#252932]"
                >
                  Unlock on Pro
                </button>
              </div>
            </div>

            <div className="flex min-w-0 items-center justify-between gap-3 overflow-x-auto rounded-2xl border border-black/[0.06] bg-[#16181D] px-3 py-2.5 font-mono text-[11px] text-slate-100 dark:border-white/[0.1] sm:px-4 sm:py-3 sm:text-[11.5px]">
              <span className="truncate">{mcpCmd}</span>
              <button
                type="button"
                onClick={copyMcp}
                className="inline-flex shrink-0 items-center gap-1.5 text-xs font-sans font-medium text-[#7AA2FF] hover:text-white"
              >
                {mcpCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {mcpCopied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      </ScrollSection>

      {/* 7. High-Conversion Inline Pricing Snapshot */}
      <ScrollSection
        id="pricing-snapshot"
        sectionKey="pricing-snapshot"
        className="mx-auto max-w-[1120px] px-4 py-10 sm:px-6 sm:py-14"
      >
        <div className="flex flex-col items-center text-center">
          <p className="text-xs font-medium text-[#0071E3] dark:text-[#7AA2FF]">Simple Pricing</p>
          <h2 className="mt-1.5 font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white sm:text-4xl">
            Start free. Upgrade when agents join your team.
          </h2>

          <div
            role="group"
            aria-label="Billing cycle"
            className="mt-6 inline-flex items-center rounded-full border border-black/[0.08] bg-white p-1 shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:border-white/[0.12] dark:bg-[#16181D]"
          >
            {(['monthly', 'annual'] as const).map((cycle) => {
              const active = billingCycle === cycle;
              return (
                <button
                  key={cycle}
                  type="button"
                  onClick={() => setBillingCycle(cycle)}
                  aria-pressed={active}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                    active ? 'text-white dark:text-[#121318]' : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A6B0] dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="landing-billing-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-full bg-[#1D1D1F] dark:bg-white"
                    />
                  )}
                  <span className="relative z-10 capitalize">{cycle}</span>
                  {cycle === 'annual' && (
                    <span
                      className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        active ? 'bg-[#248A3D] text-white' : 'bg-[#248A3D]/12 text-[#166534] dark:text-[#4ADE80]'
                      }`}
                    >
                      Save <Counter value={ANNUAL_DISCOUNT_PERCENT} suffix="%" duration={0.45} intro={false} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {/* Free Tier */}
          <div className="apple-card flex flex-col justify-between rounded-[22px] p-5 sm:rounded-[26px] sm:p-8">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-white">Free</h3>
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#9CA3AF]">Starter</span>
              </div>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="font-display text-4xl font-semibold tracking-tight text-[#1D1D1F] dark:text-white">
                  $0
                </span>
                <span className="text-xs text-[#6E6E73]">/ month</span>
              </div>
              <p className="mt-2 text-xs text-[#6E6E73] dark:text-[#A1A6B0]">
                Try next-depwatcher on up to 3 personal repositories.
              </p>
              <ul className="mt-6 space-y-2.5 text-xs text-[#1D1D1F] dark:text-[#E5E7EB]">
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#248A3D]" />
                  <span>Up to <Counter value={3} duration={0.45} intro={false} /> connected repositories</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#248A3D]" />
                  <span><Counter value={1} duration={0.45} intro={false} /> API key &amp; <Counter value={25} duration={0.5} intro={false} /> reports / day</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#248A3D]" />
                  <span>AI remediation preview: <Counter value={2} duration={0.45} intro={false} /> requests / day</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#248A3D]" />
                  <span><Counter value={2} duration={0.45} intro={false} /> basic read-only MCP tools</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={onGetStarted}
              className="mt-7 w-full rounded-full border border-black/[0.12] bg-white px-5 py-2.5 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.14] dark:bg-[#1C1F26] dark:text-white dark:hover:bg-[#252932]"
            >
              Start Free — No Card Needed
            </button>
          </div>

          {/* Pro Tier */}
          <div className="apple-card flex flex-col justify-between rounded-[22px] border-[#0071E3]/35 p-5 ring-1 ring-[#0071E3]/15 sm:rounded-[26px] sm:p-8">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-white">Pro</h3>
                <span className="text-xs font-semibold text-[#0071E3] dark:text-[#7AA2FF]">Most Popular</span>
              </div>
              <div className="mt-4 flex items-baseline gap-1.5">
                <span className="font-display text-4xl font-semibold tracking-tight text-[#1D1D1F] dark:text-white">
                  <Counter
                    value={proMonthlyDisplay}
                    prefix="$"
                    decimals={2}
                    duration={0.55}
                    intro={false}
                    tabular
                  />
                </span>
                <span className="text-xs text-[#6E6E73]">/ month</span>
                {billingCycle === 'annual' && (
                  <span className="ml-1 text-[11px] font-medium text-[#248A3D] dark:text-[#4ADE80]">
                    (save {proPrice.annualSavingsLabel}/yr)
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs text-[#6E6E73] dark:text-[#A1A6B0]">
                Unlimited repos, full AI remediation, and exclusive MCP server.
              </p>
              <ul className="mt-6 space-y-2.5 text-xs text-[#1D1D1F] dark:text-[#E5E7EB]">
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" />
                  <span><strong>Unlimited</strong> connected repositories</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" />
                  <span><strong>MCP Server unlocked</strong> (all <Counter value={8} duration={0.45} intro={false} /> tools)</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" />
                  <span><Counter value={50} duration={0.55} intro={false} /> AI requests / day + Batch Upgrade Planner</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" />
                  <span>GitHub PR automation &amp; 1,000 reports / day</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={onGetStarted}
              className="mt-7 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0071E3] px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#0077ED]"
            >
              Upgrade to Pro
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Founding Developer Offer (Live DB count) */}
        <div className="apple-card mt-5 flex flex-col items-start justify-between gap-3 rounded-[20px] border border-[#0071E3]/25 bg-[#F0F7FF]/80 px-5 py-4 dark:border-[#4f7cff]/30 dark:bg-[#151D2F] sm:flex-row sm:items-center">
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-[#0071E3] dark:text-[#7AA2FF]">
              {FOUNDING_DEVELOPER_OFFER.label} ·{' '}
              {founding.available
                ? `${founding.remaining} of ${founding.maxSubscribers} spots left`
                : `Sold out (${founding.maxSubscribers}/${founding.maxSubscribers})`}
            </p>
            <p className="text-[#1D1D1F] dark:text-[#E5E7EB]">
              Lock in Pro at <strong className="font-mono">{FOUNDING_DEVELOPER_OFFER.priceLabel}/month</strong>{' '}
              <span className="text-[#86868B] line-through">{FOUNDING_DEVELOPER_OFFER.regularPriceLabel}/mo</span>{' '}
              — full MCP, unlimited repos, AI remediation &amp; 90-day history while subscribed.
            </p>
          </div>
          <button
            type="button"
            disabled={!founding.available}
            onClick={onGetStarted}
            className="shrink-0 rounded-full bg-[#0071E3] px-4 py-2 text-[11px] font-medium text-white hover:bg-[#0077ED] disabled:cursor-not-allowed disabled:bg-[#86868B]"
          >
            {founding.available ? `Claim ${FOUNDING_DEVELOPER_OFFER.priceLabel}/mo` : 'Sold Out'}
          </button>
        </div>

        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={() => onNavigate?.('pricing')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
          >
            Compare Free, Pro &amp; Self-Host plans
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </ScrollSection>

      {/* 8. Objection-Handling Mini-FAQ */}
      <ScrollSection
        id="mini-faq"
        sectionKey="mini-faq"
        className="mx-auto max-w-[820px] px-4 py-6 sm:px-6 sm:py-8"
      >
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.025em] text-[#1D1D1F] dark:text-white">
            Quick answers
          </h2>
          <button
            type="button"
            onClick={() => onNavigate?.('faq')}
            className="text-xs font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
          >
            View all FAQs →
          </button>
        </div>
        <div className="space-y-2.5">
          {MINI_FAQ.map((item) => {
            const isOpen = openFaqId === item.id;
            return (
              <div
                key={item.id}
                {...getFaqItemProps(item.id)}
                className={`apple-card overflow-hidden rounded-[18px] transition-shadow duration-200 ${
                  isOpen ? 'shadow-[0_10px_28px_rgba(0,0,0,0.06)]' : ''
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleFaq(item.id)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#FBFBFD] dark:hover:bg-white/[0.03]"
                >
                  <span className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-white">
                    {item.q}
                  </span>
                  <motion.span
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: 0.22, ease: EASE_APPLE }}
                    className="shrink-0 text-[#6E6E73]"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      key={`mini-faq-${item.id}`}
                      variants={accordionPanelVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      className="overflow-hidden border-t border-black/[0.05] bg-[#FBFBFD] dark:border-white/[0.06] dark:bg-[#121318]"
                    >
                      <p className="px-5 py-3.5 text-xs leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </ScrollSection>

      {/* 9. Final High-Converting CTA */}
      <ScrollSection
        id="package"
        sectionKey="package"
        className="mx-auto max-w-[1120px] px-4 pb-14 pt-8 sm:px-6 sm:pb-20 sm:pt-10"
      >
        <div className="apple-card flex flex-col items-start justify-between gap-6 rounded-[22px] p-5 sm:gap-8 sm:rounded-[28px] sm:p-10 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#0071E3] dark:text-[#7AA2FF]">
              Coming Soon to npmjs.com · Built-in Registry Live Now
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white sm:text-3xl">
              Try v2.0 before the public npm release.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
              Public npm publishing is queued during a short account security cooldown. Until then, download the signed{' '}
              <span className="font-mono text-[#1D1D1F] dark:text-white">
                next-depwatcher
              </span>{' '}
              tarball directly from this server, follow launch updates at{' '}
              <a
                href="https://next-depwatcher.website/"
                className="font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
              >
                next-depwatcher.website
              </a>
              , or inspect checksums on the{' '}
              <button
                type="button"
                onClick={() => onNavigate?.('registry')}
                className="font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
              >
                package registry page
              </button>
              .
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <button
              type="button"
              onClick={onGetStarted}
              className="rounded-full bg-[#1D1D1F] px-6 py-3 text-[13px] font-medium text-white transition-colors hover:bg-black dark:bg-white dark:text-[#121318] dark:hover:bg-slate-200"
            >
              Start Free Now
            </button>
            <a
              href="/registry/next-depwatcher/-/latest.tgz"
              className="rounded-full border border-black/[0.12] bg-white px-5 py-3 text-[13px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.14] dark:bg-[#1C1F26] dark:text-white dark:hover:bg-[#252932]"
            >
              Download .tgz
            </a>
          </div>
        </div>
      </ScrollSection>
    </div>
  );
};
