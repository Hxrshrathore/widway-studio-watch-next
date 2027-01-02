import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'MIT License — next-depwatcher',
  description: 'Open-source MIT license terms for next-depwatcher by Hxrshrathore.',
};

export default function LicenseRoutePage() {
  return <PublicStandalonePage route="license" />;
}
