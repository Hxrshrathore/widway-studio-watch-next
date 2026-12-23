'use client';

import dynamic from 'next/dynamic';

const App = dynamic(() => import('../App'), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F5F7] text-sm text-[#6E6E73]">
      Loading next-watch…
    </div>
  ),
});

export function AppClient() {
  return <App />;
}
