import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { updateUserPlan } from '@/server/hub.ts';
import { verifyRazorpaySignature } from '@/server/storage/billing.ts';
import { neonDeleteBillingEvent, neonFindUserByProviderSubscription, neonRecordBillingEvent } from '@/server/storage/neon.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';
  if (!secret) {
    return NextResponse.json({ error: 'RAZORPAY_WEBHOOK_SECRET is not configured.' }, { status: 503 });
  }

  const rawBody = Buffer.from(await req.arrayBuffer());
  const sig = req.headers.get('x-razorpay-signature') || undefined;
  if (!verifyRazorpaySignature(rawBody, sig, secret)) {
    return NextResponse.json({ error: 'Invalid Razorpay webhook signature.' }, { status: 401 });
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Malformed webhook JSON.' }, { status: 400 });
  }

  const eventType = String(event.event || 'unknown');
  const eventIdHeader = req.headers.get('x-razorpay-event-id') || '';
  const subEntity = (event.payload as { subscription?: { entity?: Record<string, unknown> } } | undefined)?.subscription?.entity;
  const eventId = eventIdHeader || `${eventType}:${String(subEntity?.id || '')}:${String(event.created_at || Date.now())}`;

  let fresh = false;
  try {
    fresh = await neonRecordBillingEvent({
      id: `bev_${crypto.randomBytes(8).toString('hex')}`,
      provider: 'razorpay',
      eventId,
      eventType,
      payload: event,
    });
  } catch (err) {
    console.error('Razorpay billing event persistence failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'Unable to record billing event. Retry later.' }, { status: 500 });
  }
  if (!fresh) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const subId = typeof subEntity?.id === 'string' ? subEntity.id : null;
  const notes = (subEntity?.notes && typeof subEntity.notes === 'object' ? subEntity.notes : {}) as Record<string, unknown>;
  let userId = typeof notes.userId === 'string' ? notes.userId : null;
  if (!userId && subId) {
    userId = await neonFindUserByProviderSubscription('razorpay', subId).catch(() => null);
  }

  if (userId) {
    const cycle = notes.billingCycle === 'annual' ? 'annual' : 'monthly';
    const periodEnd =
      typeof subEntity?.current_end === 'number'
        ? new Date(subEntity.current_end * 1000).toISOString()
        : null;

    try {
      if (eventType === 'subscription.activated' || eventType === 'subscription.charged' || eventType === 'subscription.resumed') {
        await updateUserPlan(userId, {
          tier: 'pro',
          billingCycle: cycle,
          status: 'active',
          billingProvider: 'razorpay',
          providerSubscriptionId: subId,
          providerCustomerId: typeof subEntity?.customer_id === 'string' ? subEntity.customer_id : null,
          currentPeriodEnd: periodEnd,
          email: typeof notes.email === 'string' ? notes.email : undefined,
        });
      } else if (eventType === 'subscription.cancelled' || eventType === 'subscription.completed' || eventType === 'subscription.expired') {
        await updateUserPlan(userId, {
          tier: 'free',
          status: eventType === 'subscription.cancelled' ? 'canceled' : 'expired',
          billingProvider: 'razorpay',
          providerSubscriptionId: subId,
          currentPeriodEnd: periodEnd,
        });
      } else if (eventType === 'subscription.halted' || eventType === 'subscription.pending') {
        await updateUserPlan(userId, {
          status: 'past_due',
          billingProvider: 'razorpay',
          providerSubscriptionId: subId,
        });
      }
    } catch (err) {
      await neonDeleteBillingEvent('razorpay', eventId).catch(() => {});
      console.error('Razorpay subscription update failed:', err instanceof Error ? err.message : err);
      return NextResponse.json({ error: 'Unable to apply subscription update. Retry later.' }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true, eventType });
}
