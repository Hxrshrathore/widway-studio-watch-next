import crypto from 'node:crypto';
import type { BillingCycle } from '../../src/shared/plans.ts';
import { isSimulatedBillingAllowed, timingSafeHexEqual, timingSafeStringEqual } from '../config.ts';

export type BillingProviderName = 'polar' | 'razorpay' | 'none';

export interface BillingStatus {
  activeProvider: BillingProviderName;
  polarConfigured: boolean;
  razorpayConfigured: boolean;
  simulatedBillingAllowed: boolean;
  missingPolarEnv: string[];
  missingRazorpayEnv: string[];
}

export function getBillingStatus(): BillingStatus {
  const missingPolarEnv: string[] = [];
  if (!process.env.POLAR_ACCESS_TOKEN?.trim()) missingPolarEnv.push('POLAR_ACCESS_TOKEN');
  if (!process.env.POLAR_WEBHOOK_SECRET?.trim()) missingPolarEnv.push('POLAR_WEBHOOK_SECRET');
  if (!process.env.POLAR_PRODUCT_ID_PRO_MONTHLY?.trim()) missingPolarEnv.push('POLAR_PRODUCT_ID_PRO_MONTHLY');
  if (!process.env.POLAR_PRODUCT_ID_PRO_ANNUAL?.trim()) missingPolarEnv.push('POLAR_PRODUCT_ID_PRO_ANNUAL');

  const missingRazorpayEnv: string[] = [];
  if (!process.env.RAZORPAY_KEY_ID?.trim()) missingRazorpayEnv.push('RAZORPAY_KEY_ID');
  if (!process.env.RAZORPAY_KEY_SECRET?.trim()) missingRazorpayEnv.push('RAZORPAY_KEY_SECRET');
  if (!process.env.RAZORPAY_WEBHOOK_SECRET?.trim()) missingRazorpayEnv.push('RAZORPAY_WEBHOOK_SECRET');
  if (!process.env.RAZORPAY_PLAN_ID_PRO_MONTHLY?.trim()) missingRazorpayEnv.push('RAZORPAY_PLAN_ID_PRO_MONTHLY');
  if (!process.env.RAZORPAY_PLAN_ID_PRO_ANNUAL?.trim()) missingRazorpayEnv.push('RAZORPAY_PLAN_ID_PRO_ANNUAL');

  const polarConfigured = missingPolarEnv.length === 0;
  const razorpayConfigured = missingRazorpayEnv.length === 0;

  const preferred = (process.env.BILLING_PROVIDER || '').trim().toLowerCase();
  let activeProvider: BillingProviderName = 'none';
  if (preferred === 'polar' && polarConfigured) activeProvider = 'polar';
  else if (preferred === 'razorpay' && razorpayConfigured) activeProvider = 'razorpay';
  else if (polarConfigured) activeProvider = 'polar';
  else if (razorpayConfigured) activeProvider = 'razorpay';

  return {
    activeProvider,
    polarConfigured,
    razorpayConfigured,
    simulatedBillingAllowed: isSimulatedBillingAllowed(),
    missingPolarEnv,
    missingRazorpayEnv,
  };
}

/**
 * Constant-time Razorpay webhook signature check (`x-razorpay-signature`).
 * Signature is hex HMAC-SHA256 of the raw request body using RAZORPAY_WEBHOOK_SECRET.
 */
export function verifyRazorpaySignature(rawBody: Buffer, signatureHeader: string | undefined, secret: string): boolean {
  if (!signatureHeader || !secret) return false;
  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeHexEqual(expectedHex, signatureHeader.trim());
}

/**
 * Constant-time Polar (Standard Webhooks) signature check.
 * Header format: `v1,<base64>` (may contain space-delimited rotated signatures).
 */
export function verifyPolarSignature(input: {
  rawBody: Buffer;
  webhookId: string | undefined;
  webhookTimestamp: string | undefined;
  webhookSignature: string | undefined;
  secret: string;
  toleranceSeconds?: number;
}): boolean {
  const { rawBody, webhookId, webhookTimestamp, webhookSignature, secret, toleranceSeconds = 300 } = input;
  if (!webhookId || !webhookTimestamp || !webhookSignature || !secret) return false;

  const tsNum = Number(webhookTimestamp);
  if (!Number.isFinite(tsNum)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > toleranceSeconds) return false;

  // Standard Webhooks secrets may carry a `whsec_` base64 prefix
  const keyBytes = secret.startsWith('whsec_')
    ? Buffer.from(secret.slice(6), 'base64')
    : Buffer.from(secret, 'utf8');

  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody.toString('utf8')}`;
  const expectedB64 = crypto.createHmac('sha256', keyBytes).update(signedContent).digest('base64');

  const candidates = webhookSignature.trim().split(/\s+/);
  for (const cand of candidates) {
    const [version, sig] = cand.split(',');
    if (version === 'v1' && sig && timingSafeStringEqual(expectedB64, sig)) {
      return true;
    }
  }
  return false;
}

export async function createPolarCheckoutSession(input: {
  userId: string;
  userEmail: string;
  billingCycle: BillingCycle;
  successUrl: string;
}): Promise<{ checkoutUrl: string; sessionId: string; provider: 'polar' }> {
  const token = process.env.POLAR_ACCESS_TOKEN?.trim();
  const productId =
    input.billingCycle === 'annual'
      ? process.env.POLAR_PRODUCT_ID_PRO_ANNUAL?.trim()
      : process.env.POLAR_PRODUCT_ID_PRO_MONTHLY?.trim();

  if (!token || !productId) {
    throw new Error('Polar billing is not fully configured. Set POLAR_ACCESS_TOKEN and POLAR_PRODUCT_ID_PRO_* env vars.');
  }

  const baseUrl =
    process.env.POLAR_SERVER === 'sandbox' ? 'https://sandbox-api.polar.sh' : 'https://api.polar.sh';

  const res = await fetch(`${baseUrl}/v1/checkouts/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      products: [productId],
      customer_email: input.userEmail,
      success_url: input.successUrl,
      metadata: {
        userId: input.userId,
        billingCycle: input.billingCycle,
      },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as { id?: string; url?: string; detail?: string };
  if (!res.ok || !data.url || !data.id) {
    throw new Error(data.detail || `Polar checkout creation failed (${res.status}).`);
  }

  return { checkoutUrl: data.url, sessionId: data.id, provider: 'polar' };
}

export async function createRazorpaySubscriptionCheckout(input: {
  userId: string;
  userEmail: string;
  billingCycle: BillingCycle;
}): Promise<{ checkoutUrl: string; subscriptionId: string; provider: 'razorpay' }> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  const planId =
    input.billingCycle === 'annual'
      ? process.env.RAZORPAY_PLAN_ID_PRO_ANNUAL?.trim()
      : process.env.RAZORPAY_PLAN_ID_PRO_MONTHLY?.trim();

  if (!keyId || !keySecret || !planId) {
    throw new Error('Razorpay billing is not fully configured. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_PLAN_ID_PRO_*.');
  }

  const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;
  const res = await fetch('https://api.razorpay.com/v1/subscriptions', {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      plan_id: planId,
      total_count: input.billingCycle === 'annual' ? 10 : 120,
      customer_notify: 1,
      notes: {
        userId: input.userId,
        email: input.userEmail,
        billingCycle: input.billingCycle,
      },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    short_url?: string;
    error?: { description?: string };
  };
  if (!res.ok || !data.id || !data.short_url) {
    throw new Error(data.error?.description || `Razorpay subscription creation failed (${res.status}).`);
  }

  return { checkoutUrl: data.short_url, subscriptionId: data.id, provider: 'razorpay' };
}
