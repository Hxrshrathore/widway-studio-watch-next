import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Terms of Service — next-watch',
  description: 'Terms of service for next-watch and @wideway-studio/next-watch by Wideway Studio.',
};

export default function TermsRoutePage() {
  return <PublicStandalonePage route="terms" />;
}
