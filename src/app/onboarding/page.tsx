import type { Metadata } from 'next';
import { OnboardingFlow } from '@/src/components/OnboardingFlow';

export const metadata: Metadata = {
  title: 'Workspace Setup — next-depwatcher',
  description:
    'Guided step-by-step setup to connect GitHub repositories, configure vulnerability alerts, and generate your first next-depwatcher CLI API key.',
};

export default function OnboardingPage() {
  return <OnboardingFlow />;
}
