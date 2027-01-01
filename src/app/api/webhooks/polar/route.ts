import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { updateUserPlan } from '@/server/hub.ts';
import { verifyPolarSignature } from '@/server/storage/billing.ts';
import { neonDeleteBillingEvent, neonFindUserByProviderSubscription, neonRecordBillingEvent } from '@/server/storage/neon.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const secret = process.env.POLAR_WEBHOOK_SECRET?.trim() || '';
  if (!secret) {
    return NextResponse.json({ error: 'POLAR_WEBHOOK_SECRET is not configured.' }, { status: 503 });
  }

  const rawBody = Buffer.from(await req.arrayBuffer());
  const webhookId = req.headers.get('webhook-id') || undefined;
  const webhookTimestamp = req.headers.get('webhook-timestamp') || undefined;
  const webhookSignature = req.headers.get('webhook-signature') || undefined;

  if (!verifyPolarSignature({ rawBody, webhookId, webhookTimestamp, webhookSignature, secret })) {
    return NextResponse.json({ error: 'Invalid Polar webhook signature.' }, { status: 401 });
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Malformed webhook JSON.' }, { status: 400 });
  }

  const eventType = String(event.type || 'unknown');
  const data = (event.data && typeof event.data === 'object' ? event.data : {}) as Record<string, unknown>;
  const eventId = webhookId || `${eventType}:${String(data.id || Date.now())}`;

  let fresh = false;
  try {
    fresh = await neonRecordBillingEvent({
      id: `bev_${crypto.randomBytes(8).toString('hex')}`,
      provider: 'polar',
      eventId,
      eventType,
      payload: event,
    });
  } catch (err) {
    console.error('Polar billing event persistence failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'Unable to record billing event. Retry later.' }, { status: 500 });
  }
  if (!fresh) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const subId =
    eventType === 'order.paid'
      ? (typeof data.subscription_id === 'string' ? data.subscription_id : null)
      : (typeof data.id === 'string' ? data.id : null);
  const metadata = (data.metadata && typeof data.metadata === 'object' ? data.metadata : {}) as Record<string, unknown>;
  let userId = typeof metadata.userId === 'string' ? metadata.userId : null;
  if (!userId && subId) {
    userId = await neonFindUserByProviderSubscription('polar', subId).catch(() => null);
  }

  if (userId) {
    const cycle =
      metadata.billingCycle === 'annual' || data.recurring_interval === 'year' ? 'annual' : 'monthly';
    const periodEnd = typeof data.current_period_end === 'string' ? data.current_period_end : null;
    const customerId = typeof data.customer_id === 'string' ? data.customer_id : null;
    const customerEmail = typeof data.customer_email === 'string' ? data.customer_email : undefined;

    try {
      if (eventType === 'subscription.active' || eventType === 'subscription.uncanceled' || eventType === 'order.paid') {
        await updateUserPlan(userId, {
          tier: 'pro',
          billingCycle: cycle,
          status: 'active',
          billingProvider: 'polar',
          providerCustomerId: customerId,
          providerSubscriptionId: subId,
          currentPeriodEnd: periodEnd,
          email: customerEmail,
        });
      } else if (eventType === 'subscription.updated') {
        const subStatus = String(data.status || '');
        if (subStatus === 'active' || subStatus === 'trialing') {
          await updateUserPlan(userId, {
            tier: 'pro',
            billingCycle: cycle,
            status: subStatus,
            billingProvider: 'polar',
            providerCustomerId: customerId,
            providerSubscriptionId: subId,
            currentPeriodEnd: periodEnd,
            email: customerEmail,
          });
        } else if (subStatus === 'past_due') {
          await updateUserPlan(userId, {
            status: 'past_due',
            billingProvider: 'polar',
            providerSubscriptionId: subId,
          });
        }
      } else if (eventType === 'subscription.canceled' || eventType === 'subscription.revoked') {
        await updateUserPlan(userId, {
          tier: eventType === 'subscription.revoked' ? 'free' : undefined,
          status: 'canceled',
          billingProvider: 'polar',
          providerSubscriptionId: subId,
          currentPeriodEnd: periodEnd,
        });
      }
    } catch (err) {
      await neonDeleteBillingEvent('polar', eventId).catch(() => {});
      console.error('Polar subscription update failed:', err instanceof Error ? err.message : err);
      return NextResponse.json({ error: 'Unable to apply subscription update. Retry later.' }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true, eventType });
}
