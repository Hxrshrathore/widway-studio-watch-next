import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  EyeOff,
  GitPullRequest,
  Loader2,
  Scale,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { AIAskResult, DependencyNode, ScanSnapshot } from '../shared/types';
import { SEVERITY_HEX } from '../utils/format';

interface AskWidwayModalProps {
  open: boolean;
  onClose: () => void;
  snapshots: ScanSnapshot[];
  activeSnapshot: ScanSnapshot;
  onSelectNode: (node: DependencyNode, snapshotId: string) => void;
  onNavigateView: (view: 'overview' | 'graph' | 'findings' | 'compare' | 'hub') => void;
}

const STARTER_QUESTIONS = [
  { text: 'Which packages carry the highest risk right now?', Icon: ShieldAlert, color: '#D70015' },
  { text: 'Are there any hidden or phantom dependencies?', Icon: EyeOff, color: '#C93400' },
  { text: 'Which upgrades are safe without breaking changes?', Icon: GitPullRequest, color: '#0071E3' },
  { text: 'Any copyleft or risky licenses across my snapshots?', Icon: Scale, color: '#9A6700' },
];

export const AskWidwayModal: React.FC<AskWidwayModalProps> = ({
  open,
  onClose,
  snapshots,
  activeSnapshot,
  onSelectNode,
  onNavigateView,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AIAskResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const quickMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || q.includes(' ') || q.length < 2) return [];
    return activeSnapshot.nodes
      .filter((n) => n.name.toLowerCase().includes(q) || n.license.toLowerCase().includes(q))
      .sort((a, b) => b.risk.finalScore - a.risk.finalScore)
      .slice(0, 5);
  }, [query, activeSnapshot]);

  const runAsk = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setQuery(trimmed);
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          snapshots: snapshots.slice(0, 5),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Wid-way AI query failed.');
      }
      setResult(data.result as AIAskResult);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Unable to reach Wid-way AI right now.');
    } finally {
      setLoading(false);
    }
  };

  const openMatchedPackage = (snapshotId: string, name: string) => {
    const snap = snapshots.find((s) => s.id === snapshotId) || activeSnapshot;
    const node = snap.nodes.find((n) => n.name === name);
    if (node) {
      onSelectNode(node, snap.id);
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ask Wid-way AI"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/25 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-lenis-prevent
        className="w-full max-w-2xl overflow-hidden rounded-[24px] border border-black/[0.08] bg-white shadow-[0_28px_90px_rgba(0,0,0,0.22)]"
      >
        {/* Spotlight Search / AI Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAsk(query);
          }}
          className="flex items-center gap-3 border-b border-black/[0.06] px-5 py-4"
        >
          <Sparkles className="ai-sparkle-twinkle h-4.5 w-4.5 shrink-0 text-[#0071E3]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Ask AI across ${snapshots.length} scanned ${snapshots.length === 1 ? 'project' : 'projects'} or jump to a package…`}
            className="min-w-0 flex-1 bg-transparent text-[15px] text-[#1D1D1F] placeholder-[#86868B] outline-none"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="ai-btn-pill inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="ai-sparkle-twinkle h-3 w-3" />
            )}
            <span>Ask</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ask Wid-way"
            className="shrink-0 rounded-full p-1 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
          >
            <X className="h-4 w-4" />
          </button>
        </form>

        <div className="max-h-[62vh] overflow-y-auto px-5 py-4">
          {/* Instant local package jump matches */}
          {quickMatches.length > 0 && !result && (
            <div className="mb-4">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.04em] text-[#86868B]">
                Jump to package
              </p>
              <div className="divide-y divide-black/[0.05] overflow-hidden rounded-xl border border-black/[0.06]">
                {quickMatches.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => {
                      onSelectNode(node, activeSnapshot.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-3 bg-[#FBFBFD] px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-[#F0F6FF]"
                  >
                    <div className="flex items-center gap-2.5">
                      <Search className="h-3.5 w-3.5 text-[#86868B]" />
                      <span className="font-mono font-semibold text-[#1D1D1F]">{node.name}</span>
                      <span className="font-mono text-[#86868B]">{node.version}</span>
                    </div>
                    <span
                      className="font-mono text-[11px] font-semibold"
                      style={{ color: SEVERITY_HEX[node.highestSeverity] }}
                    >
                      Risk {node.risk.finalScore}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Starter prompts */}
          {!result && !loading && !error && (
            <div>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.04em] text-[#86868B]">
                Suggested questions
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {STARTER_QUESTIONS.map(({ text, Icon, color }) => (
                  <button
                    key={text}
                    type="button"
                    onClick={() => runAsk(text)}
                    className="flex items-start gap-2.5 rounded-xl border border-black/[0.07] bg-[#FBFBFD] px-3.5 py-3 text-left text-xs font-medium text-[#1D1D1F] transition-colors hover:border-[#0071E3]/40 hover:bg-[#F4F9FF]"
                  >
                    <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color }} />
                    <span>{text}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="flex items-center gap-3 py-8 text-sm text-[#6E6E73]">
              <Loader2 className="h-4 w-4 animate-spin text-[#0071E3]" />
              Checking verified npm & OSV data and composing your answer…
            </div>
          )}

          {/* Error */}
          {error && !loading && (
            <div className="rounded-xl border border-[#D70015]/15 bg-[#FFF5F5] px-4 py-3 text-xs text-[#A30010]">
              {error}
            </div>
          )}

          {/* Grounded AI Result */}
          {result && !loading && (
            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#0071E3]">
                  Wid-way AI · Verified Facts
                </p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-[#1D1D1F]">{result.answer}</p>
              </div>

              {result.highlights.length > 0 && (
                <ul className="space-y-1.5 rounded-2xl bg-[#F5F5F7] p-4 text-xs text-[#1D1D1F]">
                  {result.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0071E3]" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}

              {result.matchedPackages.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.04em] text-[#86868B]">
                    Referenced packages
                  </p>
                  <div className="divide-y divide-black/[0.05] overflow-hidden rounded-xl border border-black/[0.06]">
                    {result.matchedPackages.map((m) => (
                      <button
                        key={`${m.snapshotId}-${m.name}`}
                        type="button"
                        onClick={() => openMatchedPackage(m.snapshotId, m.name)}
                        className="flex w-full items-center justify-between gap-3 bg-white px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-[#F5F9FF]"
                      >
                        <div>
                          <span className="font-mono font-semibold text-[#1D1D1F]">
                            {m.name}@{m.version}
                          </span>
                          <p className="mt-0.5 text-[11px] text-[#6E6E73]">{m.reason}</p>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#86868B]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-3">
                <div className="flex flex-wrap gap-2">
                  {result.followUps.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => runAsk(f)}
                      className="rounded-full border border-black/[0.08] bg-[#FBFBFD] px-3 py-1 text-[11px] font-medium text-[#6E6E73] hover:border-[#0071E3]/40 hover:text-[#1D1D1F]"
                    >
                      {f}
                    </button>
                  ))}
                </div>

                {result.suggestedView && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateView(result.suggestedView!);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] hover:underline"
                  >
                    Open {result.suggestedView}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer hint */}
        <div className="flex items-center justify-between border-t border-black/[0.06] bg-[#FBFBFD] px-5 py-2.5 text-[11px] text-[#86868B]">
          <span>Untrusted package text is fenced before AI analysis</span>
          <span className="font-mono">Esc to close</span>
        </div>
      </div>
    </div>
  );
};
