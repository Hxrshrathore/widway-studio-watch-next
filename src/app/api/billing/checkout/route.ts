import { NextResponse } from 'next/server';
import { isSelfHostMode } from '@/server/config.ts';
import { enforceRateLimit, getRequestOrigin, parseJsonBody, requireCaller } from '@/server/http.ts';
import {
  createPolarCheckoutSession,
  createRazorpaySubscriptionCheckout,
  getBillingStatus,
} from '@/server/storage/billing.ts';
import { normalizeBillingCycle } from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'auth', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  if (isSelfHostMode()) {
    return NextResponse.json({ error: 'Self-Host mode already unlocks all features without billing.' }, { status: 400 });
  }

  const body = await parseJsonBody<{ billingCycle?: unknown; provider?: unknown }>(req);
  const billingCycle = normalizeBillingCycle(body.billingCycle);
  const status = getBillingStatus();
  const requested =
    body.provider === 'polar' || body.provider === 'razorpay' ? body.provider : status.activeProvider;

  if (requested === 'none') {
    return NextResponse.json(
      {
        error: 'No billing provider is configured yet. Set Polar (POLAR_*) or Razorpay (RAZORPAY_*) environment variables.',
        billing: status,
      },
      { status: 503 }
    );
  }

  try {
    if (requested === 'polar') {
      if (!status.polarConfigured) {
        return NextResponse.json(
          { error: `Polar is missing env vars: ${status.missingPolarEnv.join(', ')}`, billing: status },
          { status: 503 }
        );
      }
      const session = await createPolarCheckoutSession({
        userId: caller.uid,
        userEmail: caller.email,
        billingCycle,
        successUrl: `${getRequestOrigin(req)}/?view=hub&billing=success`,
      });
      return NextResponse.json(session);
    }

    if (!status.razorpayConfigured) {
      return NextResponse.json(
        { error: `Razorpay is missing env vars: ${status.missingRazorpayEnv.join(', ')}`, billing: status },
        { status: 503 }
      );
    }
    const subscription = await createRazorpaySubscriptionCheckout({
      userId: caller.uid,
      userEmail: caller.email,
      billingCycle,
    });
    return NextResponse.json(subscription);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to start checkout.' },
      { status: 502 }
    );
  }
}
