export type DocsTabId = 'guide' | 'selfhost';
export type LlmAgentTarget = 'claude-code' | 'cursor' | 'codex' | 'google-antigravity' | 'generic';

export interface DocsLlmPromptOptions {
  tab: DocsTabId;
  registryUrl: string;
  serverOrigin: string;
  version: string;
  agent: LlmAgentTarget;
}

function buildMcpBlock(agent: LlmAgentTarget, serverOrigin: string): string {
  const endpoint = `${serverOrigin}/mcp`;
  if (agent === 'claude-code') {
    return `### Connect Claude Code via MCP (Pro & Self-Host)
\`\`\`bash
claude mcp add --transport http next-watch "${endpoint}" \\
  --header "Authorization: Bearer <YOUR_WDW_LIVE_API_KEY>"
\`\`\``;
  }
  if (agent === 'cursor') {
    return `### Connect Cursor via MCP (Pro & Self-Host)
Add to \`.cursor/mcp.json\`:
\`\`\`json
{
  "mcpServers": {
    "next-watch": {
      "url": "${endpoint}",
      "headers": {
        "Authorization": "Bearer <YOUR_WDW_LIVE_API_KEY>"
      }
    }
  }
}
\`\`\``;
  }
  if (agent === 'google-antigravity') {
    return `### Connect Google Antigravity via MCP (Pro & Self-Host)
Configure a Streamable HTTP MCP server:
\`\`\`json
{
  "mcpServers": {
    "next-watch": {
      "serverUrl": "${endpoint}",
      "headers": {
        "Authorization": "Bearer <YOUR_WDW_LIVE_API_KEY>"
      }
    }
  }
}
\`\`\``;
  }
  if (agent === 'codex') {
    return `### Connect Codex / HTTP MCP Client (Pro & Self-Host)
Endpoint: \`${endpoint}\` (Streamable HTTP JSON-RPC 2.0)
Header: \`Authorization: Bearer <YOUR_WDW_LIVE_API_KEY>\`
\`\`\`json
{
  "mcpServers": {
    "next-watch": {
      "type": "http",
      "url": "${endpoint}",
      "headers": {
        "Authorization": "Bearer <YOUR_WDW_LIVE_API_KEY>"
      }
    }
  }
}
\`\`\``;
  }
  return `### Connect Any MCP-Compatible AI Client (Pro & Self-Host)
- Transport: Streamable HTTP (JSON-RPC 2.0, protocol \`2025-03-26\`)
- Endpoint: \`${endpoint}\`
- Auth header: \`Authorization: Bearer <YOUR_WDW_LIVE_API_KEY>\` (Free-tier keys receive HTTP 403)
- 8 tools: \`widway_list_projects\`, \`widway_get_project_findings\`, \`widway_get_fix_command\`, \`widway_list_alerts\`, \`widway_mark_alert_read\`, \`widway_generate_batch_upgrade_plan\`, \`widway_explain_vulnerability\`, \`widway_ask_advisor\`
- 3 resources: \`widway://projects\`, \`widway://alerts\`, \`widway://plan\``;
}

export function buildDocsLlmPrompt({
  tab,
  registryUrl,
  serverOrigin,
  version,
  agent,
}: DocsLlmPromptOptions): string {
  const mcpSection = buildMcpBlock(agent, serverOrigin);

  if (tab === 'selfhost') {
    return `# next-watch Self-Host & Package Publishing Guide (for AI Assistant)

You are helping me self-host **next-watch** (Next.js 16 App Router) and/or publish \`@wideway-studio/next-watch\` v${version}.

## Architecture & Modes
- **App URL:** ${serverOrigin}
- **Built-in npm Registry:** ${registryUrl}
- **MCP Endpoint:** ${serverOrigin}/mcp
- \`DEPLOYMENT_MODE=selfhost\`: Local-first unlimited mode (no billing required).
- \`DEPLOYMENT_MODE=saas\` (default): Free tier uses **Upstash Redis** (3 repos, 2 AI/day, 3-day TTL); Pro tier uses **NeonDB Postgres** (unlimited repos, 500 AI/day, 90-day retention, full MCP server) with **Polar** / **Razorpay** billing.

## Required Environment Variables
\`\`\`ini
DEPLOYMENT_MODE=selfhost   # or saas
APP_URL=${serverOrigin}
ALLOW_PREVIEW_AUTH=false
ALLOW_SIMULATED_BILLING=false

# SaaS storage & rate limiting
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
NEON_DATABASE_URL=

# Auth (NextAuth v5 + GitHub OAuth)
AUTH_SECRET=
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
RESEND_API_KEY=
ALERT_FROM_EMAIL="next-watch Alerts <alerts@yourdomain.com>"

# Optional Billing (Polar USD / Razorpay INR)
BILLING_PROVIDER=polar
POLAR_SERVER=production
POLAR_ACCESS_TOKEN=
POLAR_WEBHOOK_SECRET=
POLAR_PRODUCT_ID_PRO_MONTHLY=
POLAR_PRODUCT_ID_PRO_ANNUAL=
\`\`\`

## Local Setup & Database Migration
\`\`\`bash
npm install
npm run db:migrate   # applies server/db/schema.sql (12 tables) to NeonDB Postgres
npm run lint         # tsc --noEmit
npm test             # tsx --test (50 unit tests)
npm run build        # Next.js 16 Turbopack build
\`\`\`

## Publishing \`@wideway-studio/next-watch\`
- Package directory: \`packages/wid-way-next-watch\` (zero runtime deps, zero install scripts).
- Verify before publishing:
  \`\`\`bash
  cd packages/wid-way-next-watch
  node --check index.mjs && node --check bin/widway.mjs
  npm pack --dry-run
  npm publish --access public
  \`\`\`
- Automated releases run via \`scripts/release.mjs\` and \`.github/workflows/release.yml\` on pushes to \`main\`: keeps root \`package.json\` and \`packages/wid-way-next-watch/package.json\` in lockstep, updates changelogs + \`RELEASE_NOTES.md\`, creates a GitHub Release with \`.tgz\` + \`.sha256\`, and publishes to GitHub Packages (\`@<owner>/next-watch\`) automatically.
- Dynamic registry alias: \`${serverOrigin}/registry/@wideway-studio/next-watch/-/latest.tgz\`.

${mcpSection}

## Task
Review my current setup/environment and guide or apply the exact minimal configuration changes needed without printing or committing any secrets.`;
  }

  return `# Set Up @wideway-studio/next-watch in My Next.js Project (v${version})

You are helping me install and configure **next-watch** (\`@wideway-studio/next-watch\`) in my Next.js repository.

## What next-watch Does
- **Zero-script static scanner** — reads \`package.json\`, lockfiles (\`package-lock.json\`, \`pnpm-lock.yaml\`, \`yarn.lock\`), \`next.config.*\`, and imports in \`app/\`, \`pages/\`, \`src/\` without executing any \`preinstall\`, \`install\`, \`postinstall\`, or build scripts.
- **5 hidden-dependency checks:** phantom imports, Next.js build plugins, shadowed duplicate lockfile versions, risky lifecycle hooks, and manual \`overrides\`/\`resolutions\` pins.
- **Plans:** Free (3 repos, 1 API key, 2 AI/day, 3-day history) · Pro (\$14.97/mo or \$11.98/mo annual — unlimited repos, 500 AI/day, Batch Upgrade Planner, AI GitHub PR installer, full 8-tool MCP server).
- **Dashboard:** ${serverOrigin}
- **npm Registry:** ${registryUrl}

## Step-by-Step Setup
1. Create or update \`.npmrc\` in the Next.js project root:
   \`\`\`ini
   @wideway-studio:registry=${registryUrl}
   \`\`\`
2. Install as a dev dependency:
   \`\`\`bash
   npm install --save-dev @wideway-studio/next-watch
   \`\`\`
3. Wrap \`next.config.ts\` (or \`next.config.mjs\`) with \`withWidway()\`:
   \`\`\`ts
   import type { NextConfig } from 'next';
   import { withWidway } from '@wideway-studio/next-watch';

   const nextConfig: NextConfig = {
     reactStrictMode: true,
   };

   export default withWidway(nextConfig, {
     serverUrl: '${serverOrigin}',
     silent: false,
   });
   \`\`\`
   *(Set \`WIDWAY_DISABLE=1\` in CI/local environments to skip automatic scan hooks.)*
4. Authenticate and run the first scan:
   \`\`\`bash
   # Option A — interactive CLI login (stores key at ~/.widway/config.json mode 0600)
   npx next-watch login --server ${serverOrigin}
   npx next-watch scan

   # Option B — recommended for CI / headless setups (key from Hub -> API Keys)
   export WIDWAY_API_KEY="wdw_live_YOUR_KEY"
   export WIDWAY_SERVER_URL="${serverOrigin}"
   npx next-watch scan
   \`\`\`

## CLI Commands
- \`next-watch login\` — browser device-code auth
- \`next-watch init\` — print \`withWidway()\` snippet
- \`next-watch scan [--quiet] [--label <name>]\` — static scan + push snapshot to Hub
- \`next-watch watch\` — re-scan when manifests/lockfiles/\`next.config.*\` change
- \`next-watch whoami\` — show connected server, email, and key prefix
- \`next-watch logout\` — remove \`~/.widway/config.json\`

${mcpSection}

## Security Guarantees
- Never executes untrusted repo scripts.
- API keys (\`wdw_live_...\`) are shown once and stored solely as SHA-256 hashes server-side.
- AI explanations never override verified npm registry or OSV severity/version facts.

## Task
Inspect my current Next.js repo, add/update \`.npmrc\`, install \`@wideway-studio/next-watch\`, wrap my existing \`next.config.*\` with \`withWidway()\` preserving all existing options, and tell me the exact command to run with my API key (never commit raw API keys).`;
}
