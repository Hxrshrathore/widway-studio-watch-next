import React from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Box, RefreshCw, AlertTriangle } from 'lucide-react';
import type { DependencyNode, ScanSnapshot, SeverityLevel } from '../shared/types';
import {
  formatDateTime,
  PRIORITY_TEXT_CLASS,
  SEVERITY_HEX,
  SEVERITY_LABEL,
} from '../utils/format';
import { BatchUpgradePlanner } from './BatchUpgradePlanner';
import { Counter } from './Counter';
import { EASE_APPLE } from '../lib/motion';

interface OverviewViewProps {
  snapshot: ScanSnapshot;
  allSnapshots: ScanSnapshot[];
  onSelectSnapshot: (snap: ScanSnapshot) => void;
  onSelectNode: (node: DependencyNode) => void;
  onNavigate: (view: 'graph' | 'findings' | 'compare' | 'metrics') => void;
  onSimulateRescan: () => void;
  onOpenImport: () => void;
  getAuthHeaders?: () => Promise<Record<string, string>>;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  snapshot,
  allSnapshots,
  onSelectSnapshot,
  onSelectNode,
  onNavigate,
  onSimulateRescan,
  onOpenImport,
  getAuthHeaders,
}) => {
  const { summary } = snapshot;
  const topRisks = [...snapshot.nodes]
    .sort((a, b) => b.risk.finalScore - a.risk.finalScore)
    .slice(0, 7);

  const sevTotal = Math.max(
    1,
    summary.bySeverity.CRITICAL +
      summary.bySeverity.HIGH +
      summary.bySeverity.MODERATE +
      summary.bySeverity.LOW
  );

  const projectRiskColor =
    summary.projectRiskScore >= 70
      ? 'text-[#D70015]'
      : summary.projectRiskScore >= 45
        ? 'text-[#C93400]'
        : summary.projectRiskScore >= 24
          ? 'text-[#9A6700]'
          : 'text-[#248A3D]';

  return (
    <div className="mx-auto max-w-[1220px] space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-10">
      {/* Editorial Hero Header */}
      <section className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#86868B]">
            <span className="font-mono text-[#6E6E73]">{snapshot.lockfileFormat}</span>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span>{snapshot.dataSource === 'live-npm-osv' ? 'Live npm & OSV data' : 'Curated fixture dataset'}</span>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span className="tabular-nums">{formatDateTime(snapshot.scannedAt)}</span>
          </div>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[44px] sm:leading-[1.08]">
            {snapshot.projectName}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#6E6E73]">
            {summary.totalDependencies} packages mapped across {summary.maxDepth} dependency levels.{' '}
            {summary.vulnerablePackages > 0
              ? `${summary.vulnerablePackages} carry known advisories, with ${summary.fixableCount} ready to remediate directly or via overrides.`
              : 'No known advisories matched this dependency tree.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('graph')}
            className="inline-flex items-center gap-2 rounded-full border border-black/[0.1] bg-white px-5 py-2.5 text-[13px] font-medium text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all hover:bg-[#FBFBFD] whitespace-nowrap"
          >
            <Box className="h-3.5 w-3.5 text-[#0071E3]" />
            Explore 3D Graph
          </button>
          <button
            type="button"
            onClick={onSimulateRescan}
            className="inline-flex items-center gap-2 rounded-full bg-[#1D1D1F] px-5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-[#333336] whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Simulate Fixes & Compare
          </button>
        </div>
      </section>

      {snapshot.warnings.length > 0 && (
        <div className="space-y-1.5 rounded-2xl border border-[#9A6700]/15 bg-[#FFF9E6] px-5 py-3.5 text-xs text-[#7A5200]">
          {snapshot.warnings.map((w, i) => (
            <p key={i} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A6700]" />
              <span>{w}</span>
            </p>
          ))}
        </div>
      )}

      {snapshot.hiddenDependencies && snapshot.hiddenDependencies.length > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#0071E3]/15 bg-[#EDF5FF] px-5 py-3.5 text-xs text-[#004A99] sm:flex-row sm:items-center">
          <p>
            <span className="font-semibold text-[#1D1D1F]">
              {snapshot.hiddenDependencies.length} hidden{' '}
              {snapshot.hiddenDependencies.length === 1 ? 'dependency signal' : 'dependency signals'}
            </span>{' '}
            detected ({snapshot.hiddenDependencies.map((h) => h.kind.replace('-', ' ')).slice(0, 3).join(' · ')}).
          </p>
          <button
            type="button"
            onClick={() => onNavigate('findings')}
            className="shrink-0 self-start font-medium text-[#0071E3] hover:underline sm:self-auto"
          >
            Review hidden deps →
          </button>
        </div>
      )}

      {/* 4-Column Apple Bento KPI Row */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="apple-card rounded-[20px] p-6">
          <p className="text-xs font-medium text-[#6E6E73]">Project Risk Score</p>
          <p className={`mt-3 font-display text-4xl font-semibold tracking-[-0.035em] tabular-nums ${projectRiskColor}`}>
            <Counter value={summary.projectRiskScore} duration={0.75} bounce={0.2} motionBlur tabular />
            <span className="ml-1 text-lg font-normal text-[#86868B]">/ 100</span>
          </p>
          <p className="mt-1.5 text-xs tabular-nums text-[#86868B]">
            Mean node score <Counter value={summary.avgRiskScore} duration={0.6} intro={false} />
          </p>
        </div>

        <div className="apple-card rounded-[20px] p-6">
          <p className="text-xs font-medium text-[#6E6E73]">Known Vulnerabilities</p>
          <p className="mt-3 font-display text-4xl font-semibold tracking-[-0.035em] tabular-nums text-[#1D1D1F]">
            <Counter value={summary.totalVulnerabilities} duration={0.7} bounce={0.2} motionBlur tabular />
          </p>
          <p className="mt-1.5 text-xs tabular-nums text-[#86868B]">
            <Counter value={summary.vulnerablePackages} duration={0.55} intro={false} /> affected ·{' '}
            <Counter value={summary.fixableCount} duration={0.55} intro={false} /> fixable
          </p>
        </div>

        <div className="apple-card rounded-[20px] p-6">
          <p className="text-xs font-medium text-[#6E6E73]">Outdated Packages</p>
          <p className="mt-3 font-display text-4xl font-semibold tracking-[-0.035em] tabular-nums text-[#1D1D1F]">
            <Counter value={summary.outdatedCount} duration={0.7} bounce={0.2} motionBlur tabular />
          </p>
          <p className="mt-1.5 text-xs tabular-nums text-[#86868B]">
            <Counter value={summary.majorOutdatedCount} duration={0.55} intro={false} /> major ·{' '}
            <Counter value={summary.deprecatedCount} duration={0.55} intro={false} /> deprecated
          </p>
        </div>

        <div className="apple-card rounded-[20px] p-6">
          <p className="text-xs font-medium text-[#6E6E73]">License & Scan Speed</p>
          <p className="mt-3 font-display text-4xl font-semibold tracking-[-0.035em] tabular-nums text-[#1D1D1F]">
            <Counter value={summary.licenseRiskCount} duration={0.65} bounce={0.2} motionBlur tabular />{' '}
            <span className="text-lg font-normal text-[#86868B]">flagged</span>
          </p>
          <p className="mt-1.5 text-xs tabular-nums text-[#86868B]">
            <Counter value={snapshot.scanDurationMs} suffix=" ms" duration={0.6} intro={false} /> ·{' '}
            <Counter value={snapshot.cacheHits} duration={0.55} intro={false} /> cached
          </p>
        </div>
      </section>

      <BatchUpgradePlanner
        snapshot={snapshot}
        onApplyAndCompare={onSimulateRescan}
        getAuthHeaders={getAuthHeaders}
      />

      {/* Main Split Bento: Remediation Queue + Severity & Snapshots */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Left 2 cols: Priority Remediation Queue */}
        <section className="apple-card min-w-0 rounded-[20px] p-6 lg:col-span-2">
          <div className="flex flex-col gap-2 border-b border-black/[0.06] pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-[#1D1D1F]">
                Top Priority Remediation Queue
              </h2>
              <p className="mt-0.5 text-xs text-[#6E6E73]">
                Ranked by next-depwatcher risk score combining severity, depth, scope, fixability, and license.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('findings')}
              className="inline-flex w-fit items-center gap-1 text-xs font-medium text-[#0071E3] hover:underline whitespace-nowrap shrink-0"
            >
              All findings <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/[0.05] text-[#86868B]">
                  <th className="py-3 pr-3 font-medium">Package</th>
                  <th className="py-3 pr-3 font-medium">Severity</th>
                  <th className="py-3 pr-3 font-medium">Path</th>
                  <th className="py-3 pr-3 font-medium">Fix</th>
                  <th className="py-3 text-right font-medium">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {topRisks.map((node) => (
                  <tr
                    key={node.id}
                    onClick={() => onSelectNode(node)}
                    className="cursor-pointer transition-colors hover:bg-[#F5F5F7]/80"
                  >
                    <td className="py-3.5 pr-3">
                      <p className="font-mono font-medium text-[#1D1D1F]">
                        {node.name}@{node.version}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#86868B]">
                        {node.direct ? 'Direct' : `Transitive d${node.depth}`} · {node.scope} · {node.license}
                      </p>
                    </td>
                    <td className="py-3.5 pr-3 whitespace-nowrap">
                      <span
                        className="font-semibold"
                        style={{ color: SEVERITY_HEX[node.highestSeverity] }}
                      >
                        {SEVERITY_LABEL[node.highestSeverity]}
                      </span>
                    </td>
                    <td className="py-3.5 pr-3 max-w-[180px] truncate font-mono text-[11px] text-[#6E6E73]">
                      {(node.paths[0] || []).slice(1).join(' → ')}
                    </td>
                    <td className="py-3.5 pr-3 whitespace-nowrap font-mono font-medium text-[#248A3D]">
                      {node.suggestedFixVersion ? `→ ${node.suggestedFixVersion}` : '—'}
                    </td>
                    <td className="py-3.5 text-right whitespace-nowrap font-mono tabular-nums">
                      <span className="font-semibold text-[#1D1D1F]">
                        <Counter value={node.risk.finalScore} duration={0.55} intro={false} />
                      </span>
                      <span className={`ml-2 text-[11px] font-medium ${PRIORITY_TEXT_CLASS[node.risk.priorityTier]}`}>
                        {node.risk.priorityTier}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right col: Severity Breakdown & Saved Projects */}
        <div className="space-y-5">
          <section className="apple-card rounded-[20px] p-6">
            <h2 className="border-b border-black/[0.06] pb-3.5 font-display text-base font-semibold text-[#1D1D1F]">
              Severity Distribution
            </h2>
            <div className="mt-4 space-y-4">
              {(['CRITICAL', 'HIGH', 'MODERATE', 'LOW'] as SeverityLevel[]).map((sev) => {
                const count = summary.bySeverity[sev];
                const pct = Math.round((count / sevTotal) * 100);
                return (
                  <div key={sev}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium" style={{ color: SEVERITY_HEX[sev] }}>
                        {SEVERITY_LABEL[sev]}
                      </span>
                      <span className="font-mono font-medium tabular-nums text-[#1D1D1F]">
                        <Counter value={count} duration={0.6} intro={false} />
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-black/[0.05]">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${count > 0 ? Math.max(6, pct) : 0}%` }}
                        transition={{ duration: 0.55, ease: EASE_APPLE }}
                        className="h-full rounded-full"
                        style={{ backgroundColor: SEVERITY_HEX[sev] }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-5 text-[11px] leading-relaxed text-[#86868B]">
              Severity labels and affected ranges come directly from OSV or npm audit records.{' '}
              <button
                type="button"
                onClick={() => onNavigate('metrics')}
                className="font-medium text-[#0071E3] hover:underline"
              >
                Inspect scoring rules
              </button>
              .
            </p>
          </section>

          <section className="apple-card rounded-[20px] p-6">
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-3.5">
              <h2 className="font-display text-base font-semibold text-[#1D1D1F]">
                Snapshots (<Counter value={allSnapshots.length} duration={0.5} intro={false} />)
              </h2>
              <button
                type="button"
                onClick={onOpenImport}
                className="text-xs font-medium text-[#0071E3] hover:underline"
              >
                Import new
              </button>
            </div>
            <div className="mt-2 divide-y divide-black/[0.05]">
              {allSnapshots.slice(0, 6).map((snap) => {
                const active = snap.id === snapshot.id;
                return (
                  <button
                    key={snap.id}
                    type="button"
                    onClick={() => onSelectSnapshot(snap)}
                    className={`flex w-full items-center justify-between py-3 text-left transition-colors ${
                      active ? 'text-[#0071E3]' : 'text-[#1D1D1F] hover:text-[#0071E3]'
                    }`}
                  >
                    <div className="min-w-0 pr-3">
                      <p className="truncate text-xs font-medium">{snap.label}</p>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#86868B]">
                        {snap.summary.totalDependencies} deps · {snap.summary.totalVulnerabilities}{' '}
                        {snap.summary.totalVulnerabilities === 1 ? 'vuln' : 'vulns'}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#6E6E73] shrink-0">
                      <Counter value={snap.summary.projectRiskScore} duration={0.55} intro={false} />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
