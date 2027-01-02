# next-depwatcher

Zero-script npm & Next.js dependency observatory CLI (for **next-depwatcher**) and `withNextDepWatcher()` config wrapper by **[Hxrshrathore](https://github.com/Hxrshrathore)** (GitHub).

Statically scans direct, transitive, **and hidden dependencies** across `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `next.config.*`, and your source imports — **without ever executing install scripts or scanned package code** — and syncs findings straight to your [next-depwatcher dashboard](https://widway-studio-watch-next.vercel.app) with real-time alerts and optional MCP coding-agent access.

- **Dashboard & Docs:** https://widway-studio-watch-next.vercel.app/docs
- **Pricing & Plans:** https://widway-studio-watch-next.vercel.app/pricing
- **MCP Server (Pro):** https://widway-studio-watch-next.vercel.app/mcp
- **Changelog:** https://widway-studio-watch-next.vercel.app/changelog
- **Security Policy:** https://widway-studio-watch-next.vercel.app/security
- **Requires:** Node.js `>=18`

> **Migrating from `@wideway-studio/next-watch` (v1.x) → `next-depwatcher` (v2.0.0):**
> `@wideway-studio/next-watch` (last release `1.1.0`) is **deprecated**. Upgrade with:
> ```bash
> npm uninstall @wideway-studio/next-watch
> npm install --save-dev next-depwatcher
> ```
> Remove any `@wideway-studio:registry=...` line from `.npmrc`, and import `withNextDepWatcher` from `'next-depwatcher'` (`withWidway`, `next-watch`, `widway`, `wid-way-watch`, `wdw_live_` API keys, and `WIDWAY_*` env vars remain supported as legacy aliases).

---

## Installation

### From npmjs.com

```bash
npm install --save-dev next-depwatcher
```

### Or install directly from the built-in next-depwatcher registry

Install the unscoped tarball URL without overriding your global `.npmrc` registry:

```bash
npm install --save-dev https://widway-studio-watch-next.vercel.app/registry/next-depwatcher/-/latest.tgz
```

> Also available with `pnpm add -D next-depwatcher`, `yarn add -D next-depwatcher`, or `bun add -d next-depwatcher`.

---

## Quick Start

### 1. Authenticate your terminal

```bash
npx next-depwatcher login
```

1. Open the printed verification URL in your browser (or visit **Developer Hub → Approve CLI Login**).
2. Confirm the `WDW-XXXX-XXXX` device code.
3. Your scoped `wdw_live_` API key is stored locally at `~/.widway/config.json` with `0600` file permissions.

> **Aliases:** The package ships four identical CLI binaries: `next-depwatcher`, `next-watch`, `widway`, and `wid-way-watch`.

### 2. Run your first scan

```bash
npx next-depwatcher scan
```

### 3. Optional — hook into Next.js (`next.config.ts` / `next.config.mjs`)

```ts
// next.config.ts
import type { NextConfig } from 'next';
import { withNextDepWatcher } from 'next-depwatcher';

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default withNextDepWatcher(nextConfig, {
  serverUrl: 'https://widway-studio-watch-next.vercel.app',
  projectLabel: 'storefront-web',
  silent: false,
});
```

`withNextDepWatcher()` spawns a non-blocking background static scan once per dev/build boot and returns `nextConfig` untouched.

---

## CLI Reference

| Command | Description |
| --- | --- |
| `next-depwatcher login` | Starts device-code authorization and saves your API key to `~/.widway/config.json` (`0600`). |
| `next-depwatcher init` | Prints the `withNextDepWatcher()` Next.js config snippet for your repo. |
| `next-depwatcher scan` | Statically scans manifests, lockfiles, `next.config.*`, and source imports, then uploads the snapshot to your Hub. |
| `next-depwatcher watch` | Watches `package.json`, lockfiles, and `next.config.*` with debounced auto re-scanning on save. |
| `next-depwatcher whoami` | Shows the configured server URL, account email, and API key prefix. |
| `next-depwatcher logout` | Deletes `~/.widway/config.json` from this machine. |

### CLI Flags

| Flag | Commands | Description |
| --- | --- | --- |
| `--server <URL>` | `login`, `scan`, `watch` | Override dashboard server URL (default: `https://widway-studio-watch-next.vercel.app`). |
| `--key <API_KEY>` | `scan`, `watch` | Supply a `wdw_live_` token explicitly instead of reading `~/.widway/config.json`. |
| `--label <NAME>` | `scan`, `watch` | Custom display label shown in your Developer Hub. |
| `--quiet` | `scan`, `watch` | Suppress non-error stdout output (used internally by `withNextDepWatcher()`). |

---

## Programmatic API (`withNextDepWatcher`)

```ts
export interface NextDepWatcherOptions {
  /** Base URL of your next-depwatcher server (defaults to WIDWAY_SERVER_URL, saved login, or production). */
  serverUrl?: string;
  /** Optional custom project label shown in your Developer Hub. */
  projectLabel?: string;
  /** Suppress CLI stdout output during Next.js dev/build. */
  silent?: boolean;
}
```

> Legacy exports `withWidway` and `WidwayWatchOptions` remain available as deprecated aliases.

Disable automatic scans at any time without removing the wrapper:

```bash
WIDWAY_DISABLE=1 next build
```

---

## Environment Variables & CI/CD

| Variable | Purpose |
| --- | --- |
| `WIDWAY_API_KEY` | Scoped `wdw_live_` API key for headless CI/CD runs (skips interactive `login`). |
| `WIDWAY_SERVER_URL` | Override target server URL (defaults to `https://widway-studio-watch-next.vercel.app`). |
| `WIDWAY_DISABLE` | Set to `1` to disable `withNextDepWatcher()` background scans during dev/build. |

### GitHub Actions Example

```yaml
name: next-depwatcher Dependency Scan
on:
  push:
    branches: [main]
    paths:
      - package.json
      - package-lock.json
      - pnpm-lock.yaml
      - yarn.lock
      - 'next.config.*'
  pull_request:

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Scan dependencies with next-depwatcher
        env:
          WIDWAY_API_KEY: ${{ secrets.WIDWAY_API_KEY }}
          WIDWAY_SERVER_URL: https://widway-studio-watch-next.vercel.app
        run: npx --yes next-depwatcher scan --label "${{ github.repository }}"
```

---

## What It Detects (Zero Script Execution)

1. **Direct & transitive vulnerabilities** from `package-lock.json` (v1/v2/v3), `pnpm-lock.yaml`, or `yarn.lock`, hydrated live via npm registry metadata and OSV advisories.
2. **Phantom / undeclared imports** referenced in `app/`, `pages/`, and `src/` without being listed in `package.json` (up to 45 source files, `<= 64 KB` each, skipping `node_modules`, `.next`, `.git`).
3. **Next.js build-time plugins** imported inside `next.config.{ts,mjs,js,cjs}`.
4. **Shadowed / duplicate versions** resolved inside lockfiles that hide unpatched transitive paths or bloat bundles.
5. **Lifecycle hooks** (`preinstall`, `install`, `postinstall`, `prepare`) flagged statically — **never executed**.
6. **Overrides & resolutions pins** masking transitive dependency ranges.

---

## MCP Server (Pro & Self-Host)

Connect AI coding agents directly to your workspace over Streamable HTTP JSON-RPC 2.0 using the same `wdw_live_` API key:

- **Endpoint:** `https://widway-studio-watch-next.vercel.app/mcp`
- **Auth header:** `Authorization: Bearer <YOUR_PRO_API_KEY>`

### Claude Code

```bash
claude mcp add --transport http next-depwatcher "https://widway-studio-watch-next.vercel.app/mcp" \
  --header "Authorization: Bearer <YOUR_PRO_API_KEY>"
```

### Cursor (`~/.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "next-depwatcher": {
      "url": "https://widway-studio-watch-next.vercel.app/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_PRO_API_KEY>"
      }
    }
  }
}
```

### VS Code (`.vscode/mcp.json`)

```json
{
  "servers": {
    "next-depwatcher": {
      "type": "http",
      "url": "https://widway-studio-watch-next.vercel.app/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_PRO_API_KEY>"
      }
    }
  }
}
```

### Available MCP Tools (8)

- `widway_list_projects` — list connected repositories and risk scores
- `widway_get_project_findings` — vulnerabilities, hidden deps, licenses, and shortest paths
- `widway_get_fix_command` — deterministic `npm install` or `"overrides"` remediation command
- `widway_list_alerts` — unread or recent security alerts
- `widway_mark_alert_read` — mark alert ID (or `"all"`) as read after patching
- `widway_generate_batch_upgrade_plan` *(AI)* — split safe non-major fixes from risky major bumps
- `widway_explain_vulnerability` *(AI)* — grounded advisory impact & step-by-step fix guide
- `widway_ask_advisor` *(AI)* — natural-language Q&A across all connected repositories

> MCP access is included on **Pro** and **Self-Host** plans. Free-plan keys receive HTTP `403`.

---

## Plans & Storage

| Plan | Price | Storage | Repos | AI Calls / Day | History | MCP Server |
| --- | --- | --- | --- | --- | --- | --- |
| **Free** | \$0 | Upstash Redis | 3 max | 2 / day | 3 days | 2 basic read-only |
| **Pro** | \$14.97/mo (\$143.71/yr, -20%; \$9.99/mo Founding Developer for first 25) | NeonDB Postgres | Unlimited | 50 / day | 90 days | All 8 tools |
| **Self-Host** | \$0 forever | Local store | Unlimited | BYO key | 365 days | All 8 tools |

---

## Security & Privacy

- **Zero code execution:** neither `next-depwatcher` nor the server runs `npm install` scripts or scanned repository code.
- **Hashed API keys:** tokens start with `wdw_live_`, are shown once at creation/approval, and are stored exclusively as SHA-256 hashes.
- **Short-lived device login codes:** `WDW-XXXX-XXXX` codes expire automatically and return keys once during polling.
- **Minimal local permissions:** `~/.widway/config.json` is written with mode `0600` (`~/.widway` with mode `0700`).
- **Source-file safety caps:** only static text manifests and up to 45 small source files (`<= 64 KB`) from `app/`, `pages/`, and `src/` are read for phantom-import detection.

---

## Troubleshooting

- **`Not authenticated. Run next-depwatcher login or set WIDWAY_API_KEY.`** — Run `npx next-depwatcher login` or pass `--key` / `WIDWAY_API_KEY`.
- **`Repository limit reached (3 repos on Free plan)`** — Remove an unused repo in your Hub or upgrade to Pro for unlimited repositories.
- **`No package.json found in current directory.`** — Run `next-depwatcher scan` from the app root containing `package.json`.
- **Self-hosted server:** pass `--server https://your-host.example` to `login`/`scan`/`watch`, or set `WIDWAY_SERVER_URL`.
- **Disable during local Docker/CI builds:** set `WIDWAY_DISABLE=1`.

---

## License

MIT © 2026 [Hxrshrathore](https://github.com/Hxrshrathore) — GitHub & Worldwide.
