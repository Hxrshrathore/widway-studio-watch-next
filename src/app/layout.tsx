import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@/src/components/Providers';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5F5F7' },
    { media: '(prefers-color-scheme: dark)', color: '#0F1013' },
  ],
};

export const metadata: Metadata = {
  title: 'next-depwatcher — Coming Soon | by Hxrshrathore',
  description:
    'next-depwatcher (next-depwatcher.website) — zero-script npm & Next.js dependency observatory with 3D graph inspection, hidden-dependency radar, MCP server, and AI upgrade paths. Maintained by Hxrshrathore.',
  icons: {
    icon: [{ url: '/logo.svg', type: 'image/svg+xml' }],
  },
  openGraph: {
    title: 'next-depwatcher — Coming Soon | by Hxrshrathore',
    description:
      'Zero-script npm & Next.js dependency observatory at https://next-depwatcher.website maintained by Hxrshrathore (https://github.com/Hxrshrathore). Public npmjs.com v2.0.0 release coming soon.',
    url: 'https://next-depwatcher.website/',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
  },
};

const themeInitScript = `
(function () {
  try {
    var saved = localStorage.getItem('widway_theme_v1');
    var dark =
      saved === 'dark' ||
      (saved !== 'light' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,400&family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        suppressHydrationWarning
        className="bg-[#F5F5F7] text-[#1D1D1F] antialiased selection:bg-[#0071E3]/20 selection:text-[#1D1D1F]"
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
