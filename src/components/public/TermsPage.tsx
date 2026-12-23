import React from 'react';
import { FileText } from 'lucide-react';
import { getPublicRouteUrl, type PublicRoute } from '../../shared/publicPages';

interface TermsPageProps {
  onNavigate?: (route: PublicRoute) => void;
}

export const TermsPage: React.FC<TermsPageProps> = ({ onNavigate }) => {
  const go = (e: React.MouseEvent, route: PublicRoute) => {
    if (!onNavigate) return;
    e.preventDefault();
    onNavigate(route);
  };

  return (
    <div className="mx-auto max-w-[920px] space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-12">
      <header className="space-y-3 border-b border-black/[0.07] pb-8">
        <div className="flex items-center gap-2 text-xs font-medium text-[#0071E3]">
          <FileText className="h-4 w-4" />
          <span>Terms of Service</span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl">
          Terms of Use
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[#6E6E73]">
          Effective 2026. These terms govern use of next-watch (built by Wideway Studio, Ranchi, Jharkhand), its self-hosted
          package registry endpoint, and <span className="font-mono text-[#1D1D1F]">@wideway-studio/next-watch</span>{' '}
          CLI distribution.
        </p>
      </header>

      <article className="apple-card space-y-7 rounded-[22px] p-5 text-sm leading-relaxed text-[#6E6E73] sm:rounded-[24px] sm:p-7">
        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            1. Open-Source Package License
          </h2>
          <p className="mt-2">
            The <span className="font-mono text-[#1D1D1F]">@wideway-studio/next-watch</span> npm
            package and CLI are distributed under the MIT License. You may use, copy, modify, and
            redistribute the package in commercial and private projects subject to preserving the
            copyright and permission notice. View the full text on the{' '}
            <a
              href={getPublicRouteUrl('license')}
              onClick={(e) => go(e, 'license')}
              className="font-medium text-[#0071E3] hover:underline"
            >
              MIT License
            </a>{' '}
            page.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            2. Registry &amp; API Key Usage
          </h2>
          <p className="mt-2">
            You are responsible for protecting API keys issued through the Developer Hub or CLI
            device login. Do not commit raw <span className="font-mono text-[#1D1D1F]">wdw_live_…</span>{' '}
            keys to source control or share them across untrusted environments. Revoke any key
            immediately if exposure is suspected.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            3. Advisory &amp; Vulnerability Data Accuracy
          </h2>
          <p className="mt-2">
            next-watch surfaces dependency metadata and vulnerability advisories retrieved from public
            upstream sources (including the npm registry and OSV) alongside static heuristics and
            optional AI-generated explanations. Advisory results are provided for informational
            engineering review only and do not guarantee that a dependency tree is free of
            undisclosed vulnerabilities, supply-chain attacks, or breaking changes. Always validate
            upgrades in staging and CI before deploying.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            4. Acceptable Use
          </h2>
          <p className="mt-2">
            You agree not to abuse the hosted registry, scan repositories without authorization,
            attempt to bypass authentication or tenant isolation boundaries, or automate excessive
            traffic that degrades availability for other users.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            5. Disclaimer &amp; Limitation of Liability
          </h2>
          <p className="mt-2">
            The software and service are provided &ldquo;as is&rdquo;, without warranty of any kind,
            express or implied, including warranties of merchantability, fitness for a particular
            purpose, and non-infringement. To the maximum extent permitted by law, Wideway Studio and its
            contributors shall not be liable for any indirect, incidental, special, or consequential
            damages arising from use of the package, registry, or dashboard.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            6. Related Policies
          </h2>
          <p className="mt-2">
            Review our{' '}
            <a
              href={getPublicRouteUrl('security')}
              onClick={(e) => go(e, 'security')}
              className="font-medium text-[#0071E3] hover:underline"
            >
              Security Policy
            </a>{' '}
            and{' '}
            <a
              href={getPublicRouteUrl('privacy')}
              onClick={(e) => go(e, 'privacy')}
              className="font-medium text-[#0071E3] hover:underline"
            >
              Privacy Policy
            </a>{' '}
            for details on vulnerability handling and data storage.
          </p>
        </section>
      </article>
    </div>
  );
};
