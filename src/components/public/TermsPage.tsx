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
          Effective 2026. These terms govern use of next-depwatcher (built by Hxrshrathore), its self-hosted
          package registry endpoint, and <span className="font-mono text-[#1D1D1F]">next-depwatcher</span>{' '}
          CLI distribution.
        </p>
      </header>

      <article className="apple-card space-y-7 rounded-[22px] p-5 text-sm leading-relaxed text-[#6E6E73] sm:rounded-[24px] sm:p-7">
        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            1. Open-Source Package License
          </h2>
          <p className="mt-2">
            The <span className="font-mono text-[#1D1D1F]">next-depwatcher</span> npm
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
            next-depwatcher surfaces dependency metadata and vulnerability advisories retrieved from public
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
            purpose, and non-infringement. To the maximum extent permitted by law, Hxrshrathore and its
            contributors shall not be liable for any indirect, incidental, special, or consequential
            damages arising from use of the package, registry, or dashboard.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            6. Subscriptions, Payments &amp; Billing
          </h2>
          <p className="mt-2">
            Paid Pro subscriptions on{' '}
            <a
              href="https://next-depwatcher.website/"
              className="font-medium text-[#0071E3] hover:underline"
            >
              next-depwatcher.website
            </a>{' '}
            are processed securely by Razorpay (INR/UPI/cards) or Polar (USD). We do not store raw
            card, UPI, or bank account credentials on our servers. Pricing is displayed transparently
            on our{' '}
            <a
              href={getPublicRouteUrl('pricing')}
              onClick={(e) => go(e, 'pricing')}
              className="font-medium text-[#0071E3] hover:underline"
            >
              Pricing
            </a>{' '}
            page. See our{' '}
            <a
              href={getPublicRouteUrl('refund')}
              onClick={(e) => go(e, 'refund')}
              className="font-medium text-[#0071E3] hover:underline"
            >
              Cancellation &amp; Refund Policy
            </a>{' '}
            and{' '}
            <a
              href={getPublicRouteUrl('shipping')}
              onClick={(e) => go(e, 'shipping')}
              className="font-medium text-[#0071E3] hover:underline"
            >
              Shipping &amp; Delivery Policy
            </a>{' '}
            for subscription terms and digital provisioning timelines.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F]">
            7. Related Policies &amp; Contact
          </h2>
          <p className="mt-2">
            Review our{' '}
            <a
              href={getPublicRouteUrl('security')}
              onClick={(e) => go(e, 'security')}
              className="font-medium text-[#0071E3] hover:underline"
            >
              Security Policy
            </a>
            ,{' '}
            <a
              href={getPublicRouteUrl('privacy')}
              onClick={(e) => go(e, 'privacy')}
              className="font-medium text-[#0071E3] hover:underline"
            >
              Privacy Policy
            </a>
            , or reach us on our{' '}
            <a
              href={getPublicRouteUrl('contact')}
              onClick={(e) => go(e, 'contact')}
              className="font-medium text-[#0071E3] hover:underline"
            >
              Contact Us
            </a>{' '}
            page (
            <a
              href="mailto:rathore_harsh@outlook.in"
              className="font-medium text-[#0071E3] hover:underline"
            >
              rathore_harsh@outlook.in
            </a>
            ).
          </p>
        </section>
      </article>
    </div>
  );
};
