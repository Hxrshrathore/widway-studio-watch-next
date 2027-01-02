import React from 'react';
import { CloudDownload, Mail, PackageCheck, Zap } from 'lucide-react';
import { getPublicRouteUrl, type PublicRoute } from '../../shared/publicPages';

interface ShippingPageProps {
  onNavigate?: (route: PublicRoute) => void;
}

export const ShippingPage: React.FC<ShippingPageProps> = ({ onNavigate }) => {
  const go = (e: React.MouseEvent, route: PublicRoute) => {
    if (!onNavigate) return;
    e.preventDefault();
    onNavigate(route);
  };

  return (
    <div className="mx-auto max-w-[920px] space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-12">
      <header className="space-y-3 border-b border-black/[0.07] pb-8 dark:border-white/[0.08]">
        <div className="flex items-center gap-2 text-xs font-medium text-[#0071E3] dark:text-[#7AA2FF]">
          <CloudDownload className="h-4 w-4" />
          <span>Digital Delivery</span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white sm:text-5xl">
          Shipping &amp; Delivery Policy
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
          Effective 2027. <span className="font-mono text-[#1D1D1F] dark:text-[#E5E7EB]">next-depwatcher</span>{' '}
          is a 100% digital software-as-a-service (SaaS) platform and developer CLI. No physical
          products are shipped.
        </p>
      </header>

      <section className="grid gap-5 md:grid-cols-3">
        {[
          {
            Icon: PackageCheck,
            color: '#248A3D',
            title: 'No Physical Shipping',
            desc: 'All plans, API quotas, MCP access, and CLI packages are delivered digitally. Shipping fees are always $0 / ₹0.',
          },
          {
            Icon: Zap,
            color: '#0071E3',
            title: 'Instant Account Activation',
            desc: 'Pro subscriptions activate automatically within minutes after verified payment confirmation via Razorpay or Polar.',
          },
          {
            Icon: CloudDownload,
            color: '#1D1D1F',
            title: '24/7 Electronic Downloads',
            desc: 'Download the CLI tarball directly from /registry/ and access your dashboard anytime at next-depwatcher.website.',
          },
        ].map(({ Icon, color, title, desc }) => (
          <div key={title} className="apple-card rounded-[22px] p-6">
            <Icon className="h-5 w-5" style={{ color }} />
            <h2 className="mt-3 font-display text-lg font-semibold text-[#1D1D1F] dark:text-white">
              {title}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
              {desc}
            </p>
          </div>
        ))}
      </section>

      <article className="apple-card space-y-7 rounded-[22px] p-5 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0] sm:rounded-[24px] sm:p-7">
        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-white">
            1. Mode of Delivery
          </h2>
          <p className="mt-2">
            Upon successful payment through Razorpay or Polar, your{' '}
            <span className="font-mono text-[#1D1D1F] dark:text-[#E5E7EB]">next-depwatcher</span>{' '}
            account is upgraded electronically via signed server webhooks. Access is available
            immediately by signing in to your Developer Hub at{' '}
            <a
              href="https://next-depwatcher.website/"
              className="text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
            >
              https://next-depwatcher.website/
            </a>
            .
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-white">
            2. Delivery Timeline
          </h2>
          <p className="mt-2">
            Account upgrades and digital entitlements are provisioned automatically within{' '}
            <strong className="font-medium text-[#1D1D1F] dark:text-[#E5E7EB]">1–5 minutes</strong>{' '}
            of payment confirmation. Software downloads (tarballs and registry packages) are available
            immediately 24/7.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-white">
            3. Delayed or Missing Activation
          </h2>
          <p className="mt-2">
            If your Pro subscription does not reflect within 15 minutes after a completed payment,
            please refresh your Developer Hub and then contact{' '}
            <a
              href="mailto:rathore_harsh@outlook.in"
              className="inline-flex items-center gap-1 font-mono font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
            >
              <Mail className="h-3.5 w-3.5" />
              rathore_harsh@outlook.in
            </a>{' '}
            with your registered email and Razorpay/Polar payment ID. We will verify and activate
            your account manually or issue a full refund under our{' '}
            <a
              href={getPublicRouteUrl('refund')}
              onClick={(e) => go(e, 'refund')}
              className="font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
            >
              Cancellation &amp; Refund Policy
            </a>
            .
          </p>
        </section>
      </article>
    </div>
  );
};
