import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Pricing & Tiers — next-depwatcher',
  description:
    'Compare Free, Pro ($14.97/mo with 20% annual discount), and Self-Host plans for next-depwatcher dependency security and MCP server access.',
};

export default function PricingRoutePage() {
  return <PublicStandalonePage route="pricing" />;
}
