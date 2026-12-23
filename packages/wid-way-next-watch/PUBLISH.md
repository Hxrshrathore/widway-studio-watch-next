# Publishing `@wideway-studio/next-watch`

This guide covers releasing a new version of `@wideway-studio/next-watch` to **npmjs.com**, **GitHub Packages**, or the built-in **next-watch registry**.

---

## Pre-Release Checklist (Next Version)

1. Confirm changes in `index.mjs`, `index.d.ts`, `bin/widway.mjs`, `README.md`, and `CHANGELOG.md`.
2. Move items from `## [Unreleased]` in `CHANGELOG.md` into the new version heading (e.g. `## [1.1.0] — YYYY-MM-DD`).
3. Verify syntax and tarball contents before publishing:

```bash
cd packages/wid-way-next-watch
node --check index.mjs
node --check bin/widway.mjs
npm pack --dry-run
```

Confirm the archive only includes:
- `package.json`
- `index.mjs`
- `index.d.ts`
- `bin/widway.mjs`
- `README.md`
- `CHANGELOG.md`
- `PUBLISH.md`
- `LICENSE`

---

## 1. Official npm Registry (npmjs.com)

### First-time auth check

```bash
npm login
npm whoami
```

> **Scope ownership:** You must own the `@wideway-studio` organization on npmjs.com. If publishing under a different scope, update `"name"` in `package.json` first.

### Publish a New Version

```bash
cd packages/wid-way-next-watch

# Pick one (SemVer):
npm version patch   # 1.0.0 -> 1.0.1 (bug fixes / docs)
npm version minor   # 1.0.0 -> 1.1.0 (new features, backwards-compatible)
npm version major   # 1.0.0 -> 2.0.0 (breaking changes)

# Publish publicly:
npm publish --access public
```

### Optional: Pre-release (`next` / `beta` tag)

```bash
npm version 1.1.0-beta.1
npm publish --access public --tag beta
# Users test via: npm i -D @wideway-studio/next-watch@beta
```

### Optional: Verify Published Package

```bash
npm view @wideway-studio/next-watch version dist-tags files
npx --yes @wideway-studio/next-watch@latest --help
```

> Keep the repository's `src/app/api/registry/source/route.ts`, `server/tarball.ts` (`PKG_VERSION`), and `src/components/public/ChangelogPage.tsx` in sync after bumping the version if you also want the built-in self-hosted registry and website docs to serve the new release.

---

## 2. GitHub Packages

Create a GitHub personal access token with `write:packages` and `read:packages`, then add to `.npmrc`:

```ini
@wideway-studio:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

Then publish:

```bash
cd packages/wid-way-next-watch
npm publish
```

---

## 3. Built-in next-watch Registry (Self-Hosted)

The live server exposes an npm-compatible registry at:

```ini
@wideway-studio:registry=https://widway-studio-watch-next.vercel.app/registry/
```

Users can install directly without an npmjs.com account:

```bash
npm install --save-dev @wideway-studio/next-watch
```
