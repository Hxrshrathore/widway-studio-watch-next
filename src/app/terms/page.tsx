import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Terms of Service — next-depwatcher',
  description: 'Terms of service for next-depwatcher and next-depwatcher by Hxrshrathore.',
};

export default function TermsRoutePage() {
  return <PublicStandalonePage route="terms" />;
}
