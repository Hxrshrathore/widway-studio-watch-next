import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Database, Layers, Minus, PlugZap, Server, Zap } from 'lucide-react';
import {
  ANNUAL_DISCOUNT_PERCENT,
  FOUNDING_DEVELOPER_OFFER,
  PLAN_LIST,
  REPORTING_ADAPTER_META,
  computePlanPrice,
  type BillingCycle,
  type PlanTier,
} from '../../shared/plans';
import { Counter } from '../Counter';
import { EASE_APPLE, SPRING_SNAPPY, staggerContainer, staggerItem } from '../../lib/motion';
import type { PublicRoute } from '../../shared/publicPages';

interface PricingPageProps {
  onNavigate?: (route: PublicRoute) => void;
  onGetStarted?: () => void;
}

const PLAN_ICONS: Record<PlanTier, React.FC<{ className?: string }>> = {
  free: Zap,
  pro: Database,
  selfhost: Server,
};

export const PricingPage: React.FC<PricingPageProps> = ({ onNavigate, onGetStarted }) => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');
  const [founding, setFounding] = useState<{
    claimed: number;
    remaining: number;
    maxSubscribers: number;
    available: boolean;
    badge: string;
  }>({
    claimed: 0,
    remaining: FOUNDING_DEVELOPER_OFFER.maxSubscribers,
    maxSubscribers: FOUNDING_DEVELOPER_OFFER.maxSubscribers,
    available: true,
    badge: FOUNDING_DEVELOPER_OFFER.badge,
  });

  useEffect(() => {
    let active = true;
    fetch('/api/plans', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.foundingOffer) return;
        const f = data.foundingOffer;
        setFounding({
          claimed: Number(f.claimed ?? 0),
          remaining: Number(f.remaining ?? FOUNDING_DEVELOPER_OFFER.maxSubscribers),
          maxSubscribers: Number(f.maxSubscribers ?? FOUNDING_DEVELOPER_OFFER.maxSubscribers),
          available: Boolean(f.available),
          badge: typeof f.badge === 'string' ? f.badge : FOUNDING_DEVELOPER_OFFER.badge,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-[1120px] space-y-8 px-4 py-8 sm:space-y-12 sm:px-6 sm:py-12">
      <header className="space-y-4 border-b border-black/[0.07] pb-8 text-center">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-[#0071E3]">
          <Layers className="h-4 w-4" />
          <span>Simple SaaS Plans · Built-in MCP Server</span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl">
          Start free. Upgrade when you scale.
        </h1>
        <p className="mx-auto max-w-2xl text-[15px] leading-relaxed text-[#6E6E73]">
          Try next-depwatcher free on up to 3 repositories with 2 basic read-only MCP tools and 2
          daily AI requests. Upgrade to Pro for unlimited repos, 50 AI requests/day, full
          remediation, and all 8 MCP coding-agent tools.
        </p>

        {/* Monthly / Annual Billing Toggle */}
        <div className="flex justify-center pt-2">
          <div
            role="group"
            aria-label="Billing cycle"
            className="inline-flex items-center rounded-full border border-black/[0.08] bg-white p-1 shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
          >
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              aria-pressed={billingCycle === 'monthly'}
              className={`relative rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                billingCycle === 'monthly'
                  ? 'text-white'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              {billingCycle === 'monthly' && (
                <motion.span
                  layoutId="pricing-billing-pill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 rounded-full bg-[#1D1D1F]"
                />
              )}
              <span className="relative z-10">Monthly</span>
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              aria-pressed={billingCycle === 'annual'}
              className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                billingCycle === 'annual'
                  ? 'text-white'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              {billingCycle === 'annual' && (
                <motion.span
                  layoutId="pricing-billing-pill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 rounded-full bg-[#1D1D1F]"
                />
              )}
              <span className="relative z-10">Annual</span>
              <span
                className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                  billingCycle === 'annual'
                    ? 'bg-[#248A3D] text-white'
                    : 'bg-[#248A3D]/12 text-[#166534]'
                }`}
              >
                Save <Counter value={ANNUAL_DISCOUNT_PERCENT} suffix="%" duration={0.5} intro={false} />
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* 3-Column Tier Grid */}
      <motion.section
        variants={staggerContainer}
        initial="initial"
        animate="animate"
        className="grid gap-6 lg:grid-cols-3"
        aria-label="Pricing tiers"
      >
        {PLAN_LIST.map((plan) => {
          const Icon = PLAN_ICONS[plan.id];
          const isPro = plan.id === 'pro';
          const isSelfHost = plan.id === 'selfhost';
          const pricing = computePlanPrice(plan.id, billingCycle);
          const effectiveNum = Number(pricing.effectiveMonthlyLabel.replace(/[^0-9.]/g, '')) || 0;
          const annualTotalNum = Number(pricing.annualTotalLabel.replace(/[^0-9.]/g, '')) || 0;
          const annualSavingsNum = Number(pricing.annualSavingsLabel.replace(/[^0-9.]/g, '')) || 0;

          return (
            <motion.div
              key={plan.id}
              variants={staggerItem}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.22, ease: EASE_APPLE }}
              className={`apple-card flex flex-col rounded-[22px] p-5 sm:rounded-[28px] sm:p-7 ${
                isPro ? 'border border-[#0071E3]/40 ring-1 ring-[#0071E3]/15' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F5F5F7]">
                  <Icon
                    className={`h-5 w-5 ${
                      isPro ? 'text-[#0071E3]' : isSelfHost ? 'text-[#1D1D1F]' : 'text-[#248A3D]'
                    }`}
                  />
                </div>
                {plan.badge && (
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                      isPro
                        ? 'bg-[#0071E3]/10 text-[#0071E3]'
                        : 'bg-black/[0.06] text-[#1D1D1F]'
                    }`}
                  >
                    {plan.badge}
                  </span>
                )}
              </div>

              <h2 className="mt-5 font-display text-2xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                {plan.name}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73]">{plan.tagline}</p>

              <div className="mt-6 border-b border-black/[0.06] pb-6">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-semibold tracking-[-0.03em] text-[#1D1D1F] tabular-nums">
                    <Counter
                      value={effectiveNum}
                      prefix="$"
                      decimals={effectiveNum === 0 ? 0 : 2}
                      duration={0.65}
                      bounce={0.18}
                      stagger={0.035}
                      fade={0.25}
                      motionBlur
                      tabular
                    />
                  </span>
                  <span className="text-xs text-[#86868B]">
                    {isSelfHost ? '/ forever' : '/ month'}
                  </span>
                  {isPro && billingCycle === 'annual' && (
                    <span className="ml-1 text-xs text-[#86868B] line-through tabular-nums">
                      $14.97
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[11px] text-[#6E6E73]">
                  {isPro && billingCycle === 'annual' ? (
                    <>
                      Billed{' '}
                      <Counter value={annualTotalNum} prefix="$" decimals={2} duration={0.6} intro={false} />
                      /year — save{' '}
                      <Counter value={annualSavingsNum} prefix="$" decimals={2} duration={0.6} intro={false} />{' '}
                      (<Counter value={ANNUAL_DISCOUNT_PERCENT} suffix="%" duration={0.5} intro={false} /> off).
                    </>
                  ) : isPro ? (
                    `Switch to annual to pay ${computePlanPrice('pro', 'annual').effectiveMonthlyLabel}/mo (20% off).`
                  ) : isSelfHost ? (
                    'Run on your own server with no cloud fees.'
                  ) : (
                    'No credit card required.'
                  )}
                </p>
              </div>

              <div className="mt-4 rounded-xl border border-black/[0.05] bg-[#FBFBFD] px-3.5 py-2.5 text-[11px]">
                <span className="font-medium text-[#6E6E73]">Reporting backend: </span>
                <span className="font-mono font-medium text-[#1D1D1F]">
                  {plan.reportingLabel}
                </span>
              </div>

              <ul className="mt-6 flex-1 space-y-2.5 text-xs text-[#1D1D1F]">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#248A3D]" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => (onGetStarted ? onGetStarted() : onNavigate?.('registry'))}
                className={`mt-7 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-medium transition-colors ${
                  isPro
                    ? 'bg-[#0071E3] text-white hover:bg-[#0077ED]'
                    : 'bg-[#1D1D1F] text-white hover:bg-black'
                }`}
              >
                {plan.id === 'free'
                  ? 'Start Free (3 Repos)'
                  : plan.id === 'pro'
                    ? billingCycle === 'annual'
                      ? 'Start Pro ($11.98/mo)'
                      : 'Start Pro ($14.97/mo)'
                    : 'Open Self-Host Hub'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </motion.section>

      {/* Founding Developer Early Adopter Offer */}
      <section className="apple-card flex flex-col justify-between gap-5 rounded-[22px] border border-[#0071E3]/30 bg-gradient-to-r from-[#F0F7FF] via-white to-[#FBFBFD] p-5 sm:rounded-[26px] sm:p-7 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className={`rounded-full px-2.5 py-0.5 uppercase tracking-[0.04em] text-white ${founding.available ? 'bg-[#0071E3]' : 'bg-[#6E6E73]'}`}>
              {FOUNDING_DEVELOPER_OFFER.label}
            </span>
            <span className={founding.available ? 'text-[#0071E3]' : 'text-[#6E6E73]'}>
              {founding.available
                ? `${founding.remaining} of ${founding.maxSubscribers} spots left`
                : `Sold out (${founding.maxSubscribers}/${founding.maxSubscribers} claimed)`}
            </span>
          </div>
          <h2 className="font-display text-2xl font-semibold tracking-[-0.025em] text-[#1D1D1F]">
            next-depwatcher Pro at{' '}
            <span className="font-mono text-[#0071E3]">{FOUNDING_DEVELOPER_OFFER.priceLabel}/mo</span>
            <span className="ml-2 text-sm font-normal text-[#86868B] line-through">
              {FOUNDING_DEVELOPER_OFFER.regularPriceLabel}/mo
            </span>
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-[#6E6E73]">
            Full MCP integration (all 8 tools) · Unlimited repositories · AI remediation (50/day) ·
            90-day history. {FOUNDING_DEVELOPER_OFFER.note}
          </p>
          <div className="max-w-xs space-y-1 pt-0.5">
            <div className="h-1.5 overflow-hidden rounded-full bg-black/[0.08]">
              <div
                className="h-full rounded-full bg-[#0071E3] transition-all duration-500"
                style={{
                  width: `${Math.min(100, Math.round((founding.claimed / Math.max(1, founding.maxSubscribers)) * 100))}%`,
                }}
              />
            </div>
            <p className="font-mono text-[10px] text-[#86868B]">
              <Counter value={founding.claimed} duration={0.5} intro={false} /> / {founding.maxSubscribers} claimed live
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
          <button
            type="button"
            disabled={!founding.available}
            onClick={() => (onGetStarted ? onGetStarted() : onNavigate?.('registry'))}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#0071E3] px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#0077ED] disabled:cursor-not-allowed disabled:bg-[#86868B]"
          >
            {founding.available
              ? `Claim Founding Spot (${FOUNDING_DEVELOPER_OFFER.priceLabel}/mo)`
              : `Sold Out — ${FOUNDING_DEVELOPER_OFFER.regularPriceLabel}/mo`}
            {founding.available && <ArrowRight className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => (onGetStarted ? onGetStarted() : onNavigate?.('registry'))}
            className="text-center text-[11px] font-medium text-[#0071E3] hover:underline sm:text-right"
          >
            Have a promo code? Redeem in Developer Hub →
          </button>
        </div>
      </section>

      {/* Comparison Matrix */}
      <section className="apple-card overflow-hidden rounded-[24px]">
        <div className="border-b border-black/[0.06] bg-[#FBFBFD] px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-[#1D1D1F]">
            Quota, AI &amp; MCP Comparison
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-black/[0.06] text-[#6E6E73]">
                <th className="py-3 pl-6 pr-4 font-medium">Feature</th>
                <th className="py-3 px-4 font-semibold text-[#1D1D1F]">Free</th>
                <th className="py-3 px-4 font-semibold text-[#0071E3]">Pro ($14.97/mo)</th>
                <th className="py-3 pl-4 pr-6 font-semibold text-[#1D1D1F]">Self-Host</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05] text-[#1D1D1F]">
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">Repositories</td>
                <td className="py-3.5 px-4 font-mono">
                  <Counter value={3} duration={0.6} />
                </td>
                <td className="py-3.5 px-4 font-mono font-semibold text-[#0071E3]">Unlimited</td>
                <td className="py-3.5 pl-4 pr-6 font-mono">Unlimited local</td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">AI requests / day</td>
                <td className="py-3.5 px-4 font-mono">
                  <Counter value={2} duration={0.6} />
                </td>
                <td className="py-3.5 px-4 font-mono font-semibold text-[#0071E3]">
                  <Counter value={50} duration={0.65} />
                </td>
                <td className="py-3.5 pl-4 pr-6 font-mono">BYO key</td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">Dependency reports / day</td>
                <td className="py-3.5 px-4 font-mono">
                  <Counter value={25} duration={0.55} />
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <Counter value={1000} duration={0.7} />
                </td>
                <td className="py-3.5 pl-4 pr-6 font-mono">Unlimited local</td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">Report history</td>
                <td className="py-3.5 px-4 font-mono">
                  <Counter value={3} suffix=" days" duration={0.5} />
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <Counter value={90} suffix=" days" duration={0.65} />
                </td>
                <td className="py-3.5 pl-4 pr-6 font-mono">365 days</td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">API keys</td>
                <td className="py-3.5 px-4 font-mono">
                  <Counter value={1} duration={0.55} />
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <Counter value={25} duration={0.65} />
                </td>
                <td className="py-3.5 pl-4 pr-6 font-mono">Unlimited local</td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">Published packages</td>
                <td className="py-3.5 px-4 font-mono">
                  <Counter value={1} duration={0.55} />
                </td>
                <td className="py-3.5 px-4 font-mono">
                  <Counter value={100} duration={0.7} />
                </td>
                <td className="py-3.5 pl-4 pr-6 font-mono">Unlimited local</td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">MCP tools</td>
                <td className="py-3.5 px-4 font-mono font-medium text-[#248A3D]">2 basic</td>
                <td className="py-3.5 px-4 font-mono font-semibold text-[#0071E3]">
                  All <Counter value={8} duration={0.55} />
                </td>
                <td className="py-3.5 pl-4 pr-6 font-mono">
                  All <Counter value={8} duration={0.55} />
                </td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">AI remediation</td>
                <td className="py-3.5 px-4 font-medium text-[#6E6E73]">Preview</td>
                <td className="py-3.5 px-4 font-medium text-[#248A3D]">Full</td>
                <td className="py-3.5 pl-4 pr-6 font-medium text-[#248A3D]">Full</td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">Batch upgrade planner</td>
                <td className="py-3.5 px-4 text-[#86868B]">
                  <Minus className="h-3.5 w-3.5" />
                </td>
                <td className="py-3.5 px-4 font-medium text-[#248A3D]">Yes</td>
                <td className="py-3.5 pl-4 pr-6 font-medium text-[#248A3D]">Yes</td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">GitHub PR automation</td>
                <td className="py-3.5 px-4 text-[#86868B]">
                  <Minus className="h-3.5 w-3.5" />
                </td>
                <td className="py-3.5 px-4 font-medium text-[#248A3D]">Yes</td>
                <td className="py-3.5 pl-4 pr-6 font-medium text-[#248A3D]">Yes</td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">Email alerts</td>
                <td className="py-3.5 px-4 font-medium text-[#6E6E73]">Basic</td>
                <td className="py-3.5 px-4 font-medium text-[#248A3D]">Advanced</td>
                <td className="py-3.5 pl-4 pr-6 font-medium text-[#248A3D]">Advanced</td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">Dashboard analytics</td>
                <td className="py-3.5 px-4 font-medium text-[#6E6E73]">Basic</td>
                <td className="py-3.5 px-4 font-medium text-[#248A3D]">Advanced</td>
                <td className="py-3.5 pl-4 pr-6 font-medium text-[#248A3D]">Advanced</td>
              </tr>
              <tr>
                <td className="py-3.5 pl-6 pr-4 text-[#6E6E73]">Reporting adapter</td>
                <td className="py-3.5 px-4 font-mono">Upstash Redis</td>
                <td className="py-3.5 px-4 font-mono">NeonDB Postgres</td>
                <td className="py-3.5 pl-4 pr-6 font-mono">selfhost (local)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* MCP Callout */}
      <section className="apple-card flex flex-col items-start justify-between gap-4 rounded-[22px] p-5 sm:flex-row sm:items-center sm:gap-5 sm:rounded-[24px] sm:p-7">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0071E3]">
            <PlugZap className="h-4 w-4" />
            <span>Model Context Protocol (MCP) · 2 Basic Free, All 8 on Pro</span>
          </div>
          <h3 className="font-display text-lg font-semibold text-[#1D1D1F]">
            Connect Cursor, Claude Code, VS Code, or Windsurf directly to next-depwatcher
          </h3>
          <p className="max-w-xl text-xs leading-relaxed text-[#6E6E73]">
            Try 2 read-only MCP tools (<span className="font-mono text-[#1D1D1F]">widway_list_projects</span> &amp;{' '}
            <span className="font-mono text-[#1D1D1F]">widway_get_project_findings</span>) free, then upgrade to Pro
            for all 8 agentic fix, alert, and AI remediation tools.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (onNavigate ? onNavigate('mcp') : onGetStarted?.())}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#1D1D1F] px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-black"
        >
          Explore MCP Server
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* Reporting Adapter Roadmap Note */}
      <section className="grid gap-4 md:grid-cols-3">
        {Object.values(REPORTING_ADAPTER_META).map((adapter) => (
          <div key={adapter.id} className="apple-card rounded-[20px] p-5">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.04em] text-[#0071E3]">
              {adapter.id}
            </p>
            <h3 className="mt-1.5 font-display text-sm font-semibold text-[#1D1D1F]">
              {adapter.label}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73]">{adapter.description}</p>
            <p className="mt-3 font-mono text-[11px] text-[#86868B]">
              {adapter.envVars.length
                ? `Env: ${adapter.envVars.join(', ')}`
                : 'No external env vars needed'}
            </p>
          </div>
        ))}
      </section>

      <p className="text-center text-xs text-[#86868B]">
        Free accounts run on Upstash Redis (3-day TTL) and Pro accounts persist durably in NeonDB
        Postgres (90-day retention). Payments are processed securely via Razorpay or Polar. Review our{' '}
        <a href="/refund" className="text-[#0071E3] hover:underline">
          Cancellation &amp; Refund Policy
        </a>
        ,{' '}
        <a href="/shipping" className="text-[#0071E3] hover:underline">
          Shipping &amp; Delivery Policy
        </a>
        , and{' '}
        <a href="/contact" className="text-[#0071E3] hover:underline">
          Contact Us
        </a>
        .
      </p>
    </div>
  );
};
