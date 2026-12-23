# Changelog

All notable changes to `@wideway-studio/next-watch` are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this package adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased] — Next Release (`1.1.0` candidate)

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
