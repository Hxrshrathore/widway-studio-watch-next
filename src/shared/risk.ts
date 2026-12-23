import semver from 'semver';
import type {
  DependencyEdge,
  DependencyNode,
  DependencyScope,
  LicenseCategory,
  OutdatedKind,
  PriorityTier,
  RiskBreakdown,
  ScanSummary,
  SeverityLevel,
  Vulnerability,
} from './types';

export const SEVERITY_ORDER: Record<SeverityLevel, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MODERATE: 2,
  LOW: 1,
  NONE: 0,
};

export const SEVERITY_BASE_SCORE: Record<SeverityLevel, number> = {
  CRITICAL: 40,
  HIGH: 28,
  MODERATE: 16,
  LOW: 7,
  NONE: 0,
};

export function highestSeverity(vulns: Vulnerability[]): SeverityLevel {
  let max: SeverityLevel = 'NONE';
  for (const v of vulns) {
    if (SEVERITY_ORDER[v.severity] > SEVERITY_ORDER[max]) {
      max = v.severity;
    }
  }
  return max;
}

export function classifyLicense(rawLicense: string | null | undefined): LicenseCategory {
  if (!rawLicense || rawLicense.trim() === '' || rawLicense.toUpperCase() === 'UNKNOWN' || rawLicense.toUpperCase() === 'UNLICENSED') {
    return 'unknown';
  }
  const normalized = rawLicense.toUpperCase();
  if (
    normalized.includes('AGPL') ||
    normalized.includes('GPL-3') ||
    normalized.includes('GPL-2') ||
    /\bGPL\b/.test(normalized) ||
    normalized.includes('SSPL')
  ) {
    // Exclude pure LGPL unless standalone GPL
    if (!normalized.includes('LGPL') || /\b(A?GPL|SSPL)/.test(normalized)) {
      return 'copyleft';
    }
  }
  if (
    normalized.includes('LGPL') ||
    normalized.includes('MPL') ||
    normalized.includes('EPL') ||
    normalized.includes('CDDL')
  ) {
    return 'weak-copyleft';
  }
  if (
    normalized.includes('MIT') ||
    normalized.includes('ISC') ||
    normalized.includes('BSD') ||
    normalized.includes('APACHE') ||
    normalized.includes('0BSD') ||
    normalized.includes('UNLICENSE') ||
    normalized.includes('CC0') ||
    normalized.includes('BLUEOAK') ||
    normalized.includes('ARTISTIC') ||
    normalized.includes('ZLIB') ||
    normalized.includes('WTFPL')
  ) {
    return 'permissive';
  }
  return 'unknown';
}

export function computeOutdatedKind(installed: string, latest: string | null): OutdatedKind {
  if (!latest) return 'unknown';
  const cur = semver.coerce(installed);
  const lat = semver.coerce(latest);
  if (!cur || !lat) return 'unknown';
  if (!semver.lt(cur, lat)) return 'none';
  const diff = semver.diff(cur, lat);
  if (diff === 'major' || diff === 'premajor') return 'major';
  if (diff === 'minor' || diff === 'preminor') return 'minor';
  return 'patch';
}

export function exposureMultiplierForDepth(direct: boolean, depth: number): number {
  if (direct || depth <= 1) return 1.25;
  if (depth === 2) return 1.0;
  if (depth === 3) return 0.85;
  return 0.7;
}

export function scopeMultiplierForScope(scope: DependencyScope): number {
  if (scope === 'prod') return 1.2;
  if (scope === 'optional') return 0.9;
  if (scope === 'peer') return 0.85;
  return 0.65;
}

export function determineSuggestedFix(
  installed: string,
  latest: string | null,
  vulns: Vulnerability[],
  direct: boolean
): { suggestedFixVersion: string | null; fixType: DependencyNode['fixType'] } {
  const fixedVersions = vulns
    .map((v) => v.fixedVersion)
    .filter((v): v is string => Boolean(v) && Boolean(semver.valid(semver.coerce(v))));

  if (fixedVersions.length > 0) {
    // Pick the highest required fixed version so one upgrade resolves all advisories
    fixedVersions.sort((a, b) => {
      const ca = semver.coerce(a);
      const cb = semver.coerce(b);
      if (!ca || !cb) return 0;
      return semver.rcompare(ca, cb);
    });
    const target = fixedVersions[0];
    const cur = semver.coerce(installed);
    const tgt = semver.coerce(target);
    if (!direct) {
      return { suggestedFixVersion: target, fixType: 'override' };
    }
    if (cur && tgt) {
      const diff = semver.diff(cur, tgt);
      if (diff === 'major' || diff === 'premajor') return { suggestedFixVersion: target, fixType: 'major' };
      if (diff === 'minor' || diff === 'preminor') return { suggestedFixVersion: target, fixType: 'minor' };
      return { suggestedFixVersion: target, fixType: 'patch' };
    }
    return { suggestedFixVersion: target, fixType: 'patch' };
  }

  if (latest) {
    const outdated = computeOutdatedKind(installed, latest);
    if (outdated !== 'none' && outdated !== 'unknown') {
      return { suggestedFixVersion: latest, fixType: outdated };
    }
  }

  return { suggestedFixVersion: null, fixType: 'none' };
}

export interface RiskInput {
  vulnerabilities: Vulnerability[];
  direct: boolean;
  depth: number;
  scope: DependencyScope;
  outdatedKind: OutdatedKind;
  deprecated: string | null;
  licenseCategory: LicenseCategory;
  suggestedFixVersion: string | null;
  fixType: DependencyNode['fixType'];
}

export function calculateRiskScore(input: RiskInput): RiskBreakdown {
  const sev = highestSeverity(input.vulnerabilities);
  // Multi-vuln stacking: primary advisory base + up to +14 for additional advisories
  const baseSingle = SEVERITY_BASE_SCORE[sev];
  const extraCount = Math.max(0, input.vulnerabilities.length - 1);
  const baseSeverity = baseSingle > 0 ? Math.min(54, baseSingle + Math.min(14, extraCount * 5)) : 0;

  const exposureMultiplier = exposureMultiplierForDepth(input.direct, input.depth);
  const scopeMultiplier = scopeMultiplierForScope(input.scope);

  const hasFix = input.vulnerabilities.some((v) => Boolean(v.fixedVersion));
  let fixabilityBoost = 0;
  if (input.vulnerabilities.length > 0 && hasFix) {
    fixabilityBoost = input.fixType === 'major' ? 4 : 12;
  }

  const outdatedPenalty =
    input.outdatedKind === 'major' ? 8 : input.outdatedKind === 'minor' ? 3 : input.outdatedKind === 'patch' ? 1 : 0;
  const deprecatedPenalty = input.deprecated ? 10 : 0;
  const licensePenalty =
    input.licenseCategory === 'copyleft'
      ? 8
      : input.licenseCategory === 'unknown'
        ? 6
        : input.licenseCategory === 'weak-copyleft'
          ? 3
          : 0;

  const vulnWeighted = baseSeverity * exposureMultiplier * scopeMultiplier;
  const rawScore = Number(
    (vulnWeighted + fixabilityBoost + outdatedPenalty + deprecatedPenalty + licensePenalty).toFixed(1)
  );
  const finalScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  let priorityTier: PriorityTier = 'CLEAR';
  if (finalScore >= 70 || (sev === 'CRITICAL' && input.scope === 'prod')) {
    priorityTier = 'P0';
  } else if (finalScore >= 45 || (sev === 'HIGH' && input.scope === 'prod')) {
    priorityTier = 'P1';
  } else if (finalScore >= 24 || sev === 'MODERATE' || input.licenseCategory === 'copyleft') {
    priorityTier = 'P2';
  } else if (finalScore >= 8) {
    priorityTier = 'P3';
  }

  const reasons: string[] = [];
  if (baseSeverity > 0) {
    reasons.push(`${sev} advisory base (${baseSingle}) × ${exposureMultiplier} depth × ${scopeMultiplier} ${input.scope}`);
    if (extraCount > 0) {
      reasons.push(`+${Math.min(14, extraCount * 5)} from ${extraCount} additional advisory${extraCount > 1 ? 'ies' : ''}`);
    }
  }
  if (fixabilityBoost > 0) {
    reasons.push(
      input.fixType === 'major'
        ? `+4 fix available via major bump`
        : `+12 quick-win fix available`
    );
  }
  if (outdatedPenalty > 0) {
    reasons.push(`+${outdatedPenalty} ${input.outdatedKind} version behind latest`);
  }
  if (deprecatedPenalty > 0) {
    reasons.push('+10 package marked deprecated');
  }
  if (licensePenalty > 0) {
    reasons.push(`+${licensePenalty} ${input.licenseCategory} license review`);
  }
  if (reasons.length === 0) {
    reasons.push('No advisories, license issues, or version lag detected');
  }

  return {
    baseSeverity,
    exposureMultiplier,
    scopeMultiplier,
    fixabilityBoost,
    outdatedPenalty,
    deprecatedPenalty,
    licensePenalty,
    rawScore,
    finalScore,
    priorityTier,
    reasons,
  };
}

export function buildEdgesAndSummary(nodes: DependencyNode[]): {
  edges: DependencyEdge[];
  summary: ScanSummary;
} {
  const nodeMap = new Map<string, DependencyNode>(nodes.map((n) => [n.id, n]));
  const edges: DependencyEdge[] = [];
  const edgeKeys = new Set<string>();

  for (const node of nodes) {
    if (node.direct) {
      const k = `ROOT->${node.id}`;
      if (!edgeKeys.has(k)) {
        edgeKeys.add(k);
        edges.push({
          source: 'ROOT',
          target: node.id,
          isDirect: true,
          carriesRisk: node.highestSeverity,
        });
      }
    }
    for (const childId of node.dependencies) {
      const child = nodeMap.get(childId);
      if (!child) continue;
      const k = `${node.id}->${childId}`;
      if (!edgeKeys.has(k)) {
        edgeKeys.add(k);
        edges.push({
          source: node.id,
          target: childId,
          isDirect: false,
          carriesRisk: child.highestSeverity,
        });
      }
    }
  }

  const bySeverity: Record<SeverityLevel, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MODERATE: 0,
    LOW: 0,
    NONE: 0,
  };

  let directCount = 0;
  let transitiveCount = 0;
  let maxDepth = 0;
  let vulnerablePackages = 0;
  let totalVulnerabilities = 0;
  let outdatedCount = 0;
  let majorOutdatedCount = 0;
  let deprecatedCount = 0;
  let licenseRiskCount = 0;
  let fixableCount = 0;
  let riskSum = 0;

  for (const node of nodes) {
    if (node.direct) directCount++;
    else transitiveCount++;
    if (node.depth > maxDepth) maxDepth = node.depth;

    if (node.vulnerabilities.length > 0) {
      vulnerablePackages++;
      totalVulnerabilities += node.vulnerabilities.length;
      if (node.vulnerabilities.some((v) => Boolean(v.fixedVersion))) {
        fixableCount++;
      }
      for (const v of node.vulnerabilities) {
        bySeverity[v.severity]++;
      }
    } else {
      bySeverity.NONE++;
    }

    if (node.outdatedKind === 'major' || node.outdatedKind === 'minor' || node.outdatedKind === 'patch') {
      outdatedCount++;
      if (node.outdatedKind === 'major') majorOutdatedCount++;
    }
    if (node.deprecated) deprecatedCount++;
    if (node.licenseCategory === 'copyleft' || node.licenseCategory === 'unknown') {
      licenseRiskCount++;
    }
    riskSum += node.risk.finalScore;
  }

  const avgRiskScore = nodes.length > 0 ? Math.round((riskSum / nodes.length) * 10) / 10 : 0;
  // Project score leans heavily on the top 5 riskiest packages so one critical prod vuln isn't diluted
  const topScores = [...nodes].map((n) => n.risk.finalScore).sort((a, b) => b - a);
  const top5Avg =
    topScores.length > 0
      ? topScores.slice(0, 5).reduce((acc, s) => acc + s, 0) / Math.min(5, topScores.length)
      : 0;
  const projectRiskScore = Math.min(100, Math.round(top5Avg * 0.78 + avgRiskScore * 0.22));

  return {
    edges,
    summary: {
      totalDependencies: nodes.length,
      directCount,
      transitiveCount,
      maxDepth,
      vulnerablePackages,
      totalVulnerabilities,
      bySeverity,
      outdatedCount,
      majorOutdatedCount,
      deprecatedCount,
      licenseRiskCount,
      avgRiskScore,
      projectRiskScore,
      fixableCount,
    },
  };
}

export interface RiskExample {
  title: string;
  scenario: string;
  input: RiskInput;
  result: RiskBreakdown;
}

export const RISK_WORKED_EXAMPLES: RiskExample[] = [
  {
    title: 'Direct Critical runtime bug with patch',
    scenario: 'axios@0.21.1 in production dependencies with CVE fixed in 0.21.4',
    input: {
      vulnerabilities: [
        {
          id: 'GHSA-cph5-m8f7-6c5x',
          aliases: ['CVE-2021-3749'],
          summary: 'Regular expression denial of service in trim function',
          details: '',
          severity: 'CRITICAL',
          cvssScore: 9.8,
          cvssVector: null,
          affectedRange: '<0.21.4',
          fixedVersion: '0.21.4',
          publishedAt: null,
          modifiedAt: null,
          referenceUrl: null,
          source: 'OSV',
        },
      ],
      direct: true,
      depth: 1,
      scope: 'prod',
      outdatedKind: 'major',
      deprecated: null,
      licenseCategory: 'permissive',
      suggestedFixVersion: '0.21.4',
      fixType: 'patch',
    },
    result: calculateRiskScore({
      vulnerabilities: [
        {
          id: 'GHSA-cph5-m8f7-6c5x',
          aliases: ['CVE-2021-3749'],
          summary: 'Regular expression denial of service in trim function',
          details: '',
          severity: 'CRITICAL',
          cvssScore: 9.8,
          cvssVector: null,
          affectedRange: '<0.21.4',
          fixedVersion: '0.21.4',
          publishedAt: null,
          modifiedAt: null,
          referenceUrl: null,
          source: 'OSV',
        },
      ],
      direct: true,
      depth: 1,
      scope: 'prod',
      outdatedKind: 'major',
      deprecated: null,
      licenseCategory: 'permissive',
      suggestedFixVersion: '0.21.4',
      fixType: 'patch',
    }),
  },
  {
    title: 'Deep transitive High dev advisory',
    scenario: 'minimist@1.2.5 nested at depth 3 inside a dev-only bundler plugin',
    input: {
      vulnerabilities: [
        {
          id: 'GHSA-xvch-5gv4-984h',
          aliases: ['CVE-2021-44906'],
          summary: 'Prototype pollution in minimist',
          details: '',
          severity: 'HIGH',
          cvssScore: 8.1,
          cvssVector: null,
          affectedRange: '<1.2.6',
          fixedVersion: '1.2.6',
          publishedAt: null,
          modifiedAt: null,
          referenceUrl: null,
          source: 'OSV',
        },
      ],
      direct: false,
      depth: 3,
      scope: 'dev',
      outdatedKind: 'patch',
      deprecated: null,
      licenseCategory: 'permissive',
      suggestedFixVersion: '1.2.6',
      fixType: 'override',
    },
    result: calculateRiskScore({
      vulnerabilities: [
        {
          id: 'GHSA-xvch-5gv4-984h',
          aliases: ['CVE-2021-44906'],
          summary: 'Prototype pollution in minimist',
          details: '',
          severity: 'HIGH',
          cvssScore: 8.1,
          cvssVector: null,
          affectedRange: '<1.2.6',
          fixedVersion: '1.2.6',
          publishedAt: null,
          modifiedAt: null,
          referenceUrl: null,
          source: 'OSV',
        },
      ],
      direct: false,
      depth: 3,
      scope: 'dev',
      outdatedKind: 'patch',
      deprecated: null,
      licenseCategory: 'permissive',
      suggestedFixVersion: '1.2.6',
      fixType: 'override',
    }),
  },
  {
    title: 'Clean dependency with GPL copyleft license',
    scenario: 'Direct production package with zero CVEs but copyleft licensing obligations',
    input: {
      vulnerabilities: [],
      direct: true,
      depth: 1,
      scope: 'prod',
      outdatedKind: 'minor',
      deprecated: null,
      licenseCategory: 'copyleft',
      suggestedFixVersion: null,
      fixType: 'none',
    },
    result: calculateRiskScore({
      vulnerabilities: [],
      direct: true,
      depth: 1,
      scope: 'prod',
      outdatedKind: 'minor',
      deprecated: null,
      licenseCategory: 'copyleft',
      suggestedFixVersion: null,
      fixType: 'none',
    }),
  },
];
