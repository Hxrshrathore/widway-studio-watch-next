# Publishing `@wideway-studio/next-watch` to npm

You can host `@wideway-studio/next-watch` in three ways:

## 1. Official npm Registry (npmjs.com)

```bash
cd packages/wid-way-next-watch
npm login
npm whoami
# Verify archive contents before publishing
npm pack --dry-run
# Publish scoped package publicly (or use a unique scope you own)
npm publish --access public
```

### Publishing Updates

```bash
npm version patch   # or minor / major
npm publish --access public
```

### Note on Scoped Package Names
The `@wideway-studio` scope must be an npm organization or username you own on npmjs.com. If you publish under your own npm username (for example `@yourhandle/next-watch`), update `"name"` in `package.json` before running `npm publish`.

## 2. GitHub Packages

Create a personal access token with `write:packages` and `read:packages`, then configure `.npmrc`:

```ini
@yourhandle:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

Then publish:

```bash
npm publish
```

## 3. Built-in Wid-way Registry (Zero External Account Needed)

Your running Wid-way server already exposes a valid npm registry endpoint:

```ini
@wideway-studio:registry=<YOUR_WIDWAY_URL>/registry/
```

Install directly in any Next.js repository:

```bash
npm install --save-dev @wideway-studio/next-watch
```
