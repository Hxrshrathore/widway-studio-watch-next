'use client';

import dynamic from 'next/dynamic';
import { BootSplashScreen } from './BootSplashScreen';

const App = dynamic(() => import('../App'), {
  ssr: false,
  loading: () => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const v = p.get('view');
      if (p.get('cli_code') || v === 'login') {
        return <BootSplashScreen mode="login" loop />;
      }
      if (
        v === 'hub' ||
        v === 'overview' ||
        v === 'graph' ||
        v === 'findings' ||
        v === 'compare' ||
        v === 'metrics'
      ) {
        return <BootSplashScreen mode="dashboard" loop />;
      }
    }
    return <div className="min-h-dvh bg-[#F5F5F7] dark:bg-[#0F1013]" aria-hidden="true" />;
  },
});

export function AppClient() {
  return <App />;
}
