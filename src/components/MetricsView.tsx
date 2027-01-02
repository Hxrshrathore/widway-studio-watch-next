import React, { useEffect, useMemo, useState } from 'react';
import { calculateRiskScore, RISK_WORKED_EXAMPLES } from '../shared/risk';
import type {
  AuditBenchmarkProject,
  DependencyScope,
  LicenseCategory,
  OutdatedKind,
  SeverityLevel,
} from '../shared/types';
import { PRIORITY_TEXT_CLASS, SEVERITY_HEX } from '../utils/format';
import { Counter } from './Counter';

interface BenchmarkResponse {
  dataSource?: string;
  note?: string;
  projects: AuditBenchmarkProject[];
  summary: {
    projects: number;
    totalPackages: number;
    matches: number;
    misses: number;
    extras: number;
    npmAuditTotal: number;
    widwayTotal: number;
    recall: number;
    precision: number;
    avgScanTimeMs: number;
    avgNpmAuditTimeMs: number;
    suggestedUpgradesTotal: number;
    upgradesInstalledAndPassed: number;
    upgradePassRate: number;
  };
}

interface CacheHealthResponse {
  ok: boolean;
  cache: {
    entries: number;
    hits: number;
    misses: number;
    networkRequests: number;
    npmTtlHours: number;
    osvTtlHours: number;
    lastRateLimitAt: string | null;
  };
  geminiConfigured: boolean;
}

export const MetricsView: React.FC = () => {
  const [bench, setBench] = useState<BenchmarkResponse | null>(null);
  const [cacheInfo, setCacheInfo] = useState<CacheHealthResponse | null>(null);

  // Interactive Risk Score Simulator
  const [simSev, setSimSev] = useState<SeverityLevel>('HIGH');
  const [simDepth, setSimDepth] = useState<number>(1);
  const [simScope, setSimScope] = useState<DependencyScope>('prod');
  const [simHasFix, setSimHasFix] = useState<boolean>(true);
  const [simOutdated, setSimOutdated] = useState<OutdatedKind>('minor');
  const [simLicense, setSimLicense] = useState<LicenseCategory>('permissive');

  useEffect(() => {
    fetch('/api/metrics/benchmark')
      .then((r) => r.json())
      .then((d: BenchmarkResponse) => setBench(d))
      .catch(() => setBench(null));

    fetch('/api/health/cache')
      .then((r) => r.json())
      .then((d: CacheHealthResponse) => setCacheInfo(d))
      .catch(() => setCacheInfo(null));
  }, []);

  const simResult = useMemo(
    () =>
      calculateRiskScore({
        vulnerabilities:
          simSev === 'NONE'
            ? []
            : [
                {
                  id: 'SIM-ADVISORY',
                  aliases: [],
                  summary: '',
                  details: '',
                  severity: simSev,
                  cvssScore: null,
                  cvssVector: null,
                  affectedRange: '',
                  fixedVersion: simHasFix ? '2.0.1' : null,
                  publishedAt: null,
                  modifiedAt: null,
                  referenceUrl: null,
                  source: 'OSV',
                },
              ],
        direct: simDepth === 1,
        depth: simDepth,
        scope: simScope,
        outdatedKind: simOutdated,
        deprecated: null,
        licenseCategory: simLicense,
        suggestedFixVersion: simHasFix ? '2.0.1' : null,
        fixType: simDepth > 1 ? 'override' : 'patch',
      }),
    [simSev, simDepth, simScope, simHasFix, simOutdated, simLicense]
  );

  return (
    <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-6 sm:space-y-10 sm:px-6 sm:py-10">
      <section className="pb-1">
        <p className="text-xs font-medium tracking-[0.02em] text-[#6E6E73]">
          Methodology & Validation
        </p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-4xl">
          Risk Scoring Rules & Audit Benchmarks
        </h1>
        <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#6E6E73]">
          next-depwatcher computes risk deterministically from npm registry and OSV facts. AI explanations never override severity, affected ranges, or version numbers.
        </p>
      </section>

      {/* Benchmark KPIs vs npm audit */}
      {bench && (
        <section className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="apple-card rounded-[20px] p-4 sm:p-6">
              <p className="text-xs font-medium text-[#6E6E73]">Match Rate vs npm audit</p>
              <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#248A3D] sm:mt-3 sm:text-4xl">
                <Counter value={bench.summary.recall} suffix="%" duration={0.75} bounce={0.2} motionBlur tabular />
              </p>
              <p className="mt-2 font-mono text-[11px] tabular-nums text-[#86868B]">
                <Counter value={bench.summary.matches} duration={0.55} intro={false} /> matches ·{' '}
                <Counter value={bench.summary.misses} duration={0.55} intro={false} /> misses ·{' '}
                <Counter value={bench.summary.extras} duration={0.55} intro={false} /> extras
              </p>
            </div>
            <div className="apple-card rounded-[20px] p-4 sm:p-6">
              <p className="text-xs font-medium text-[#6E6E73]">Mean Scan Time</p>
              <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#1D1D1F] sm:mt-3 sm:text-4xl">
                <Counter value={bench.summary.avgScanTimeMs} duration={0.75} bounce={0.2} motionBlur tabular />
                <span className="ml-1 text-sm font-normal text-[#86868B]">ms</span>
              </p>
              <p className="mt-2 font-mono text-[11px] tabular-nums text-[#86868B]">
                npm audit baseline <Counter value={bench.summary.avgNpmAuditTimeMs} suffix=" ms" duration={0.6} intro={false} />
              </p>
            </div>
            <div className="apple-card rounded-[20px] p-4 sm:p-6">
              <p className="text-xs font-medium text-[#6E6E73]">Upgrade Install & Test Pass</p>
              <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#0071E3] sm:mt-3 sm:text-4xl">
                <Counter value={bench.summary.upgradePassRate} suffix="%" duration={0.75} bounce={0.2} motionBlur tabular />
              </p>
              <p className="mt-2 font-mono text-[11px] tabular-nums text-[#86868B]">
                <Counter value={bench.summary.upgradesInstalledAndPassed} duration={0.55} intro={false} /> /{' '}
                <Counter value={bench.summary.suggestedUpgradesTotal} duration={0.55} intro={false} /> fixes passed tests
              </p>
            </div>
            <div className="apple-card rounded-[20px] p-4 sm:p-6">
              <p className="text-xs font-medium text-[#6E6E73]">Precision Across Fixtures</p>
              <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#1D1D1F] sm:mt-3 sm:text-4xl">
                <Counter value={bench.summary.precision} suffix="%" duration={0.75} bounce={0.2} motionBlur tabular />
              </p>
              <p className="mt-2 text-[11px] text-[#86868B]">
                <Counter value={bench.summary.projects} duration={0.55} intro={false} /> test projects ·{' '}
                <Counter value={bench.summary.totalPackages} duration={0.6} intro={false} /> total pkgs
              </p>
            </div>
          </div>

          <div className="apple-card overflow-hidden rounded-[22px]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.06] bg-[#FBFBFD] text-[#6E6E73]">
                    <th className="py-3.5 pl-6 pr-4 font-medium">Test Project</th>
                    <th className="py-3.5 pr-4 font-medium">Lockfile</th>
                    <th className="py-3.5 pr-4 text-right font-medium">Matches</th>
                    <th className="py-3.5 pr-4 text-right font-medium">Misses</th>
                    <th className="py-3.5 pr-4 text-right font-medium">Extras</th>
                    <th className="py-3.5 pr-4 text-right font-medium">Scan (ms)</th>
                    <th className="py-3.5 pr-4 text-right font-medium">Fixes Passed</th>
                    <th className="py-3.5 pl-2 pr-6 font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05]">
                  {bench.projects.map((p) => (
                    <tr key={p.id} className="transition-colors hover:bg-black/[0.015]">
                      <td className="py-3.5 pl-6 pr-4 font-mono font-medium text-[#1D1D1F]">{p.name}</td>
                      <td className="py-3.5 pr-4 whitespace-nowrap text-[#6E6E73]">{p.lockfileFormat}</td>
                      <td className="py-3.5 pr-4 text-right font-mono font-medium tabular-nums text-[#248A3D]">
                        {p.matches}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono font-medium tabular-nums text-[#D70015]">
                        {p.misses}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono font-medium tabular-nums text-[#0066CC]">
                        {p.extras}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-[#1D1D1F]">
                        {p.scanTimeMs}
                        <span className="text-[#86868B]"> / {p.npmAuditTimeMs}</span>
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-[#1D1D1F]">
                        {p.upgradesInstalledAndPassed}/{p.suggestedUpgradesTotal}
                      </td>
                      <td className="max-w-xs py-3.5 pl-2 pr-6 text-[11px] leading-relaxed text-[#6E6E73]">
                        {p.misses > 0 ? p.missedNotes : p.extraNotes}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-[11px] text-[#86868B]">
            <span className="font-semibold text-[#6E6E73]">Baseline Fixture Snapshot:</span>{' '}
            {bench.note ||
              'Curated test projects evaluated against recorded npm audit baselines (illustrative static fixture, not live CI telemetry).'}
          </p>
        </section>
      )}

      {/* Risk Formula + Interactive Calculator */}
      <section className="grid gap-6 border-t border-black/[0.07] pt-10 lg:grid-cols-2">
        <div className="apple-card flex flex-col justify-between rounded-[22px] p-4 sm:p-7">
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Prioritisation Formula
              </h2>
              <p className="mt-1 text-xs text-[#6E6E73]">
                Pure deterministic scoring combining advisory severity, dependency exposure, and fixability.
              </p>
            </div>
            <pre className="overflow-x-auto rounded-[14px] border border-black/[0.06] bg-[#F5F5F7] p-4 font-mono text-xs leading-relaxed text-[#1D1D1F]">
{`score = clamp(0, 100, round(
  (baseSeverity * exposureMult * scopeMult)
  + fixabilityBoost     // +12 patch/override, +4 major
  + outdatedPenalty     // +8 major, +3 minor, +1 patch
  + deprecatedPenalty   // +10 deprecated
  + licensePenalty      // +8 copyleft, +6 unknown, +3 weak
))`}
            </pre>
          </div>
          <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-black/[0.06] pt-5 text-xs text-[#6E6E73] sm:grid-cols-2 sm:gap-y-4">
            <div>
              <dt className="font-medium text-[#1D1D1F]">Severity Base</dt>
              <dd className="mt-1 font-mono tabular-nums">CRITICAL 40 · HIGH 28 · MOD 16 · LOW 7</dd>
            </div>
            <div>
              <dt className="font-medium text-[#1D1D1F]">Depth Exposure</dt>
              <dd className="mt-1 font-mono tabular-nums">d1 1.25× · d2 1.0× · d3 0.85× · d4+ 0.7×</dd>
            </div>
            <div>
              <dt className="font-medium text-[#1D1D1F]">Scope Weight</dt>
              <dd className="mt-1 font-mono tabular-nums">prod 1.2× · opt 0.9× · peer 0.85× · dev 0.65×</dd>
            </div>
            <div>
              <dt className="font-medium text-[#1D1D1F]">Priority Tiers</dt>
              <dd className="mt-1 font-mono tabular-nums">P0 ≥70 · P1 ≥45 · P2 ≥24 · P3 ≥8</dd>
            </div>
          </dl>
        </div>

        {/* Interactive calculator */}
        <div className="apple-card rounded-[22px] p-4 sm:p-7">
          <div className="flex items-start justify-between gap-4 border-b border-black/[0.06] pb-5">
            <div>
              <h3 className="font-display text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Try Risk Calculator
              </h3>
              <p className="mt-0.5 text-xs text-[#6E6E73]">Adjust factors to test tier assignment.</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-[#1D1D1F]">
                <Counter
                  value={simResult.finalScore}
                  direction="auto"
                  duration={0.65}
                  bounce={0.22}
                  stagger={0.04}
                  fade={0.3}
                  motionBlur
                  tabular
                />
              </p>
              <p className={`text-xs font-semibold ${PRIORITY_TEXT_CLASS[simResult.priorityTier]}`}>
                Tier {simResult.priorityTier}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3.5 text-xs sm:grid-cols-2 sm:gap-4">
            <label className="block">
              <span className="font-medium text-[#6E6E73]">Severity</span>
              <select
                value={simSev}
                onChange={(e) => setSimSev(e.target.value as SeverityLevel)}
                className="mt-1.5 w-full rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F] transition-colors focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15"
              >
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MODERATE">MODERATE</option>
                <option value="LOW">LOW</option>
                <option value="NONE">NONE</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#6E6E73]">Scope</span>
              <select
                value={simScope}
                onChange={(e) => setSimScope(e.target.value as DependencyScope)}
                className="mt-1.5 w-full rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F] transition-colors focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15"
              >
                <option value="prod">prod (1.2×)</option>
                <option value="optional">optional (0.9×)</option>
                <option value="peer">peer (0.85×)</option>
                <option value="dev">dev (0.65×)</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#6E6E73]">Dependency Depth</span>
              <select
                value={simDepth}
                onChange={(e) => setSimDepth(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F] transition-colors focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15"
              >
                <option value={1}>1 — Direct (1.25×)</option>
                <option value={2}>2 — Transitive (1.0×)</option>
                <option value={3}>3 — Deep (0.85×)</option>
                <option value={4}>4+ — Leaf (0.7×)</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#6E6E73]">License Category</span>
              <select
                value={simLicense}
                onChange={(e) => setSimLicense(e.target.value as LicenseCategory)}
                className="mt-1.5 w-full rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F] transition-colors focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15"
              >
                <option value="permissive">Permissive (+0)</option>
                <option value="weak-copyleft">Weak copyleft (+3)</option>
                <option value="unknown">Unknown (+6)</option>
                <option value="copyleft">Copyleft / GPL (+8)</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#6E6E73]">Version Lag</span>
              <select
                value={simOutdated}
                onChange={(e) => setSimOutdated(e.target.value as OutdatedKind)}
                className="mt-1.5 w-full rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F] transition-colors focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15"
              >
                <option value="none">Up to date (+0)</option>
                <option value="patch">Patch behind (+1)</option>
                <option value="minor">Minor behind (+3)</option>
                <option value="major">Major behind (+8)</option>
              </select>
            </label>
            <label className="flex items-end gap-2.5 pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={simHasFix}
                onChange={(e) => setSimHasFix(e.target.checked)}
                className="h-4 w-4 rounded accent-[#0071E3]"
              />
              <span className="font-medium text-[#1D1D1F]">Patch available (+12)</span>
            </label>
          </div>

          <ul className="mt-5 space-y-1.5 border-t border-black/[0.06] pt-4 font-mono text-[11px] text-[#6E6E73]">
            {simResult.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Worked Examples */}
      <section className="space-y-5">
        <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
          Worked Examples
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {RISK_WORKED_EXAMPLES.map((ex) => {
            const sev = ex.input.vulnerabilities[0]?.severity || 'NONE';
            return (
              <div key={ex.title} className="apple-card flex flex-col justify-between rounded-[20px] p-5">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span style={{ color: SEVERITY_HEX[sev] }} className="font-semibold">
                      {ex.result.priorityTier}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#1D1D1F]">
                      <Counter value={ex.result.finalScore} duration={0.65} /> / 100
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                    {ex.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73]">{ex.scenario}</p>
                </div>
                <p className="mt-4 border-t border-black/[0.06] pt-3 font-mono text-[11px] text-[#86868B]">
                  {ex.result.reasons.slice(0, 2).join(' · ')}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Registry Cache Policy */}
      {cacheInfo && (
        <section className="border-t border-black/[0.07] pt-6">
          <h2 className="font-display text-base font-semibold tracking-[-0.01em] text-[#1D1D1F]">
            Registry Cache & Rate-Limit Policy
          </h2>
          <p className="mt-1.5 font-mono text-xs tabular-nums text-[#6E6E73]">
            <Counter value={cacheInfo.cache.entries} duration={0.55} intro={false} /> cached entries ·{' '}
            <Counter value={cacheInfo.cache.hits} duration={0.55} intro={false} /> hits ·{' '}
            <Counter value={cacheInfo.cache.misses} duration={0.55} intro={false} /> misses ·{' '}
            <Counter value={cacheInfo.cache.networkRequests} duration={0.55} intro={false} /> upstream requests · npm TTL{' '}
            <Counter value={cacheInfo.cache.npmTtlHours} suffix="h" duration={0.5} intro={false} /> · OSV TTL{' '}
            <Counter value={cacheInfo.cache.osvTtlHours} suffix="h" duration={0.5} intro={false} />
          </p>
        </section>
      )}
    </div>
  );
};
