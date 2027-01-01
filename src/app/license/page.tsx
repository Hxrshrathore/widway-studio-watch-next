import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'MIT License — next-watch',
  description: 'Open-source MIT license terms for @wideway-studio/next-watch by Wideway Studio.',
};

export default function LicenseRoutePage() {
  return <PublicStandalonePage route="license" />;
}
