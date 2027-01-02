import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let syncedOnce = false;

/**
 * Next.js config wrapper: `export default withNextDepWatcher(nextConfig, { serverUrl, silent })`
 * Runs a non-blocking static manifest + hidden-dependency sync during dev/build
 * without ever executing install scripts or scanned package code.
 */
export function withNextDepWatcher(nextConfig = {}, options = {}) {
  const enabled =
    process.env.NEXT_DEPWATCHER_DISABLE !== '1' &&
    process.env.WIDWAY_DISABLE !== '1' &&
    !syncedOnce;
  if (enabled) {
    syncedOnce = true;
    const cliPath = path.join(__dirname, 'bin', 'widway.mjs');
    const args = ['scan', '--quiet'];
    if (options.serverUrl) args.push('--server', String(options.serverUrl));
    if (options.projectLabel) args.push('--label', String(options.projectLabel));

    const child = spawn(process.execPath, [cliPath, ...args], {
      cwd: process.cwd(),
      stdio: options.silent ? 'ignore' : 'inherit',
      detached: true,
      env: { ...process.env },
    });
    child.unref();
  }
  return nextConfig;
}

/** @deprecated Use `withNextDepWatcher` instead. Kept for backwards compatibility. */
export const withWidway = withNextDepWatcher;

export default withNextDepWatcher;
