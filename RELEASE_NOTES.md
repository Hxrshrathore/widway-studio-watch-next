# next-watch v1.1.1

**Released:** 2026-12-23 · **Bump:** `explicit` · **Previous tag:** `v1.1.0`

| Artifact | Version |
| --- | --- |
| Web App (`next-watch`) | `1.1.1` |
| npm Package (`@wideway-studio/next-watch`) | `1.1.1` |

## Highlights & Changes

### Maintenance & Tooling
- remove unused deps, leftover AI Studio assets, and stale Firestore copy (`31e262c`)

## Install `@wideway-studio/next-watch`

### Built-in self-hosted registry
```ini
# .npmrc
@wideway-studio:registry=https://widway-studio-watch-next.vercel.app/registry/
```
```bash
npm install -D @wideway-studio/next-watch@1.1.1
```

### Local CLI usage
```bash
npx next-watch scan
npx next-watch watch
```

## Release Artifact Integrity

- **File:** `wideway-studio-next-watch-1.1.1.tgz` (10.4 KB / 10626 bytes)
- **SHA-256:** `8f94612cc13920b313771eeeff51d8c2ff735d5812612696564b6e924e41f18f`
- **SRI (SHA-512):** `sha512-skOefigt53t1wnKUeQ3wyITCEoyrXdV77ldykZEMFw/ArlzSKfaAI+7z0m9XyW+JntJQzOmYg7CLAks54rUAWA==`

## Verification Checklist
- [x] Root `package.json` and `packages/wid-way-next-watch/package.json` versions synchronized
- [x] Root `CHANGELOG.md` and package `CHANGELOG.md` updated automatically
- [x] Built-in `/registry/` tarball & `/api/registry/source` track `package.json` dynamically

_Generated automatically by `scripts/release.mjs`._
