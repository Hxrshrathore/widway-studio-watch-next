# Publishing `next-depwatcher`

This guide covers releasing a new version of `next-depwatcher` to **npmjs.com**, **GitHub Packages**, or the built-in **next-depwatcher registry**.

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

## 1. Official npm Registry (npmjs.com) — First-Time Launch (`v2.0.0`)

Unscoped `next-depwatcher` replaces the deprecated scoped package `@wideway-studio/next-watch` (last release `1.1.0`).

### A. Check availability & sign in

```bash
cd packages/wid-way-next-watch
npm login          # opens browser / 2FA verification on npmjs.com
npm whoami         # confirm your npmjs username
npm view next-depwatcher name version   # E404 confirms the name is available
```

*(Don't have an npmjs account yet? Sign up at https://www.npmjs.com/signup, verify your email, and enable 2FA under **Account → Two-Factor Authentication** — npm requires 2FA to publish packages and manage tokens.)*

### B. Verify tarball & publish `next-depwatcher@2.0.0`

```bash
cd packages/wid-way-next-watch
node --check index.mjs && node --check bin/widway.mjs
npm pack --dry-run
npm publish --access public
```

### C. Deprecate the old `@wideway-studio/next-watch` package on npmjs.com

Once `next-depwatcher@2.0.0` is live, run:

```bash
npm deprecate @wideway-studio/next-watch \
  "Deprecated: moved to unscoped next-depwatcher (v2.0.0). Run: npm uninstall @wideway-studio/next-watch && npm install -D next-depwatcher"
```

Verify both packages:

```bash
npm view next-depwatcher name version dist-tags
npm view @wideway-studio/next-watch name version deprecated
npx --yes next-depwatcher@latest --help
```

### D. Automate future releases from GitHub Actions

1. On npmjs.com go to **Access Tokens → Generate New Token → Granular Access Token**:
   - **Packages and scopes:** Read and write → select `next-depwatcher` (or All packages for first run if needed).
   - **Recommended — Trusted Publishing (OIDC):** npm is restricting bypass-2FA granular tokens (`https://gh.io/npm-gat-bypass2fa-deprecation`). After publishing `v2.0.0` manually, go to **npmjs.com → `next-depwatcher` → Settings → Publishing access → Trusted Publisher** and link GitHub repo `Hxrshrathore/widway-studio-watch-next` with workflow `.github/workflows/release.yml` (our workflow already sets `permissions: id-token: write`).
2. Add the token as a repository secret named **`NPM_TOKEN`** in **GitHub → Settings → Secrets and variables → Actions**.
3. Future pushes to `main` automatically run `.github/workflows/release.yml`, bump both `package.json` files in lockstep, update changelogs, upload the GitHub Release, publish `@hxrshrathore/next-depwatcher` to GitHub Packages, and publish `next-depwatcher` to npmjs.com with `--provenance`.

### Publish subsequent versions manually (optional)

```bash
cd packages/wid-way-next-watch
npm version patch   # 2.0.0 -> 2.0.1 (bug fixes / docs)
npm version minor   # 2.0.0 -> 2.1.0 (new features, backwards-compatible)
npm version major   # 2.0.0 -> 3.0.0 (breaking changes)
npm publish --access public
```

### Optional: Pre-release (`next` / `beta` tag)

```bash
npm version 2.1.0-beta.1
npm publish --access public --tag beta
# Users test via: npm i -D next-depwatcher@beta
```

---

## 2. GitHub Packages

GitHub Packages requires scoped package names (`@<owner>/next-depwatcher`). The release workflow copies `packages/wid-way-next-watch` to a temporary directory and rewrites `"name"` to `@<owner>/next-depwatcher` automatically.

To publish manually with a token that has `write:packages` and `read:packages`, add to `.npmrc`:

```ini
@hxrshrathore:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

Then publish from the scoped temp copy:

```bash
npm publish
```

---

## 3. Built-in next-depwatcher Registry (Self-Hosted)

The live server exposes an npm-compatible registry and direct tarball endpoint at:

```bash
npm install --save-dev https://widway-studio-watch-next.vercel.app/registry/next-depwatcher/-/latest.tgz
```

Installing the tarball directly avoids overriding your project's default npmjs.com registry in `.npmrc`.
