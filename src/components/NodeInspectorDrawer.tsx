import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  AlertCircle,
  Loader2,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { Counter } from './Counter';
import { EASE_APPLE } from '../lib/motion';
import type { AIExplanationResult, DependencyNode } from '../shared/types';
import { PRIORITY_TEXT_CLASS, SEVERITY_HEX, SEVERITY_LABEL } from '../utils/format';

interface NodeInspectorDrawerProps {
  node: DependencyNode | null;
  onClose: () => void;
  getAuthHeaders?: () => Promise<Record<string, string>>;
}

export const NodeInspectorDrawer: React.FC<NodeInspectorDrawerProps> = ({
  node,
  onClose,
  getAuthHeaders,
}) => {
  const [advice, setAdvice] = useState<AIExplanationResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setAdvice(null);
    setAiError(null);
    setAiLoading(false);
    setCopied(false);
  }, [node?.id]);

  const requestAdvice = async () => {
    if (!node) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch('/api/ai/explain', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ node }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate AI fix advice.');
      }
      setAdvice(data.advice as AIExplanationResult);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI advisor.');
    } finally {
      setAiLoading(false);
    }
  };

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const quickCli = node?.suggestedFixVersion
    ? node.direct
      ? `npm install${node.scope === 'dev' ? ' -D' : ''} ${node.name}@${node.suggestedFixVersion}`
      : `"overrides": { "${node.name}": "${node.suggestedFixVersion}" }`
    : null;

  return (
    <AnimatePresence>
      {node && (
        <React.Fragment key="node-inspector-root">
          <motion.div
            key="node-inspector-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 z-30 bg-black/15 backdrop-blur-[2px]"
          />
          <motion.aside
            key={node.id}
            aria-label={`Inspector for ${node.name}`}
            initial={{ x: '100%' }}
            animate={{ x: 0, transition: { duration: 0.34, ease: EASE_APPLE } }}
            exit={{ x: '100%', transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
            className="fixed inset-y-0 right-0 z-40 flex w-full max-w-lg flex-col border-l border-black/[0.08] bg-[#FBFBFD] shadow-[0_20px_60px_rgba(0,0,0,0.16)]"
          >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-black/[0.07] bg-white px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73]">
            <span>{node.direct ? 'Direct dependency' : `Transitive · depth ${node.depth}`}</span>
            <span aria-hidden="true">·</span>
            <span>{node.scope}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${PRIORITY_TEXT_CLASS[node.risk.priorityTier]}`}>
              {node.risk.priorityTier}
            </span>
          </div>
          <h2 className="mt-1.5 truncate font-mono text-lg font-semibold tracking-tight text-[#1D1D1F]">
            {node.name}@{node.version}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">{node.description}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close package inspector"
          className="rounded-full bg-[#F5F5F7] p-2 text-[#6E6E73] transition-colors hover:bg-black/[0.08] hover:text-[#1D1D1F]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
        {/* Verified Source Facts Grid */}
        <section className="apple-card rounded-[18px] p-5">
          <h3 className="text-xs font-semibold text-[#1D1D1F]">Verified Registry Facts</h3>
          <dl className="mt-3.5 grid grid-cols-2 gap-x-6 gap-y-3.5 border-t border-black/[0.06] pt-3.5 text-xs">
            <div>
              <dt className="text-[#86868B]">Installed / Latest</dt>
              <dd className="mt-0.5 font-mono font-medium tabular-nums text-[#1D1D1F]">
                {node.version}
                {node.latestVersion && node.latestVersion !== node.version && (
                  <span className="font-normal text-[#6E6E73]"> → {node.latestVersion}</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[#86868B]">Risk Score</dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-[#1D1D1F]">
                <Counter value={node.risk.finalScore} duration={0.65} /> / 100
              </dd>
            </div>
            <div>
              <dt className="text-[#86868B]">Highest Severity</dt>
              <dd className="mt-0.5 font-semibold" style={{ color: SEVERITY_HEX[node.highestSeverity] }}>
                {SEVERITY_LABEL[node.highestSeverity]}
              </dd>
            </div>
            <div>
              <dt className="text-[#86868B]">License</dt>
              <dd className="mt-0.5 font-mono text-[#1D1D1F]">
                {node.license} <span className="text-[#86868B]">({node.licenseCategory})</span>
              </dd>
            </div>
            <div>
              <dt className="text-[#86868B]">Suggested Fix</dt>
              <dd className="mt-0.5 font-mono font-medium tabular-nums text-[#248A3D]">
                {node.suggestedFixVersion ? `${node.suggestedFixVersion} (${node.fixType})` : 'None listed'}
              </dd>
            </div>
            <div>
              <dt className="text-[#86868B]">Registry Link</dt>
              <dd className="mt-0.5">
                {node.homepage && (
                  <a
                    href={node.homepage}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#0071E3] transition-colors hover:text-[#0077ED]"
                  >
                    Open <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </dd>
            </div>
          </dl>
          {node.deprecated && (
            <div className="mt-4 rounded-xl border border-[#9A6700]/20 bg-[#FFF8E6] px-3.5 py-2.5 text-xs text-[#7D5200]">
              Deprecated: {node.deprecated}
            </div>
          )}
        </section>

        {/* Risk Scoring Breakdown */}
        <section className="apple-card rounded-[18px] p-5">
          <h3 className="text-xs font-semibold text-[#1D1D1F]">Risk Score Breakdown</h3>
          <ul className="mt-3 space-y-1.5 border-t border-black/[0.06] pt-3 text-xs text-[#6E6E73]">
            {node.risk.reasons.map((r, i) => (
              <li key={i} className="tabular-nums">
                {r}
              </li>
            ))}
          </ul>
        </section>

        {/* Shortest Dependency Paths */}
        <section className="apple-card rounded-[18px] p-5">
          <h3 className="text-xs font-semibold text-[#1D1D1F]">Dependency Paths</h3>
          <div className="mt-3 space-y-2 border-t border-black/[0.06] pt-3">
            {node.paths.map((p, idx) => (
              <p key={idx} className="flex flex-wrap items-center gap-1 font-mono text-[11px] text-[#6E6E73]">
                {p.map((segment, sIdx) => (
                  <React.Fragment key={`${idx}-${sIdx}`}>
                    <span className={sIdx === p.length - 1 ? 'font-semibold text-[#0071E3]' : 'text-[#6E6E73]'}>
                      {segment}
                    </span>
                    {sIdx < p.length - 1 && <ArrowRight className="h-3 w-3 text-[#AEAEB2]" />}
                  </React.Fragment>
                ))}
              </p>
            ))}
          </div>
        </section>

        {/* Known Vulnerabilities from OSV / npm */}
        <section className="space-y-3">
          <h3 className="px-1 text-xs font-semibold text-[#1D1D1F]">
            Advisories (<Counter value={node.vulnerabilities.length} duration={0.55} />)
          </h3>
          {node.vulnerabilities.length === 0 ? (
            <div className="apple-card rounded-[18px] p-4 text-xs text-[#86868B]">
              No known advisories matched this version.
            </div>
          ) : (
            <div className="space-y-3">
              {node.vulnerabilities.map((v) => (
                <div key={v.id} className="apple-card rounded-[18px] p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#1D1D1F]">{v.id}</span>
                    <span className="font-semibold tabular-nums" style={{ color: SEVERITY_HEX[v.severity] }}>
                      {SEVERITY_LABEL[v.severity]}
                      {v.cvssScore !== null ? (
                        <>
                          {' '}· CVSS <Counter value={v.cvssScore} decimals={1} duration={0.6} />
                        </>
                      ) : null}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#424245]">{v.summary}</p>
                  <p className="mt-2.5 font-mono text-[11px] text-[#86868B]">
                    Affected: {v.affectedRange}
                    {' · '}
                    Fixed: {v.fixedVersion || 'unpatched'}
                    {' · '}
                    Source: {v.source}
                  </p>
                  {v.referenceUrl && (
                    <a
                      href={v.referenceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#0071E3] hover:text-[#0077ED]"
                    >
                      View advisory record <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quick Fix Command */}
        {quickCli && (
          <section className="apple-card rounded-[18px] p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#1D1D1F]">Suggested Fix Command</h3>
              <button
                type="button"
                onClick={() => copyCommand(quickCli)}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[#0071E3] transition-colors hover:bg-[#0071E3]/[0.08]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="mt-2.5 overflow-x-auto rounded-xl border border-black/[0.06] bg-[#F5F5F7] p-3.5 font-mono text-xs text-[#1D1D1F]">
              {quickCli}
            </pre>
          </section>
        )}

        {/* AI Explanation & Upgrade Path */}
        <section className="apple-card rounded-[18px] p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-semibold text-[#1D1D1F]">AI Fix Advice</h3>
              <p className="mt-0.5 text-[11px] text-[#86868B]">
                Explains impact & upgrade path using only verified version facts above.
              </p>
            </div>
            <button
              type="button"
              disabled={aiLoading}
              onClick={requestAdvice}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0071E3] px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#0077ED] disabled:opacity-60"
            >
              {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {advice ? 'Refresh Advice' : 'Explain Finding'}
            </button>
          </div>

          {aiError && (
            <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-[#D70015]/20 bg-[#FFF2F2] p-3 text-xs text-[#B30012]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D70015]" />
              <span>{aiError}</span>
            </div>
          )}

          {advice && (
            <div className="mt-4 space-y-4 border-t border-black/[0.06] pt-4 text-xs">
              <div>
                <p className="font-semibold text-[#1D1D1F]">Why this matters</p>
                <p className="mt-1 leading-relaxed text-[#424245]">{advice.explanation}</p>
              </div>
              <div>
                <p className="font-semibold text-[#1D1D1F]">Likely impact</p>
                <p className="mt-1 leading-relaxed text-[#424245]">{advice.impactSummary}</p>
              </div>
              <div>
                <p className="font-semibold text-[#1D1D1F]">Recommended upgrade path</p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[#424245]">
                  {advice.upgradePath.map((step, i) => (
                    <li key={i} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <p className="font-semibold text-[#1D1D1F]">Compatibility & semver notes</p>
                <p className="mt-1 leading-relaxed text-[#6E6E73]">{advice.breakingChangeNotes}</p>
              </div>
              {advice.mitigationIfUnpatched && (
                <div className="flex items-start gap-2 rounded-xl border border-[#9A6700]/20 bg-[#FFF8E6] p-3 text-[#7D5200]">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A6700]" />
                  <span>{advice.mitigationIfUnpatched}</span>
                </div>
              )}
              <p className="border-t border-black/[0.06] pt-2.5 font-mono text-[11px] text-[#86868B]">
                Grounded on {advice.packageName}@{advice.installedVersion} · Severity {advice.highestSeverity} · Fixed {advice.fixedVersion || 'none'}
              </p>
            </div>
          )}
        </section>
      </div>
          </motion.aside>
        </React.Fragment>
      )}
    </AnimatePresence>
  );
};
