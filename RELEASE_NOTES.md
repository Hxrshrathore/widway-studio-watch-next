# next-watch v1.2.1

**Released:** 2027-01-01 · **Bump:** `explicit` · **Previous tag:** `v1.2.0`

| Artifact | Version |
| --- | --- |
| Web App (`next-watch`) | `1.2.1` |
| npm Package (`@wideway-studio/next-watch`) | `1.2.1` |

## Highlights & Changes

### Fixed
- release 1.2.1 with tinyasr voice, durable registry, security hardening, and clean URLs (`227be2d`)

## Install `@wideway-studio/next-watch`

### Built-in self-hosted registry
```ini
# .npmrc
@wideway-studio:registry=https://widway-studio-watch-next.vercel.app/registry/
```
```bash
npm install -D @wideway-studio/next-watch@1.2.1
```

### Local CLI usage
```bash
npx next-watch scan
npx next-watch watch
```

## Release Artifact Integrity

- **File:** `wideway-studio-next-watch-1.2.1.tgz` (11.6 KB / 11841 bytes)
- **SHA-256:** `3035183e2ffd4636a045d89882002fd7c850e7d34dd8a760c18d621d900db4b6`
- **SRI (SHA-512):** `sha512-F2kVjdJVGMAjOZt2enk7GU5NJBonFmXA8DSXjYxPtr6B/+7ZYvQwxxRWam9p1fiPoYba8R7nKXwgXcpis/22cw==`

## Verification Checklist
- [x] Root `package.json` and `packages/wid-way-next-watch/package.json` versions synchronized
- [x] Root `CHANGELOG.md` and package `CHANGELOG.md` updated automatically
- [x] Built-in `/registry/` tarball & `/api/registry/source` track `package.json` dynamically

_Generated automatically by `scripts/release.mjs`._
