import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Changelog — next-watch',
  description:
    'Release history for @wideway-studio/next-watch including CLI updates, security fixes, CVSS v3.1 scoring, and local tinyasr speech-to-text.',
};

export default function ChangelogRoutePage() {
  return <PublicStandalonePage route="changelog" />;
}
