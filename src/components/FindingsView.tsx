import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Search, Download, List, GitFork, ChevronRight, ChevronDown } from 'lucide-react';
import type { DependencyNode, ScanSnapshot, SeverityLevel } from '../shared/types';
import {
  downloadTextFile,
  exportSnapshotCsv,
  PRIORITY_TEXT_CLASS,
  SEVERITY_HEX,
  SEVERITY_LABEL,
} from '../utils/format';
import { Counter } from './Counter';
import { SPRING_SNAPPY } from '../lib/motion';

interface FindingsViewProps {
  snapshot: ScanSnapshot;
  onSelectNode: (node: DependencyNode) => void;
}

type FilterMode = 'ALL' | SeverityLevel | 'OUTDATED' | 'LICENSE' | 'HIDDEN';
type SortField = 'risk' | 'name' | 'depth' | 'severity';

export const FindingsView: React.FC<FindingsViewProps> = ({ snapshot, onSelectNode }) => {
  const [viewMode, setViewMode] = useState<'table' | 'tree'>('table');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('ALL');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'direct' | 'transitive' | 'prod' | 'dev'>('all');
  const [sortBy, setSortBy] = useState<SortField>('risk');
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    snapshot.nodes.filter((n) => n.direct).forEach((n) => initial.add(n.id));
    return initial;
  });

  const nodeMap = useMemo(() => new Map(snapshot.nodes.map((n) => [n.id, n])), [snapshot.nodes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = snapshot.nodes.filter((n) => {
      if (q) {
        const hit =
          n.name.toLowerCase().includes(q) ||
          n.version.toLowerCase().includes(q) ||
          n.license.toLowerCase().includes(q) ||
          n.vulnerabilities.some(
            (v) => v.id.toLowerCase().includes(q) || v.aliases.some((a) => a.toLowerCase().includes(q))
          );
        if (!hit) return false;
      }
      if (scopeFilter === 'direct' && !n.direct) return false;
      if (scopeFilter === 'transitive' && n.direct) return false;
      if (scopeFilter === 'prod' && n.scope !== 'prod') return false;
      if (scopeFilter === 'dev' && n.scope !== 'dev') return false;

      if (filter === 'ALL') return true;
      if (filter === 'HIDDEN') return false;
      if (filter === 'OUTDATED') return n.outdatedKind === 'major' || n.outdatedKind === 'minor' || n.outdatedKind === 'patch' || Boolean(n.deprecated);
      if (filter === 'LICENSE') return n.licenseCategory === 'copyleft' || n.licenseCategory === 'unknown' || n.licenseCategory === 'weak-copyleft';
      return n.highestSeverity === filter;
    });

    const sevRank: Record<SeverityLevel, number> = { CRITICAL: 4, HIGH: 3, MODERATE: 2, LOW: 1, NONE: 0 };
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'depth') return a.depth - b.depth || b.risk.finalScore - a.risk.finalScore;
      if (sortBy === 'severity') return sevRank[b.highestSeverity] - sevRank[a.highestSeverity] || b.risk.finalScore - a.risk.finalScore;
      return b.risk.finalScore - a.risk.finalScore || a.name.localeCompare(b.name);
    });
  }, [snapshot.nodes, search, filter, scopeFilter, sortBy]);

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderTreeNode = (node: DependencyNode, depth: number, visited: Set<string>): React.ReactNode => {
    const isOpen = expanded.has(node.id);
    const children = node.dependencies.map((cid) => nodeMap.get(cid)).filter((c): c is DependencyNode => Boolean(c));
    const canExpand = children.length > 0 && !visited.has(node.id);
    const nextVisited = new Set(visited);
    nextVisited.add(node.id);

    return (
      <div key={`${node.id}-${depth}`}>
        <div
          className="flex items-center justify-between gap-4 border-b border-black/[0.05] py-3 pr-4 transition-colors hover:bg-[#F5F5F7]/70"
          style={{ paddingLeft: `${depth * 24 + 12}px` }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {canExpand ? (
              <button
                type="button"
                onClick={() => toggleExpand(node.id)}
                aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${node.name}`}
                className="rounded-md p-0.5 text-[#6E6E73] hover:bg-black/[0.06] hover:text-[#1D1D1F]"
              >
                {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            ) : (
              <span className="inline-block w-4 shrink-0" />
            )}
            <button
              type="button"
              onClick={() => onSelectNode(node)}
              className="truncate font-mono text-xs font-medium text-[#1D1D1F] hover:text-[#0071E3]"
            >
              {node.name}@{node.version}
            </button>
            <span className="hidden text-[11px] text-[#86868B] sm:inline">
              {node.scope} · {node.license}
            </span>
          </div>
          <div className="flex items-center gap-4 whitespace-nowrap text-xs tabular-nums">
            <span className="font-semibold" style={{ color: SEVERITY_HEX[node.highestSeverity] }}>
              {SEVERITY_LABEL[node.highestSeverity]}
            </span>
            <span className="w-10 text-right font-mono font-medium text-[#1D1D1F]">{node.risk.finalScore}</span>
          </div>
        </div>
        {canExpand && isOpen && (
          <div>{children.map((c) => renderTreeNode(c, depth + 1, nextVisited))}</div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-[1220px] space-y-5 px-4 py-6 sm:space-y-6 sm:px-6 sm:py-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-3xl">
            Dependencies & Findings
          </h1>
          <p className="mt-1.5 text-sm tabular-nums text-[#6E6E73]">
            {filter === 'HIDDEN' ? (
              <>
                Showing <Counter value={snapshot.hiddenDependencies?.length ?? 0} duration={0.5} intro={false} /> hidden dependency signals in {snapshot.projectName}.
              </>
            ) : (
              <>
                Showing <Counter value={filtered.length} duration={0.5} intro={false} /> of{' '}
                <Counter value={snapshot.nodes.length} duration={0.5} intro={false} /> packages in {snapshot.projectName}.
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center rounded-full bg-black/[0.05] p-1">
            {(['table', 'tree'] as const).map((mode) => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="findings-view-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {mode === 'table' ? <List className="h-3.5 w-3.5" /> : <GitFork className="h-3.5 w-3.5" />}
                    {mode === 'table' ? 'Table' : 'Tree'}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `${snapshot.projectName}-widway-report.csv`,
                exportSnapshotCsv(snapshot),
                'text/csv;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-4 py-1.5 text-xs font-medium text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#FBFBFD] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-0.5 overflow-x-auto rounded-full bg-black/[0.05] p-1 lg:flex-wrap lg:overflow-visible">
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'CRITICAL', label: 'Critical' },
              { id: 'HIGH', label: 'High' },
              { id: 'MODERATE', label: 'Moderate' },
              { id: 'LOW', label: 'Low' },
              { id: 'OUTDATED', label: 'Outdated' },
              { id: 'LICENSE', label: 'Licenses' },
              { id: 'HIDDEN', label: `Hidden (${snapshot.hiddenDependencies?.length ?? 0})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`relative rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                filter === f.id
                  ? 'text-[#1D1D1F]'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              {filter === f.id && (
                <motion.span
                  layoutId="findings-filter-pill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                />
              )}
              <span className="relative z-10">{f.label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-auto">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search package, CVE, license…"
              aria-label="Search dependencies"
              className="w-full rounded-full border border-black/[0.1] bg-white py-1.5 pr-3.5 pl-8 text-xs text-[#1D1D1F] placeholder:text-[#86868B] focus:border-[#0071E3] focus:outline-none sm:w-56"
            />
          </div>

          <select
            aria-label="Filter dependency scope"
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as typeof scopeFilter)}
            className="rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
          >
            <option value="all">All scopes</option>
            <option value="direct">Direct only</option>
            <option value="transitive">Transitive only</option>
            <option value="prod">Production</option>
            <option value="dev">Development</option>
          </select>

          <select
            aria-label="Sort dependencies"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortField)}
            className="rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
          >
            <option value="risk">Sort: Risk Score</option>
            <option value="severity">Sort: Severity</option>
            <option value="depth">Sort: Depth</option>
            <option value="name">Sort: Name</option>
          </select>
        </div>
      </div>

      {/* Table or Tree Sheet */}
      {filter === 'HIDDEN' ? (
        <div className="apple-card overflow-hidden rounded-[22px]">
          {!snapshot.hiddenDependencies || snapshot.hiddenDependencies.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-[#86868B]">
              No hidden dependencies, phantom imports, shadowed versions, or lifecycle hooks detected in this snapshot. Sync with <span className="font-mono">@wideway-studio/next-watch</span> to inspect source files and <span className="font-mono">next.config.*</span>.
            </div>
          ) : (
            <div className="divide-y divide-black/[0.05]">
              {snapshot.hiddenDependencies.map((h) => (
                <div key={h.id} className="px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#1D1D1F]">{h.packageName}</span>
                      <span className="text-[#86868B]">· {h.kind.replace('-', ' ')} · {h.detectedIn}</span>
                    </div>
                    <span className="font-semibold" style={{ color: SEVERITY_HEX[h.severity] }}>
                      {SEVERITY_LABEL[h.severity]}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#424245]">{h.summary}</p>
                  <p className="mt-1 text-[11px] text-[#0071E3]">{h.remediation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className="apple-card overflow-x-auto rounded-[20px] px-6 py-2">
          {filtered.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm text-[#6E6E73]">No dependencies match these filters.</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('ALL');
                  setScopeFilter('all');
                }}
                className="mt-3 text-xs font-medium text-[#0071E3] hover:underline"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/[0.06] text-[#86868B]">
                  <th className="py-3.5 pr-4 font-medium">Package</th>
                  <th className="py-3.5 pr-4 font-medium">Version / Latest</th>
                  <th className="py-3.5 pr-4 font-medium">Relation</th>
                  <th className="py-3.5 pr-4 font-medium">Severity</th>
                  <th className="py-3.5 pr-4 font-medium">License</th>
                  <th className="py-3.5 pr-4 font-medium">Fix Target</th>
                  <th className="py-3.5 text-right font-medium">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {filtered.map((n) => (
                  <tr
                    key={n.id}
                    onClick={() => onSelectNode(n)}
                    className="cursor-pointer transition-colors hover:bg-[#F5F5F7]/75"
                  >
                    <td className="py-3.5 pr-4">
                      <p className="font-mono font-medium text-[#1D1D1F]">{n.name}</p>
                      {n.vulnerabilities.length > 0 && (
                        <p className="mt-0.5 font-mono text-[11px] text-[#86868B]">
                          {n.vulnerabilities.map((v) => v.id).slice(0, 2).join(', ')}
                          {n.vulnerabilities.length > 2 ? ` +${n.vulnerabilities.length - 2}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 whitespace-nowrap font-mono tabular-nums text-[#1D1D1F]">
                      {n.version}
                      {n.latestVersion && n.latestVersion !== n.version && (
                        <span className="text-[#86868B]"> / {n.latestVersion}</span>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 whitespace-nowrap text-[#6E6E73]">
                      {n.direct ? 'Direct' : `Transitive (d${n.depth})`} · {n.scope}
                    </td>
                    <td className="py-3.5 pr-4 whitespace-nowrap font-semibold">
                      <span style={{ color: SEVERITY_HEX[n.highestSeverity] }}>
                        {SEVERITY_LABEL[n.highestSeverity]}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 whitespace-nowrap font-mono text-[#6E6E73]">
                      <span className={n.licenseCategory === 'copyleft' ? 'font-medium text-[#9A6700]' : n.licenseCategory === 'unknown' ? 'font-medium text-[#C93400]' : ''}>
                        {n.license}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 whitespace-nowrap font-mono font-medium tabular-nums text-[#248A3D]">
                      {n.suggestedFixVersion ? `${n.suggestedFixVersion} (${n.fixType})` : '—'}
                    </td>
                    <td className="py-3.5 text-right whitespace-nowrap font-mono tabular-nums">
                      <span className="font-semibold text-[#1D1D1F]">
                        <Counter value={n.risk.finalScore} duration={0.5} intro={false} />
                      </span>
                      <span className={`ml-2 text-[11px] font-medium ${PRIORITY_TEXT_CLASS[n.risk.priorityTier]}`}>
                        {n.risk.priorityTier}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="apple-card overflow-hidden rounded-[20px]">
          <div className="border-b border-black/[0.06] bg-[#FBFBFD] px-5 py-3 text-[11px] text-[#6E6E73]">
            Root: <span className="font-mono font-medium text-[#1D1D1F]">{snapshot.projectName}@{snapshot.projectVersion}</span> — expand direct dependencies to trace transitive risk chains.
          </div>
          {snapshot.nodes
            .filter((n) => n.direct)
            .sort((a, b) => b.risk.finalScore - a.risk.finalScore)
            .map((rootChild) => renderTreeNode(rootChild, 0, new Set()))}
        </div>
      )}
    </div>
  );
};
