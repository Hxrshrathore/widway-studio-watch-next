import React, { useMemo, useState } from 'react';
import { RefreshCw, Download, ArrowRight } from 'lucide-react';
import { compareSnapshots } from '../shared/diff';
import type { ScanSnapshot } from '../shared/types';
import { downloadTextFile, formatDateTime, SEVERITY_HEX, SEVERITY_LABEL } from '../utils/format';
import { Counter } from './Counter';

interface CompareViewProps {
  snapshots: ScanSnapshot[];
  activeSnapshot: ScanSnapshot;
  onSimulateRescan: (onlyNonMajor: boolean) => void;
}

export const CompareView: React.FC<CompareViewProps> = ({
  snapshots,
  activeSnapshot,
  onSimulateRescan,
}) => {
  const defaultBase =
    snapshots.find((s) => s.id === 'commerce-api-baseline')?.id ||
    snapshots[snapshots.length > 1 ? 1 : 0]?.id ||
    activeSnapshot.id;
  const [baseId, setBaseId] = useState<string>(defaultBase);
  const [targetId, setTargetId] = useState<string>(activeSnapshot.id);

  const baseSnap = snapshots.find((s) => s.id === baseId) || activeSnapshot;
  const targetSnap = snapshots.find((s) => s.id === targetId) || activeSnapshot;

  const diff = useMemo(() => compareSnapshots(baseSnap, targetSnap), [baseSnap, targetSnap]);

  return (
    <div className="mx-auto max-w-[1220px] space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-10">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-3xl">
            Rescan & Compare
          </h1>
          <p className="mt-1.5 text-sm text-[#6E6E73]">
            Measure resolved advisories, version upgrades, license drift, and risk delta between two snapshots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSimulateRescan(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#333336] whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Rescan Safe Fixes
          </button>
          <button
            type="button"
            onClick={() => onSimulateRescan(false)}
            className="rounded-full border border-black/[0.1] bg-white px-4 py-2 text-xs font-medium text-[#1D1D1F] hover:bg-[#FBFBFD] whitespace-nowrap"
          >
            Include Major Bumps
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `widway-diff-${baseSnap.projectName}.json`,
                JSON.stringify(diff, null, 2),
                'application/json'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-4 py-2 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Snapshot selectors */}
      <div className="apple-card grid gap-4 rounded-[20px] p-5 sm:grid-cols-2">
        <div>
          <label htmlFor="compare-base" className="block text-xs font-medium text-[#6E6E73]">
            Baseline snapshot (before)
          </label>
          <select
            id="compare-base"
            value={baseSnap.id}
            onChange={(e) => setBaseId(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-black/[0.1] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
          >
            {snapshots.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({formatDateTime(s.scannedAt)})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="compare-target" className="block text-xs font-medium text-[#6E6E73]">
            Target snapshot (after)
          </label>
          <select
            id="compare-target"
            value={targetSnap.id}
            onChange={(e) => setTargetId(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-black/[0.1] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
          >
            {snapshots.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({formatDateTime(s.scannedAt)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Delta Summary Bento Row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="apple-card rounded-[20px] p-4 sm:p-6">
          <p className="text-xs font-medium text-[#6E6E73]">Project Risk Delta</p>
          <p
            className={`mt-2.5 font-display text-3xl font-semibold tracking-[-0.035em] tabular-nums sm:mt-3 sm:text-4xl ${
              diff.projectRiskDelta < 0
                ? 'text-[#248A3D]'
                : diff.projectRiskDelta > 0
                  ? 'text-[#D70015]'
                  : 'text-[#1D1D1F]'
            }`}
          >
            <Counter
              value={Math.abs(diff.projectRiskDelta)}
              prefix={diff.projectRiskDelta > 0 ? '+' : diff.projectRiskDelta < 0 ? '−' : ''}
              duration={0.75}
              bounce={0.22}
              motionBlur
              tabular
            />
          </p>
          <p className="mt-1.5 font-mono text-[11px] tabular-nums text-[#86868B]">
            <Counter value={baseSnap.summary.projectRiskScore} duration={0.6} intro={false} /> →{' '}
            <Counter value={targetSnap.summary.projectRiskScore} duration={0.6} intro={false} />
          </p>
        </div>

        <div className="apple-card rounded-[20px] p-4 sm:p-6">
          <p className="text-xs font-medium text-[#6E6E73]">Resolved Advisories</p>
          <p className="mt-2.5 font-display text-3xl font-semibold tracking-[-0.035em] tabular-nums text-[#248A3D] sm:mt-3 sm:text-4xl">
            <Counter value={diff.resolvedVulnerabilities.length} duration={0.7} bounce={0.2} motionBlur tabular />
          </p>
          <p className="mt-1.5 text-[11px] text-[#86868B]">Removed from target lockfile</p>
        </div>

        <div className="apple-card rounded-[20px] p-4 sm:p-6">
          <p className="text-xs font-medium text-[#6E6E73]">New Advisories</p>
          <p
            className={`mt-2.5 font-display text-3xl font-semibold tracking-[-0.035em] tabular-nums sm:mt-3 sm:text-4xl ${
              diff.newVulnerabilities.length > 0 ? 'text-[#D70015]' : 'text-[#1D1D1F]'
            }`}
          >
            <Counter value={diff.newVulnerabilities.length} duration={0.7} bounce={0.2} motionBlur tabular />
          </p>
          <p className="mt-1.5 text-[11px] text-[#86868B]">Introduced in target snapshot</p>
        </div>

        <div className="apple-card rounded-[20px] p-4 sm:p-6">
          <p className="text-xs font-medium text-[#6E6E73]">Upgraded Packages</p>
          <p className="mt-2.5 font-display text-3xl font-semibold tracking-[-0.035em] tabular-nums text-[#1D1D1F] sm:mt-3 sm:text-4xl">
            <Counter value={diff.upgradedPackages.length} duration={0.7} bounce={0.2} motionBlur tabular />
          </p>
          <p className="mt-1.5 font-mono text-[11px] tabular-nums text-[#86868B]">
            <Counter value={diff.addedPackages.length} duration={0.55} intro={false} /> added ·{' '}
            <Counter value={diff.removedPackages.length} duration={0.55} intro={false} /> removed
          </p>
        </div>
      </div>

      {/* Detailed Changes */}
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
        <section className="apple-card rounded-[20px] p-4 sm:p-6">
          <h2 className="border-b border-black/[0.06] pb-3.5 font-display text-base font-semibold text-[#1D1D1F]">
            Resolved Advisories (<Counter value={diff.resolvedVulnerabilities.length} duration={0.5} intro={false} />)
          </h2>
          {diff.resolvedVulnerabilities.length === 0 ? (
            <p className="py-10 text-xs text-[#86868B]">
              No advisories resolved between these snapshots. Click Rescan Safe Fixes above to generate a post-fix comparison.
            </p>
          ) : (
            <div className="divide-y divide-black/[0.05]">
              {diff.resolvedVulnerabilities.map((rv) => (
                <div key={`${rv.packageName}-${rv.vulnId}`} className="flex items-center justify-between py-3.5 text-xs">
                  <div className="min-w-0 pr-4">
                    <p className="font-mono font-medium text-[#1D1D1F]">
                      {rv.packageName}{' '}
                      <span className="text-[#86868B]">
                        {rv.fromVersion} → {rv.toVersion || 'removed'}
                      </span>
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#86868B]">{rv.vulnId}</p>
                  </div>
                  <span className="font-semibold whitespace-nowrap" style={{ color: SEVERITY_HEX[rv.severity] }}>
                    {SEVERITY_LABEL[rv.severity]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="apple-card rounded-[20px] p-4 sm:p-6">
          <h2 className="border-b border-black/[0.06] pb-3.5 font-display text-base font-semibold text-[#1D1D1F]">
            Package Version Upgrades (<Counter value={diff.upgradedPackages.length} duration={0.5} intro={false} />)
          </h2>
          {diff.upgradedPackages.length === 0 ? (
            <p className="py-10 text-xs text-[#86868B]">
              Both snapshots share identical installed package versions.
            </p>
          ) : (
            <div className="divide-y divide-black/[0.05]">
              {diff.upgradedPackages.map((u) => (
                <div key={u.name} className="flex items-center justify-between py-3.5 text-xs">
                  <span className="font-mono font-medium text-[#1D1D1F]">{u.name}</span>
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[#6E6E73]">
                    {u.fromVersion}
                    <ArrowRight className="h-3 w-3 text-[#86868B]" />
                    <span className="font-medium text-[#248A3D]">{u.toVersion}</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          {diff.newVulnerabilities.length > 0 && (
            <div className="mt-6">
              <h3 className="border-b border-black/[0.06] pb-2 text-xs font-semibold text-[#D70015]">
                New Advisories Introduced ({diff.newVulnerabilities.length})
              </h3>
              <div className="divide-y divide-black/[0.05]">
                {diff.newVulnerabilities.map((nv) => (
                  <div key={`${nv.packageName}-${nv.vulnId}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                    <span className="min-w-0 break-all font-mono text-[#1D1D1F]">
                      {nv.packageName}@{nv.version} · {nv.vulnId}
                    </span>
                    <span className="font-semibold" style={{ color: SEVERITY_HEX[nv.severity] }}>{SEVERITY_LABEL[nv.severity]}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {diff.licenseChanges.length > 0 && (
            <div className="mt-6">
              <h3 className="border-b border-black/[0.06] pb-2 text-xs font-semibold text-[#1D1D1F]">
                License Changes ({diff.licenseChanges.length})
              </h3>
              <div className="divide-y divide-black/[0.05]">
                {diff.licenseChanges.map((lc) => (
                  <div key={lc.name} className="flex items-center justify-between py-2.5 text-xs font-mono">
                    <span className="text-[#1D1D1F]">{lc.name}</span>
                    <span className="text-[#6E6E73]">
                      {lc.fromLicense} → {lc.toLicense}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
