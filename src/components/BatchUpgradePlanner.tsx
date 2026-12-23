import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Copy, GitPullRequest, Loader2, ShieldCheck, Sparkles, AlertTriangle } from 'lucide-react';
import { Counter } from './Counter';
import { EASE_APPLE } from '../lib/motion';
import type { AIBatchUpgradePlan, ScanSnapshot } from '../shared/types';
import { SEVERITY_HEX } from '../utils/format';

interface BatchUpgradePlannerProps {
  snapshot: ScanSnapshot;
  onApplyAndCompare: () => void;
  getAuthHeaders?: () => Promise<Record<string, string>>;
}

export const BatchUpgradePlanner: React.FC<BatchUpgradePlannerProps> = ({
  snapshot,
  onApplyAndCompare,
  getAuthHeaders,
}) => {
  const [plan, setPlan] = useState<AIBatchUpgradePlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedOverrides, setCopiedOverrides] = useState(false);

  const planForSnapshot = plan && plan.projectName === snapshot.projectName ? plan : null;

  const generatePlan = async () => {
    setLoading(true);
    setError(null);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch('/api/ai/batch-plan', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ snapshot }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate upgrade plan.');
      }
      setPlan(data.plan as AIBatchUpgradePlan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate AI batch upgrade plan.');
    } finally {
      setLoading(false);
    }
  };

  const copyText = async (text: string, which: 'cmd' | 'overrides') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'cmd') {
        setCopiedCmd(true);
        setTimeout(() => setCopiedCmd(false), 1600);
      } else {
        setCopiedOverrides(true);
        setTimeout(() => setCopiedOverrides(false), 1600);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="apple-card overflow-hidden rounded-[22px] p-4 sm:rounded-[24px] sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#0071E3]">
            <Sparkles className="h-3.5 w-3.5" />
            AI Upgrade Planner
          </p>
          <h2 className="mt-1 font-display text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F]">
            Group safe fixes into one clean pull request
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#6E6E73]">
            Separates non-breaking patch, minor, and override upgrades from risky major bumps using verified npm & OSV versions.
          </p>
        </div>

        <button
          type="button"
          onClick={generatePlan}
          disabled={loading}
          className="ai-btn-pill inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-white sm:w-auto"
        >
          {loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Planning…
            </>
          ) : planForSnapshot ? (
            <>
              <Sparkles className="ai-sparkle-twinkle h-3.5 w-3.5" />
              Refresh AI Plan
            </>
          ) : (
            <>
              <Sparkles className="ai-sparkle-twinkle h-3.5 w-3.5" />
              Plan Safe Upgrades
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-[#D70015]/15 bg-[#FFF5F5] px-4 py-3 text-xs text-[#A30010]">
          {error}
        </div>
      )}

      <AnimatePresence initial={false}>
        {planForSnapshot && (
          <motion.div
            key={planForSnapshot.prTitle}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto', transition: { duration: 0.34, ease: EASE_APPLE } }}
            exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }}
            className="mt-5 space-y-5 overflow-hidden border-t border-black/[0.06] pt-5"
          >
            {/* Risk projection strip + strategy */}
            <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
              <div className="rounded-2xl bg-[#F5F5F7] p-4">
                <p className="text-[11px] font-medium text-[#6E6E73]">Projected Safe-Batch Risk</p>
                <div className="mt-1.5 flex items-baseline gap-2.5 font-mono text-3xl font-semibold tabular-nums">
                  <span className="text-[#1D1D1F]">
                    <Counter value={planForSnapshot.estimatedRiskBefore} duration={0.7} />
                  </span>
                  <span className="text-lg text-[#86868B]">→</span>
                  <span className="text-[#248A3D]">
                    <Counter value={planForSnapshot.estimatedRiskAfterSafe} duration={0.85} />
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-[#6E6E73]">
                  <Counter value={planForSnapshot.safeBatch.length} duration={0.55} /> safe ·{' '}
                  <Counter value={planForSnapshot.majorReview.length} duration={0.55} /> major
                  {planForSnapshot.unpatchedCount > 0 ? (
                    <>
                      {' '}· <Counter value={planForSnapshot.unpatchedCount} duration={0.55} /> unpatched
                    </>
                  ) : null}
                </p>
              </div>

            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#1D1D1F]">
                <GitPullRequest className="h-3.5 w-3.5 text-[#0071E3]" />
                {planForSnapshot.prTitle}
              </p>
              <p className="text-[13px] leading-relaxed text-[#1D1D1F]">{planForSnapshot.strategySummary}</p>
              <p className="text-xs leading-relaxed text-[#6E6E73]">{planForSnapshot.batchRationale}</p>
            </div>
          </div>

          {/* Two columns: Safe Batch vs Major Review */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[#248A3D]/20 bg-[#F4FBF6] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1B6B2E]">
                <ShieldCheck className="h-4 w-4" />
                <span>
                  Safe Batch (<Counter value={planForSnapshot.safeBatch.length} duration={0.55} />)
                </span>
              </div>
              {planForSnapshot.safeBatch.length === 0 ? (
                <p className="mt-2 text-xs text-[#6E6E73]">No non-major upgrades pending.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {planForSnapshot.safeBatch.slice(0, 8).map((item) => (
                    <li
                      key={`${item.name}-${item.toVersion}`}
                      className="flex flex-col items-start gap-1 rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-black/[0.05] sm:flex-row sm:items-center sm:justify-between sm:gap-2"
                    >
                      <span className="max-w-full truncate font-mono font-medium text-[#1D1D1F]">
                        {item.name}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-[#6E6E73]">
                        {item.fromVersion} → <strong className="text-[#248A3D]">{item.toVersion}</strong>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-[#9A6700]/20 bg-[#FFFBF0] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7A5200]">
                <AlertTriangle className="h-4 w-4" />
                <span>
                  Review Separately · Major (<Counter value={planForSnapshot.majorReview.length} duration={0.55} />)
                </span>
              </div>
              {planForSnapshot.majorReview.length === 0 ? (
                <p className="mt-2 text-xs text-[#6E6E73]">No breaking major bumps queued.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {planForSnapshot.majorReview.slice(0, 8).map((item) => (
                    <li
                      key={`${item.name}-${item.toVersion}`}
                      className="flex flex-col items-start gap-1 rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-black/[0.05] sm:flex-row sm:items-center sm:justify-between sm:gap-2"
                    >
                      <span className="max-w-full truncate font-mono font-medium text-[#1D1D1F]">
                        {item.name}
                      </span>
                      <span
                        className="shrink-0 font-mono text-[11px] font-medium"
                        style={{ color: SEVERITY_HEX[item.highestSeverity] }}
                      >
                        {item.fromVersion} → {item.toVersion}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Commands & verification */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-[#6E6E73]">
                  <span>Safe install command</span>
                  <button
                    type="button"
                    onClick={() => copyText(planForSnapshot.safeInstallCommand, 'cmd')}
                    className="inline-flex items-center gap-1 text-[#0071E3] hover:underline"
                  >
                    {copiedCmd ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedCmd ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl bg-[#1D1D1F] px-3.5 py-2.5 font-mono text-[11px] text-[#F5F5F7]">
                  {planForSnapshot.safeInstallCommand}
                </pre>
              </div>

              {planForSnapshot.overridesSnippet && (
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-[#6E6E73]">
                    <span>Transitive package.json overrides</span>
                    <button
                      type="button"
                      onClick={() => copyText(planForSnapshot.overridesSnippet, 'overrides')}
                      className="inline-flex items-center gap-1 text-[#0071E3] hover:underline"
                    >
                      {copiedOverrides ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedOverrides ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="overflow-x-auto rounded-xl bg-[#F5F5F7] px-3.5 py-2.5 font-mono text-[11px] text-[#1D1D1F]">
                    {planForSnapshot.overridesSnippet}
                  </pre>
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-2xl bg-[#F5F5F7] p-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
                  Before merging
                </p>
                <ol className="mt-2 space-y-1.5 text-xs text-[#1D1D1F]">
                  {planForSnapshot.verificationSteps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#0071E3]">{i + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <button
                type="button"
                onClick={onApplyAndCompare}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#333336]"
              >
                Apply Safe Batch & Compare Diff
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
