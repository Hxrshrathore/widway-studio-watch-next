import type { Metadata } from 'next';
import { OnboardingFlow } from '@/src/components/OnboardingFlow';

export const metadata: Metadata = {
  title: 'Workspace Setup — next-watch',
  description:
    'Guided step-by-step setup to connect GitHub repositories, configure vulnerability alerts, and generate your first next-watch CLI API key.',
};

export default function OnboardingPage() {
  return <OnboardingFlow />;
}
