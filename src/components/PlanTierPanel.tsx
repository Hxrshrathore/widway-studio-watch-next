import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CreditCard, Database, Loader2, Lock, Send, Server, Sparkles, Tag, Zap } from 'lucide-react';
import {
  ANNUAL_DISCOUNT_PERCENT,
  PLAN_LIST,
  computePlanPrice,
  type BillingCycle,
  type PlanTier,
  type ReportingMode,
} from '../shared/plans';
import { Counter } from './Counter';
import { EASE_APPLE, SPRING_SNAPPY } from '../lib/motion';

interface PlanQuota {
  allowed: boolean;
  limit: number | null;
  current: number;
  remaining: number | null;
}

interface BillingStatus {
  activeProvider: 'polar' | 'razorpay' | 'none';
  polarConfigured: boolean;
  razorpayConfigured: boolean;
  simulatedBillingAllowed: boolean;
  missingPolarEnv: string[];
  missingRazorpayEnv: string[];
}

interface HubPlanResponse {
  plan: {
    tier: PlanTier;
    billingCycle: BillingCycle;
    reportingMode: ReportingMode;
    status?: string;
    billingProvider?: string;
    storageBackend?: 'selfhost-local' | 'upstash' | 'neon';
    updatedAt: string;
  };
  pricing: {
    billingCycle: BillingCycle;
    effectiveMonthlyLabel: string;
    annualTotalLabel: string;
    annualSavingsLabel: string;
    discountPercent: number;
  };
  features: {
    aiBatchPlanner: boolean;
    aiGitHubAutoInstall: boolean;
    mcpServerAccess: boolean;
    mcpAdvancedTools: boolean;
  };
  usage: {
    projects: number;
    apiKeys: number;
    publishedPackages: number;
    dailyReports: number;
    dailyAiCalls: number;
  };
  quotas: {
    projects: PlanQuota;
    apiKeys: PlanQuota;
    publishedPackages: PlanQuota;
    dailyReports: PlanQuota;
    dailyAiCalls: PlanQuota;
  };
  envStatus: {
    deploymentMode?: 'saas' | 'selfhost';
    selfhost: { configured: boolean };
    upstashConfigured: boolean;
    neonConfigured: boolean;
  };
  billing?: BillingStatus;
  foundingOffer?: {
    claimed: number;
    remaining: number;
    maxSubscribers: number;
    available: boolean;
    priceLabel: string;
    regularPriceLabel: string;
  };
}

interface PlanTierPanelProps {
  getAuthHeaders: () => Promise<Record<string, string>>;
  onTierChange?: (tier: PlanTier) => void;
  upgradeRequestToken?: number;
}

export const PlanTierPanel: React.FC<PlanTierPanelProps> = ({
  getAuthHeaders,
  onTierChange,
  upgradeRequestToken,
}) => {
  const [data, setData] = useState<HubPlanResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const loadPlan = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/hub/plan', { headers, credentials: 'include' });
      if (!res.ok) return;
      const json = (await res.json()) as HubPlanResponse;
      setData(json);
      onTierChange?.(json.plan.tier);
    } catch {
      // Ignore offline fetch
    }
  }, [getAuthHeaders, onTierChange]);

  useEffect(() => {
    loadPlan();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('billing') === 'success') {
        setMessage({
          ok: true,
          text: 'Checkout completed! Waiting for Polar webhook confirmation to activate your Pro workspace (refresh in a moment if it still shows Free).',
        });
      }
    }
  }, [loadPlan]);

  const startCheckout = useCallback(
    async (provider?: 'polar' | 'razorpay', cycle?: BillingCycle) => {
      setCheckoutLoading(true);
      setMessage(null);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/billing/checkout', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            provider,
            billingCycle: cycle || data?.plan.billingCycle || 'monthly',
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.checkoutUrl) {
          setMessage({ ok: false, text: json.error || 'Checkout is not configured yet.' });
          return;
        }
        window.location.href = String(json.checkoutUrl);
      } finally {
        setCheckoutLoading(false);
      }
    },
    [data?.plan.billingCycle, getAuthHeaders]
  );

  const updatePlan = async (patch: {
    tier?: PlanTier;
    billingCycle?: BillingCycle;
  }) => {
    // Route Pro upgrades in SaaS mode to checkout when simulated billing is off
    if (
      patch.tier === 'pro' &&
      data?.plan.tier !== 'pro' &&
      data?.envStatus.deploymentMode !== 'selfhost' &&
      !data?.billing?.simulatedBillingAllowed
    ) {
      await startCheckout(undefined, patch.billingCycle || data?.plan.billingCycle || 'monthly');
      return;
    }

    setSaving(true);
    setMessage(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/hub/plan', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setMessage({ ok: false, text: err.error || 'Could not update plan settings.' });
        return;
      }
      await loadPlan();
      if (patch.tier) onTierChange?.(patch.tier);
      setMessage({
        ok: true,
        text: data?.billing?.simulatedBillingAllowed
          ? 'Plan & billing cycle updated (simulated staging mode).'
          : 'Billing preferences updated.',
      });
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!upgradeRequestToken) return;
    void updatePlan({ tier: 'pro' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upgradeRequestToken]);

  const sendTestReport = async () => {
    setTesting(true);
    setMessage(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/v1/report', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          projectName: 'hub-smoke-check',
          packageVersion: '1.0.0',
          framework: 'nextjs',
          totalDeps: 42,
          vulnCount: 1,
          hiddenDepCount: 0,
          riskScore: 18,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage({ ok: false, text: json.error || 'Report rejected.' });
      } else {
        setMessage({
          ok: true,
          text: `Saved via ${json.report?.adapter}${json.persistedExternally ? '' : ' (local fallback)'}. Daily reports: ${json.quota?.current}${json.quota?.limit ? `/${json.quota.limit}` : ' (unlimited)'}.`,
        });
      }
      await loadPlan();
    } finally {
      setTesting(false);
    }
  };

  if (!data) {
    return (
      <section className="apple-card rounded-[24px] p-6 text-xs text-[#86868B]">
        Loading plan, AI quota &amp; storage backend configuration…
      </section>
    );
  }

  const iconForTier = (t: PlanTier) => (t === 'pro' ? Database : t === 'free' ? Zap : Server);
  const billingCycle = data.plan.billingCycle || 'monthly';
  const activeLabel = PLAN_LIST.find((p) => p.id === data.plan.tier)?.name || 'Free';
  const isSelfHostDeployment = data.envStatus.deploymentMode === 'selfhost';
  const canSimulateSwitch = Boolean(data.billing?.simulatedBillingAllowed);

  return (
    <section className="apple-card space-y-5 rounded-[22px] p-4 sm:space-y-6 sm:rounded-[26px] sm:p-7">
      <div className="flex flex-col justify-between gap-3 border-b border-black/[0.06] pb-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#0071E3]">
            Plan Tier, Billing &amp; Storage Backend
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
            Active Plan: {activeLabel}
            {data.plan.tier === 'pro' && (
              <span className="ml-2 font-mono text-sm font-medium text-[#0071E3]">
                {data.pricing?.effectiveMonthlyLabel || '$14.97'}/mo
                {billingCycle === 'annual' ? ' (annual -20%)' : ''}
              </span>
            )}
          </h2>
          <p className="mt-0.5 text-xs text-[#6E6E73]">
            Free uses Upstash Redis (3 repos, 2 AI/day, 2 basic MCP tools, 3-day TTL). Pro uses NeonDB Postgres ($14.97/mo
            {data.foundingOffer
              ? ` · ${data.foundingOffer.available ? `${data.foundingOffer.remaining}/${data.foundingOffer.maxSubscribers} Founding spots at ${data.foundingOffer.priceLabel}/mo` : 'Founding sold out'}`
              : ''}
            , unlimited repos, 50 AI/day, 1,000 reports/day, all 8 MCP tools). Self-Host runs locally.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-black/[0.1] bg-[#F5F5F7] p-0.5 text-[11px]">
            {(['monthly', 'annual'] as const).map((cycle) => {
              const active = billingCycle === cycle;
              return (
                <button
                  key={cycle}
                  type="button"
                  disabled={saving}
                  onClick={() => updatePlan({ billingCycle: cycle })}
                  className={`relative rounded-full px-3 py-1 font-medium transition-colors ${
                    active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="hub-billing-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-full bg-white shadow-sm"
                    />
                  )}
                  <span className="relative z-10">
                    {cycle === 'monthly' ? 'Monthly' : `Annual -${ANNUAL_DISCOUNT_PERCENT}%`}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={testing}
            onClick={sendTestReport}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-black disabled:opacity-60"
          >
            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send Test Report
          </button>
        </div>
      </div>

      {/* Live Usage Meters */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
        {[
          { label: 'Connected Repos', q: data.quotas.projects },
          { label: 'AI Calls Today', q: data.quotas.dailyAiCalls },
          { label: 'Active API Keys', q: data.quotas.apiKeys },
          { label: 'Published Packages', q: data.quotas.publishedPackages },
          { label: 'Reports Today', q: data.quotas.dailyReports },
        ].map(({ label, q }) => {
          const pct = q.limit ? Math.min(100, Math.round((q.current / q.limit) * 100)) : 0;
          return (
            <div key={label} className="rounded-2xl border border-black/[0.06] bg-[#FBFBFD] p-3.5 last:col-span-2 sm:p-4 sm:last:col-span-1">
              <p className="text-[11px] font-medium text-[#6E6E73]">{label}</p>
              <p className="mt-1 font-mono text-lg font-semibold text-[#1D1D1F] tabular-nums">
                <Counter value={q.current} duration={0.65} bounce={0.2} motionBlur tabular />
                <span className="text-xs font-normal text-[#86868B]">
                  {q.limit === null ? ' / ∞' : (
                    <>
                      {' '}
                      / <Counter value={q.limit} duration={0.55} intro={false} />
                    </>
                  )}
                </span>
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06]">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: q.limit === null ? '12%' : `${Math.max(4, pct)}%` }}
                  transition={{ duration: 0.55, ease: EASE_APPLE }}
                  className={`h-full rounded-full ${
                    q.limit && pct >= 90 ? 'bg-[#D70015]' : 'bg-[#0071E3]'
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Tier Cards */}
      <div className="grid gap-3 md:grid-cols-3">
        {PLAN_LIST.map((plan) => {
          const Icon = iconForTier(plan.id);
          const active = data.plan.tier === plan.id;
          const computed = computePlanPrice(plan.id, billingCycle);
          const disabled =
            saving ||
            checkoutLoading ||
            (isSelfHostDeployment && plan.id !== 'selfhost') ||
            (!isSelfHostDeployment && plan.id === 'selfhost' && !canSimulateSwitch);
          return (
            <button
              key={plan.id}
              type="button"
              disabled={disabled}
              onClick={() => updatePlan({ tier: plan.id })}
              className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all disabled:opacity-60 ${
                active
                  ? 'border-[#0071E3] bg-[#F5F9FF] shadow-[0_1px_4px_rgba(0,113,227,0.12)]'
                  : 'border-black/[0.08] bg-white hover:border-black/[0.2]'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D1D1F]">
                  <Icon className="h-4 w-4 text-[#0071E3]" />
                  {plan.name}
                </span>
                {active && <Check className="h-4 w-4 text-[#0071E3]" />}
              </div>
              <span className="mt-1 font-mono text-xs text-[#6E6E73]">
                {computed.effectiveMonthlyLabel}
                {plan.id === 'selfhost' ? ' forever' : '/mo'}
                {plan.id === 'pro' && billingCycle === 'annual'
                  ? ` (${computed.annualTotalLabel}/yr · save ${computed.annualSavingsLabel})`
                  : ''}
              </span>
              <span className="mt-2 text-[11px] leading-snug text-[#6E6E73]">
                {plan.id === 'free'
                  ? 'Upstash Redis · 3 repos · 2 AI/day'
                  : plan.id === 'pro'
                    ? 'NeonDB Postgres · Unlimited · Full MCP'
                    : plan.reportingLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Feature Entitlement Status */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        {[
          { label: 'AI Batch Upgrade Planner', enabled: data.features?.aiBatchPlanner },
          { label: 'AI GitHub Auto-Install', enabled: data.features?.aiGitHubAutoInstall },
          { label: 'Full MCP Server (8/8 tools)', enabled: data.features?.mcpAdvancedTools },
        ].map((f) => (
          <div
            key={f.label}
            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
              f.enabled
                ? 'border-[#248A3D]/20 bg-[#F0FDF4] text-[#166534]'
                : 'border-black/[0.08] bg-[#FBFBFD] text-[#6E6E73]'
            }`}
          >
            <span className="font-medium">{f.label}</span>
            {f.enabled ? (
              <Sparkles className="h-3.5 w-3.5 text-[#248A3D]" />
            ) : (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold">
                <Lock className="h-3 w-3" />
                PRO
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Storage Backend & Billing Status */}
      <div className="flex flex-col gap-3 rounded-2xl border border-black/[0.06] bg-[#FBFBFD] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5 min-w-0">
          <p className="break-words text-xs font-semibold text-[#1D1D1F]">
            Active Storage: <span className="font-mono text-[#0071E3]">{data.plan.storageBackend || data.plan.reportingMode}</span>
          </p>
          <p className="text-[11px] text-[#6E6E73]">
            Upstash Redis: {data.envStatus.upstashConfigured ? 'Connected' : 'Not set'} · NeonDB Postgres:{' '}
            {data.envStatus.neonConfigured ? 'Connected' : 'Not set'} · Billing:{' '}
            {data.billing?.activeProvider && data.billing.activeProvider !== 'none'
              ? data.billing.activeProvider
              : canSimulateSwitch
                ? 'simulated (staging)'
                : 'Polar / Razorpay not configured'}
          </p>
        </div>

        {!isSelfHostDeployment && data.plan.tier !== 'pro' && (
          <div className="flex flex-wrap gap-2">
            {data.billing?.polarConfigured && (
              <button
                type="button"
                disabled={checkoutLoading}
                onClick={() => startCheckout('polar')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0077ED] disabled:opacity-60"
              >
                <CreditCard className="h-3.5 w-3.5" />
                Upgrade via Polar
              </button>
            )}
            {data.billing?.razorpayConfigured && (
              <button
                type="button"
                disabled={checkoutLoading}
                onClick={() => startCheckout('razorpay')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-1.5 text-xs font-medium text-white hover:bg-black disabled:opacity-60"
              >
                <CreditCard className="h-3.5 w-3.5" />
                Upgrade via Razorpay
              </button>
            )}
          </div>
        )}
      </div>

      {/* Promo / Coupon Redemption */}
      {!isSelfHostDeployment && data.plan.tier !== 'pro' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const trimmed = couponCode.trim();
            if (!trimmed) return;
            setCouponLoading(true);
            setMessage(null);
            try {
              const headers = await getAuthHeaders();
              const res = await fetch('/api/billing/redeem-coupon', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify({ code: trimmed }),
              });
              const json = (await res.json()) as {
                error?: string;
                label?: string;
                discountPercent?: number;
                remainingSpots?: number;
                maxRedemptions?: number;
              };
              if (!res.ok) {
                setMessage({ ok: false, text: json.error || 'Unable to apply coupon code.' });
              } else {
                setCouponCode('');
                setMessage({
                  ok: true,
                  text: `Coupon applied (${json.discountPercent ?? 100}% off — ${json.label || 'Pro unlocked'}). You now have full Pro access!`,
                });
                await loadPlan();
              }
            } catch {
              setMessage({ ok: false, text: 'Network error applying coupon code.' });
            } finally {
              setCouponLoading(false);
            }
          }}
          className="flex flex-col gap-2.5 rounded-2xl border border-black/[0.08] bg-white p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-[#1D1D1F] sm:shrink-0">
            <Tag className="h-4 w-4 text-[#0071E3]" />
            <span>Promo code</span>
          </div>
          <input
            type="text"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value)}
            placeholder="Enter coupon code"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-xl border border-black/[0.1] bg-[#F5F5F7] px-3.5 py-2 font-mono text-xs text-[#1D1D1F] placeholder:font-sans placeholder:text-[#86868B] focus:border-[#0071E3] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={couponLoading || !couponCode.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-black disabled:opacity-50"
          >
            {couponLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Apply
          </button>
        </form>
      )}

      {message && (
        <p
          role="status"
          className={`rounded-xl px-3.5 py-2 text-xs ${
            message.ok ? 'bg-[#F0FDF4] text-[#166534]' : 'bg-[#FFF5F5] text-[#A30010]'
          }`}
        >
          {message.text}
        </p>
      )}
    </section>
  );
};
