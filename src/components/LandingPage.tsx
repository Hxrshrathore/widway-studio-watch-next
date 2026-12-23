import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BellRing,
  Check,
  Copy,
  Layers3,
  PlugZap,
  Radar,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { LandingHero3D } from './LandingHero3D';
import { ScrollSection } from './ScrollSection';
import { Counter } from './Counter';
import Topography from './Topography';
import { useTheme } from '../lib/theme';
import { EASE_APPLE } from '../lib/motion';
import type { PublicRoute } from '../shared/publicPages';

interface LandingPageProps {
  onGetStarted: () => void;
  onExploreDemo: () => void;
  onNavigate?: (route: PublicRoute) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onGetStarted,
  onExploreDemo,
  onNavigate,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [copied, setCopied] = useState(false);
  const installCmd = 'npm install -D @wideway-studio/next-watch';

  const copyInstall = async () => {
    try {
      await navigator.clipboard.writeText(installCmd);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="overflow-x-clip">
      {/* Full-bleed Topography Hero tucked cleanly under the transparent scroll-0 navbar */}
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
          className="relative z-10 mx-auto max-w-[1080px] px-6 pb-28 pt-16 text-center sm:pb-36 sm:pt-24"
        >
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: EASE_APPLE }}
            className={`text-xs font-medium tracking-[0.06em] ${
              isDark ? 'text-[#8CB0FF]' : 'text-[#0071E3]'
            }`}
          >
            next-watch by Wideway Studio · Ranchi, Jharkhand
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, delay: 0.06, ease: EASE_APPLE }}
            className={`mx-auto mt-3 max-w-3xl font-display text-4xl font-semibold leading-[1.05] tracking-[-0.035em] sm:text-6xl ${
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
            className={`mx-auto mt-5 max-w-xl text-[16px] leading-relaxed sm:text-[18px] ${
              isDark ? 'text-slate-300' : 'text-[#55555C]'
            }`}
          >
            Install <span className="font-mono">next-watch</span> in any Next.js repo, link via CLI
            login or API key, and see every direct, transitive, and phantom package in one calm
            studio with live alerts and AI-guided fixes.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.22, ease: EASE_APPLE }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <button
              type="button"
              onClick={onGetStarted}
              className={`inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-6 py-3 text-[14px] font-medium text-white transition-colors hover:bg-[#1A82EC] ${
                isDark
                  ? 'shadow-[0_6px_24px_rgba(79,124,255,0.35)]'
                  : 'shadow-[0_6px_20px_rgba(0,113,227,0.22)]'
              }`}
            >
              Sign in to Dashboard
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onExploreDemo}
              className={`inline-flex items-center gap-2 rounded-full border px-6 py-3 text-[14px] font-medium backdrop-blur-md transition-colors ${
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
            className="mt-6 flex justify-center"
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
          </motion.div>
        </ScrollSection>
      </div>

      {/* Minimalist 3D Optical Orb + Live AI Spotlight Bar bridging into light canvas */}
      <div className="relative z-20 mx-auto -mt-20 max-w-[1080px] px-6 pb-8 sm:-mt-24">
        <LandingHero3D onOpenStudio={onExploreDemo} />
      </div>

      {/* 3-Step Workflow */}
      <ScrollSection
        id="workflow"
        sectionKey="workflow"
        className="mx-auto max-w-[1120px] px-6 py-16"
      >
        <div className="text-center">
          <h2 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F2F3F5] sm:text-4xl">
            From terminal to alert in three steps.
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
              desc: 'Authenticate with Google, run widway login, and approve the device code once—or issue a scoped API key for CI.',
              code: 'npx widway login',
            },
            {
              num: '02',
              title: 'Install in Next.js',
              desc: 'Pull @wideway-studio/next-watch directly from the built-in npm registry and wrap your next.config.mjs with withWidway().',
              code: 'export default withWidway(config)',
            },
            {
              num: '03',
              title: 'Get live alerts & fixes',
              desc: 'Every sync surfaces new CVEs, phantom imports, and shadowed versions with pop-up banners, email alerts, and AI upgrade advice.',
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

      {/* Bento Capabilities Grid */}
      <ScrollSection
        id="capabilities"
        sectionKey="capabilities"
        className="mx-auto max-w-[1120px] px-6 py-10"
      >
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <div className="apple-card rounded-[24px] p-7 md:col-span-2">
            <Radar className="h-6 w-6 text-[#0071E3] dark:text-[#7AA2FF]" />
            <h3 className="mt-4 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
              Hidden Dependency Radar
            </h3>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
              Standard lockfile audits miss phantom imports hoisted from sub-dependencies, Next.js
              build plugins in next.config.*, duplicate shadowed versions, and risky lifecycle
              scripts. next-watch catches all five statically—without running a single line of
              untrusted code.
            </p>
          </div>

          <div className="apple-card rounded-[24px] p-7">
            <BellRing className="h-6 w-6 text-[#C93400] dark:text-[#FB923C]" />
            <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
              Pop-up &amp; Email Alerts
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
              Real-time in-app banners, browser push notifications, and formatted email alerts
              whenever a repo introduces Critical, High, or hidden-dependency risk.
            </p>
          </div>

          <div className="apple-card rounded-[24px] p-7">
            <Layers3 className="h-6 w-6 text-[#248A3D] dark:text-[#4ADE80]" />
            <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
              Interactive 3D Observatory
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
              Explore every direct and transitive chain inside a tactile hardware-inspired 3D
              dependency map with severity filters and snapshot diffs.
            </p>
          </div>

          <div className="apple-card rounded-[24px] p-7">
            <Sparkles className="h-6 w-6 text-[#0071E3] dark:text-[#7AA2FF]" />
            <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white">
              Grounded AI Upgrade Paths
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
              AI explains real impact and safe semver upgrade paths—strictly grounded in verified
              npm registry and OSV facts, never inventing versions or CVEs.
            </p>
          </div>

          <div className="apple-card rounded-[24px] p-7">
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
      </ScrollSection>

      {/* MCP Server Spotlight (Pro Plan) */}
      <ScrollSection
        id="mcp-server"
        sectionKey="mcp-server"
        className="mx-auto max-w-[1120px] px-6 py-8"
      >
        <div className="apple-card flex flex-col items-start justify-between gap-8 rounded-[28px] p-8 sm:p-10 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0071E3] dark:text-[#7AA2FF]">
              <PlugZap className="h-3.5 w-3.5" />
              Model Context Protocol · Pro Plan Exclusive
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white sm:text-3xl">
              Let Claude Code, Cursor &amp; VS Code fix bugs for you.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
              Connect your AI coding agent directly to next-watch&apos;s{' '}
              <span className="font-mono text-[#1D1D1F] dark:text-white">/mcp</span> endpoint to
              inspect advisories, trace phantom imports, and apply exact package fixes. Available on
              Pro ($14.97/mo · 20% off annual) and Self-Host.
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
              onClick={() => onNavigate?.('pricing')}
              className="rounded-full border border-black/[0.12] bg-white px-5 py-3 text-[13px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] dark:border-white/[0.14] dark:bg-[#1C1F26] dark:text-white dark:hover:bg-[#252932]"
            >
              See Pricing
            </button>
          </div>
        </div>
      </ScrollSection>

      {/* Self-hosted npm Registry Callout */}
      <ScrollSection
        id="package"
        sectionKey="package"
        className="mx-auto max-w-[1120px] px-6 pb-20 pt-4"
      >
        <div className="apple-card flex flex-col items-start justify-between gap-8 rounded-[28px] p-8 sm:p-10 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#0071E3] dark:text-[#7AA2FF]">
              Built-in npm Registry
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-white sm:text-3xl">
              Ready for every Next.js app you ship.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
              Download the real{' '}
              <span className="font-mono text-[#1D1D1F] dark:text-white">
                @wideway-studio/next-watch
              </span>{' '}
              tarball directly from this server, or inspect checksums and files in the{' '}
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
              Open Developer Hub
            </button>
            <a
              href="/registry/@wideway-studio/next-watch/-/@wideway-studio/next-watch-1.0.0.tgz"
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
