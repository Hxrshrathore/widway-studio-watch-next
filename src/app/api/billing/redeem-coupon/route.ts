import { NextResponse } from 'next/server';
import {
  claimCouponSpot,
  getLiveFoundingOfferStatus,
  matchCouponCode,
  rollbackCouponSpot,
} from '@/server/coupons.ts';
import { getUserPlan, updateUserPlan } from '@/server/hub.ts';
import { enforceRateLimit, parseJsonBody, requireCaller } from '@/server/http.ts';
import { computePlanPrice } from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'coupon', limit: 10, windowSeconds: 60 });
  if (limited) return limited;

  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  const body = await parseJsonBody<{ code?: unknown }>(req);
  const rawCode = typeof body.code === 'string' ? body.code : '';
  if (!rawCode.trim()) {
    return NextResponse.json({ error: 'Please enter a coupon code.' }, { status: 400 });
  }

  const coupon = matchCouponCode(rawCode);
  if (!coupon) {
    return NextResponse.json({ error: 'Invalid or expired coupon code.' }, { status: 404 });
  }

  const currPlan = await getUserPlan(caller.uid);
  if (currPlan.tier === 'pro' && currPlan.billingProvider === 'coupon') {
    return NextResponse.json(
      { error: 'You have already redeemed a promo coupon on this account.' },
      { status: 409 }
    );
  }
  if (
    currPlan.tier === 'pro' &&
    currPlan.status === 'active' &&
    (currPlan.billingProvider === 'polar' || currPlan.billingProvider === 'razorpay')
  ) {
    return NextResponse.json(
      { error: 'This account already has an active paid Pro subscription.' },
      { status: 409 }
    );
  }

  const claim = await claimCouponSpot({
    coupon,
    userId: caller.uid,
    email: caller.email,
  });

  if (claim.status === 'already_redeemed') {
    return NextResponse.json(
      { error: 'You have already redeemed this coupon.' },
      { status: 409 }
    );
  }

  if (claim.status === 'exhausted') {
    return NextResponse.json(
      {
        error: `This coupon has reached its global limit of ${coupon.maxRedemptions} users.`,
        maxRedemptions: coupon.maxRedemptions,
        remainingSpots: 0,
      },
      { status: 410 }
    );
  }

  try {
    const updated = await updateUserPlan(caller.uid, {
      tier: 'pro',
      billingCycle: 'monthly',
      status: 'active',
      billingProvider: 'coupon',
      currentPeriodEnd: null,
      email: caller.email,
    });
    const remainingSpots = Math.max(0, coupon.maxRedemptions - claim.totalAfter);
    return NextResponse.json({
      ok: true,
      label: coupon.label,
      discountPercent: coupon.discountPercent,
      maxRedemptions: coupon.maxRedemptions,
      claimedCount: claim.totalAfter,
      remainingSpots,
      plan: updated,
      pricing: computePlanPrice(updated.tier, updated.billingCycle),
      foundingOffer: await getLiveFoundingOfferStatus(),
    });
  } catch (err) {
    await rollbackCouponSpot(coupon.id, caller.uid, claim.storage);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to apply coupon right now.' },
      { status: 500 }
    );
  }
}
