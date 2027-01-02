import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Shipping & Delivery Policy — next-depwatcher',
  description:
    'Digital SaaS delivery policy for next-depwatcher — no physical goods shipped, instant electronic account activation.',
};

export default function ShippingRoutePage() {
  return <PublicStandalonePage route="shipping" />;
}
