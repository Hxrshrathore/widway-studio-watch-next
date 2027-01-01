import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Privacy Policy — next-watch',
  description:
    'How next-watch handles manifests, local-only tinyasr voice transcription, import-specifier scanning, and workspace retention.',
};

export default function PrivacyRoutePage() {
  return <PublicStandalonePage route="privacy" />;
}
