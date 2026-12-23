export type SeverityLevel = 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW' | 'NONE';

export type DependencyScope = 'prod' | 'dev' | 'optional' | 'peer';

export type PriorityTier = 'P0' | 'P1' | 'P2' | 'P3' | 'CLEAR';

export type LicenseCategory = 'permissive' | 'weak-copyleft' | 'copyleft' | 'unknown';

export type OutdatedKind = 'major' | 'minor' | 'patch' | 'none' | 'unknown';

export interface Vulnerability {
  id: string;
  aliases: string[];
  summary: string;
  details: string;
  severity: SeverityLevel;
  cvssScore: number | null;
  cvssVector: string | null;
  affectedRange: string;
  fixedVersion: string | null;
  publishedAt: string | null;
  modifiedAt: string | null;
  referenceUrl: string | null;
  source: 'OSV' | 'npm-advisory-fixture';
}

export interface RiskBreakdown {
  baseSeverity: number;
  exposureMultiplier: number;
  scopeMultiplier: number;
  fixabilityBoost: number;
  outdatedPenalty: number;
  deprecatedPenalty: number;
  licensePenalty: number;
  rawScore: number;
  finalScore: number; // Clamped 0–100
  priorityTier: PriorityTier;
  reasons: string[];
}

export interface DependencyNode {
  id: string; // e.g. "lodash@4.17.19"
  name: string;
  version: string;
  requestedRange: string | null;
  scope: DependencyScope;
  direct: boolean;
  depth: number; // 1 = direct, 2+ = transitive
  paths: string[][]; // Up to 3 shortest paths from root package name
  dependencies: string[]; // child node IDs
  dependents: string[]; // parent node IDs
  latestVersion: string | null;
  outdatedKind: OutdatedKind;
  deprecated: string | null;
  license: string;
  licenseCategory: LicenseCategory;
  description: string;
  homepage: string | null;
  vulnerabilities: Vulnerability[];
  highestSeverity: SeverityLevel;
  suggestedFixVersion: string | null;
  fixType: 'patch' | 'minor' | 'major' | 'override' | 'none';
  risk: RiskBreakdown;
}

export interface DependencyEdge {
  source: string; // "ROOT" or node id
  target: string; // node id
  isDirect: boolean;
  carriesRisk: SeverityLevel;
}

export interface ScanSummary {
  totalDependencies: number;
  directCount: number;
  transitiveCount: number;
  maxDepth: number;
  vulnerablePackages: number;
  totalVulnerabilities: number;
  bySeverity: Record<SeverityLevel, number>;
  outdatedCount: number;
  majorOutdatedCount: number;
  deprecatedCount: number;
  licenseRiskCount: number;
  avgRiskScore: number;
  projectRiskScore: number; // 0–100 aggregate
  fixableCount: number;
}

export type HiddenDepKind =
  | 'phantom-import'
  | 'lifecycle-script'
  | 'nextjs-plugin'
  | 'shadowed-version'
  | 'override-pin';

export interface HiddenDependencyFinding {
  id: string;
  packageName: string;
  kind: HiddenDepKind;
  severity: SeverityLevel;
  detectedIn: string;
  summary: string;
  remediation: string;
}

export interface ScanSnapshot {
  id: string;
  label: string;
  projectName: string;
  projectVersion: string;
  framework?: 'nextjs' | 'node' | 'vite' | 'unknown';
  lockfileFormat: 'package-lock-v3' | 'package-lock-v2' | 'package-lock-v1' | 'yarn-lock' | 'pnpm-lock' | 'package-json-only';
  sourceType: 'sample' | 'upload' | 'paste' | 'github' | 'rescan-simulated' | 'cli' | 'registry-hook';
  sourceRef: string;
  dataSource: 'live-npm-osv' | 'partial-cache' | 'curated-fixture';
  scannedAt: string;
  scanDurationMs: number;
  cacheHits: number;
  networkRequests: number;
  warnings: string[];
  nodes: DependencyNode[];
  edges: DependencyEdge[];
  summary: ScanSummary;
  hiddenDependencies?: HiddenDependencyFinding[];
  npmAuditBaselineId?: string;
}

export interface HubApiKeyPublic {
  id: string;
  label: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revoked: boolean;
}

export interface HubNotification {
  id: string;
  ownerId: string;
  projectId: string | null;
  projectName: string;
  severity: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW' | 'INFO';
  title: string;
  message: string;
  emailStatus: 'sent' | 'queued-local' | 'disabled' | 'failed';
  emailTarget: string | null;
  emailPreviewSubject: string;
  emailPreviewBody: string;
  read: boolean;
  createdAt: string;
}

export interface HubAlertSettings {
  alertEmail: string;
  emailAlertsEnabled: boolean;
  popupAlertsEnabled: boolean;
  minAlertSeverity: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'ALL';
}

export interface HubConnectedProject {
  id: string;
  projectName: string;
  label: string;
  framework: 'nextjs' | 'node' | 'vite' | 'unknown';
  sourceType: ScanSnapshot['sourceType'];
  riskScore: number;
  vulnCount: number;
  hiddenDepCount: number;
  totalDeps: number;
  lastSyncedAt: string;
  snapshotId: string;
}

export interface SnapshotDiff {
  baseId: string;
  targetId: string;
  riskDelta: number;
  projectRiskDelta: number;
  totalDepsDelta: number;
  resolvedVulnerabilities: Array<{
    packageName: string;
    vulnId: string;
    severity: SeverityLevel;
    fromVersion: string;
    toVersion: string | null;
  }>;
  newVulnerabilities: Array<{
    packageName: string;
    vulnId: string;
    severity: SeverityLevel;
    version: string;
  }>;
  upgradedPackages: Array<{
    name: string;
    fromVersion: string;
    toVersion: string;
    vulnsFixed: number;
  }>;
  addedPackages: Array<{ name: string; version: string; direct: boolean }>;
  removedPackages: Array<{ name: string; version: string; direct: boolean }>;
  licenseChanges: Array<{ name: string; fromLicense: string; toLicense: string }>;
}

export interface AIExplanationResult {
  packageName: string;
  installedVersion: string;
  highestSeverity: SeverityLevel;
  advisoryIds: string[];
  fixedVersion: string | null;
  explanation: string;
  impactSummary: string;
  upgradePath: string[];
  breakingChangeNotes: string;
  cliCommand: string;
  mitigationIfUnpatched: string | null;
  factsVerified: true;
  modelUsed: string;
}

export interface AIAskResult {
  question: string;
  answer: string;
  highlights: string[];
  matchedPackages: Array<{
    name: string;
    version: string;
    severity: SeverityLevel;
    reason: string;
    snapshotId: string;
  }>;
  suggestedView: 'overview' | 'graph' | 'findings' | 'compare' | 'hub' | null;
  followUps: string[];
  factsVerified: true;
  modelUsed: string;
}

export interface BatchUpgradeItem {
  name: string;
  fromVersion: string;
  toVersion: string;
  fixType: 'patch' | 'minor' | 'major' | 'override';
  direct: boolean;
  scope: DependencyScope;
  highestSeverity: SeverityLevel;
  riskScore: number;
  vulnCount: number;
}

export interface AIBatchUpgradePlan {
  projectName: string;
  strategySummary: string;
  estimatedRiskBefore: number;
  estimatedRiskAfterSafe: number;
  safeBatch: BatchUpgradeItem[];
  majorReview: BatchUpgradeItem[];
  unpatchedCount: number;
  safeInstallCommand: string;
  overridesSnippet: string;
  verificationSteps: string[];
  batchRationale: string;
  prTitle: string;
  factsVerified: true;
  modelUsed: string;
}

export interface AuditBenchmarkProject {
  id: string;
  name: string;
  lockfileFormat: string;
  totalPackages: number;
  npmAuditTotal: number;
  widwayTotal: number;
  matches: number;
  misses: number;
  extras: number;
  scanTimeMs: number;
  npmAuditTimeMs: number;
  suggestedUpgradesTotal: number;
  upgradesInstalledAndPassed: number;
  missedNotes: string;
  extraNotes: string;
}

export interface GitHubUserProfile {
  id: number;
  login: string;
  name: string;
  email: string | null;
  avatarUrl: string;
}

export interface GitHubRepoSummary {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  isPrivate: boolean;
  defaultBranch: string;
  htmlUrl: string;
  description: string | null;
  language: string | null;
  updatedAt: string;
  canPush: boolean;
}

export interface GitHubBranchSummary {
  name: string;
  isProtected: boolean;
}

export interface GitHubInstallFile {
  path: string;
  action: 'create' | 'update';
  content: string;
  summary: string;
  existingSha?: string | null;
}

export interface GitHubInstallPlan {
  owner: string;
  repo: string;
  branch: string;
  framework: 'nextjs' | 'react' | 'node' | 'unknown';
  summary: string;
  commitMessage: string;
  prTitle: string;
  prBody: string;
  files: GitHubInstallFile[];
  modelUsed: string;
  registryUrl: string;
}

export interface GitHubInstallResult {
  mode: 'direct' | 'pr';
  targetBranch: string;
  branchUsed: string;
  commitUrl: string | null;
  prUrl: string | null;
  filesCommitted: string[];
}
