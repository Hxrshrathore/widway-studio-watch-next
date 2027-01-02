import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'FAQ & Support — next-depwatcher',
  description:
    'Frequently asked questions about next-depwatcher hidden-dependency scanning, pricing, MCP server setup, and self-hosting.',
};

export default function FaqRoutePage() {
  return <PublicStandalonePage route="faq" />;
}
