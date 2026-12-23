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
  /** Optional raw next.config.* contents */
  nextConfigText?: string | null;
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

  // 4. Static scan of optional Next.js config and source files for phantom / undeclared imports
  const filesToScan: Array<[string, string]> = [];
  if (input.nextConfigText && input.nextConfigText.trim()) {
    filesToScan.push(['next.config', input.nextConfigText]);
  }
  if (input.sourceFiles) {
    for (const [filePath, content] of Object.entries(input.sourceFiles).slice(0, 60)) {
      if (typeof content === 'string') {
        filesToScan.push([filePath.slice(0, 120), content.slice(0, 60000)]);
      }
    }
  }

  const importRegex = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|require\s*\(\s*|import\s*\(\s*)['"]([^'"]+)['"]/g;
  const nextPluginHints = ['webpack', 'swc', 'babel', 'postcss', 'tailwind', 'sharp', 'sentry', 'eslint', 'next-'];

  for (const [filePath, content] of filesToScan) {
    let match: RegExpExecArray | null;
    importRegex.lastIndex = 0;
    while ((match = importRegex.exec(content)) !== null) {
      const rootPkg = extractPackageRoot(match[1]);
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
