import type { Metadata } from 'next';
import { PublicStandalonePage } from '@/src/components/PublicStandalonePage';

export const metadata: Metadata = {
  title: 'Documentation — next-watch',
  description:
    'Setup guide, CLI commands, withWidway() Next.js plugin, hidden-dependency radar, MCP server setup, and self-hosting docs for @wideway-studio/next-watch.',
};

export default function DocsRoutePage() {
  return <PublicStandalonePage route="docs" />;
}
