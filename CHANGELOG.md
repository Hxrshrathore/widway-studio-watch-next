# Changelog

All notable changes to **next-watch** (the Next.js 16 observatory web app) and **@wideway-studio/next-watch** (CLI & Next.js plugin) are documented in this file.

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html), and is automatically updated on every release via `scripts/release.mjs` and GitHub Actions.

## [1.3.0] — 2027-01-01

### Added
- add multi-step /onboarding wizard, selective repo sync, and dev OAuth origin fix (`246dc50`)

---

## [1.2.1] — 2027-01-01

### Fixed
- release 1.2.1 with tinyasr voice, durable registry, security hardening, and clean URLs (`227be2d`)

---

## [1.2.0] — 2026-12-23

### Added
- migrate authentication from Firebase to NextAuth and add NeonDB schema (`69270ed`)

---

## [1.1.2] — 2026-12-23

### Maintenance & Tooling
- publish next-watch to GitHub Packages on release (`49e83cf`)

---

## [1.1.1] — 2026-12-23

### Maintenance & Tooling
- remove unused deps, leftover AI Studio assets, and stale Firestore copy (`31e262c`)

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

---

## [1.0.0] — 2026-12

### Added
- Initial release of next-watch observatory and `@wideway-studio/next-watch` CLI/plugin.
