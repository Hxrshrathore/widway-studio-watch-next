# next-watch v1.2.0

**Released:** 2026-12-23 · **Bump:** `explicit` · **Previous tag:** `v1.1.2`

| Artifact | Version |
| --- | --- |
| Web App (`next-watch`) | `1.2.0` |
| npm Package (`@wideway-studio/next-watch`) | `1.2.0` |

## Highlights & Changes

### Added
- migrate authentication from Firebase to NextAuth and add NeonDB schema (`69270ed`)

## Install `@wideway-studio/next-watch`

### Built-in self-hosted registry
```ini
# .npmrc
@wideway-studio:registry=https://widway-studio-watch-next.vercel.app/registry/
```
```bash
npm install -D @wideway-studio/next-watch@1.2.0
```

### Local CLI usage
```bash
npx next-watch scan
npx next-watch watch
```

## Release Artifact Integrity

- **File:** `wideway-studio-next-watch-1.2.0.tgz` (10.5 KB / 10707 bytes)
- **SHA-256:** `45dcd1af8a47dea72b4645fcc691f8587ce3005169998ab7af545c7d22062714`
- **SRI (SHA-512):** `sha512-jnDHhIt4ZKg2tqqRyVJ+QdMfNdfBGJyK2g7k2lPeBDPrdRKfZAQRl8Bkh5cFnNUxRzXDApBr0fiZp+sSSPoaFA==`

## Verification Checklist
- [x] Root `package.json` and `packages/wid-way-next-watch/package.json` versions synchronized
- [x] Root `CHANGELOG.md` and package `CHANGELOG.md` updated automatically
- [x] Built-in `/registry/` tarball & `/api/registry/source` track `package.json` dynamically

_Generated automatically by `scripts/release.mjs`._
