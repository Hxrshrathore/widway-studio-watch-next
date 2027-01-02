import React from 'react';
import { Clock, Github, Globe, Mail, MessageSquare, ShieldCheck } from 'lucide-react';
import { getPublicRouteUrl, type PublicRoute } from '../../shared/publicPages';

interface ContactPageProps {
  onNavigate?: (route: PublicRoute) => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({ onNavigate }) => {
  const go = (e: React.MouseEvent, route: PublicRoute) => {
    if (!onNavigate) return;
    e.preventDefault();
    onNavigate(route);
  };

  return (
    <div className="mx-auto max-w-[920px] space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-12">
      <header className="space-y-3 border-b border-black/[0.07] pb-8 dark:border-white/[0.08]">
        <div className="flex items-center gap-2 text-xs font-medium text-[#0071E3] dark:text-[#7AA2FF]">
          <MessageSquare className="h-4 w-4" />
          <span>Contact &amp; Support</span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white sm:text-5xl">
          Contact Us
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
          Reach the <span className="font-mono text-[#1D1D1F] dark:text-[#E5E7EB]">next-depwatcher</span>{' '}
          team for billing questions, refund requests, technical support, or security disclosures.
        </p>
      </header>

      <section className="grid gap-5 md:grid-cols-2">
        <div className="apple-card rounded-[22px] p-6">
          <Mail className="h-5 w-5 text-[#0071E3] dark:text-[#7AA2FF]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-[#1D1D1F] dark:text-white">
            Email Support &amp; Billing
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
            For subscription billing, cancellations, refund requests, and account help:
          </p>
          <a
            href="mailto:rathore_harsh@outlook.in"
            className="mt-3 inline-block font-mono text-sm font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
          >
            rathore_harsh@outlook.in
          </a>
        </div>

        <div className="apple-card rounded-[22px] p-6">
          <Clock className="h-5 w-5 text-[#248A3D]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-[#1D1D1F] dark:text-white">
            Operating Hours &amp; Response Time
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
            Monday – Saturday, 10:00 AM – 6:00 PM IST. We aim to respond to all support and billing
            emails within 1–2 business days (48 hours for security disclosures).
          </p>
        </div>

        <div className="apple-card rounded-[22px] p-6">
          <Globe className="h-5 w-5 text-[#1D1D1F] dark:text-[#F2F3F5]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-[#1D1D1F] dark:text-white">
            Business &amp; Product Details
          </h2>
          <dl className="mt-2 space-y-1.5 text-xs text-[#6E6E73] dark:text-[#A1A6B0]">
            <div>
              <dt className="inline font-medium text-[#1D1D1F] dark:text-[#E5E7EB]">Product: </dt>
              <dd className="inline font-mono">next-depwatcher</dd>
            </div>
            <div>
              <dt className="inline font-medium text-[#1D1D1F] dark:text-[#E5E7EB]">Operator: </dt>
              <dd className="inline">Harsh Rathore (Hxrshrathore)</dd>
            </div>
            <div>
              <dt className="inline font-medium text-[#1D1D1F] dark:text-[#E5E7EB]">Website: </dt>
              <dd className="inline">
                <a
                  href="https://next-depwatcher.website/"
                  className="text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
                >
                  https://next-depwatcher.website/
                </a>
              </dd>
            </div>
            <div>
              <dt className="inline font-medium text-[#1D1D1F] dark:text-[#E5E7EB]">Region: </dt>
              <dd className="inline">India (serving developers worldwide)</dd>
            </div>
          </dl>
        </div>

        <div className="apple-card rounded-[22px] p-6">
          <Github className="h-5 w-5 text-[#1D1D1F] dark:text-[#F2F3F5]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-[#1D1D1F] dark:text-white">
            Bug Reports &amp; Technical Issues
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
            Track public releases, open issues, or ask technical questions on GitHub:
          </p>
          <a
            href="https://github.com/Hxrshrathore/widway-studio-watch-next/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block text-xs font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
          >
            github.com/Hxrshrathore/widway-studio-watch-next/issues
          </a>
        </div>
      </section>

      <section className="apple-card rounded-[22px] p-5 text-sm leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0] sm:rounded-[24px] sm:p-7">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#248A3D]" />
          <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-white">
            Related Policies
          </h2>
        </div>
        <p className="mt-2">
          Before contacting support regarding a payment or delivery, you may find immediate answers
          in our{' '}
          <a
            href={getPublicRouteUrl('refund')}
            onClick={(e) => go(e, 'refund')}
            className="font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
          >
            Cancellation &amp; Refund Policy
          </a>
          ,{' '}
          <a
            href={getPublicRouteUrl('shipping')}
            onClick={(e) => go(e, 'shipping')}
            className="font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
          >
            Shipping &amp; Delivery Policy
          </a>
          ,{' '}
          <a
            href={getPublicRouteUrl('terms')}
            onClick={(e) => go(e, 'terms')}
            className="font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
          >
            Terms of Service
          </a>
          , and{' '}
          <a
            href={getPublicRouteUrl('privacy')}
            onClick={(e) => go(e, 'privacy')}
            className="font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
          >
            Privacy Policy
          </a>
          .
        </p>
      </section>
    </div>
  );
};
