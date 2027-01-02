import React from 'react';
import { CheckCircle2, Clock, Mail, RotateCcw } from 'lucide-react';
import { getPublicRouteUrl, type PublicRoute } from '../../shared/publicPages';

interface RefundPageProps {
  onNavigate?: (route: PublicRoute) => void;
}

export const RefundPage: React.FC<RefundPageProps> = ({ onNavigate }) => {
  const go = (e: React.MouseEvent, route: PublicRoute) => {
    if (!onNavigate) return;
    e.preventDefault();
    onNavigate(route);
  };

  return (
    <div className="mx-auto max-w-[920px] space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-12">
      <header className="space-y-3 border-b border-black/[0.07] pb-8 dark:border-white/[0.08]">
        <div className="flex items-center gap-2 text-xs font-medium text-[#0071E3] dark:text-[#7AA2FF]">
          <RotateCcw className="h-4 w-4" />
          <span>Cancellation &amp; Refunds</span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-white sm:text-5xl">
          Cancellation &amp; Refund Policy
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-[#6E6E73] dark:text-[#A1A6B0]">
          Effective 2027. Applies to all paid <span className="font-mono text-[#1D1D1F] dark:text-[#E5E7EB]">next-depwatcher</span>{' '}
          Pro subscriptions purchased through{' '}
          <a
            href="https://next-depwatcher.website/"
            className="text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
          >
            next-depwatcher.website
          </a>{' '}
          via Razorpay or Polar.
        </p>
      </header>

      <section className="grid gap-5 md:grid-cols-3">
        {[
          {
            Icon: CheckCircle2,
            color: '#248A3D',
            title: 'Cancel Anytime',
            desc: 'Cancel your monthly or annual Pro subscription before the next renewal date to stop future billing immediately.',
          },
          {
            Icon: RotateCcw,
            color: '#0071E3',
            title: '7-Day Refund Window',
            desc: 'Request a full refund within 7 calendar days of purchase for accidental, duplicate, or unactivated charges.',
          },
          {
            Icon: Clock,
            color: '#C93400',
            title: '5–7 Business Days',
            desc: 'Approved refunds are initiated within 48 hours and credited to your original payment method in 5–7 business days.',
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
            1. Subscription Cancellation
          </h2>
          <p className="mt-2">
            You may cancel your <span className="font-mono text-[#1D1D1F] dark:text-[#E5E7EB]">next-depwatcher</span>{' '}
            Pro subscription at any time before your next billing renewal date by emailing{' '}
            <a
              href="mailto:rathore_harsh@outlook.in"
              className="font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
            >
              rathore_harsh@outlook.in
            </a>{' '}
            from your registered account email. Following cancellation, no further renewals will be
            charged and Pro access remains active through the end of the already-paid billing cycle.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-white">
            2. Refund Eligibility
          </h2>
          <ul className="mt-2.5 list-disc space-y-2 pl-5">
            <li>
              <strong className="font-medium text-[#1D1D1F] dark:text-[#E5E7EB]">
                Duplicate or erroneous charges:
              </strong>{' '}
              Eligible for a 100% refund upon verification of the payment/order ID.
            </li>
            <li>
              <strong className="font-medium text-[#1D1D1F] dark:text-[#E5E7EB]">
                Failed digital activation:
              </strong>{' '}
              If payment succeeded but Pro access was not activated and could not be resolved by
              support within 24 hours, a full refund is issued.
            </li>
            <li>
              <strong className="font-medium text-[#1D1D1F] dark:text-[#E5E7EB]">
                First-time Pro subscription:
              </strong>{' '}
              You may request a full refund within 7 calendar days of your initial charge if the
              service does not meet your requirements.
            </li>
            <li>
              <strong className="font-medium text-[#1D1D1F] dark:text-[#E5E7EB]">
                Non-refundable items:
              </strong>{' '}
              Partially used renewal periods after the 7-day window are generally non-refundable
              except where required by applicable law.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-white">
            3. Refund Processing Timeline
          </h2>
          <p className="mt-2">
            Once a refund request is approved, the refund is initiated back to your original payment
            method via Razorpay (UPI, cards, or net banking) or Polar within 2 business days. Banks
            and payment networks typically reflect the credited amount within{' '}
            <strong className="font-medium text-[#1D1D1F] dark:text-[#E5E7EB]">
              5–7 business days
            </strong>
            .
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-white">
            4. How to Request a Refund
          </h2>
          <p className="mt-2 inline-flex flex-wrap items-center gap-1.5">
            <Mail className="h-4 w-4 text-[#0071E3]" />
            <span>Email</span>
            <a
              href="mailto:rathore_harsh@outlook.in"
              className="font-mono font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
            >
              rathore_harsh@outlook.in
            </a>
            <span>
              with your registered account email, Razorpay/Polar payment ID, charge date, and brief
              reason. You can also view our{' '}
              <a
                href={getPublicRouteUrl('shipping')}
                onClick={(e) => go(e, 'shipping')}
                className="font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
              >
                Shipping &amp; Delivery Policy
              </a>{' '}
              and{' '}
              <a
                href={getPublicRouteUrl('contact')}
                onClick={(e) => go(e, 'contact')}
                className="font-medium text-[#0071E3] hover:underline dark:text-[#7AA2FF]"
              >
                Contact Us
              </a>{' '}
              page.
            </span>
          </p>
        </section>
      </article>
    </div>
  );
};
