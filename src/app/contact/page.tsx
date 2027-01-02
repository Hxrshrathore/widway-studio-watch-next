import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Contact Us — next-depwatcher',
  description:
    'Contact Harsh Rathore (Hxrshrathore) for next-depwatcher billing, support, refunds, or security inquiries.',
};

export default function ContactRoutePage() {
  return <PublicStandalonePage route="contact" />;
}
