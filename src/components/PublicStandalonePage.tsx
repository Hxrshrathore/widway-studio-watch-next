'use client';

import React, { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getPublicRouteUrl, type PublicPageId, type PublicRoute } from '@/src/shared/publicPages';
import { PublicShell } from './PublicShell';
import { DocsPage } from './DocsPage';
import { WatchyMascot } from './WatchyMascot';
import { PricingPage } from './public/PricingPage';
import { ChangelogPage } from './public/ChangelogPage';
import { SecurityPage } from './public/SecurityPage';
import { PrivacyPage } from './public/PrivacyPage';
import { TermsPage } from './public/TermsPage';
import { RefundPage } from './public/RefundPage';
import { ShippingPage } from './public/ShippingPage';
import { ContactPage } from './public/ContactPage';
import { LicensePage } from './public/LicensePage';
import { FaqPage } from './public/FaqPage';

type StandaloneRoute = Exclude<PublicPageId, 'registry' | 'mcp'> | 'docs';

export function PublicStandalonePage({ route }: { route: StandaloneRoute }) {
  const router = useRouter();

  const onNavigate = useCallback(
    (next: PublicRoute) => {
      router.push(getPublicRouteUrl(next));
    },
    [router]
  );

  const onSignIn = useCallback(() => {
    router.push('/?view=login');
  }, [router]);

  const onExploreDemo = useCallback(() => {
    router.push('/?view=overview');
  }, [router]);

  const onOpenHub = useCallback(() => {
    router.push('/?view=hub');
  }, [router]);

  return (
    <PublicShell
      activeRoute={route}
      onNavigate={onNavigate}
      onSignIn={onSignIn}
      onGetStarted={onSignIn}
      onExploreDemo={onExploreDemo}
    >
      {route === 'docs' && <DocsPage onOpenHub={onOpenHub} />}
      {route === 'pricing' && (
        <PricingPage onNavigate={onNavigate} onGetStarted={onSignIn} />
      )}
      {route === 'changelog' && <ChangelogPage onNavigate={onNavigate} />}
      {route === 'security' && <SecurityPage />}
      {route === 'privacy' && <PrivacyPage />}
      {route === 'terms' && <TermsPage onNavigate={onNavigate} />}
      {route === 'refund' && <RefundPage onNavigate={onNavigate} />}
      {route === 'shipping' && <ShippingPage onNavigate={onNavigate} />}
      {route === 'contact' && <ContactPage onNavigate={onNavigate} />}
      {route === 'license' && <LicensePage />}
      {route === 'faq' && <FaqPage onNavigate={onNavigate} />}
      <WatchyMascot
        context={route}
        onNavigate={onNavigate}
        onSignIn={onSignIn}
      />
    </PublicShell>
  );
}
