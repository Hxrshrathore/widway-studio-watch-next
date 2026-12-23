import React from 'react';
import { KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';

export const SecurityPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-[920px] space-y-10 px-6 py-12">
      <header className="space-y-3 border-b border-black/[0.07] pb-8">
        <div className="flex items-center gap-2 text-xs font-medium text-[#248A3D]">
          <ShieldCheck className="h-4 w-4" />
          <span>Security Policy</span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl">
          Zero-Trust &amp; Zero-Script Security
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[#6E6E73]">
          next-watch (by Wideway Studio, Ranchi) inspects untrusted dependency trees without executing install scripts, storing
          plaintext API secrets, or mixing user data across accounts.
        </p>
      </header>

      <section className="grid gap-5 md:grid-cols-3">
        {[
          {
            Icon: ShieldCheck,
            color: '#248A3D',
            title: 'No Script Execution',
            desc: 'Neither the CLI watcher nor server scanner runs preinstall, install, postinstall, or build scripts from scanned repositories.',
          },
          {
            Icon: KeyRound,
            color: '#0071E3',
            title: 'Hashed API Keys',
            desc: 'Issued keys (wdw_live_…) use cryptographic randomness, are stored solely as SHA-256 hashes, and are compared with timing-safe equality.',
          },
          {
            Icon: Lock,
            color: '#1D1D1F',
            title: 'Isolated User Records',
            desc: 'Firestore records live under /users/{userId}/… with verified-email checks, immutable ownerId, and strict field allowlists.',
          },
        ].map(({ Icon, color, title, desc }) => (
          <div key={title} className="apple-card rounded-[22px] p-6">
            <Icon className="h-5 w-5" style={{ color }} />
            <h2 className="mt-3 font-display text-lg font-semibold text-[#1D1D1F]">{title}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73]">{desc}</p>
          </div>
        ))}
      </section>

      <section className="apple-card overflow-hidden rounded-[22px]">
        <div className="border-b border-black/[0.06] bg-[#FBFBFD] px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-[#1D1D1F]">Supported Versions</h2>
        </div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-black/[0.06] text-[#6E6E73]">
              <th className="py-3 pl-6 pr-4 font-medium">Version</th>
              <th className="py-3 pr-4 font-medium">Status</th>
              <th className="py-3 pr-6 font-medium">Security Fixes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[0.05]">
            <tr>
              <td className="py-3.5 pl-6 pr-4 font-mono font-semibold text-[#1D1D1F]">1.0.x</td>
              <td className="py-3.5 pr-4 font-medium text-[#248A3D]">Supported</td>
              <td className="py-3.5 pr-6 text-[#6E6E73]">Receives active patches and advisory updates</td>
            </tr>
            <tr>
              <td className="py-3.5 pl-6 pr-4 font-mono text-[#86868B]">&lt; 1.0.0</td>
              <td className="py-3.5 pr-4 text-[#86868B]">Unsupported</td>
              <td className="py-3.5 pr-6 text-[#86868B]">Upgrade to 1.0.x</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="apple-card space-y-4 rounded-[24px] p-7">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-[#C93400]" />
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            Architecture Safeguards
          </h2>
        </div>
        <ul className="space-y-2.5 text-sm leading-relaxed text-[#6E6E73]">
          <li>
            CLI device login codes expire automatically after 10 minutes and return API keys once
            during polling.
          </li>
          <li>
            GitHub OAuth uses single-use CSRF state validation, HTTP-only SameSite=None cookies, and
            strict origin checks on mutating endpoints.
          </li>
          <li>
            AI advisory routes fence all external npm descriptions and vulnerability text as passive
            untrusted data inside delimited tags before prompt analysis.
          </li>
          <li>
            Revoking an API key immediately marks it revoked; revoked keys cannot be re-enabled in
            Firestore rules or server verification.
          </li>
        </ul>
      </section>

      <section className="rounded-[24px] border border-black/[0.08] bg-white p-7">
        <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
          Reporting a Vulnerability
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
          Please do not file public issues for security vulnerabilities. Send a minimal reproduction
          and impact summary via a private security advisory in your repository host or email the
          maintainer directly. We aim to acknowledge reports within 48 hours.
        </p>
      </section>
    </div>
  );
};
