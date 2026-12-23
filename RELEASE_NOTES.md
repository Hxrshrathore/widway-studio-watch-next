# next-watch v1.1.0

**Released:** 2026-12-23 · **Bump:** `explicit` · **Previous tag:** none (initial automated release)

| Artifact | Version |
| --- | --- |
| Web App (`next-watch`) | `1.1.0` |
| npm Package (`@wideway-studio/next-watch`) | `1.1.0` |

## Highlights & Changes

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

## Install `@wideway-studio/next-watch`

### Built-in self-hosted registry
```ini
# .npmrc
@wideway-studio:registry=https://widway-studio-watch-next.vercel.app/registry/
```
```bash
npm install -D @wideway-studio/next-watch@1.1.0
```

### Local CLI usage
```bash
npx next-watch scan
npx next-watch watch
```

## Verification Checklist
- [x] Root `package.json` and `packages/wid-way-next-watch/package.json` versions synchronized
- [x] Root `CHANGELOG.md` and package `CHANGELOG.md` updated automatically
- [x] Built-in `/registry/` tarball & `/api/registry/source` track `package.json` dynamically

_Generated automatically by `scripts/release.mjs`._
