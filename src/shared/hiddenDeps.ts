import type { HiddenDependencyFinding, DependencyNode } from './types';

const NODE_BUILTINS = new Set([
  'assert', 'async_hooks', 'buffer', 'child_process', 'cluster', 'console', 'constants',
  'crypto', 'dgram', 'dns', 'domain', 'events', 'fs', 'http', 'http2', 'https', 'inspector',
  'module', 'net', 'os', 'path', 'perf_hooks', 'process', 'punycode', 'querystring',
  'readline', 'repl', 'stream', 'string_decoder', 'sys', 'timers', 'tls', 'trace_events',
  'tty', 'url', 'util', 'v8', 'vm', 'wasi', 'worker_threads', 'zlib',
]);

function extractPackageRoot(specifier: string): string | null {
  const clean = specifier.trim();
  if (!clean || clean.startsWith('.') || clean.startsWith('/') || clean.startsWith('@/') || clean.startsWith('~/')) {
    return null;
  }
  if (clean.startsWith('node:')) return null;
  const parts = clean.split('/');
  const root = clean.startsWith('@') ? (parts.length >= 2 ? `${parts[0]}/${parts[1]}` : null) : parts[0];
  if (!root || NODE_BUILTINS.has(root)) return null;
  if (!/^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(root)) return null;
  return root;
}

export interface HiddenDepScanInput {
  packageJsonText: string;
  nodes: DependencyNode[];
  /** Optional map of relative source file paths -> contents (safe static text) */
  sourceFiles?: Record<string, string>;
  /** Optional pre-extracted map of relative file paths -> bare import specifiers (privacy-first CLI mode) */
  importSpecifiers?: Record<string, string[]>;
  /** Optional raw next.config.* contents */
  nextConfigText?: string | null;
}

/**
 * Single-pass comment stripper that preserves single/double/backtick string literals
 * so commented-out imports never create false-positive phantom dependency findings
 * and URLs inside strings (e.g. "https://...") are kept intact.
 */
export function stripJsComments(source: string): string {
  const out: string[] = [];
  const len = source.length;
  let i = 0;
  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];
    // Preserve string literals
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
    // Strip // line comments
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && source[i] !== '\n') i++;
      continue;
    }
    // Strip /* block comments */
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

export function extractImportSpecifiers(source: string): string[] {
  const cleaned = stripJsComments(source);
  const specs = new Set<string>();
  IMPORT_STATEMENT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = IMPORT_STATEMENT_RE.exec(cleaned)) !== null) {
    const raw = match[1];
    if (raw) specs.add(raw);
  }
  return Array.from(specs);
}

export function detectFramework(packageJsonText: string, nextConfigText?: string | null): 'nextjs' | 'vite' | 'node' | 'unknown' {
  if (nextConfigText && nextConfigText.trim()) return 'nextjs';
  try {
    const pkg = JSON.parse(packageJsonText) as Record<string, unknown>;
    const deps = {
      ...((pkg.dependencies as Record<string, string>) || {}),
      ...((pkg.devDependencies as Record<string, string>) || {}),
    };
    if ('next' in deps) return 'nextjs';
    if ('vite' in deps) return 'vite';
    if (Object.keys(deps).length > 0) return 'node';
  } catch {
    return 'unknown';
  }
  return 'unknown';
}

/**
 * Safely analyzes manifests, lockfile nodes, optional Next.js config, and source file imports
 * to uncover hidden, phantom, shadowed, or lifecycle-script dependencies WITHOUT executing code.
 */
export function detectHiddenDependencies(input: HiddenDepScanInput): HiddenDependencyFinding[] {
  const findings: HiddenDependencyFinding[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (f: HiddenDependencyFinding) => {
    const key = `${f.kind}:${f.packageName}:${f.detectedIn}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    findings.push(f);
  };

  let pkg: Record<string, unknown> = {};
  try {
    pkg = JSON.parse(input.packageJsonText) as Record<string, unknown>;
  } catch {
    return findings;
  }

  const directDeps = new Set<string>([
    ...Object.keys((pkg.dependencies as Record<string, string>) || {}),
    ...Object.keys((pkg.devDependencies as Record<string, string>) || {}),
    ...Object.keys((pkg.peerDependencies as Record<string, string>) || {}),
    ...Object.keys((pkg.optionalDependencies as Record<string, string>) || {}),
  ]);

  // 1. Flag lifecycle install scripts statically (never executed)
  const scripts = (pkg.scripts as Record<string, string>) || {};
  for (const hook of ['preinstall', 'install', 'postinstall', 'prepare']) {
    const cmd = scripts[hook];
    if (typeof cmd === 'string' && cmd.trim()) {
      const risky = /curl|wget|bash|sh\s+-c|eval|node\s+-e/i.test(cmd);
      pushUnique({
        id: `script-${hook}`,
        packageName: `${String(pkg.name || 'project')} (${hook})`,
        kind: 'lifecycle-script',
        severity: risky ? 'HIGH' : 'MODERATE',
        detectedIn: `package.json#scripts.${hook}`,
        summary: `Lifecycle hook "${hook}" runs automatically during npm install: ${cmd.slice(0, 100)}`,
        remediation: risky
          ? 'Review this install command carefully and run installs with --ignore-scripts in CI until audited.'
          : 'Confirm this lifecycle hook is required and deterministic across developer machines.',
      });
    }
  }

  // 2. Flag override / resolution pins that mask transitive versions
  const overrides = (pkg.overrides || pkg.resolutions || {}) as Record<string, unknown>;
  for (const [pkgName, val] of Object.entries(overrides)) {
    if (typeof val === 'string') {
      pushUnique({
        id: `override-${pkgName}`,
        packageName: pkgName,
        kind: 'override-pin',
        severity: 'LOW',
        detectedIn: pkg.overrides ? 'package.json#overrides' : 'package.json#resolutions',
        summary: `Forced transitive version pin (${val}) overrides upstream dependency ranges.`,
        remediation: 'Verify whether upstream packages have patched this range so the manual pin can be retired.',
      });
    }
  }

  // 3. Detect shadowed / duplicate versions across resolved lockfile nodes
  const versionsByName = new Map<string, string[]>();
  for (const n of input.nodes) {
    const list = versionsByName.get(n.name) || [];
    if (!list.includes(n.version)) list.push(n.version);
    versionsByName.set(n.name, list);
  }
  for (const [name, versions] of versionsByName.entries()) {
    if (versions.length > 1) {
      pushUnique({
        id: `shadow-${name}`,
        packageName: name,
        kind: 'shadowed-version',
        severity: 'MODERATE',
        detectedIn: 'lockfile',
        summary: `Multiple versions resolved in tree (${versions.join(', ')}), creating potential bundle bloat or patched/unpatched mismatch.`,
        remediation: `Run npm dedupe or add an override for "${name}" to align on a single safe version.`,
      });
    }
  }

  // 4. Static scan of optional Next.js config, pre-extracted specifiers, and raw source files
  const entriesToCheck: Array<[string, string[]]> = [];
  if (input.nextConfigText && input.nextConfigText.trim()) {
    entriesToCheck.push(['next.config', extractImportSpecifiers(input.nextConfigText)]);
  }
  if (input.importSpecifiers) {
    for (const [filePath, list] of Object.entries(input.importSpecifiers).slice(0, 200)) {
      if (Array.isArray(list)) {
        const safeList = list
          .filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length <= 214)
          .slice(0, 120);
        entriesToCheck.push([filePath.slice(0, 120), safeList]);
      }
    }
  }
  if (input.sourceFiles) {
    for (const [filePath, content] of Object.entries(input.sourceFiles).slice(0, 120)) {
      if (typeof content === 'string') {
        entriesToCheck.push([filePath.slice(0, 120), extractImportSpecifiers(content.slice(0, 80000))]);
      }
    }
  }

  const nextPluginHints = ['webpack', 'swc', 'babel', 'postcss', 'tailwind', 'sharp', 'sentry', 'eslint', 'next-'];

  for (const [filePath, specifiers] of entriesToCheck) {
    for (const spec of specifiers) {
      const rootPkg = extractPackageRoot(spec);
      if (!rootPkg) continue;

      if (!directDeps.has(rootPkg)) {
        const isConfig = filePath.startsWith('next.config');
        const isPlugin = isConfig || nextPluginHints.some((h) => rootPkg.includes(h));
        pushUnique({
          id: `phantom-${rootPkg}`,
          packageName: rootPkg,
          kind: isPlugin ? 'nextjs-plugin' : 'phantom-import',
          severity: isPlugin ? 'MODERATE' : 'HIGH',
          detectedIn: filePath,
          summary: isPlugin
            ? `Build-time plugin or Next.js integration "${rootPkg}" is imported in ${filePath} without being declared directly in package.json.`
            : `Phantom dependency "${rootPkg}" is imported in ${filePath} without a direct package.json declaration (relies on hoisting).`,
          remediation: `Declare "${rootPkg}" explicitly in package.json (npm install ${rootPkg}) to prevent breakage under pnpm/strict resolution and keep audits accurate.`,
        });
      }
    }
  }

  return findings;
}
