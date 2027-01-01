import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Security Policy — next-watch',
  description:
    'Zero-script static scanning, SHA-256 API key hashing, isolated multi-tenant storage, and supported version policy for next-watch.',
};

export default function SecurityRoutePage() {
  return <PublicStandalonePage route="security" />;
}
