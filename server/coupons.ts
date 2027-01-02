import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { FOUNDING_DEVELOPER_OFFER } from '../src/shared/plans.ts';
import { isNeonConfigured, isSelfHostMode } from './config.ts';
import {
  neonCountFoundingSubscribers,
  neonRedeemCouponAtomic,
  neonRollbackCouponRedemption,
} from './storage/neon.ts';

export interface ServerCouponDef {
  id: string;
  codeHashSha256: string;
  discountPercent: number;
  maxRedemptions: number;
  label: string;
}

export interface LiveFoundingOfferStatus {
  label: string;
  priceMonthly: number;
  priceLabel: string;
  regularPriceMonthly: number;
  regularPriceLabel: string;
  maxSubscribers: number;
  claimed: number;
  remaining: number;
  available: boolean;
  badge: string;
  note: string;
}

export interface LocalCouponRedemption {
  couponId: string;
  userId: string;
  email: string;
  discountPercent: number;
  redeemedAt: string;
}

const LOCAL_COUPONS_PATH = path.resolve(process.cwd(), '.cache', 'widway_coupons.json');

// SHA-256 hash stored server-side so plaintext promo codes never appear in client bundles or public responses.
const DEFAULT_HOMIE_CODE_HASH = 'aa073613f2fa679ca45d5e1c12168ae3a48d3261e858818fa043e1842bc4896f';

export function normalizeCouponCode(raw: string): string {
  return raw.trim().toLowerCase();
}

export function hashCouponCode(raw: string): string {
  return crypto.createHash('sha256').update(normalizeCouponCode(raw)).digest('hex');
}

export function timingSafeHexEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

export function getConfiguredCoupons(): ServerCouponDef[] {
  const envOverride = process.env.COUPON_HOMIE_CODE?.trim();
  const homieHash = envOverride ? hashCouponCode(envOverride) : DEFAULT_HOMIE_CODE_HASH;
  return [
    {
      id: 'homie_v2',
      codeHashSha256: homieHash,
      discountPercent: 100,
      maxRedemptions: 10,
      label: 'Homie Edition (100% off Pro)',
    },
  ];
}

export function matchCouponCode(
  rawCode: string,
  coupons: readonly ServerCouponDef[] = getConfiguredCoupons()
): ServerCouponDef | null {
  const normalized = normalizeCouponCode(rawCode);
  if (!normalized || normalized.length > 64) return null;
  const candidateHash = hashCouponCode(normalized);
  for (const coupon of coupons) {
    if (timingSafeHexEquals(candidateHash, coupon.codeHashSha256)) {
      return coupon;
    }
  }
  return null;
}

export function computeFoundingOfferStatus(claimedRaw: number): LiveFoundingOfferStatus {
  const max = FOUNDING_DEVELOPER_OFFER.maxSubscribers;
  const claimed = Math.max(0, Math.min(max, Math.floor(Number.isFinite(claimedRaw) ? claimedRaw : 0)));
  const remaining = Math.max(0, max - claimed);
  return {
    label: FOUNDING_DEVELOPER_OFFER.label,
    priceMonthly: FOUNDING_DEVELOPER_OFFER.priceMonthly,
    priceLabel: FOUNDING_DEVELOPER_OFFER.priceLabel,
    regularPriceMonthly: FOUNDING_DEVELOPER_OFFER.regularPriceMonthly,
    regularPriceLabel: FOUNDING_DEVELOPER_OFFER.regularPriceLabel,
    maxSubscribers: max,
    claimed,
    remaining,
    available: remaining > 0,
    badge: remaining > 0 ? FOUNDING_DEVELOPER_OFFER.badge : 'Sold out',
    note: FOUNDING_DEVELOPER_OFFER.note,
  };
}

export async function getLiveFoundingOfferStatus(): Promise<LiveFoundingOfferStatus> {
  if (!isSelfHostMode() && isNeonConfigured()) {
    try {
      const claimed = await neonCountFoundingSubscribers();
      return computeFoundingOfferStatus(claimed);
    } catch {
      return computeFoundingOfferStatus(0);
    }
  }
  return computeFoundingOfferStatus(0);
}

function readLocalRedemptions(): LocalCouponRedemption[] {
  try {
    if (!fs.existsSync(LOCAL_COUPONS_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(LOCAL_COUPONS_PATH, 'utf8'));
    return Array.isArray(parsed) ? (parsed as LocalCouponRedemption[]) : [];
  } catch {
    return [];
  }
}

function writeLocalRedemptions(list: LocalCouponRedemption[]): void {
  fs.mkdirSync(path.dirname(LOCAL_COUPONS_PATH), { recursive: true });
  fs.writeFileSync(LOCAL_COUPONS_PATH, JSON.stringify(list, null, 2), 'utf8');
}

export function redeemCouponInMemory(
  list: LocalCouponRedemption[],
  input: {
    couponId: string;
    userId: string;
    email: string;
    discountPercent: number;
    maxRedemptions: number;
  }
):
  | { status: 'redeemed'; totalAfter: number; nextList: LocalCouponRedemption[] }
  | { status: 'already_redeemed'; total: number; nextList: LocalCouponRedemption[] }
  | { status: 'exhausted'; total: number; nextList: LocalCouponRedemption[] } {
  const existingForCoupon = list.filter((r) => r.couponId === input.couponId);
  if (existingForCoupon.some((r) => r.userId === input.userId)) {
    return { status: 'already_redeemed', total: existingForCoupon.length, nextList: list };
  }
  if (existingForCoupon.length >= input.maxRedemptions) {
    return { status: 'exhausted', total: existingForCoupon.length, nextList: list };
  }
  const nextList: LocalCouponRedemption[] = [
    ...list,
    {
      couponId: input.couponId,
      userId: input.userId,
      email: input.email,
      discountPercent: input.discountPercent,
      redeemedAt: new Date().toISOString(),
    },
  ];
  return { status: 'redeemed', totalAfter: existingForCoupon.length + 1, nextList };
}

export async function claimCouponSpot(input: {
  coupon: ServerCouponDef;
  userId: string;
  email: string;
}): Promise<
  | { status: 'redeemed'; totalAfter: number; storage: 'neon' | 'local' }
  | { status: 'already_redeemed'; total: number; storage: 'neon' | 'local' }
  | { status: 'exhausted'; total: number; storage: 'neon' | 'local' }
> {
  if (!isSelfHostMode() && isNeonConfigured()) {
    const res = await neonRedeemCouponAtomic({
      couponId: input.coupon.id,
      userId: input.userId,
      email: input.email,
      discountPercent: input.coupon.discountPercent,
      maxRedemptions: input.coupon.maxRedemptions,
    });
    return { ...res, storage: 'neon' };
  }

  const curr = readLocalRedemptions();
  const res = redeemCouponInMemory(curr, {
    couponId: input.coupon.id,
    userId: input.userId,
    email: input.email,
    discountPercent: input.coupon.discountPercent,
    maxRedemptions: input.coupon.maxRedemptions,
  });
  if (res.status === 'redeemed') {
    writeLocalRedemptions(res.nextList);
  }
  return res.status === 'redeemed'
    ? { status: 'redeemed', totalAfter: res.totalAfter, storage: 'local' }
    : { status: res.status, total: res.total, storage: 'local' };
}

export async function rollbackCouponSpot(
  couponId: string,
  userId: string,
  storage: 'neon' | 'local'
): Promise<void> {
  if (storage === 'neon') {
    await neonRollbackCouponRedemption(couponId, userId).catch(() => {});
    return;
  }
  const curr = readLocalRedemptions();
  writeLocalRedemptions(curr.filter((r) => !(r.couponId === couponId && r.userId === userId)));
}
