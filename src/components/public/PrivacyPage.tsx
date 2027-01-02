import React from 'react';
import { Database, EyeOff, Globe, Mic, Trash2 } from 'lucide-react';

export const PrivacyPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-[920px] space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-12">
      <header className="space-y-3 border-b border-black/[0.07] pb-8">
        <div className="flex items-center gap-2 text-xs font-medium text-[#0071E3]">
          <EyeOff className="h-4 w-4" />
          <span>Privacy Policy</span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl">
          Minimal Data. Clear Boundaries.
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[#6E6E73]">
          Effective 2026. next-depwatcher (built by Hxrshrathore) and <span className="font-mono text-[#1D1D1F]">next-depwatcher</span>{' '}
          are designed to inspect dependency metadata without collecting source files, telemetry
          beacons, or unnecessary personal data.
        </p>
      </header>

      <section className="grid gap-5 md:grid-cols-2">
        {[
          {
            Icon: Database,
            color: '#0071E3',
            title: 'Local Workspace Storage',
            desc: 'Preview scans and imported snapshots are stored locally in your browser via localStorage under widway_snapshots_v1. Clearing site data removes them immediately.',
          },
          {
            Icon: Mic,
            color: '#248A3D',
            title: 'Live Voice Dictation',
            desc: 'Ctrl+K voice dictation runs locally inside your browser tab via tinyasr WebAssembly in a Web Worker. Raw audio never leaves your device.',
          },
          {
            Icon: Globe,
            color: '#1D1D1F',
            title: 'External Lookups',
            desc: 'When you scan a project, the server queries public npm registry and OSV advisory endpoints using package names and versions only—never repository source code.',
          },
          {
            Icon: Trash2,
            color: '#C93400',
            title: 'Account & Deletion',
            desc: 'When signed in, connected project records and alert preferences are stored per user ID in NeonDB Postgres (Pro) or Upstash Redis (Free, 3-day TTL) and can be revoked or removed at any time.',
          },
        ].map(({ Icon, color, title, desc }) => (
          <div key={title} className="apple-card rounded-[22px] p-6">
            <Icon className="h-5 w-5" style={{ color }} />
            <h2 className="mt-3 font-display text-lg font-semibold text-[#1D1D1F]">{title}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73]">{desc}</p>
          </div>
        ))}
      </section>

      <section className="apple-card space-y-6 rounded-[22px] p-5 text-sm leading-relaxed text-[#6E6E73] sm:rounded-[24px] sm:p-7">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            1. Information Processed
          </h2>
          <ul className="mt-2.5 list-disc space-y-2 pl-5">
            <li>
              <strong className="font-medium text-[#1D1D1F]">Account identity (optional):</strong>{' '}
              If you sign in with email and password via NextAuth.js (Auth.js v5), next-depwatcher stores
              your user ID, email address, display name, scrypt-hashed password (in NeonDB Postgres),
              and notification preferences.
            </li>
            <li>
              <strong className="font-medium text-[#1D1D1F]">GitHub session (optional):</strong>{' '}
              Connecting GitHub stores an HTTP-only, SameSite=None session cookie solely to read
              dependency manifests you select.
            </li>
            <li>
              <strong className="font-medium text-[#1D1D1F]">CLI credentials:</strong> The{' '}
              <span className="font-mono text-[#1D1D1F]">widway</span> CLI stores your API key in{' '}
              <span className="font-mono text-[#1D1D1F]">~/.widway/config.json</span> (mode{' '}
              <span className="font-mono text-[#1D1D1F]">0600</span>). The server stores only its
              SHA-256 hash.
            </li>
            <li>
              <strong className="font-medium text-[#1D1D1F]">Dependency manifests:</strong> Package
              names, resolved versions, dependency edges, and static hidden-dependency findings
              submitted during scans.
            </li>
          </ul>
        </div>

        <div>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            2. Optional Third-Party Services
          </h2>
          <ul className="mt-2.5 list-disc space-y-2 pl-5">
            <li>
              <strong className="font-medium text-[#1D1D1F]">AI advisory explanations:</strong>{' '}
              Only invoked when you explicitly ask a question or request an explanation and{' '}
              <span className="font-mono text-[#1D1D1F]">GEMINI_API_KEY</span> is configured on the
              server. Untrusted package text is fenced prior to analysis.
            </li>
            <li>
              <strong className="font-medium text-[#1D1D1F]">Email alerts:</strong> Only dispatched
              externally when <span className="font-mono text-[#1D1D1F]">RESEND_API_KEY</span> is
              configured and email alerts are enabled in your Hub settings.
            </li>
            <li>
              <strong className="font-medium text-[#1D1D1F]">Payment processing:</strong> Paid Pro
              subscriptions on <span className="font-mono text-[#1D1D1F]">next-depwatcher.website</span>{' '}
              are processed by Razorpay or Polar. We store only non-sensitive billing status and
              provider subscription identifiers—never raw card, UPI, or bank credentials.
            </li>
          </ul>
        </div>

        <div>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            3. Retention &amp; Control
          </h2>
          <p className="mt-2">
            You may revoke API keys in the Developer Hub, run{' '}
            <span className="font-mono text-[#1D1D1F]">next-depwatcher logout</span> to delete local CLI
            credentials, disconnect GitHub from the Hub, or clear browser storage to remove preview
            snapshots. We do not sell user data or run third-party advertising trackers.
          </p>
        </div>

        <div>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            4. Self-Hosted Deployments
          </h2>
          <p className="mt-2">
            If you self-host this repository or install{' '}
            <span className="font-mono text-[#1D1D1F]">next-depwatcher</span> against
            your own registry server, data stays strictly within the infrastructure and environment
            keys you configure.
          </p>
        </div>
      </section>
    </div>
  );
};
