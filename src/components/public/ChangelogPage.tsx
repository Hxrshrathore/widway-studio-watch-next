import React from 'react';
import { ArrowRight, CheckCircle2, Sparkles, Tag } from 'lucide-react';
import type { PublicRoute } from '../../shared/publicPages';

interface ChangelogPageProps {
  onNavigate: (route: PublicRoute) => void;
}

const RELEASES = [
  {
    version: '2.0.0',
    tag: 'Latest · Rebrand to unscoped next-depwatcher',
    date: 'January 2027',
    summary:
      'Major breaking rename from scoped @wideway-studio/next-watch (v1.x) to unscoped next-depwatcher (v2.0.0) maintained by Hxrshrathore. The old scoped package is formally deprecated.',
    sections: [
      {
        title: 'Migration & Deprecation',
        items: [
          'Renamed npm package to unscoped next-depwatcher (v2.0.0) and added repository/bugs metadata for npmjs provenance.',
          'Deprecated @wideway-studio/next-watch (last release 1.1.0) inside the built-in /registry/ packument, tarball headers, and Registry UI.',
          'Added migration guides to the homepage banner, /docs#migration, /faq, /registry, and GitHub README/PUBLISH docs.',
        ],
      },
      {
        title: 'API & CLI Exports',
        items: [
          'Exported withNextDepWatcher() and NextDepWatcherOptions as the primary API (keeping withWidway / WidwayWatchOptions as deprecated aliases).',
          'Added the next-depwatcher CLI binary and NEXT_DEPWATCHER_DISABLE env var while preserving legacy next-watch/widway aliases and WIDWAY_* env vars.',
          'Updated all AI system prompts, mascot pitches, and docs to represent solely next-depwatcher and Hxrshrathore.',
        ],
      },
      {
        title: 'Upgrade Command',
        items: [
          'Remove any @wideway-studio:registry=... line from .npmrc.',
          'Run: npm uninstall @wideway-studio/next-watch && npm install --save-dev next-depwatcher.',
          'Update next.config.* imports from @wideway-studio/next-watch to next-depwatcher.',
        ],
      },
    ],
  },
  {
    version: '1.2.1',
    tag: 'Reliability, Privacy & Local Voice',
    date: 'January 2027',
    summary:
      'Durable NeonDB-backed npm registry, on-device tinyasr WASM speech-to-text, privacy-first local import scanning, CVSS v3.1 vector scoring, and SSR public routes.',
    sections: [
      {
        title: 'Voice & Studio',
        items: [
          'Replaced browser cloud speech recognition with local on-device tinyasr WebAssembly inside a Web Worker (audio never leaves your browser tab).',
          'Added Cache API persistence, lazy model loading on click, audio/video file transcription, and npm run tinyasr:download helper script.',
          'Added SSR App Router pages (/pricing, /docs, /changelog, /security, /privacy, /terms, /license, /faq) and cross-instance Hub refresh fallback.',
        ],
      },
      {
        title: 'Scanner Accuracy & CLI',
        items: [
          'CLI extracts bare import specifiers locally instead of uploading raw source code, plus --fail-on <SEVERITY> and --json CI gating flags.',
          'Comment-stripping JS/TS import scan prevents false-positive phantom dependency findings.',
          'Real FIRST CVSS v3.0/v3.1 base score calculation, parallel deduplicated OSV hydration, and full dependency graph edges for pnpm-lock.yaml and yarn.lock.',
        ],
      },
      {
        title: 'Security & Serverless Durability',
        items: [
          'Deterministic tarball headers (fixed mtime & sorted entries) prevent EINTEGRITY mismatches across restarts.',
          'Durable NeonDB Postgres persistence for published /registry/ packages and tarballs (registry_packages + registry_tarballs).',
          'Fail-closed billing webhooks with rollback, atomic reserve/refund AI quota checks, SameSite=Lax cookies, and verified-email accuracy.',
        ],
      },
    ],
  },
  {
    version: '1.0.0',
    tag: 'Initial Public Release',
    date: 'December 2026',
    summary:
      'First production-ready release of next-depwatcher by Hxrshrathore.',
    sections: [
      {
        title: 'Package & CLI',
        items: [
          'Zero-script npm package bundled with ESM exports (index.mjs), TypeScript types (index.d.ts), and bin/widway.mjs.',
          'CLI commands: next-depwatcher login, next-depwatcher init, next-depwatcher scan, next-depwatcher watch, next-depwatcher whoami, and next-depwatcher logout.',
          'Device-code authorization saving scoped credentials to ~/.widway/config.json with 0600 permissions.',
          'withNextDepWatcher() Next.js plugin helper supporting next.config.mjs and CI environment overrides.',
        ],
      },
      {
        title: 'Hidden Dependency Radar',
        items: [
          'Static detection for phantom imports missing from package.json.',
          'Detection for Next.js build-time plugins imported inside next.config.*.',
          'Duplicate / shadowed lockfile version detection across npm, pnpm, and yarn lockfiles.',
          'Static flagging of preinstall, install, postinstall, and prepare lifecycle hooks without executing them.',
          'Visibility into overrides and resolutions pinning transitive dependency ranges.',
        ],
      },
      {
        title: 'Studio & Developer Hub',
        items: [
          'Interactive 3D dependency graph, risk scoring, rescan comparison diffs, and benchmark metrics.',
          'Built-in self-hosted npm registry serving packument JSON and gzipped .tgz tarball downloads.',
          'Real-time SSE pop-up alerts and optional Resend email delivery when thresholds are crossed.',
          'Zero-AI live browser speech-to-text dictation (Wispr Flow style) inside the Ctrl+K Ask next-depwatcher modal.',
        ],
      },
    ],
  },
];

export const ChangelogPage: React.FC<ChangelogPageProps> = ({ onNavigate }) => {
  return (
    <div className="mx-auto max-w-[920px] space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-12">
      <header className="space-y-3 border-b border-black/[0.07] pb-8">
        <div className="flex items-center gap-2 text-xs font-medium text-[#0071E3]">
          <Tag className="h-4 w-4" />
          <span>Release History</span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl">
          Changelog
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[#6E6E73]">
          Every version shipped for <span className="font-mono text-[#1D1D1F]">next-depwatcher</span>{' '}
          and the next-depwatcher observatory follows Semantic Versioning.
        </p>
      </header>

      <div className="space-y-8">
        {RELEASES.map((rel) => (
          <article key={rel.version} className="apple-card rounded-[22px] p-5 sm:rounded-[28px] sm:p-9">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] pb-5">
              <div className="flex items-center gap-3">
                <span className="font-mono text-2xl font-semibold text-[#1D1D1F]">
                  v{rel.version}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0071E3]/10 px-3 py-1 text-[11px] font-semibold text-[#0071E3]">
                  <Sparkles className="h-3 w-3" />
                  {rel.tag}
                </span>
              </div>
              <span className="text-xs font-medium text-[#86868B]">{rel.date}</span>
            </div>

            <p className="mt-5 text-sm leading-relaxed text-[#6E6E73]">{rel.summary}</p>

            <div className="mt-6 grid gap-5 md:grid-cols-3">
              {rel.sections.map((group) => (
                <div
                  key={group.title}
                  className="rounded-2xl border border-black/[0.05] bg-[#FBFBFD] p-5"
                >
                  <h2 className="text-xs font-semibold uppercase tracking-[0.04em] text-[#1D1D1F]">
                    {group.title}
                  </h2>
                  <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#6E6E73]">
                    {group.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#248A3D]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-4 border-t border-black/[0.06] pt-5 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('registry')}
                className="inline-flex items-center gap-1.5 font-medium text-[#0071E3] hover:underline"
              >
                Inspect package integrity &amp; files
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <a
                href="/registry/next-depwatcher/-/latest.tgz"
                className="font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                Download v{rel.version} tarball
              </a>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
