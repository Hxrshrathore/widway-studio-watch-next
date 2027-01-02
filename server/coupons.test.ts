import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFoundingOfferStatus,
  matchCouponCode,
  redeemCouponInMemory,
  type LocalCouponRedemption,
} from './coupons.ts';

test('matchCouponCode validates homie-edition case-insensitively and rejects invalid codes', () => {
  const matched = matchCouponCode('  Homie-Edition ');
  assert.ok(matched);
  assert.equal(matched.discountPercent, 100);
  assert.equal(matched.maxRedemptions, 10);

  assert.equal(matchCouponCode('wrong-code'), null);
  assert.equal(matchCouponCode(''), null);
  assert.equal(matchCouponCode('homie-edition-extra'), null);
});

test('redeemCouponInMemory enforces strict global max 10 unique users and blocks duplicates', () => {
  let list: LocalCouponRedemption[] = [];

  for (let i = 1; i <= 10; i++) {
    const res = redeemCouponInMemory(list, {
      couponId: 'homie_v2',
      userId: `u_${i}`,
      email: `u${i}@example.com`,
      discountPercent: 100,
      maxRedemptions: 10,
    });
    assert.equal(res.status, 'redeemed');
    if (res.status === 'redeemed') {
      assert.equal(res.totalAfter, i);
      list = res.nextList;
    }
  }

  // Same user cannot redeem twice
  const dup = redeemCouponInMemory(list, {
    couponId: 'homie_v2',
    userId: 'u_3',
    email: 'u3@example.com',
    discountPercent: 100,
    maxRedemptions: 10,
  });
  assert.equal(dup.status, 'already_redeemed');

  // 11th distinct user is rejected globally
  const eleventh = redeemCouponInMemory(list, {
    couponId: 'homie_v2',
    userId: 'u_11',
    email: 'u11@example.com',
    discountPercent: 100,
    maxRedemptions: 10,
  });
  assert.equal(eleventh.status, 'exhausted');
  assert.equal(eleventh.total, 10);
});

test('computeFoundingOfferStatus clamps live counts and flips availability at 25', () => {
  const fresh = computeFoundingOfferStatus(0);
  assert.equal(fresh.remaining, 25);
  assert.equal(fresh.claimed, 0);
  assert.equal(fresh.available, true);

  const partial = computeFoundingOfferStatus(7);
  assert.equal(partial.remaining, 18);
  assert.equal(partial.claimed, 7);
  assert.equal(partial.available, true);

  const soldOut = computeFoundingOfferStatus(28);
  assert.equal(soldOut.remaining, 0);
  assert.equal(soldOut.claimed, 25);
  assert.equal(soldOut.available, false);
  assert.equal(soldOut.badge, 'Sold out');
});
