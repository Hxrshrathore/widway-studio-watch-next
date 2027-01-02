import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Privacy Policy — next-depwatcher',
  description:
    'How next-depwatcher handles manifests, local-only tinyasr voice transcription, import-specifier scanning, and workspace retention.',
};

export default function PrivacyRoutePage() {
  return <PublicStandalonePage route="privacy" />;
}
