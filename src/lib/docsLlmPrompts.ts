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
claude mcp add --transport http next-depwatcher "${endpoint}" \\
  --header "Authorization: Bearer <YOUR_WDW_LIVE_API_KEY>"
\`\`\``;
  }
  if (agent === 'cursor') {
    return `### Connect Cursor via MCP (Pro & Self-Host)
Add to \`.cursor/mcp.json\`:
\`\`\`json
{
  "mcpServers": {
    "next-depwatcher": {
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
    "next-depwatcher": {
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
    "next-depwatcher": {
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
- Auth header: \`Authorization: Bearer <YOUR_WDW_LIVE_API_KEY>\` (Free includes 2 read-only tools; Pro & Self-Host unlock all 8)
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
    return `# next-depwatcher Self-Host & Package Publishing Guide (for AI Assistant)

You are helping me self-host **next-depwatcher** (maintained by Hxrshrathore, https://github.com/Hxrshrathore) and/or publish the unscoped \`next-depwatcher\` npm package v${version}.

## Architecture & Modes
- **App URL:** ${serverOrigin}
- **Built-in npm Registry:** ${registryUrl}
- **MCP Endpoint:** ${serverOrigin}/mcp
- \`DEPLOYMENT_MODE=selfhost\`: Local-first unlimited mode (no billing required).
- \`DEPLOYMENT_MODE=saas\` (default): Free tier uses **Upstash Redis** (3 repos, 2 AI/day, 25 reports/day, 2 basic MCP tools, 3-day TTL); Pro tier uses **NeonDB Postgres** (unlimited repos, 50 AI/day, 1,000 reports/day, 90-day retention, all 8 MCP tools) with **Polar** / **Razorpay** billing.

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
GEMINI_MODEL=auto
RESEND_API_KEY=
ALERT_FROM_EMAIL="next-depwatcher Alerts <alerts@yourdomain.com>"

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
npm run db:migrate   # applies server/db/schema.sql to NeonDB Postgres
npm run lint         # tsc --noEmit
npm test             # tsx --test
npm run build        # Next.js 16 Turbopack build
\`\`\`

## Publishing \`next-depwatcher\`
- Package directory: \`packages/wid-way-next-watch\` (zero runtime deps, zero install scripts).
- Verify before publishing:
  \`\`\`bash
  cd packages/wid-way-next-watch
  node --check index.mjs && node --check bin/widway.mjs
  npm pack --dry-run
  npm publish --access public
  npm deprecate @wideway-studio/next-watch "Moved to unscoped next-depwatcher (v2.0.0). Run: npm uninstall @wideway-studio/next-watch && npm install -D next-depwatcher"
  \`\`\`
- Automated releases run via \`scripts/release.mjs\` and \`.github/workflows/release.yml\` on pushes to \`main\`: keeps root \`package.json\` and \`packages/wid-way-next-watch/package.json\` in lockstep, updates changelogs + \`RELEASE_NOTES.md\`, creates a GitHub Release with \`.tgz\` + \`.sha256\`, and publishes to GitHub Packages (\`@hxrshrathore/next-depwatcher\`).
- Dynamic registry alias: \`${serverOrigin}/registry/next-depwatcher/-/latest.tgz\`.

${mcpSection}

## Task
Review my current setup/environment and guide or apply the exact minimal configuration changes needed without printing or committing any secrets.`;
  }

  return `# Set Up next-depwatcher in My Next.js Project (v${version})

You are helping me install and configure **next-depwatcher** (unscoped npm package for the next-depwatcher observatory, maintained by Hxrshrathore, https://github.com/Hxrshrathore) in my Next.js repository.

## What next-depwatcher Does
- **Zero-script static scanner** — reads \`package.json\`, lockfiles (\`package-lock.json\`, \`pnpm-lock.yaml\`, \`yarn.lock\`), \`next.config.*\`, and imports locally without executing any \`preinstall\`, \`install\`, \`postinstall\`, or build scripts.
- **5 hidden-dependency checks:** phantom imports, Next.js build plugins, shadowed duplicate lockfile versions, risky lifecycle hooks, and manual \`overrides\`/\`resolutions\` pins.
- **Plans:** Free (3 repos, 1 API key, 2 AI/day, 25 reports/day, 2 basic read-only MCP tools, 3-day history) · Pro (\$14.97/mo, \$143.71/yr, or \$9.99/mo Founding Developer for first 25 subscribers — unlimited repos, 50 AI/day, 1,000 reports/day, Batch Upgrade Planner, GitHub PR automation, all 8 MCP tools).
- **Dashboard:** ${serverOrigin}
- **Built-in Registry:** ${registryUrl}

## Step-by-Step Setup
> **Migration notice (v2.0.0):** \`@wideway-studio/next-watch\` is deprecated. If installed, run \`npm uninstall @wideway-studio/next-watch\`, remove any \`@wideway-studio:registry=...\` line from \`.npmrc\`, and replace \`withWidway\` with \`withNextDepWatcher\`.

1. Install \`next-depwatcher\` as a dev dependency:
   \`\`\`bash
   npm install --save-dev next-depwatcher
   # Or install straight from the self-hosted tarball:
   # npm install --save-dev ${serverOrigin}/registry/next-depwatcher/-/latest.tgz
   \`\`\`
2. Wrap \`next.config.ts\` (or \`next.config.mjs\`) with \`withNextDepWatcher()\`:
   \`\`\`ts
   import type { NextConfig } from 'next';
   import { withNextDepWatcher } from 'next-depwatcher';

   const nextConfig: NextConfig = {
     reactStrictMode: true,
   };

   export default withNextDepWatcher(nextConfig, {
     serverUrl: '${serverOrigin}',
     silent: false,
   });
   \`\`\`
   *(Set \`NEXT_DEPWATCHER_DISABLE=1\` in CI/local environments to skip automatic scan hooks.)*
3. Authenticate and run the first scan:
   \`\`\`bash
   # Option A — interactive CLI login (stores key at ~/.widway/config.json mode 0600)
   npx next-depwatcher login --server ${serverOrigin}
   npx next-depwatcher scan

   # Option B — recommended for CI / headless setups (key from Hub -> API Keys)
   export WIDWAY_API_KEY="wdw_live_YOUR_KEY"
   export WIDWAY_SERVER_URL="${serverOrigin}"
   npx next-depwatcher scan --fail-on HIGH
   \`\`\`

## CLI Commands
- \`next-depwatcher login\` — browser device-code auth
- \`next-depwatcher init\` — print \`withNextDepWatcher()\` snippet
- \`next-depwatcher scan [--quiet] [--label <name>] [--fail-on <SEVERITY>] [--json]\` — static scan + push snapshot to Hub
- \`next-depwatcher watch\` — re-scan when manifests/lockfiles/\`next.config.*\` change
- \`next-depwatcher whoami\` — show connected server, email, and key prefix
- \`next-depwatcher logout\` — remove \`~/.widway/config.json\`

${mcpSection}

## Security Guarantees
- Never executes untrusted repo scripts.
- Extracts import specifiers locally so proprietary source code stays on your machine.
- API keys (\`wdw_live_...\`) are shown once and stored solely as SHA-256 hashes server-side.
- AI explanations never override verified npm registry or OSV severity/version facts.

## Task
Inspect my current Next.js repo, install \`next-depwatcher\`, wrap my existing \`next.config.*\` with \`withNextDepWatcher()\` preserving all existing options, and tell me the exact command to run with my API key (never commit raw API keys).`;
}
