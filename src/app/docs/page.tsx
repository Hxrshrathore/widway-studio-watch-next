import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Documentation — next-depwatcher',
  description:
    'Setup guide, CLI commands, withNextDepWatcher() Next.js plugin, hidden-dependency radar, MCP server setup, and self-hosting docs for next-depwatcher.',
};

export default function DocsRoutePage() {
  return <PublicStandalonePage route="docs" />;
}
