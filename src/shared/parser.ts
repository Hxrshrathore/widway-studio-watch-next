import type { DependencyScope, ScanSnapshot } from './types';

export interface ParsedPackage {
  id: string; // `${name}@${version}`
  name: string;
  version: string;
  requestedRange: string | null;
  scope: DependencyScope;
  direct: boolean;
  depth: number;
  dependencies: string[]; // child package ids
  dependents: string[]; // parent package ids
  paths: string[][];
  license?: string;
}

export interface ParsedProjectGraph {
  projectName: string;
  projectVersion: string;
  lockfileFormat: ScanSnapshot['lockfileFormat'];
  packages: ParsedPackage[];
  warnings: string[];
}

function cleanVersion(raw: string): string {
  return raw.trim().replace(/^[\^~>=<v]+/, '').split(' ')[0] || '0.0.0';
}

function extractNameFromLockPath(pkgPath: string): string {
  const parts = pkgPath.split('node_modules/');
  return parts[parts.length - 1] || pkgPath;
}

export function parseProjectFiles(
  packageJsonText: string,
  lockfileText?: string | null,
  lockfileName?: string | null
): ParsedProjectGraph {
  const warnings: string[] = [];
  if (!packageJsonText || !packageJsonText.trim()) {
    throw new Error('package.json content is empty.');
  }

  let pkgJson: Record<string, unknown>;
  try {
    pkgJson = JSON.parse(packageJsonText) as Record<string, unknown>;
  } catch {
    throw new Error('package.json is not valid JSON.');
  }

  if (typeof pkgJson !== 'object' || pkgJson === null || Array.isArray(pkgJson)) {
    throw new Error('package.json must be a JSON object.');
  }

  const projectName = typeof pkgJson.name === 'string' && pkgJson.name.trim() ? pkgJson.name.trim() : 'unnamed-project';
  const projectVersion = typeof pkgJson.version === 'string' && pkgJson.version.trim() ? pkgJson.version.trim() : '0.0.0';

  const directDeps = (pkgJson.dependencies && typeof pkgJson.dependencies === 'object' ? pkgJson.dependencies : {}) as Record<string, string>;
  const directDevDeps = (pkgJson.devDependencies && typeof pkgJson.devDependencies === 'object' ? pkgJson.devDependencies : {}) as Record<string, string>;
  const directOptDeps = (pkgJson.optionalDependencies && typeof pkgJson.optionalDependencies === 'object' ? pkgJson.optionalDependencies : {}) as Record<string, string>;
  const directPeerDeps = (pkgJson.peerDependencies && typeof pkgJson.peerDependencies === 'object' ? pkgJson.peerDependencies : {}) as Record<string, string>;

  const directScopeMap = new Map<string, { scope: DependencyScope; range: string }>();
  for (const [name, range] of Object.entries(directPeerDeps)) {
    directScopeMap.set(name, { scope: 'peer', range: String(range) });
  }
  for (const [name, range] of Object.entries(directOptDeps)) {
    directScopeMap.set(name, { scope: 'optional', range: String(range) });
  }
  for (const [name, range] of Object.entries(directDevDeps)) {
    directScopeMap.set(name, { scope: 'dev', range: String(range) });
  }
  for (const [name, range] of Object.entries(directDeps)) {
    directScopeMap.set(name, { scope: 'prod', range: String(range) });
  }

  const rawLock = (lockfileText || '').trim();
  if (rawLock) {
    // 1. JSON lockfile (package-lock.json v1, v2, v3)
    if (rawLock.startsWith('{') || (lockfileName && lockfileName.endsWith('.json'))) {
      try {
        const lock = JSON.parse(rawLock) as Record<string, unknown>;
        return parseNpmLockfile(projectName, projectVersion, directScopeMap, lock, warnings);
      } catch {
        warnings.push('Lockfile looked like JSON but failed to parse; falling back to package.json direct dependencies.');
      }
    } else if (lockfileName?.includes('pnpm') || rawLock.includes('lockfileVersion:') || rawLock.includes('packages:')) {
      const parsed = parsePnpmLock(projectName, projectVersion, directScopeMap, rawLock, warnings);
      if (parsed.packages.length > 0) return parsed;
    } else if (lockfileName?.includes('yarn') || rawLock.includes('__metadata:') || rawLock.includes('resolved "')) {
      const parsed = parseYarnLock(projectName, projectVersion, directScopeMap, rawLock, warnings);
      if (parsed.packages.length > 0) return parsed;
    }
  }

  // Fallback: package.json only (direct deps)
  if (!rawLock) {
    warnings.push('No lockfile provided. Only direct dependencies from package.json are scanned; upload package-lock.json for full transitive depth.');
  }

  const packages: ParsedPackage[] = [];
  for (const [name, meta] of directScopeMap.entries()) {
    const version = cleanVersion(meta.range);
    packages.push({
      id: `${name}@${version}`,
      name,
      version,
      requestedRange: meta.range,
      scope: meta.scope,
      direct: true,
      depth: 1,
      dependencies: [],
      dependents: [],
      paths: [[projectName, name]],
    });
  }

  return {
    projectName,
    projectVersion,
    lockfileFormat: 'package-json-only',
    packages,
    warnings,
  };
}

function parseNpmLockfile(
  projectName: string,
  projectVersion: string,
  directScopeMap: Map<string, { scope: DependencyScope; range: string }>,
  lock: Record<string, unknown>,
  warnings: string[]
): ParsedProjectGraph {
  const versionNum = Number(lock.lockfileVersion || 1);
  const lockfileFormat: ScanSnapshot['lockfileFormat'] =
    versionNum >= 3 ? 'package-lock-v3' : versionNum === 2 ? 'package-lock-v2' : 'package-lock-v1';

  const nodeMap = new Map<string, ParsedPackage>();
  const rawDepsById = new Map<string, string[]>();

  const ensureNode = (
    name: string,
    version: string,
    scope: DependencyScope,
    direct: boolean,
    license?: string
  ): ParsedPackage => {
    const id = `${name}@${version}`;
    const existing = nodeMap.get(id);
    if (existing) {
      if (direct) existing.direct = true;
      if (scope === 'prod') existing.scope = 'prod';
      if (license && !existing.license) existing.license = license;
      return existing;
    }
    const directInfo = directScopeMap.get(name);
    const created: ParsedPackage = {
      id,
      name,
      version,
      requestedRange: directInfo ? directInfo.range : null,
      scope: directInfo ? directInfo.scope : scope,
      direct: direct || directScopeMap.has(name),
      depth: direct || directScopeMap.has(name) ? 1 : 99,
      dependencies: [],
      dependents: [],
      paths: [],
      license,
    };
    nodeMap.set(id, created);
    return created;
  };

  if (lock.packages && typeof lock.packages === 'object') {
    const pkgs = lock.packages as Record<string, Record<string, unknown>>;
    const byName = new Map<string, string>();

    // First pass: register all packages
    for (const [pkgPath, entry] of Object.entries(pkgs)) {
      if (pkgPath === '' || !entry || typeof entry !== 'object') continue;
      if (entry.link) continue;
      const version = typeof entry.version === 'string' ? entry.version : '';
      if (!version) continue;
      const name = typeof entry.name === 'string' ? entry.name : extractNameFromLockPath(pkgPath);
      const directInfo = directScopeMap.get(name);
      const isTopLevelDirect = Boolean(directInfo) && pkgPath.split('node_modules/').length === 2;
      const scope: DependencyScope = entry.dev ? 'dev' : entry.optional ? 'optional' : entry.peer ? 'peer' : 'prod';
      const license = typeof entry.license === 'string' ? entry.license : undefined;

      const node = ensureNode(name, version, scope, isTopLevelDirect, license);
      if (!byName.has(name) || isTopLevelDirect) {
        byName.set(name, node.id);
      }
    }

    // Second pass: wire dependency edges (resolving nested node_modules first, then hoisted)
    for (const [pkgPath, entry] of Object.entries(pkgs)) {
      if (pkgPath === '' || !entry || typeof entry !== 'object' || !entry.version) continue;
      const name = typeof entry.name === 'string' ? entry.name : extractNameFromLockPath(pkgPath);
      const parentId = `${name}@${String(entry.version)}`;
      const childNames = {
        ...((entry.dependencies && typeof entry.dependencies === 'object' ? entry.dependencies : {}) as Record<string, string>),
        ...((entry.optionalDependencies && typeof entry.optionalDependencies === 'object' ? entry.optionalDependencies : {}) as Record<string, string>),
      };

      const resolvedChildren: string[] = [];
      for (const depName of Object.keys(childNames)) {
        const nestedPath = `${pkgPath}/node_modules/${depName}`;
        const nestedEntry = pkgs[nestedPath];
        if (nestedEntry && typeof nestedEntry.version === 'string') {
          resolvedChildren.push(`${depName}@${nestedEntry.version}`);
        } else {
          const hoistedId = byName.get(depName);
          if (hoistedId) resolvedChildren.push(hoistedId);
        }
      }
      if (resolvedChildren.length > 0) {
        const prev = rawDepsById.get(parentId) || [];
        rawDepsById.set(parentId, Array.from(new Set([...prev, ...resolvedChildren])));
      }
    }
  } else if (lock.dependencies && typeof lock.dependencies === 'object') {
    // v1 recursive dependencies tree
    const walkV1 = (depsObj: Record<string, Record<string, unknown>>, parentId: string | null, isRoot: boolean) => {
      for (const [name, entry] of Object.entries(depsObj)) {
        if (!entry || typeof entry !== 'object' || typeof entry.version !== 'string') continue;
        const scope: DependencyScope = entry.dev ? 'dev' : entry.optional ? 'optional' : 'prod';
        const node = ensureNode(name, entry.version, scope, isRoot);
        if (parentId) {
          const list = rawDepsById.get(parentId) || [];
          if (!list.includes(node.id)) list.push(node.id);
          rawDepsById.set(parentId, list);
        }
        if (entry.requires && typeof entry.requires === 'object') {
          for (const reqName of Object.keys(entry.requires as Record<string, string>)) {
            const nested = (entry.dependencies as Record<string, Record<string, unknown>> | undefined)?.[reqName];
            if (nested && typeof nested.version === 'string') {
              const targetId = `${reqName}@${nested.version}`;
              const list = rawDepsById.get(node.id) || [];
              if (!list.includes(targetId)) list.push(targetId);
              rawDepsById.set(node.id, list);
            }
          }
        }
        if (entry.dependencies && typeof entry.dependencies === 'object') {
          walkV1(entry.dependencies as Record<string, Record<string, unknown>>, node.id, false);
        }
      }
    };
    walkV1(lock.dependencies as Record<string, Record<string, unknown>>, null, true);
  } else {
    warnings.push('No packages or dependencies map found in lockfile.');
  }

  // Link child/parent adjacency lists
  for (const [parentId, children] of rawDepsById.entries()) {
    const parent = nodeMap.get(parentId);
    if (!parent) continue;
    for (const childId of children) {
      if (childId === parentId) continue;
      const child = nodeMap.get(childId);
      if (!child) continue;
      if (!parent.dependencies.includes(childId)) parent.dependencies.push(childId);
      if (!child.dependents.includes(parentId)) child.dependents.push(parentId);
    }
  }

  computeDepthsAndPaths(projectName, nodeMap);

  return {
    projectName,
    projectVersion,
    lockfileFormat,
    packages: Array.from(nodeMap.values()),
    warnings,
  };
}

function parseYarnLock(
  projectName: string,
  projectVersion: string,
  directScopeMap: Map<string, { scope: DependencyScope; range: string }>,
  text: string,
  warnings: string[]
): ParsedProjectGraph {
  const nodeMap = new Map<string, ParsedPackage>();
  const blocks = text.split(/\n(?=\S)/);
  let parsedCount = 0;

  for (const block of blocks) {
    const lines = block.split('\n');
    const header = lines[0]?.trim();
    if (!header || header.startsWith('#') || header.startsWith('__metadata')) continue;
    const versionMatch = block.match(/^\s+version\s+"?([^"\s]+)"?/m);
    if (!versionMatch) continue;
    const version = versionMatch[1];

    const spec = header.split(',')[0].replace(/^"|"$/g, '');
    const atIdx = spec.lastIndexOf('@');
    if (atIdx <= 0) continue;
    const name = spec.slice(0, atIdx).replace(/^"|"$/g, '');
    const directInfo = directScopeMap.get(name);
    const id = `${name}@${version}`;
    if (!nodeMap.has(id)) {
      nodeMap.set(id, {
        id,
        name,
        version,
        requestedRange: directInfo?.range ?? null,
        scope: directInfo?.scope ?? 'prod',
        direct: Boolean(directInfo),
        depth: directInfo ? 1 : 2,
        dependencies: [],
        dependents: [],
        paths: directInfo ? [[projectName, name]] : [[projectName, '(transitive)', name]],
      });
      parsedCount++;
    }
  }

  if (parsedCount === 0) {
    warnings.push('Could not extract entries from yarn.lock.');
  }

  return {
    projectName,
    projectVersion,
    lockfileFormat: 'yarn-lock',
    packages: Array.from(nodeMap.values()),
    warnings,
  };
}

function parsePnpmLock(
  projectName: string,
  projectVersion: string,
  directScopeMap: Map<string, { scope: DependencyScope; range: string }>,
  text: string,
  warnings: string[]
): ParsedProjectGraph {
  const nodeMap = new Map<string, ParsedPackage>();
  const regex = /^\s{2,4}['"]?\/?((?:@[^/\s'"]+\/)?[^@\s'":(]+)[@/]([0-9]+\.[0-9]+\.[0-9]+[^'"\s:()]*)/gm;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const name = match[1];
    const version = match[2];
    const id = `${name}@${version}`;
    if (!nodeMap.has(id)) {
      const directInfo = directScopeMap.get(name);
      nodeMap.set(id, {
        id,
        name,
        version,
        requestedRange: directInfo?.range ?? null,
        scope: directInfo?.scope ?? 'prod',
        direct: Boolean(directInfo),
        depth: directInfo ? 1 : 2,
        dependencies: [],
        dependents: [],
        paths: directInfo ? [[projectName, name]] : [[projectName, '(transitive)', name]],
      });
    }
  }

  if (nodeMap.size === 0) {
    warnings.push('Could not extract package entries from pnpm-lock.yaml.');
  }

  return {
    projectName,
    projectVersion,
    lockfileFormat: 'pnpm-lock',
    packages: Array.from(nodeMap.values()),
    warnings,
  };
}

/** Cycle-safe BFS computing shortest depth and up to 3 paths from root. */
export function computeDepthsAndPaths(projectName: string, nodeMap: Map<string, ParsedPackage>): void {
  const queue: Array<{ id: string; depth: number; path: string[] }> = [];
  const visited = new Set<string>();

  for (const node of nodeMap.values()) {
    if (node.direct) {
      node.depth = 1;
      node.paths = [[projectName, node.name]];
      queue.push({ id: node.id, depth: 1, path: [projectName, node.name] });
      visited.add(node.id);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    const parent = nodeMap.get(current.id);
    if (!parent) continue;
    for (const childId of parent.dependencies) {
      const child = nodeMap.get(childId);
      if (!child) continue;
      if (current.path.includes(child.name)) continue; // break cycles
      const nextDepth = current.depth + 1;
      const nextPath = [...current.path, child.name];
      if (!visited.has(childId)) {
        visited.add(childId);
        child.depth = nextDepth;
        child.paths = [nextPath];
        queue.push({ id: childId, depth: nextDepth, path: nextPath });
      } else if (nextDepth <= child.depth + 1 && child.paths.length < 3) {
        child.paths.push(nextPath);
      }
    }
  }

  // Orphans / unreachable entries get a sane depth of 2
  for (const node of nodeMap.values()) {
    if (node.depth === 99) {
      node.depth = node.direct ? 1 : 2;
      if (node.paths.length === 0) {
        node.paths = [[projectName, node.name]];
      }
    }
  }
}
