import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, ExternalLink, FileCode2, ShieldCheck } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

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

const SECTIONS = [
  { id: 'quickstart', label: 'Quick Start' },
  { id: 'cli', label: 'CLI Reference' },
  { id: 'hidden-deps', label: 'Hidden Dependencies' },
  { id: 'alerts', label: 'Alerts & Email' },
  { id: 'publish-npm', label: 'Host on npmjs.com' },
  { id: 'source', label: 'Package Source Code' },
  { id: 'security', label: 'Security & AI Rules' },
] as const;

export const DocsPage: React.FC<DocsPageProps> = ({ standalone = false, onBack, onOpenHub }) => {
  const [activeSection, setActiveSection] = useState<string>('quickstart');
  const [pkgData, setPkgData] = useState<PackageSourceResponse | null>(null);
  const [selectedFile, setSelectedFile] = useState<string>('package.json');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const manualScrollLockUntil = useRef<number>(0);
  const mobileNavScrollRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  // Keep the active section pill centered inside the mobile horizontal strip without scrolling the page vertically
  useEffect(() => {
    const container = mobileNavScrollRef.current;
    const pill = pillRefs.current[activeSection];
    if (!container || !pill || container.scrollWidth <= container.clientWidth) return;
    const targetLeft = pill.offsetLeft - (container.clientWidth - pill.offsetWidth) / 2;
    container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [activeSection]);

  // Scroll-spy: auto-highlight the sidebar tab matching the section currently in view
  useEffect(() => {
    let rafId = 0;

    const updateActive = () => {
      rafId = 0;
      if (performance.now() < manualScrollLockUntil.current) return;

      const docEl = document.documentElement;
      const scrollBottom = window.scrollY + window.innerHeight;
      if (docEl.scrollHeight - scrollBottom <= 48) {
        const lastId = SECTIONS[SECTIONS.length - 1].id;
        setActiveSection((prev) => (prev === lastId ? prev : lastId));
        return;
      }

      // Trigger line sits just below the sticky header (56px) + comfortable reading offset
      const triggerY = 140;
      let currentId: string = SECTIONS[0].id;
      for (const s of SECTIONS) {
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
  }, [pkgData]);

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
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const registryUrl = pkgData?.registryUrl || `${window.location.origin}/registry/`;
  const serverOrigin = registryUrl.replace(/\/registry\/?$/, '');
  const activeSource = pkgData?.files.find((f) => f.path === selectedFile)?.content || '';

  const CodeBlock = ({ id, title, code }: { id: string; title?: string; code: string }) => (
    <div className="overflow-hidden rounded-[16px] border border-black/[0.07] bg-[#F5F5F7]">
      <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] bg-white/70 px-3 py-2 text-[11px] sm:px-4">
        <span className="min-w-0 truncate font-mono font-medium text-[#6E6E73]">{title || 'terminal'}</span>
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

  const content = (
    <div className="mx-auto flex max-w-[1220px] flex-col gap-6 px-4 py-6 sm:gap-10 sm:px-6 sm:py-10 lg:flex-row">
      {/* Mobile sticky horizontal pill nav; Desktop sticky vertical sidebar */}
      <aside className="sticky top-14 z-20 -mx-4 border-b border-black/[0.06] bg-[#F5F5F7]/92 px-4 py-2.5 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#0F1013]/92 sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:w-56 lg:shrink-0 lg:border-b-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none lg:dark:bg-transparent">
        <div className="lg:sticky lg:top-20 lg:transform-gpu">
          <p className="mb-3 hidden px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] lg:block">
            Documentation
          </p>
          <div
            ref={mobileNavScrollRef}
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:flex-col lg:items-stretch lg:gap-1 lg:overflow-visible lg:pb-0"
          >
            {SECTIONS.map((s) => (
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
              href="/registry/@wideway-studio/next-watch/-/@wideway-studio/next-watch-1.0.0.tgz"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-medium text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#FBFBFD]"
            >
              <Download className="h-3.5 w-3.5 text-[#0071E3]" />
              Download .tgz
            </a>
          </div>
        </div>
      </aside>

      {/* Main Editorial Reading Column */}
      <article className="min-w-0 flex-1 max-w-[820px] space-y-12">
        <header className="space-y-3 border-b border-black/[0.07] pb-8">
          <p className="text-xs font-medium text-[#0071E3]">@wideway-studio/next-watch · v{pkgData?.version || '1.0.0'}</p>
          <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl">
            Developer Documentation
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-[#6E6E73]">
            Install the next-watch watcher (by Wideway Studio, Ranchi) in any Next.js repository, inspect hidden dependencies safely without running install scripts, host the package on npmjs.com, and receive live pop-up and email alerts in one unified dashboard.
          </p>
        </header>

        {/* Quick Start */}
        <section id="quickstart" className="scroll-mt-32 lg:scroll-mt-24 space-y-4">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
            Quick Start
          </h2>
          <p className="text-sm leading-relaxed text-[#6E6E73]">
            Point the <span className="font-mono text-[#1D1D1F]">@wideway-studio</span> scope to your running next-watch registry (or publish to npmjs.com below), install the watcher as a dev dependency, and authorize your terminal once.
          </p>
          <CodeBlock
            id="qs-npmrc"
            title=".npmrc (in your Next.js repo)"
            code={`@wideway-studio:registry=${registryUrl}`}
          />
          <CodeBlock
            id="qs-install"
            title="Install & authenticate CLI"
            code={`npm install --save-dev @wideway-studio/next-watch\nnpx next-watch login --server ${serverOrigin}\nnpx next-watch scan`}
          />
          <CodeBlock
            id="qs-next"
            title="next.config.mjs"
            code={`import { withWidway } from '@wideway-studio/next-watch';\n\nexport default withWidway(\n  { reactStrictMode: true },\n  { serverUrl: '${serverOrigin}', silent: false }\n);`}
          />
        </section>

        {/* CLI Reference */}
        <section id="cli" className="scroll-mt-32 lg:scroll-mt-24 space-y-4">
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
                  <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-watch login</td>
                  <td className="py-3 pr-5 text-[#6E6E73]">Starts device-code authorization and saves your API key locally to <span className="font-mono">~/.widway/config.json</span> (mode <span className="font-mono">0600</span>).</td>
                </tr>
                <tr>
                  <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-watch init</td>
                  <td className="py-3 pr-5 text-[#6E6E73]">Prints the Next.js <span className="font-mono">withWidway()</span> setup snippet for your repository.</td>
                </tr>
                <tr>
                  <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-watch scan</td>
                  <td className="py-3 pr-5 text-[#6E6E73]">Statically scans manifests, lockfiles, <span className="font-mono">next.config.*</span>, and imports, then pushes the snapshot to your Hub.</td>
                </tr>
                <tr>
                  <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-watch watch</td>
                  <td className="py-3 pr-5 text-[#6E6E73]">Debounced file watcher that automatically re-scans whenever <span className="font-mono">package.json</span>, lockfiles, or Next config change.</td>
                </tr>
                <tr>
                  <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-watch whoami</td>
                  <td className="py-3 pr-5 text-[#6E6E73]">Displays connected server, account email, and API key prefix.</td>
                </tr>
                <tr>
                  <td className="py-3 pl-5 pr-4 font-mono font-semibold text-[#1D1D1F]">next-watch logout</td>
                  <td className="py-3 pr-5 text-[#6E6E73]">Removes stored credentials from <span className="font-mono">~/.widway/config.json</span>.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-[#6E6E73]">
            CI/CD tip: pass <span className="font-mono text-[#1D1D1F]">WIDWAY_API_KEY</span> and <span className="font-mono text-[#1D1D1F]">WIDWAY_SERVER_URL</span> as environment secrets instead of running interactive <span className="font-mono">next-watch login</span>.
          </p>
        </section>

        {/* Hidden Dependencies */}
        <section id="hidden-deps" className="scroll-mt-32 lg:scroll-mt-24 space-y-4">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
            Hidden Dependency Detection
          </h2>
          <p className="text-sm leading-relaxed text-[#6E6E73]">
            Traditional lockfile audits miss runtime and build-time risk hidden outside direct <span className="font-mono text-[#1D1D1F]">dependencies</span>. next-watch runs five static checks on every scan without ever executing code from the target repo:
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { title: 'Phantom Imports', desc: 'Packages imported in app/, pages/, or src/ without a direct declaration in package.json.' },
              { title: 'Next.js Build Plugins', desc: 'Bundler/SWC/PostCSS integrations referenced inside next.config.* missing from direct deps.' },
              { title: 'Shadowed Versions', desc: 'Duplicate versions of the same package resolved in the lockfile causing bloat or unpatched paths.' },
              { title: 'Lifecycle Hooks', desc: 'preinstall, install, postinstall, and prepare scripts flagged statically before execution.' },
              { title: 'Override & Resolution Pins', desc: 'Manual version overrides masking transitive ranges that may later become stale.' },
            ].map((item) => (
              <div key={item.title} className="apple-card rounded-[18px] p-4">
                <h3 className="text-sm font-semibold text-[#1D1D1F]">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Alerts & Email */}
        <section id="alerts" className="scroll-mt-32 lg:scroll-mt-24 space-y-4">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
            Pop-up, Browser & Email Alerts
          </h2>
          <p className="text-sm leading-relaxed text-[#6E6E73]">
            When a CLI or Next.js watcher sync detects advisories meeting your severity threshold, the server broadcasts a live Server-Sent Event to open dashboard tabs (triggering the floating banner and optional browser push notification) and dispatches an email alert.
          </p>
          <CodeBlock
            id="env-email"
            title="Server secrets for live inbox email delivery"
            code={`RESEND_API_KEY=re_your_api_key_here\nALERT_FROM_EMAIL="next-watch Alerts <alerts@yourdomain.com>"`}
          />
          <p className="text-xs text-[#6E6E73]">
            Without <span className="font-mono text-[#1D1D1F]">RESEND_API_KEY</span> set, alerts are still generated and queued with full email previews inside your Notification Center and Developer Hub.
          </p>
        </section>

        {/* How to Host on npmjs.com */}
        <section id="publish-npm" className="scroll-mt-32 lg:scroll-mt-24 space-y-5">
          <div>
            <p className="text-xs font-medium text-[#0071E3]">Distribution Guide</p>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
              How to Host on the Official npm Registry (npmjs.com)
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-[#6E6E73]">
            The full publish-ready package lives at <span className="font-mono text-[#1D1D1F]">packages/wid-way-next-watch</span> (including <span className="font-mono">package.json</span>, <span className="font-mono">index.mjs</span>, <span className="font-mono">index.d.ts</span>, <span className="font-mono">bin/widway.mjs</span>, <span className="font-mono">LICENSE</span>, and <span className="font-mono">README.md</span>). Follow these steps to publish it globally:
          </p>

          <CodeBlock
            id="npm-step-1"
            title="1. Log in to npmjs.com and verify your scope"
            code={`cd packages/wid-way-next-watch\nnpm login\nnpm whoami\n\n# Important: You must own the @wideway-studio organization on npmjs.com,\n# or change "name" in package.json to "@your-npm-username/next-watch"`}
          />
          <CodeBlock
            id="npm-step-2"
            title="2. Inspect archive & publish publicly"
            code={`npm pack --dry-run\nnpm publish --access public`}
          />
          <CodeBlock
            id="npm-step-3"
            title="3. Publish future updates"
            code={`npm version patch   # or minor / major\nnpm publish --access public`}
          />
          <CodeBlock
            id="gh-packages"
            title="Alternative: Publish to GitHub Packages"
            code={`# Add to .npmrc\n@yourhandle:registry=https://npm.pkg.github.com\n//npm.pkg.github.com/:_authToken=\${NODE_AUTH_TOKEN}\n\nnpm publish`}
          />
          <p className="flex items-center gap-1.5 text-xs text-[#6E6E73]">
            <ExternalLink className="h-3.5 w-3.5 text-[#0071E3]" />
            <span>
              Prefer zero external accounts? next-watch already self-hosts a working npm registry endpoint at{' '}
              <span className="font-mono text-[#1D1D1F]">{registryUrl}</span>.
            </span>
          </p>
        </section>

        {/* Live Package Source Code Viewer */}
        <section id="source" className="scroll-mt-32 lg:scroll-mt-24 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileCode2 className="h-5 w-5 text-[#0071E3]" />
              <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Live Package Source Code
              </h2>
            </div>
            <a
              href="/registry/@wideway-studio/next-watch/-/@wideway-studio/next-watch-1.0.0.tgz"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0077ED]"
            >
              <Download className="h-3.5 w-3.5" />
              Download Package (.tgz)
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
                  className="ml-auto shrink-0 inline-flex items-center gap-1 px-3 text-[11px] font-medium text-[#0071E3]"
                >
                  {copiedKey === 'live-src' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === 'live-src' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre data-lenis-prevent-vertical className="max-h-[460px] overflow-auto overscroll-contain bg-[#F5F5F7] p-3 font-mono text-[11px] leading-relaxed text-[#1D1D1F] sm:p-5">
                <code>{activeSource}</code>
              </pre>
            </div>
          ) : (
            <div className="apple-card rounded-[20px] p-6 text-xs text-[#86868B]">
              Loading package source files…
            </div>
          )}
        </section>

        {/* Security & AI Rules */}
        <section id="security" className="scroll-mt-32 lg:scroll-mt-24 space-y-3 pb-12">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#248A3D]" />
            <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
              Security & Grounded AI
            </h2>
          </div>
          <ul className="space-y-2 text-sm leading-relaxed text-[#6E6E73]">
            <li>API keys use cryptographic random bytes, are stored exclusively as SHA-256 hashes, and are displayed only once at creation or CLI approval.</li>
            <li>CLI device login codes expire automatically and return keys exactly once during polling.</li>
            <li>No install scripts or untrusted package code are ever executed during local or server-side scans.</li>
            <li>AI explanations receive fenced untrusted package metadata and never override verified npm or OSV version and severity facts.</li>
          </ul>
          {onOpenHub && (
            <div className="pt-4">
              <button
                type="button"
                onClick={onOpenHub}
                className="rounded-full bg-[#1D1D1F] px-5 py-2.5 text-xs font-medium text-white hover:bg-black"
              >
                Open Developer Hub
              </button>
            </div>
          )}
        </section>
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
          <BrandLogo size={22} title="next-watch logo" />
          <span className="truncate">next-watch Docs</span>
        </span>
        <div className="w-10 shrink-0 sm:w-16" aria-hidden="true" />
      </header>
      <main>{content}</main>
    </div>
  );
};
