<div align="center">

# next-depwatcher

**Every dependency. Even the hidden ones.**

Zero-script Next.js & npm hidden-dependency observatory, self-hosted npm registry, AI upgrade planner, and MCP coding-agent server by **Hxrshrathore** (GitHub).

[Live App](https://widway-studio-watch-next.vercel.app) · [npm Package Guide](./packages/wid-way-next-watch/README.md) · [Changelog](./CHANGELOG.md) · [Latest Release Notes](./RELEASE_NOTES.md) · [Publish Guide](./packages/wid-way-next-watch/PUBLISH.md)

![Next.js 16](https://img.shields.io/badge/Next.js-16.5-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6?logo=typescript&logoColor=white)
![Package](https://img.shields.io/badge/next--depwatcher-MIT-0071E3)
![Automated Releases](https://img.shields.io/badge/releases-automated-248A3D)

> **v2.0.0 Migration Notice:** The scoped package **`@wideway-studio/next-watch`** (last release `1.1.0`) is **deprecated** and has moved to unscoped **`next-depwatcher`** (`v2.0.0+`).
> Run `npm uninstall @wideway-studio/next-watch && npm install --save-dev next-depwatcher`, remove any `@wideway-studio:registry=...` line from `.npmrc`, and switch imports from `withWidway` to `withNextDepWatcher` (legacy exports/CLI aliases stay compatible during transition).

</div>

---

## Overview

**next-depwatcher** combines two tightly integrated pieces in one repository:

1. **Observatory Web App (Next.js 16 App Router, Turbopack)** — Interactive 3D dependency graph, deterministic risk scoring, rescan diffs, benchmark metrics, developer hub, billing (Polar / Razorpay), real-time SSE alerts, built-in npm-compatible `/registry/`, and Streamable HTTP `/mcp` server for AI coding agents.
2. **`next-depwatcher` (CLI & Next.js Plugin)** — Lightweight, zero-dependency, zero-script package in [`packages/wid-way-next-watch`](./packages/wid-way-next-watch) that statically scans manifests, lockfiles, `next.config.*`, and source imports without executing untrusted install scripts.

```mermaid
flowchart LR
  Dev["Next.js App + next-depwatcher"] -->|CLI / withWidway hook| API["Next.js 16 API Routes"]
  Agent["Claude Code / Cursor / VS Code"] -->|Streamable HTTP + API key| MCP["/mcp Server (Pro / Self-Host)"]
  API --> Free["Upstash Redis (Free · 3-day TTL)"]
  API --> Pro["NeonDB Postgres (Pro · 90-day)"]
  API --> Self["Local-First Store (Self-Host)"]
  API --> Ext["npm Registry & OSV Advisories"]
  Polar["Polar / Razorpay Webhooks"] --> API
```

---

## Key Features

- **Hidden Dependency Radar (5 static checks)** — Phantom imports missing from `package.json`, `next.config.*` build plugins, shadowed duplicate lockfile versions, risky lifecycle hooks (`preinstall`/`install`/`postinstall`/`prepare`), and manual `overrides`/`resolutions` pins.
- **Interactive 3D Observatory** — Orbitable Three.js dependency graph with severity filters, viewport-clamped mobile tooltips, and node inspector drawer.
- **Deterministic Risk Scoring** — Pure factual scoring (`0–100`, tiers `P0–P3`) combining CVSS/OSV severity, depth exposure, dependency scope, lag, deprecation, license category, and fixability. AI never overrides version or severity facts.
- **AI Upgrade Planner & GitHub One-Click Installer** — Separates safe patch/minor/override bumps from breaking majors, and opens ready-to-review PRs installing `next-depwatcher` on any branch.
- **Built-in npm-Compatible Registry (`/registry/`)** — Serves packument metadata, `/-/v1/search`, tarball downloads with SHA-1/SHA-512 integrity, and authenticated `npm publish`. Dynamically tracks `packages/wid-way-next-watch/package.json`.
- **MCP Server (`/mcp`)** — 8 coding-agent tools, 3 resources, and 2 guided prompts scoped strictly to the caller's `wdw_live_` API key (Pro & Self-Host).
- **Mobile-First Responsive UI** — Safe-area-aware layouts, `dvh` sizing, `16px` mobile form controls, touch-friendly `pan-y` 3D hero orb, sticky horizontal Docs pill bar with scroll-spy, and responsive Studio views.
- **Multi-Mode Backend** — Defaults to SaaS `free` (**Upstash Redis**) + `pro` (**NeonDB Postgres**, Polar USD billing at \$14.97/mo or \$143.71/yr with 20% annual discount), while preserving `DEPLOYMENT_MODE=selfhost`.

---

### Built-in Registry Deprecation (`@wideway-studio/next-watch` → `next-depwatcher`)

The built-in `/registry/` endpoint serves an npm-compatible **deprecation packument** for `@wideway-studio/next-watch` (`deprecated` field + `replacedBy: "next-depwatcher"` + HTTP `Warning: 299` header on tarball requests) and blocks publishing/overwriting the legacy package (`403`).

See [`packages/wid-way-next-watch/PUBLISH.md`](./packages/wid-way-next-watch/PUBLISH.md) for the step-by-step npmjs.com creation, publishing, provenance, and `npm deprecate` guide.

---

## Install `next-depwatcher` in Another Next.js App

No npmjs.com account is required — you can install directly from this server's built-in registry tarball (no `.npmrc` override needed):

1. **Install the watcher:**
   ```bash
   npm install --save-dev https://widway-studio-watch-next.vercel.app/registry/next-depwatcher/-/latest.tgz
   ```
2. **Wrap `next.config.mjs` (or `next.config.ts`):**
   ```js
   import { withNextDepWatcher } from 'next-depwatcher';

   export default withNextDepWatcher(
     { reactStrictMode: true },
     { serverUrl: 'https://widway-studio-watch-next.vercel.app' }
   );
   ```
3. **Authenticate & run a scan:**
   ```bash
   # Recommended in CI or serverless deployments (key from Hub → API Keys):
   export WIDWAY_API_KEY="wdw_live_YOUR_KEY"
   npx next-depwatcher scan

   # Fail CI if findings meet or exceed HIGH severity (optional JSON output):
   npx next-depwatcher scan --fail-on HIGH --json

   # Watch manifests for changes in dev:
   npx next-depwatcher watch
   ```

> **Local tarball alternative:** Run `npm pack ./packages/wid-way-next-watch` and install the generated `.tgz` directly via `npm install -D ./next-depwatcher-<version>.tgz`.

See [`packages/wid-way-next-watch/README.md`](./packages/wid-way-next-watch/README.md) for full CLI flags, GitHub Actions CI examples, and MCP configuration snippets.

---

## Local Development (Web App)

### Prerequisites
- Node.js `>= 18` (Node `22` recommended, matching CI)
- Optional: NeonDB Postgres & Upstash Redis credentials (or `DEPLOYMENT_MODE=selfhost` for local-first testing)

### Setup

```bash
npm install
cp .env.example .env
# Fill in your keys in .env (see Environment Variables below)

# Apply the NeonDB schema (12 tables)
npm run db:migrate

# Start dev server (Next.js 16 Turbopack)
npm run dev
```

### Verification Scripts

| Command | Description |
| --- | --- |
| `npm run lint` | TypeScript type check (`tsc --noEmit`) |
| `npm test` | Run unit tests (`tsx --test`) |
| `npm run build` | Production Next.js 16 build |
| `npm run start` | Start built production server |
| `npm run tinyasr:download` | Download `tinyasr` WASM + model assets (~36 MB) into `public/tinyasr/` |
| `npm run db:migrate` | Run `server/db/migrate.ts` against `NEON_DATABASE_URL` |
| `npm run release:dry` | Preview next SemVer version, changelog, and release notes |
| `npm run release` | Auto-bump both `package.json` files and regenerate changelogs & `RELEASE_NOTES.md` |

---

## Environment Variables

Copy [`.env.example`](./.env.example) to `.env` locally and mirror the same keys in **Vercel → Project Settings → Environment Variables**.

| Variable | Mode / Purpose | Notes |
| --- | --- | --- |
| `DEPLOYMENT_MODE` | `saas` (default) or `selfhost` | Controls Free/Pro cloud vs unlimited local-first mode |
| `APP_URL` | Public base URL | `https://widway-studio-watch-next.vercel.app` |
| `NEON_DATABASE_URL` | Pro tier Postgres | Run `npm run db:migrate` once per database |
| `UPSTASH_REDIS_REST_URL` | Free tier Redis + rate limiter | Required in SaaS mode |
| `UPSTASH_REDIS_REST_TOKEN` | Free tier Redis token | Required in SaaS mode |
| `BILLING_PROVIDER` | `polar` or `razorpay` | Defaults to `polar` |
| `POLAR_SERVER` | `production` or `sandbox` | Polar API environment |
| `POLAR_ACCESS_TOKEN` | Polar org access token | Keep strictly server-side |
| `POLAR_WEBHOOK_SECRET` | Polar webhook HMAC secret | Endpoint: `/api/webhooks/polar` |
| `POLAR_PRODUCT_ID_PRO_MONTHLY` | Polar monthly product ID | \$14.97/mo USD |
| `POLAR_PRODUCT_ID_PRO_ANNUAL` | Polar annual product ID | \$143.71/yr USD (20% off) |
| `AUTH_SECRET` | NextAuth v5 JWT secret | Generate via `openssl rand -base64 32` |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub OAuth & repo sync | Callback: `/auth/callback` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Optional AI features | Default `auto`: routes cheapest/free-tier first (`gemma-4-26b-a4b-it` → `gemma-4-31b-it` → `gemini-3.1-flash-lite` → `gemini-3.5-flash-lite` → Flash/Gemini 4 reserve) with cooldown failover |
| `RESEND_API_KEY` / `ALERT_FROM_EMAIL` | Optional inbox email delivery | In-app alert queue works without it |
| `NEXT_PUBLIC_TINYASR_BASE_URL` | Optional CDN/base URL | Defaults to `/tinyasr` (`npm run tinyasr:download` populates `public/tinyasr/`) |
| `RAZORPAY_*` | Optional INR/UPI billing | Endpoint: `/api/webhooks/razorpay` |

---

## Automated Versioning, Changelogs & GitHub Releases

Both **`package.json`** (root web app) and **`packages/wid-way-next-watch/package.json`** (npm package) are kept **in lockstep automatically** via [`scripts/release.mjs`](./scripts/release.mjs) and [`.github/workflows/release.yml`](./.github/workflows/release.yml).

### How It Works on Every Push to `main`

1. GitHub Actions runs **verify checks** (`node --check`, `npm run lint`, `npm test`).
2. `scripts/release.mjs` reads commits since the latest `v*` tag and determines the SemVer bump:
   - `feat:` / `feat(scope):` → **minor** (`1.1.0` → `1.2.0`)
   - `BREAKING CHANGE:` or `type!:` → **major** (`1.1.0` → `2.0.0`)
   - `fix:`, `perf:`, `docs:`, `refactor:`, `chore:`, or plain commit → **patch** (`1.1.0` → `1.1.1`)
   - `chore(release):` or `[skip release]` → **skipped** (prevents infinite loops)
3. Automatically updates:
   - `package.json` (`version`)
   - `packages/wid-way-next-watch/package.json` (`version`)
   - Root [`CHANGELOG.md`](./CHANGELOG.md)
   - Package [`packages/wid-way-next-watch/CHANGELOG.md`](./packages/wid-way-next-watch/CHANGELOG.md) (promotes `## [Unreleased]` notes!)
   - Root [`RELEASE_NOTES.md`](./RELEASE_NOTES.md) with artifact SHA-256 & SHA-512 integrity
4. Packs `next-depwatcher` into a `.tgz` archive + `.sha256` checksum.
5. Commits release files as `github-actions[bot]` with `[skip ci]`, tags `vX.Y.Z`, and creates/updates the **GitHub Release** attaching both `.tgz` and `.sha256`.
6. **GitHub Packages publish (automatic):** Copies the package to a temp dir, rewrites only the temp `package.json` scope to `@<owner>/next-depwatcher` (keeping `next-depwatcher` untouched in the repo), and publishes to `https://npm.pkg.github.com` using the built-in `GITHUB_TOKEN`.
7. **Optional npmjs.com publish:** Add `NPM_TOKEN` in **GitHub Repo → Settings → Secrets → Actions** and releases automatically run `npm publish --access public --provenance`. Without `NPM_TOKEN`, the step skips cleanly.

### Manual Release Commands

```bash
npm run release:dry        # Preview next version & generated notes
npm run release            # Auto-bump & update both package.json files + changelogs
npm run release:patch      # Force patch bump
npm run release:minor      # Force minor bump
npm run release:major      # Force major bump
node scripts/release.mjs --commit-push   # Release, commit, tag vX.Y.Z & push locally
```

You can also trigger **Actions → Automated Release → Run workflow** manually in GitHub and select `auto`, `patch`, `minor`, or `major`.

> **Branch protection note:** If you enable required PRs on `main`, allow `github-actions[bot]` to bypass protection so the automated version/changelog commit can push back to `main`.

---

## Security & Serverless Notes

- **Zero-script static scanning:** Neither the CLI nor the server executes `preinstall`, `install`, `postinstall`, or build scripts from inspected repositories.
- **Hashed API keys:** `wdw_live_` keys are generated with CSPRNG bytes, displayed once, stored only as SHA-256 hashes, and verified with timing-safe equality.
- **Vercel serverless caveat:** Single-use `sseTickets`, CLI `deviceSessions`, and GitHub OAuth `pendingStates`/`sessions` use Upstash Redis with in-memory fallback, while live SSE push listeners (`sseListeners`) remain in-memory per instance. Across multiple serverless instances, prefer `WIDWAY_API_KEY` for CLI scans and refresh the Hub to fetch scans pushed to another instance until SSE is backed by Pub/Sub.

---

## License

MIT © 2026 **Hxrshrathore** ([github.com/Hxrshrathore](https://github.com/Hxrshrathore)).
