# next-watch v1.1.2

**Released:** 2026-12-23 · **Bump:** `explicit` · **Previous tag:** `v1.1.1`

| Artifact | Version |
| --- | --- |
| Web App (`next-watch`) | `1.1.2` |
| npm Package (`@wideway-studio/next-watch`) | `1.1.2` |

## Highlights & Changes

### Maintenance & Tooling
- publish next-watch to GitHub Packages on release (`49e83cf`)

## Install `@wideway-studio/next-watch`

### Built-in self-hosted registry
```ini
# .npmrc
@wideway-studio:registry=https://widway-studio-watch-next.vercel.app/registry/
```
```bash
npm install -D @wideway-studio/next-watch@1.1.2
```

### Local CLI usage
```bash
npx next-watch scan
npx next-watch watch
```

## Release Artifact Integrity

- **File:** `wideway-studio-next-watch-1.1.2.tgz` (10.4 KB / 10670 bytes)
- **SHA-256:** `c8ab8f7b7d39ce07c4ddaa0d155eacad67b6fca75ba332c9d5862863563af593`
- **SRI (SHA-512):** `sha512-E5JzBoUz9rklWcwmnwxGUStQcuV33WavZYOWEHxFhn/UMHWoKO19ugby8iKOJbhMh60f9I23wHpDg4JaPaB3Sw==`

## Verification Checklist
- [x] Root `package.json` and `packages/wid-way-next-watch/package.json` versions synchronized
- [x] Root `CHANGELOG.md` and package `CHANGELOG.md` updated automatically
- [x] Built-in `/registry/` tarball & `/api/registry/source` track `package.json` dynamically

_Generated automatically by `scripts/release.mjs`._
