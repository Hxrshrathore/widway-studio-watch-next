# Changelog

All notable changes to `next-depwatcher` (formerly `@wideway-studio/next-watch`) are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this package adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

_Changes added after v2.0.0 will appear here automatically on the next release._

---

## [2.0.0] — 2027-01-02

### Changed (BREAKING)
- Rebranded package from scoped `@wideway-studio/next-watch` to unscoped **`next-depwatcher`** maintained by **Hxrshrathore**.
- Added `withNextDepWatcher()` / `NextDepWatcherOptions` (keeping `withWidway` / `WidwayWatchOptions` as deprecated aliases), `next-depwatcher` CLI bin, and `NEXT_DEPWATCHER_DISABLE`.
- Added `repository` and `bugs` fields to `package.json` for npmjs `--provenance` publishing.

### Deprecated
- `@wideway-studio/next-watch` (last release `1.1.0`) is deprecated. Migrate via `npm uninstall @wideway-studio/next-watch && npm install --save-dev next-depwatcher`.

---

## [1.3.0] — 2027-01-01

### Added
- add multi-step /onboarding wizard, selective repo sync, and dev OAuth origin fix (`246dc50`)

_Changes added after v1.2.1 will appear here automatically on the next release._

---

## [1.2.1] — 2027-01-01

### Fixed
- release 1.2.1 with tinyasr voice, durable registry, security hardening, and clean URLs (`227be2d`)

_Changes added after v1.2.0 will appear here automatically on the next release._

---

## [1.2.0] — 2026-12-23

### Added
- migrate authentication from Firebase to NextAuth and add NeonDB schema (`69270ed`)

_Changes added after v1.1.2 will appear here automatically on the next release._

---

## [1.1.2] — 2026-12-23

### Maintenance & Tooling
- publish next-watch to GitHub Packages on release (`49e83cf`)

_Changes added after v1.1.1 will appear here automatically on the next release._

---

## [1.1.1] — 2026-12-23

### Maintenance & Tooling
- remove unused deps, leftover AI Studio assets, and stale Firestore copy (`31e262c`)

_Changes added after v1.1.0 will appear here automatically on the next release._

---

## [1.1.0] — 2026-12-23

### Added
- migrate to Next.js 16, wire Upstash/NeonDB/Polar backend, fix scroll jitter, update package docs (`c5d5793`)
- **auth:** replace Google Auth with email/password authentication (`c81f275`)
- **mcp:** add MCP client logos and brand visual updates (`e1fb58c`)
- **cli:** add next-watch binary alias and update branding assets (`2b89af3`)
- **app:** add public pages, theme toggler, and MCP support (`01ce08c`)

### Refactored & Styling
- **branding:** rebrand application from Wid-way to next-watch (`4d4ec9b`)

### Maintenance & Tooling
- clean up and reorder environment variables in .env.example (`aa54ff0`)

### Other Changes
- Optimize all pages, Studio views, and modals for mobile devices (`7ab6d91`)
- first commit (`7262a95`)

### Changed
- Default CLI server URL updated from `http://localhost:3000` to `https://widway-studio-watch-next.vercel.app` for `login`, `scan`, and `watch` (still overridable via `--server` or `WIDWAY_SERVER_URL`).
- Rewrote `README.md` and `PUBLISH.md` with complete CLI flags, Next.js 16 `next.config.ts` examples, GitHub Actions workflow, MCP server configs (Claude Code, Cursor, VS Code), plan comparison, security guarantees, and troubleshooting.
- Updated `index.d.ts` JSDoc references from `Wid-way` to `next-watch`.
- Added `CHANGELOG.md` and `homepage` metadata to `package.json`.

### Platform Compatibility (Backend v1.1)
- Hosted platform migrated to **Next.js 16 App Router** on Vercel (`https://widway-studio-watch-next.vercel.app`).
- **Free** tier defaults to **Upstash Redis** (3-day TTL, 3 repos, 2 AI requests/day); **Pro** tier persists durably to **NeonDB Postgres** (90-day retention, unlimited repos, 500 AI requests/day, full 8-tool MCP server); **Self-Host** mode remains available via `DEPLOYMENT_MODE=selfhost`.
- **Polar** billing checkout & webhook support (`$14.97/mo` or `$143.71/yr`, 20% off annual) with automatic Free → Pro data migration.
- Enforced auth and daily AI quotas on AI endpoints, plus single-use SSE alert tickets and sliding-window rate limits.
- Firestore removed in favor of NeonDB/Upstash as the single source of truth (Firebase Auth retained for email/password sign-in alongside GitHub OAuth).

---

## [1.0.0] — 2026-12

### Added
- Zero-script npm package with ESM exports (`index.mjs`), TypeScript definitions (`index.d.ts`), and CLI binaries (`next-watch`, `widway`, `wid-way-watch`).
- CLI commands: `login`, `init`, `scan`, `watch`, `whoami`, and `logout`.
- Device-code browser approval flow writing scoped credentials to `~/.widway/config.json` (`0600`).
- `withWidway()` Next.js config wrapper for non-blocking background scans (`WIDWAY_DISABLE=1` opt-out).
- Hidden dependency static radar: phantom imports, Next.js build plugins, shadowed lockfile duplicates, lifecycle hooks (`preinstall`/`install`/`postinstall`/`prepare`), and `overrides`/`resolutions` pins.
