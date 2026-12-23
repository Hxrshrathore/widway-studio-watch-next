#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CONFIG_DIR = path.join(os.homedir(), '.widway');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

function readConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
  } catch {
    // ignore corrupt config
  }
  return {};
}

function writeConfig(cfg) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), { encoding: 'utf8', mode: 0o600 });
}

function getFlag(args, name) {
  const idx = args.indexOf(name);
  if (idx !== -1 && args[idx + 1]) return args[idx + 1];
  return null;
}

function readSourceFiles(rootDir) {
  const sourceFiles = {};
  const candidates = ['app', 'pages', 'src'];
  const exts = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs']);
  let count = 0;

  function walk(dir) {
    if (count >= 45 || !fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (count >= 45) return;
      if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && exts.has(path.extname(entry.name))) {
        try {
          const stat = fs.statSync(full);
          if (stat.size <= 64000) {
            const rel = path.relative(rootDir, full).replace(/\\/g, '/');
            sourceFiles[rel] = fs.readFileSync(full, 'utf8');
            count += 1;
          }
        } catch {
          // skip unreadable file
        }
      }
    }
  }

  for (const c of candidates) walk(path.join(rootDir, c));
  return sourceFiles;
}

function findNextConfig(rootDir) {
  for (const name of ['next.config.ts', 'next.config.mjs', 'next.config.js', 'next.config.cjs']) {
    const full = path.join(rootDir, name);
    if (fs.existsSync(full)) {
      return fs.readFileSync(full, 'utf8');
    }
  }
  return null;
}

async function cmdLogin(args) {
  const serverUrl = (getFlag(args, '--server') || process.env.WIDWAY_SERVER_URL || readConfig().serverUrl || 'https://widway-studio-watch-next.vercel.app').replace(/\/$/, '');
  const startRes = await fetch(`${serverUrl}/api/cli/device/start`, { method: 'POST' });
  if (!startRes.ok) throw new Error(`Could not start CLI login (${startRes.status})`);
  const { deviceCode, userCode, intervalSeconds } = await startRes.json();

  console.log('\n  next-watch CLI Device Login (by Wideway Studio)');
  console.log(`  1. Open: ${serverUrl}/?view=login&cli_code=${encodeURIComponent(userCode)}`);
  console.log(`  2. Confirm device code: ${userCode}\n`);
  console.log('  Waiting for approval...');

  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, (intervalSeconds || 3) * 1000));
    const pollRes = await fetch(`${serverUrl}/api/cli/device/poll?deviceCode=${encodeURIComponent(deviceCode)}`);
    const data = await pollRes.json();
    if (data.status === 'approved' && data.apiKey) {
      writeConfig({ serverUrl, apiKey: data.apiKey, email: data.email || 'connected', prefix: data.prefix });
      console.log(`  Connected as ${data.email} (saved securely to ~/.widway/config.json)`);
      return;
    }
    if (data.status === 'expired' || data.status === 'not_found') {
      throw new Error('Device login code expired. Re-run `next-watch login`.');
    }
  }
  throw new Error('Timed out waiting for browser approval.');
}

async function cmdScan(args) {
  const cfg = readConfig();
  const quiet = args.includes('--quiet');
  const serverUrl = (getFlag(args, '--server') || process.env.WIDWAY_SERVER_URL || cfg.serverUrl || 'https://widway-studio-watch-next.vercel.app').replace(/\/$/, '');
  const apiKey = getFlag(args, '--key') || process.env.WIDWAY_API_KEY || cfg.apiKey;
  const label = getFlag(args, '--label') || undefined;

  if (!apiKey) {
    if (!quiet) console.error('Not authenticated. Run `next-watch login` or set WIDWAY_API_KEY.');
    process.exitCode = 1;
    return;
  }

  const rootDir = process.cwd();
  const pkgPath = path.join(rootDir, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    throw new Error('No package.json found in current directory.');
  }
  const packageJsonText = fs.readFileSync(pkgPath, 'utf8');

  let lockfileText = null;
  let lockfileName = null;
  for (const name of ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock']) {
    const full = path.join(rootDir, name);
    if (fs.existsSync(full)) {
      lockfileText = fs.readFileSync(full, 'utf8');
      lockfileName = name;
      break;
    }
  }

  const nextConfigText = findNextConfig(rootDir);
  const sourceFiles = readSourceFiles(rootDir);

  if (!quiet) {
    console.log(`Scanning ${path.basename(rootDir)} (lockfile: ${lockfileName || 'none'}, source files scanned: ${Object.keys(sourceFiles).length})...`);
  }

  const res = await fetch(`${serverUrl}/api/registry/ingest`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      packageJsonText,
      lockfileText,
      lockfileName,
      nextConfigText,
      sourceFiles,
      label,
      sourceType: nextConfigText ? 'registry-hook' : 'cli',
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Ingest failed (${res.status})`);
  }

  if (!quiet) {
    const s = data.snapshot.summary;
    const h = (data.snapshot.hiddenDependencies || []).length;
    console.log(`Synced "${data.snapshot.projectName}" → Risk ${s.projectRiskScore}/100 · ${s.totalVulnerabilities} advisories · ${h} hidden deps`);
    console.log(`Notification queued: ${data.notification.title} (email: ${data.notification.emailStatus})`);
  }
}

async function cmdWatch(args) {
  const rootDir = process.cwd();
  const watchTargets = [
    'package.json',
    'package-lock.json',
    'pnpm-lock.yaml',
    'yarn.lock',
    'next.config.ts',
    'next.config.mjs',
    'next.config.js',
  ].filter((name) => fs.existsSync(path.join(rootDir, name)));

  console.log(`Watching ${watchTargets.length} manifest files in ${path.basename(rootDir)} (Ctrl+C to stop)...`);
  await cmdScan(args);

  let timer = null;
  for (const name of watchTargets) {
    fs.watch(path.join(rootDir, name), () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        console.log(`\nChange detected in ${name} — syncing with next-watch...`);
        cmdScan(args).catch((e) => console.error(`next-watch error: ${e.message}`));
      }, 900);
    });
  }
}

async function cmdWhoami() {
  const cfg = readConfig();
  if (!cfg.apiKey) {
    console.log('Not logged in. Run `next-watch login`.');
    return;
  }
  console.log(`Server: ${cfg.serverUrl}\nAccount: ${cfg.email}\nKey prefix: ${cfg.prefix || 'wdw_live_...'}`);
}

async function cmdLogout() {
  if (fs.existsSync(CONFIG_FILE)) fs.unlinkSync(CONFIG_FILE);
  console.log('Cleared local next-watch credentials.');
}

function cmdInit() {
  console.log(`\nNext.js Setup for @wideway-studio/next-watch\n`);
  console.log(`1. Run: npx next-watch login`);
  console.log(`2. Wrap your next.config.mjs:`);
  console.log(`   import { withWidway } from '@wideway-studio/next-watch';`);
  console.log(`   export default withWidway({ reactStrictMode: true });`);
  console.log(`3. Run: npx next-watch scan   (or \`npx next-watch watch\` for continuous sync)\n`);
}

async function main() {
  const [, , cmd, ...args] = process.argv;
  try {
    if (cmd === 'login') await cmdLogin(args);
    else if (cmd === 'scan') await cmdScan(args);
    else if (cmd === 'watch') await cmdWatch(args);
    else if (cmd === 'whoami') await cmdWhoami();
    else if (cmd === 'logout') await cmdLogout();
    else if (cmd === 'init') cmdInit();
    else {
      console.log('Usage: next-watch <login | init | scan | watch | whoami | logout> [--server URL] [--key KEY] [--label NAME]');
    }
  } catch (err) {
    console.error(`next-watch error: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}

main();
