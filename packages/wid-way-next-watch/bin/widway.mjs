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

function stripJsComments(source) {
  const out = [];
  const len = source.length;
  let i = 0;
  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      out.push(ch);
      i++;
      while (i < len) {
        const sc = source[i];
        out.push(sc);
        if (sc === '\\' && i + 1 < len) {
          out.push(source[i + 1]);
          i += 2;
          continue;
        }
        i++;
        if (sc === quote) break;
      }
      continue;
    }
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && source[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) i++;
      i += 2;
      out.push(' ');
      continue;
    }
    out.push(ch);
    i++;
  }
  return out.join('');
}

const IMPORT_STATEMENT_RE =
  /(?:^|[\s;{}()])(?:import\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?|export\s+(?:type\s+)?[\s\S]*?\s+from\s+|require\s*\(\s*|import\s*\(\s*)['"]([^'"]+)['"]/g;

function extractLocalSpecifiers(source) {
  const cleaned = stripJsComments(source);
  const found = new Set();
  IMPORT_STATEMENT_RE.lastIndex = 0;
  let match;
  while ((match = IMPORT_STATEMENT_RE.exec(cleaned)) !== null) {
    const spec = match[1];
    if (!spec || spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('@/') || spec.startsWith('~/') || spec.startsWith('node:')) {
      continue;
    }
    found.add(spec);
  }
  return Array.from(found).slice(0, 120);
}

/**
 * Extracts only bare import specifiers locally so proprietary application source
 * code never leaves the developer machine or CI runner.
 */
function readImportSpecifiers(rootDir) {
  const importSpecifiers = {};
  const candidates = ['app', 'pages', 'src', 'components', 'lib', 'server', 'utils'];
  const exts = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs']);
  let count = 0;

  function walk(dir) {
    if (count >= 150 || !fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (count >= 150) return;
      if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git' || entry.name === 'dist') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && exts.has(path.extname(entry.name))) {
        try {
          const stat = fs.statSync(full);
          if (stat.size <= 131072) {
            const rel = path.relative(rootDir, full).replace(/\\/g, '/');
            const specs = extractLocalSpecifiers(fs.readFileSync(full, 'utf8'));
            if (specs.length > 0) importSpecifiers[rel] = specs;
            count += 1;
          }
        } catch {
          // skip unreadable file
        }
      }
    }
  }

  for (const c of candidates) walk(path.join(rootDir, c));
  return { importSpecifiers, filesScanned: count };
}

const SEVERITY_RANK = { LOW: 1, MODERATE: 2, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

function exceedsSeverityThreshold(snapshot, thresholdRaw) {
  const minRank = SEVERITY_RANK[String(thresholdRaw || '').toUpperCase()];
  if (!minRank) return false;
  const bySev = snapshot?.summary?.bySeverity || {};
  for (const [sev, count] of Object.entries(bySev)) {
    if ((SEVERITY_RANK[sev] || 0) >= minRank && Number(count) > 0) return true;
  }
  const hidden = Array.isArray(snapshot?.hiddenDependencies) ? snapshot.hiddenDependencies : [];
  return hidden.some((h) => (SEVERITY_RANK[h.severity] || 0) >= minRank);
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

  console.log('\n  next-depwatcher CLI Device Login (by Hxrshrathore)');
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
      throw new Error('Device login code expired. Re-run `next-depwatcher login`.');
    }
  }
  throw new Error('Timed out waiting for browser approval.');
}

async function cmdScan(args) {
  const cfg = readConfig();
  const quiet = args.includes('--quiet');
  const jsonOutput = args.includes('--json');
  const failOn = getFlag(args, '--fail-on');
  const serverUrl = (getFlag(args, '--server') || process.env.WIDWAY_SERVER_URL || cfg.serverUrl || 'https://widway-studio-watch-next.vercel.app').replace(/\/$/, '');
  const apiKey = getFlag(args, '--key') || process.env.WIDWAY_API_KEY || cfg.apiKey;
  const label = getFlag(args, '--label') || undefined;

  if (!apiKey) {
    if (!quiet) console.error('Not authenticated. Run `next-depwatcher login` or set WIDWAY_API_KEY.');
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
  const { importSpecifiers, filesScanned } = readImportSpecifiers(rootDir);

  if (!quiet && !jsonOutput) {
    console.log(`Scanning ${path.basename(rootDir)} (lockfile: ${lockfileName || 'none'}, import metadata from ${filesScanned} files; source stays local)...`);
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
      importSpecifiers,
      label,
      sourceType: nextConfigText ? 'registry-hook' : 'cli',
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Ingest failed (${res.status})`);
  }

  if (jsonOutput) {
    console.log(JSON.stringify(data.snapshot, null, 2));
  } else if (!quiet) {
    const s = data.snapshot.summary;
    const h = (data.snapshot.hiddenDependencies || []).length;
    console.log(`Synced "${data.snapshot.projectName}" → Risk ${s.projectRiskScore}/100 · ${s.totalVulnerabilities} advisories · ${h} hidden deps`);
    console.log(`Notification queued: ${data.notification.title} (email: ${data.notification.emailStatus})`);
  }

  if (failOn && exceedsSeverityThreshold(data.snapshot, failOn)) {
    if (!quiet && !jsonOutput) {
      console.error(`Policy gate failed: findings detected at or above ${String(failOn).toUpperCase()}.`);
    }
    process.exitCode = 1;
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
        console.log(`\nChange detected in ${name} — syncing with next-depwatcher...`);
        cmdScan(args).catch((e) => console.error(`next-depwatcher error: ${e.message}`));
      }, 900);
    });
  }
}

async function cmdWhoami() {
  const cfg = readConfig();
  if (!cfg.apiKey) {
    console.log('Not logged in. Run `next-depwatcher login`.');
    return;
  }
  console.log(`Server: ${cfg.serverUrl}\nAccount: ${cfg.email}\nKey prefix: ${cfg.prefix || 'wdw_live_...'}`);
}

async function cmdLogout() {
  if (fs.existsSync(CONFIG_FILE)) fs.unlinkSync(CONFIG_FILE);
  console.log('Cleared local next-depwatcher credentials.');
}

function cmdInit() {
  console.log(`\nNext.js Setup for next-depwatcher\n`);
  console.log(`1. Run: npx next-depwatcher login`);
  console.log(`2. Wrap your next.config.mjs:`);
  console.log(`   import { withNextDepWatcher } from 'next-depwatcher';`);
  console.log(`   export default withNextDepWatcher({ reactStrictMode: true });`);
  console.log(`3. Run: npx next-depwatcher scan   (or \`npx next-depwatcher watch\` for continuous sync)\n`);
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
      console.log('Usage: next-depwatcher <login | init | scan | watch | whoami | logout> [--server URL] [--key KEY] [--label NAME] [--fail-on CRITICAL|HIGH|MODERATE|LOW] [--json]');
    }
  } catch (err) {
    console.error(`next-depwatcher error: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}

main();
