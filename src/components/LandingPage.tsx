import React, { useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Check,
  Copy,
  Layers3,
  Radar,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { LandingHero3D } from './LandingHero3D';

interface LandingPageProps {
  onGetStarted: () => void;
  onExploreDemo: () => void;
  onSignIn: () => void;
  onOpenDocs: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onGetStarted,
  onExploreDemo,
  onSignIn,
  onOpenDocs,
}) => {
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
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
      {/* Minimal Apple-inspired Top Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-6 border-b border-black/[0.06] bg-[#FBFBFD]/94 px-6 backdrop-blur-md">
        <span className="font-display text-[17px] font-semibold tracking-[-0.03em] text-[#1D1D1F] whitespace-nowrap">
          Wid-way
        </span>

        <nav aria-label="Landing navigation" className="hidden items-center gap-7 text-[13px] font-medium text-[#6E6E73] md:flex">
          <a href="#package" className="transition-colors hover:text-[#1D1D1F]">Registry</a>
          <a href="#workflow" className="transition-colors hover:text-[#1D1D1F]">How It Works</a>
          <a href="#capabilities" className="transition-colors hover:text-[#1D1D1F]">Capabilities</a>
          <button type="button" onClick={onOpenDocs} className="transition-colors hover:text-[#1D1D1F]">
            Docs
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onSignIn}
            className="text-[13px] font-medium text-[#1D1D1F] transition-colors hover:text-[#0071E3] whitespace-nowrap"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={onGetStarted}
            className="rounded-full bg-[#0071E3] px-4 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#0077ED] whitespace-nowrap"
          >
            Get Started
          </button>
        </div>
      </header>

      <main>
        {/* Editorial Hero */}
        <section className="mx-auto max-w-[1080px] px-6 pb-12 pt-10 text-center sm:pt-12">
          <p className="text-xs font-medium tracking-[0.04em] text-[#0071E3]">
            Introducing @wideway-studio/next-watch
          </p>
          <h1 className="mx-auto mt-3 max-w-3xl font-display text-4xl font-semibold leading-[1.05] tracking-[-0.035em] text-[#1D1D1F] sm:text-6xl">
            Every dependency.
            <br />
            Even the hidden ones.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-[#6E6E73] sm:text-[18px]">
            Install the Wid-way watcher in any Next.js repo, link via CLI login or API key, and see every direct, transitive, and phantom package in one calm studio with live alerts and AI-guided fixes.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-6 py-3 text-[14px] font-medium text-white shadow-sm transition-colors hover:bg-[#0077ED]"
            >
              Sign in to Dashboard
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onExploreDemo}
              className="inline-flex items-center gap-2 rounded-full border border-black/[0.12] bg-white px-6 py-3 text-[14px] font-medium text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:bg-[#FBFBFD]"
            >
              Explore Live Studio
            </button>
          </div>

          {/* Copyable CLI Install Strip */}
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={copyInstall}
              className="inline-flex items-center gap-3 rounded-full border border-black/[0.08] bg-white px-4 py-2 font-mono text-xs text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-colors hover:border-[#0071E3]/40"
            >
              <Terminal className="h-3.5 w-3.5 text-[#0071E3]" />
              <span>{installCmd}</span>
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#248A3D]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#86868B]" />
              )}
            </button>
          </div>

          {/* Minimalist 3D Optical Orb + Live AI Spotlight Bar */}
          <LandingHero3D onOpenStudio={onExploreDemo} />
        </section>

        {/* 3-Step Workflow */}
        <section id="workflow" className="mx-auto max-w-[1120px] px-6 py-16">
          <div className="text-center">
            <h2 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-4xl">
              From terminal to alert in three steps.
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#6E6E73]">
              Zero install scripts executed. Zero config sprawl. Every connected repo streams into your single developer workspace.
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
                code: 'Risk 56 -> 12 after patch',
              },
            ].map((step) => (
              <div key={step.num} className="apple-card flex flex-col justify-between rounded-[24px] p-7">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#0071E3]">{step.num}</span>
                  <h3 className="mt-3 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">{step.desc}</p>
                </div>
                <div className="mt-6 rounded-xl border border-black/[0.06] bg-[#F5F5F7] px-3.5 py-2.5 font-mono text-xs text-[#1D1D1F]">
                  {step.code}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Bento Capabilities Grid */}
        <section id="capabilities" className="mx-auto max-w-[1120px] px-6 py-10">
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            <div className="apple-card rounded-[24px] p-7 md:col-span-2">
              <Radar className="h-6 w-6 text-[#0071E3]" />
              <h3 className="mt-4 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Hidden Dependency Radar
              </h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#6E6E73]">
                Standard lockfile audits miss phantom imports hoisted from sub-dependencies, Next.js build plugins in next.config.*, duplicate shadowed versions, and risky lifecycle scripts. Wid-way catches all five statically—without running a single line of untrusted code.
              </p>
            </div>

            <div className="apple-card rounded-[24px] p-7">
              <BellRing className="h-6 w-6 text-[#C93400]" />
              <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Pop-up & Email Alerts
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
                Real-time in-app banners, browser push notifications, and formatted email alerts whenever a repo introduces Critical, High, or hidden-dependency risk.
              </p>
            </div>

            <div className="apple-card rounded-[24px] p-7">
              <Layers3 className="h-6 w-6 text-[#248A3D]" />
              <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Interactive 3D Observatory
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
                Explore every direct and transitive chain inside a tactile hardware-inspired 3D dependency map with severity filters and snapshot diffs.
              </p>
            </div>

            <div className="apple-card rounded-[24px] p-7">
              <Sparkles className="h-6 w-6 text-[#0071E3]" />
              <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Grounded AI Upgrade Paths
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
                AI explains real impact and safe semver upgrade paths—strictly grounded in verified npm registry and OSV facts, never inventing versions or CVEs.
              </p>
            </div>

            <div className="apple-card rounded-[24px] p-7">
              <ShieldCheck className="h-6 w-6 text-[#1D1D1F]" />
              <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Zero-Trust by Design
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
                API keys are stored solely as SHA-256 hashes, raw secrets are shown once, and untrusted package text is fenced before AI analysis.
              </p>
            </div>
          </div>
        </section>

        {/* Self-hosted npm Registry Callout */}
        <section id="package" className="mx-auto max-w-[1120px] px-6 pb-20 pt-10">
          <div className="apple-card flex flex-col items-start justify-between gap-8 rounded-[28px] p-8 sm:p-10 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <p className="text-xs font-medium text-[#0071E3]">Built-in npm Registry</p>
              <h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F] sm:text-3xl">
                Ready for every Next.js app you ship.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#6E6E73]">
                Download the real <span className="font-mono text-[#1D1D1F]">@wideway-studio/next-watch</span> tarball directly from this server, or point <span className="font-mono text-[#1D1D1F]">.npmrc</span> at the hosted registry endpoint inside your Hub.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={onGetStarted}
                className="rounded-full bg-[#1D1D1F] px-6 py-3 text-[13px] font-medium text-white transition-colors hover:bg-black"
              >
                Open Developer Hub
              </button>
              <a
                href="/registry/@wideway-studio/next-watch/-/@wideway-studio/next-watch-1.0.0.tgz"
                className="rounded-full border border-black/[0.12] bg-white px-5 py-3 text-[13px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7]"
              >
                Download .tgz
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-black/[0.06] bg-white/70 px-6 py-7">
        <div className="mx-auto flex max-w-[1120px] flex-col items-center justify-between gap-3 text-xs text-[#86868B] sm:flex-row">
          <span className="font-display font-semibold text-[#1D1D1F]">Wid-way</span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={onOpenDocs}
              className="font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F]"
            >
              Documentation
            </button>
            <span aria-hidden="true">·</span>
            <span>Zero-script npm & Next.js dependency observatory · Real npm & OSV data</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
