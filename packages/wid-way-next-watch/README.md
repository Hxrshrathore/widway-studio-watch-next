# @wideway-studio/next-watch

Zero-script npm & Next.js dependency watcher that syncs direct, transitive, **and hidden dependencies** straight to your Wid-way dashboard with instant pop-up and email alerts.

## Install from your Wid-way Registry

```bash
npm config set @wideway-studio:registry <YOUR_WIDWAY_URL>/registry/
npm install --save-dev @wideway-studio/next-watch
```

## Connect via CLI Login

```bash
npx widway login --server <YOUR_WIDWAY_URL>
```

Approve the printed device code in your browser. Credentials are stored locally at `~/.widway/config.json` (`0600` permissions).

## Hook into Next.js (`next.config.mjs`)

```js
import { withWidway } from '@wideway-studio/next-watch';

export default withWidway({
  reactStrictMode: true,
});
```

## What It Tracks (Never Runs Install Scripts)

- Direct & transitive dependencies from `package-lock.json`, `yarn.lock`, or `pnpm-lock.yaml`
- **Phantom / undeclared imports** used in `app/`, `pages/`, and `src/` without being listed in `package.json`
- **Next.js build-time plugins** imported inside `next.config.*`
- **Shadowed duplicate versions** across lockfile nodes
- **Lifecycle hooks** (`preinstall`, `install`, `postinstall`, `prepare`) flagged statically — never executed
- **Overrides & resolutions** pins masking transitive versions
