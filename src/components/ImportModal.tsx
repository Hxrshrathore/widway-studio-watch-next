import React, { useRef, useState } from 'react';
import { Upload, GitBranch, FileJson, X, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { SAMPLE_PACKAGE_JSON, SAMPLE_SNAPSHOTS } from '../shared/demoProjects';
import type { ScanSnapshot } from '../shared/types';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onScanComplete: (snapshot: ScanSnapshot) => void;
}

type ImportTab = 'upload' | 'paste' | 'github' | 'samples';

export const ImportModal: React.FC<ImportModalProps> = ({ open, onClose, onScanComplete }) => {
  const [tab, setTab] = useState<ImportTab>('upload');
  const [pkgText, setPkgText] = useState(SAMPLE_PACKAGE_JSON);
  const [lockText, setLockText] = useState('');
  const [lockName, setLockName] = useState<string | null>(null);
  const [pkgFileName, setPkgFileName] = useState<string | null>(null);
  const [repoUrl, setRepoUrl] = useState('https://github.com/expressjs/express');
  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pkgInputRef = useRef<HTMLInputElement | null>(null);
  const lockInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const readFile = (file: File, onDone: (content: string, name: string) => void) => {
    if (file.size > 6 * 1024 * 1024) {
      setError(`"${file.name}" exceeds the 6 MB upload safety cap.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onDone(String(reader.result || ''), file.name);
    reader.onerror = () => setError(`Failed to read "${file.name}".`);
    reader.readAsText(file);
  };

  const runScan = async (sourceType: 'upload' | 'paste', sourceRef: string) => {
    setError(null);
    if (!pkgText.trim()) {
      setError('Provide a package.json file or paste its JSON contents first.');
      return;
    }
    try {
      JSON.parse(pkgText);
    } catch {
      setError('package.json is not valid JSON. Check brackets and quotes before scanning.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageJsonText: pkgText,
          lockfileText: lockText || null,
          lockfileName: lockName,
          label: label.trim() || undefined,
          sourceType,
          sourceRef,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Scan failed.');
      }
      onScanComplete(data.snapshot as ScanSnapshot);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete dependency scan.');
    } finally {
      setLoading(false);
    }
  };

  const fetchRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!repoUrl.trim()) {
      setError('Enter a public GitHub repository URL.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/repo/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoUrl: repoUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not fetch repository manifests.');
      }
      onScanComplete(data.snapshot as ScanSnapshot);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch repository.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-2.5 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[20px] border border-black/[0.08] bg-white shadow-[0_24px_80px_rgba(0,0,0,0.2)] sm:rounded-[24px]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-5">
          <div>
            <h2 id="import-modal-title" className="font-display text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F]">
              Import Project Manifest
            </h2>
            <p className="mt-0.5 text-xs text-[#6E6E73]">
              Static parsing only — install scripts and package code are never executed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded-full bg-[#F5F5F7] p-2 text-[#6E6E73] transition-colors hover:bg-black/[0.08] hover:text-[#1D1D1F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Segmented Control */}
        <div className="border-b border-black/[0.06] bg-[#FBFBFD] px-4 py-2.5 sm:px-6 sm:py-3">
          <div className="flex w-full items-center gap-0.5 overflow-x-auto rounded-full bg-black/[0.05] p-1 sm:inline-flex sm:w-auto">
            {(
              [
                { id: 'upload', label: 'Upload Files', icon: Upload },
                { id: 'paste', label: 'Paste JSON', icon: FileJson },
                { id: 'github', label: 'GitHub Repo', icon: GitBranch },
                { id: 'samples', label: 'Sample Projects', icon: ShieldCheck },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setError(null);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08),0_1px_1px_rgba(0,0,0,0.04)]'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#D70015]/20 bg-[#FFF2F2] px-3.5 py-2.5 text-xs text-[#B30012]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D70015]" />
              <span>{error}</span>
            </div>
          )}

          {tab === 'upload' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-[18px] border border-dashed border-black/[0.15] bg-[#F5F5F7] p-5">
                  <label className="block text-xs font-semibold text-[#1D1D1F]">
                    package.json (required)
                  </label>
                  <p className="mt-1 text-[11px] text-[#6E6E73]">
                    Defines direct dependencies and scopes.
                  </p>
                  <input
                    ref={pkgInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) readFile(f, (txt, name) => { setPkgText(txt); setPkgFileName(name); });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => pkgInputRef.current?.click()}
                    className="mt-3.5 w-full rounded-full border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-medium text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-[#FBFBFD]"
                  >
                    {pkgFileName ? `Selected: ${pkgFileName}` : 'Choose package.json'}
                  </button>
                </div>

                <div className="rounded-[18px] border border-dashed border-black/[0.15] bg-[#F5F5F7] p-5">
                  <label className="block text-xs font-semibold text-[#1D1D1F]">
                    Lockfile (recommended)
                  </label>
                  <p className="mt-1 text-[11px] text-[#6E6E73]">
                    package-lock.json, yarn.lock, or pnpm-lock.yaml.
                  </p>
                  <input
                    ref={lockInputRef}
                    type="file"
                    accept=".json,.lock,.yaml,.yml"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) readFile(f, (txt, name) => { setLockText(txt); setLockName(name); });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => lockInputRef.current?.click()}
                    className="mt-3.5 w-full rounded-full border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-medium text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-[#FBFBFD]"
                  >
                    {lockName ? `Selected: ${lockName}` : 'Choose lockfile'}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="scan-label" className="block text-xs font-medium text-[#6E6E73]">
                  Snapshot label (optional)
                </label>
                <input
                  id="scan-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. Release candidate 2.5"
                  className="mt-1.5 w-full rounded-xl border border-black/[0.1] bg-[#F5F5F7] px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#86868B] transition-colors focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full px-4 py-2 text-xs font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runScan('upload', pkgFileName || 'package.json')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#0077ED] disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {loading ? 'Scanning Registry & OSV…' : 'Run Live Scan'}
                </button>
              </div>
            </div>
          )}

          {tab === 'paste' && (
            <div className="space-y-4">
              <div>
                <label htmlFor="paste-pkg" className="block text-xs font-medium text-[#6E6E73]">
                  package.json contents
                </label>
                <textarea
                  id="paste-pkg"
                  rows={8}
                  value={pkgText}
                  onChange={(e) => setPkgText(e.target.value)}
                  spellCheck={false}
                  className="mt-1.5 w-full rounded-xl border border-black/[0.1] bg-[#F5F5F7] p-3.5 font-mono text-xs text-[#1D1D1F] transition-colors focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15"
                />
              </div>
              <div>
                <label htmlFor="paste-lock" className="block text-xs font-medium text-[#6E6E73]">
                  Lockfile contents (optional)
                </label>
                <textarea
                  id="paste-lock"
                  rows={4}
                  value={lockText}
                  onChange={(e) => {
                    setLockText(e.target.value);
                    if (!lockName) setLockName('package-lock.json');
                  }}
                  placeholder="Paste package-lock.json, yarn.lock, or pnpm-lock.yaml for transitive dependency paths."
                  spellCheck={false}
                  className="mt-1.5 w-full rounded-xl border border-black/[0.1] bg-[#F5F5F7] p-3.5 font-mono text-xs text-[#1D1D1F] placeholder:text-[#86868B] transition-colors focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15"
                />
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full px-4 py-2 text-xs font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runScan('paste', 'pasted-manifest')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#0077ED] disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {loading ? 'Scanning Registry & OSV…' : 'Scan Pasted Manifest'}
                </button>
              </div>
            </div>
          )}

          {tab === 'github' && (
            <form onSubmit={fetchRepo} className="space-y-4">
              <p className="text-xs leading-relaxed text-[#6E6E73]">
                Fetch <span className="font-mono font-medium text-[#1D1D1F]">package.json</span> and any lockfile directly from a public GitHub repository. Only HTTPS <span className="font-mono font-medium text-[#1D1D1F]">github.com</span> URLs are accepted.
              </p>
              <div>
                <label htmlFor="github-url" className="block text-xs font-medium text-[#6E6E73]">
                  Public repository URL
                </label>
                <input
                  id="github-url"
                  type="url"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo"
                  className="mt-1.5 w-full rounded-xl border border-black/[0.1] bg-[#F5F5F7] px-3.5 py-2.5 font-mono text-xs text-[#1D1D1F] placeholder:text-[#86868B] transition-colors focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15"
                />
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full px-4 py-2 text-xs font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#0077ED] disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {loading ? 'Fetching & Scanning…' : 'Fetch & Scan Repo'}
                </button>
              </div>
            </form>
          )}

          {tab === 'samples' && (
            <div className="space-y-3">
              <p className="mb-3 text-xs text-[#6E6E73]">
                Load a curated fixture project with historical CVEs, transitive chains, outdated packages, and license examples.
              </p>
              {SAMPLE_SNAPSHOTS.filter((s) => s.id !== 'commerce-api-baseline').map((snap) => (
                <div
                  key={snap.id}
                  className="flex flex-col justify-between gap-3 rounded-[18px] border border-black/[0.06] bg-[#F5F5F7] px-4 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-semibold text-[#1D1D1F]">{snap.projectName}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-[#6E6E73]">
                      {snap.lockfileFormat} · {snap.summary.totalDependencies} packages · {snap.summary.totalVulnerabilities} advisories · Risk {snap.summary.projectRiskScore}/100
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onScanComplete(snap);
                      onClose();
                    }}
                    className="shrink-0 whitespace-nowrap rounded-full border border-black/[0.1] bg-white px-4 py-1.5 text-xs font-medium text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-[#0071E3] hover:text-[#0071E3]"
                  >
                    Load Project
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
