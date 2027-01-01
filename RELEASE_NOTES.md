# next-watch v1.3.0

**Released:** 2027-01-01 · **Bump:** `explicit` · **Previous tag:** `v1.2.1`

| Artifact | Version |
| --- | --- |
| Web App (`next-watch`) | `1.3.0` |
| npm Package (`@wideway-studio/next-watch`) | `1.3.0` |

## Highlights & Changes

### Added
- add multi-step /onboarding wizard, selective repo sync, and dev OAuth origin fix (`246dc50`)

## Install `@wideway-studio/next-watch`

### Built-in self-hosted registry
```ini
# .npmrc
@wideway-studio:registry=https://widway-studio-watch-next.vercel.app/registry/
```
```bash
npm install -D @wideway-studio/next-watch@1.3.0
```

### Local CLI usage
```bash
npx next-watch scan
npx next-watch watch
```

## Release Artifact Integrity

- **File:** `wideway-studio-next-watch-1.3.0.tgz` (11.6 KB / 11906 bytes)
- **SHA-256:** `e50ad88f5c6642129f2f370c3af1f3384b18339f33fb99c4033f53856d495aae`
- **SRI (SHA-512):** `sha512-d7zQ1QbjKZhW1k6Dm/ezzwqfva0/1IfGft+Zgd7WAN1zwcU+alHih+hElHpTCXqRLd8enUytoThLrJkarVjTwg==`

## Verification Checklist
- [x] Root `package.json` and `packages/wid-way-next-watch/package.json` versions synchronized
- [x] Root `CHANGELOG.md` and package `CHANGELOG.md` updated automatically
- [x] Built-in `/registry/` tarball & `/api/registry/source` track `package.json` dynamically

_Generated automatically by `scripts/release.mjs`._
