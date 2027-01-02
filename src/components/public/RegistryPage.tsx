import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  FileCode2,
  Package,
  Search,
  Send,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { Counter } from '../Counter';
import { SPRING_SNAPPY, viewSwitchVariants } from '../../lib/motion';
import type { PublicRoute } from '../../shared/publicPages';
import type { ReportingMode } from '../../shared/plans';

interface RegistryPackageSummary {
  name: string;
  latest: string;
  versionsCount: number;
  versions: string[];
  distTags: Record<string, string>;
  description: string;
  license: string;
  keywords: string[];
  source: 'builtin' | 'published';
  ownerLabel: string;
  modifiedAt: string;
  size: number;
  shasum: string;
  integrity: string;
  tarballUrl: string;
  packumentUrl: string;
  deprecated?: string;
  replacedBy?: string;
}

interface TarballInfo {
  name: string;
  version: string;
  size: number;
  shasum: string;
  integrity: string;
  files: string[];
  registryUrl: string;
  tarballUrl: string;
  replaces?: string;
  deprecationNotice?: string;
}

interface RegistryPageProps {
  onNavigate: (route: PublicRoute) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export const RegistryPage: React.FC<RegistryPageProps> = ({ onNavigate }) => {
  const [info, setInfo] = useState<TarballInfo | null>(null);
  const [packages, setPackages] = useState<RegistryPackageSummary[]>([]);
  const [deprecatedPackages, setDeprecatedPackages] = useState<RegistryPackageSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<'install' | 'publish'>('install');
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Dummy Reporting Endpoint live tester
  const [reportMode, setReportMode] = useState<ReportingMode>('selfhost');
  const [reportLoading, setReportLoading] = useState(false);
  const [reportResult, setReportResult] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/registry/tarball-info').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/registry/packages').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([tb, pkgList]) => {
        if (tb) setInfo(tb as TarballInfo);
        if (pkgList?.packages) setPackages(pkgList.packages as RegistryPackageSummary[]);
        if (pkgList?.deprecatedPackages) {
          setDeprecatedPackages(pkgList.deprecatedPackages as RegistryPackageSummary[]);
        }
      })
      .catch(() => setError('Unable to reach the registry endpoint.'));
  }, []);

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    try {
      const res = await fetch(`/registry/-/v1/search?text=${encodeURIComponent(query)}&size=20`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        objects?: Array<{ package: { name: string } }>;
      };
      const matchedNames = new Set((data.objects || []).map((o) => o.package.name));
      const fullRes = await fetch('/api/registry/packages');
      if (!fullRes.ok) return;
      const fullData = (await fullRes.json()) as { packages?: RegistryPackageSummary[] };
      const all = fullData.packages || [];
      setPackages(query.trim() ? all.filter((p) => matchedNames.has(p.name)) : all);
    } catch {
      // Keep current list on transient search error
    }
  };

  const handleTestDummyReport = async () => {
    setReportLoading(true);
    setReportResult(null);
    try {
      const res = await fetch('/api/v1/report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Widway-Preview-User': 'preview-local',
        },
        body: JSON.stringify({
          projectName: 'example-nextjs-app',
          packageVersion: '1.0.0',
          framework: 'nextjs',
          totalDeps: 84,
          vulnCount: 2,
          hiddenDepCount: 1,
          riskScore: 34,
          reportingMode: reportMode,
        }),
      });
      const json = await res.json();
      setReportResult(JSON.stringify(json, null, 2));
    } catch {
      setReportResult(JSON.stringify({ error: 'Failed to call /api/v1/report' }, null, 2));
    } finally {
      setReportLoading(false);
    }
  };

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://widway-studio-watch-next.vercel.app';
  const registryUrl = info?.registryUrl || `${origin}/registry/`;
  const serverOrigin = registryUrl.replace(/\/registry\/?$/, '');
  const installSnippet = `npm install --save-dev ${registryUrl}next-depwatcher/-/latest.tgz`;
  const cliSnippet = `npx next-depwatcher login --server ${serverOrigin}\nnpx next-depwatcher scan`;
  const publishSnippet = `# Configure token from your Developer Hub API Keys\necho "${registryUrl.replace(/^https?:/, '')}:_authToken=wdw_live_YOUR_KEY" >> .npmrc\n\n# Publish any scoped or unscoped package to this registry\nnpm publish --registry ${registryUrl}`;

  return (
    <div className="mx-auto max-w-[1040px] space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-12">
      <header className="space-y-4 border-b border-black/[0.07] pb-6 sm:pb-8">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#0071E3]">
          <Package className="h-4 w-4" />
          <span>npm-Compatible Registry · Protocol v1</span>
        </div>
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <h1 className="break-all font-display text-2xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:break-normal sm:text-5xl">
              {info?.name || 'next-depwatcher'}
            </h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-[#6E6E73]">
              Live npm-compatible registry supporting <span className="font-mono text-[#1D1D1F]">packument</span>,{' '}
              <span className="font-mono text-[#1D1D1F]">/-/v1/search</span>, tarball streaming with
              SHA-512 integrity, and authenticated <span className="font-mono text-[#1D1D1F]">npm publish</span>.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <a
              href="/registry/next-depwatcher/-/latest.tgz"
              className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#0077ED]"
            >
              <Download className="h-3.5 w-3.5" />
              Download .tgz
            </a>
            <button
              type="button"
              onClick={() => onNavigate('docs')}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-4 py-2.5 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-[#FBFBFD]"
            >
              <FileCode2 className="h-3.5 w-3.5 text-[#0071E3]" />
              Browse Source
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="rounded-2xl border border-[#D70015]/20 bg-[#FFF5F5] px-4 py-3 text-xs text-[#A30010]">
          {error}
        </div>
      )}

      {/* Deprecated v1 Package & npm Coming Soon Notice */}
      <section className="rounded-[20px] border border-[#9A6700]/25 bg-[#FFF8E6] px-4 py-4 text-xs text-[#5C3D00] sm:px-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="font-semibold text-[#7D5200]">
              Coming soon on npmjs.com · <span className="font-mono">@wideway-studio/next-watch</span> is deprecated
            </p>
            <p className="leading-relaxed">
              The public npmjs.com release of <span className="font-mono font-semibold">next-depwatcher</span> (v2.0.0) is paused briefly for an npm account security cooldown. Install right now via this server&apos;s <span className="font-mono">.tgz</span> tarball URL below — full deprecation of the old scoped package will follow once the cooldown lifts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyText('migrate-tarball', `npm uninstall @wideway-studio/next-watch && npm install --save-dev ${registryUrl}next-depwatcher/-/latest.tgz`)}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#9A6700]/30 bg-white px-3.5 py-1.5 text-[11px] font-medium text-[#7D5200] hover:bg-[#FFFDF6]"
          >
            {copiedKey === 'migrate-tarball' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copiedKey === 'migrate-tarball' ? 'Copied' : 'Copy preview cmd'}
          </button>
        </div>
      </section>

      {/* Package Metadata KPI Strip */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="apple-card rounded-[20px] p-4 sm:p-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#86868B]">
            Registry Packages
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F] tabular-nums">
            <Counter value={packages.length || 1} duration={0.65} />
          </p>
        </div>
        <div className="apple-card rounded-[20px] p-4 sm:p-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#86868B]">
            Tarball Size
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F] tabular-nums">
            {info ? (
              <Counter
                value={info.size >= 1024 ? info.size / 1024 : info.size}
                decimals={info.size >= 1024 ? 1 : 0}
                suffix={info.size >= 1024 ? ' KB' : ' B'}
                duration={0.7}
              />
            ) : (
              '—'
            )}
          </p>
        </div>
        <div className="apple-card rounded-[20px] p-4 sm:p-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#86868B]">
            Default Mode
          </p>
          <p className="mt-2 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
            Self-Host
          </p>
        </div>
        <div className="apple-card rounded-[20px] p-4 sm:p-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#86868B]">
            Latest Version
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F] tabular-nums">
            {info ? `v${info.version}` : 'v2.0.0'}
          </p>
        </div>
      </section>

      {/* Live Package Search & Catalog */}
      <section className="apple-card overflow-hidden rounded-[22px] sm:rounded-[24px]">
        <div className="flex flex-col justify-between gap-3 border-b border-black/[0.06] bg-[#FBFBFD] px-4 py-3.5 sm:flex-row sm:items-center sm:px-6 sm:py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#1D1D1F]">
              Registry Packages
            </h2>
            <p className="text-xs text-[#6E6E73]">
              Powered by live <span className="font-mono">/registry/-/v1/search</span>
            </p>
          </div>
          <label className="relative flex w-full items-center sm:w-72">
            <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#86868B]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search packages…"
              aria-label="Search registry packages"
              className="w-full rounded-full border border-black/[0.1] bg-white py-1.5 pl-9 pr-3 text-xs text-[#1D1D1F] placeholder:text-[#86868B] focus:border-[#0071E3] focus:outline-none"
            />
          </label>
        </div>

        {packages.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-[#86868B]">
            No packages match &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <ul className="divide-y divide-black/[0.05]">
            {packages.map((pkg) => (
              <li
                key={pkg.name}
                className="flex flex-col justify-between gap-4 px-4 py-4 sm:flex-row sm:items-center sm:px-6 sm:py-5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="break-all font-mono text-sm font-semibold text-[#1D1D1F]">
                      {pkg.name}
                    </span>
                    <span className="rounded-full bg-[#0071E3]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0071E3]">
                      v{pkg.latest}
                    </span>
                    <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#6E6E73]">
                      {pkg.source === 'builtin' ? 'Official' : 'Published'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#6E6E73]">{pkg.description}</p>
                  <p className="font-mono text-[10px] text-[#86868B]">
                    License: {pkg.license} · {formatBytes(pkg.size)} · SHA-1:{' '}
                    {pkg.shasum.slice(0, 12)}…
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={pkg.packumentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-[11px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
                  >
                    Packument JSON
                  </a>
                  <a
                    href={pkg.tarballUrl}
                    className="inline-flex items-center gap-1 rounded-full bg-[#1D1D1F] px-3.5 py-1.5 text-[11px] font-medium text-white hover:bg-black"
                  >
                    <Download className="h-3 w-3" />
                    .tgz
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}

        {deprecatedPackages.length > 0 && (
          <div className="border-t border-black/[0.06] bg-[#FFFDF6] px-4 py-4 sm:px-6">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#7D5200]">
              Deprecated Legacy Aliases
            </p>
            <ul className="space-y-3">
              {deprecatedPackages.map((pkg) => (
                <li
                  key={pkg.name}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#9A6700]/20 bg-white/80 p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-all font-mono text-xs font-semibold text-[#5C3D00] line-through">
                        {pkg.name}
                      </span>
                      <span className="rounded-full bg-[#9A6700]/15 px-2 py-0.5 text-[10px] font-semibold text-[#7D5200]">
                        Deprecated · v{pkg.latest}
                      </span>
                      {pkg.replacedBy && (
                        <span className="text-[11px] text-[#6E6E73]">
                          → replaced by <span className="font-mono font-semibold text-[#1D1D1F]">{pkg.replacedBy}</span>
                        </span>
                      )}
                    </div>
                    {pkg.deprecated && (
                      <p className="text-[11px] leading-relaxed text-[#7D5200]">{pkg.deprecated}</p>
                    )}
                  </div>
                  <a
                    href={pkg.packumentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 rounded-full border border-[#9A6700]/25 bg-white px-3 py-1.5 text-[11px] font-medium text-[#7D5200] hover:bg-[#FFF8E6]"
                  >
                    Deprecation JSON
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Install & Publish Commands */}
      <section className="apple-card overflow-hidden rounded-[22px] sm:rounded-[24px]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] bg-[#FBFBFD] px-4 py-3 sm:px-6">
          <div className="flex gap-1.5">
            {(['install', 'publish'] as const).map((tab) => {
              const active = selectedTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSelectedTab(tab)}
                  className={`relative rounded-full px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                    active ? 'text-white' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="registry-cmd-tab"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-full bg-[#1D1D1F]"
                    />
                  )}
                  <span className="relative z-10">{tab}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() =>
              copyText(
                selectedTab,
                selectedTab === 'install' ? `${installSnippet}\n${cliSnippet}` : publishSnippet
              )
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] hover:text-[#0077ED]"
          >
            {copiedKey === selectedTab ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedKey === selectedTab ? 'Copied' : 'Copy snippet'}
          </button>
        </div>

        <div className="space-y-4 p-4 sm:p-6">
          <AnimatePresence mode="wait" initial={false}>
            {selectedTab === 'install' ? (
              <motion.div
                key="install"
                variants={viewSwitchVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-4"
              >
                <div>
                  <p className="text-xs font-medium text-[#6E6E73]">
                    1. Install directly from this registry (no <span className="font-mono text-[#1D1D1F]">.npmrc</span> override needed)
                  </p>
                  <pre className="mt-2 overflow-x-auto rounded-xl border border-black/[0.06] bg-[#F5F5F7] p-4 font-mono text-xs text-[#1D1D1F]">
                    <code>{installSnippet}</code>
                  </pre>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#6E6E73]">2. Login &amp; run scan</p>
                  <pre className="mt-2 overflow-x-auto rounded-xl border border-black/[0.06] bg-[#F5F5F7] p-4 font-mono text-xs leading-relaxed text-[#1D1D1F]">
                    <code>{cliSnippet}</code>
                  </pre>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="publish"
                variants={viewSwitchVariants}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                <p className="text-xs leading-relaxed text-[#6E6E73]">
                  Publish scoped or unscoped packages directly to{' '}
                  <span className="font-mono text-[#1D1D1F]">{registryUrl}</span> using a{' '}
                  <span className="font-mono text-[#1D1D1F]">wdw_live_…</span> API key from your
                  Developer Hub. Package limits follow your active tier (Self-Host: unlimited, Free:
                  <Counter value={5} duration={0.5} intro={false} />, Pro:{' '}
                  <Counter value={100} duration={0.6} intro={false} />).
                </p>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-black/[0.06] bg-[#F5F5F7] p-4 font-mono text-xs leading-relaxed text-[#1D1D1F]">
                  <code>{publishSnippet}</code>
                </pre>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Dummy Reporting Endpoint Tester */}
      <section className="apple-card rounded-[22px] p-4 sm:rounded-[24px] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0071E3]">
              <Send className="h-3.5 w-3.5" />
              <span>Dummy Reporting Endpoint · POST /api/v1/report</span>
            </div>
            <h2 className="mt-1.5 font-display text-xl font-semibold text-[#1D1D1F]">
              Test Reporting Adapter Modes
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#6E6E73]">
              Currently stubbed with no external database writes. Switch between the default{' '}
              <span className="font-mono text-[#1D1D1F]">selfhost</span> store,{' '}
              <span className="font-mono text-[#1D1D1F]">Upstash Redis</span> (Free tier slot), and{' '}
              <span className="font-mono text-[#1D1D1F]">NeonDB Postgres</span> (Pro tier slot).
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pricing')}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#0071E3] hover:underline"
          >
            Compare tiers
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          {([
            { id: 'selfhost', label: 'Self-Host (Default)' },
            { id: 'dummy-upstash', label: 'Upstash Redis (Free Stub)' },
            { id: 'dummy-neon', label: 'NeonDB Postgres (Pro Stub)' },
          ] as Array<{ id: ReportingMode; label: string }>).map((opt) => {
            const active = reportMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setReportMode(opt.id)}
                className={`relative rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'text-white'
                    : 'border border-black/[0.1] bg-white text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="registry-report-tab"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-full bg-[#1D1D1F]"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            disabled={reportLoading}
            onClick={handleTestDummyReport}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0077ED] disabled:opacity-60 sm:ml-auto sm:w-auto sm:py-1.5"
          >
            <Send className="h-3 w-3" />
            {reportLoading ? 'Sending…' : 'Send Test Report'}
          </button>
        </div>

        <AnimatePresence initial={false}>
          {reportResult && (
            <motion.pre
              key="report-result"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto', transition: { duration: 0.25 } }}
              exit={{ opacity: 0, height: 0, transition: { duration: 0.18 } }}
              className="mt-4 max-h-64 overflow-auto rounded-xl border border-black/[0.06] bg-[#F5F5F7] p-4 font-mono text-[11px] leading-relaxed text-[#1D1D1F]"
            >
              <code>{reportResult}</code>
            </motion.pre>
          )}
        </AnimatePresence>
      </section>

      {/* Integrity & Packaged Files */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="apple-card rounded-[22px] p-4 sm:rounded-[24px] sm:p-6 lg:col-span-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4.5 w-4.5 text-[#248A3D]" />
            <h2 className="font-display text-lg font-semibold text-[#1D1D1F]">
              Primary Package Integrity &amp; Checksums
            </h2>
          </div>
          <dl className="mt-4 space-y-4 text-xs">
            <div>
              <dt className="font-medium text-[#6E6E73]">Registry Endpoint</dt>
              <dd className="mt-1 break-all rounded-lg bg-[#F5F5F7] px-3 py-2 font-mono text-[#1D1D1F]">
                {registryUrl}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[#6E6E73]">SHA-1 Shasum</dt>
              <dd className="mt-1 break-all rounded-lg bg-[#F5F5F7] px-3 py-2 font-mono text-[#1D1D1F]">
                {info?.shasum || 'Loading…'}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[#6E6E73]">Subresource Integrity (SHA-512)</dt>
              <dd className="mt-1 break-all rounded-lg bg-[#F5F5F7] px-3 py-2 font-mono text-[11px] text-[#1D1D1F]">
                {info?.integrity || 'Loading…'}
              </dd>
            </div>
          </dl>
        </div>

        <div className="apple-card rounded-[22px] p-4 sm:rounded-[24px] sm:p-6">
          <div className="flex items-center gap-2">
            <Terminal className="h-4.5 w-4.5 text-[#0071E3]" />
            <h2 className="font-display text-lg font-semibold text-[#1D1D1F]">
              Included Files (<Counter value={info?.files.length || 0} duration={0.6} />)
            </h2>
          </div>
          <ul className="mt-4 space-y-2 text-xs">
            {(info?.files || []).map((file) => (
              <li
                key={file}
                className="flex items-center justify-between rounded-lg bg-[#F5F5F7] px-3 py-2 font-mono text-[#1D1D1F]"
              >
                <span>{file}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => onNavigate('changelog')}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-[#0071E3] hover:underline"
          >
            View release notes
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
};
