import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Cancellation & Refund Policy — next-depwatcher',
  description:
    'Subscription cancellation terms, 7-day refund eligibility, and 5–7 business day processing timeline for next-depwatcher Pro.',
};

export default function RefundRoutePage() {
  return <PublicStandalonePage route="refund" />;
}
