import type { ScanSnapshot, SnapshotDiff } from './types';

export function compareSnapshots(base: ScanSnapshot, target: ScanSnapshot): SnapshotDiff {
  const baseVulns = new Map<string, { packageName: string; version: string; vulnId: string; severity: ScanSnapshot['nodes'][number]['highestSeverity'] }>();
  const targetVulns = new Map<string, { packageName: string; version: string; vulnId: string; severity: ScanSnapshot['nodes'][number]['highestSeverity'] }>();

  const baseByName = new Map<string, { version: string; license: string; direct: boolean; vulnCount: number }>();
  const targetByName = new Map<string, { version: string; license: string; direct: boolean; vulnCount: number }>();

  for (const n of base.nodes) {
    const prev = baseByName.get(n.name);
    if (!prev || n.direct) {
      baseByName.set(n.name, { version: n.version, license: n.license, direct: n.direct, vulnCount: n.vulnerabilities.length });
    }
    for (const v of n.vulnerabilities) {
      baseVulns.set(`${n.name}::${v.id}`, {
        packageName: n.name,
        version: n.version,
        vulnId: v.id,
        severity: v.severity,
      });
    }
  }

  for (const n of target.nodes) {
    const prev = targetByName.get(n.name);
    if (!prev || n.direct) {
      targetByName.set(n.name, { version: n.version, license: n.license, direct: n.direct, vulnCount: n.vulnerabilities.length });
    }
    for (const v of n.vulnerabilities) {
      targetVulns.set(`${n.name}::${v.id}`, {
        packageName: n.name,
        version: n.version,
        vulnId: v.id,
        severity: v.severity,
      });
    }
  }

  const resolvedVulnerabilities: SnapshotDiff['resolvedVulnerabilities'] = [];
  for (const [k, bv] of baseVulns.entries()) {
    if (!targetVulns.has(k)) {
      resolvedVulnerabilities.push({
        packageName: bv.packageName,
        vulnId: bv.vulnId,
        severity: bv.severity,
        fromVersion: bv.version,
        toVersion: targetByName.get(bv.packageName)?.version ?? null,
      });
    }
  }

  const newVulnerabilities: SnapshotDiff['newVulnerabilities'] = [];
  for (const [k, tv] of targetVulns.entries()) {
    if (!baseVulns.has(k)) {
      newVulnerabilities.push({
        packageName: tv.packageName,
        vulnId: tv.vulnId,
        severity: tv.severity,
        version: tv.version,
      });
    }
  }

  const upgradedPackages: SnapshotDiff['upgradedPackages'] = [];
  const addedPackages: SnapshotDiff['addedPackages'] = [];
  const removedPackages: SnapshotDiff['removedPackages'] = [];
  const licenseChanges: SnapshotDiff['licenseChanges'] = [];

  for (const [name, tb] of targetByName.entries()) {
    const bb = baseByName.get(name);
    if (!bb) {
      addedPackages.push({ name, version: tb.version, direct: tb.direct });
    } else {
      if (bb.version !== tb.version) {
        upgradedPackages.push({
          name,
          fromVersion: bb.version,
          toVersion: tb.version,
          vulnsFixed: Math.max(0, bb.vulnCount - tb.vulnCount),
        });
      }
      if (bb.license !== tb.license) {
        licenseChanges.push({ name, fromLicense: bb.license, toLicense: tb.license });
      }
    }
  }

  for (const [name, bb] of baseByName.entries()) {
    if (!targetByName.has(name)) {
      removedPackages.push({ name, version: bb.version, direct: bb.direct });
    }
  }

  return {
    baseId: base.id,
    targetId: target.id,
    riskDelta: Number((target.summary.avgRiskScore - base.summary.avgRiskScore).toFixed(1)),
    projectRiskDelta: target.summary.projectRiskScore - base.summary.projectRiskScore,
    totalDepsDelta: target.summary.totalDependencies - base.summary.totalDependencies,
    resolvedVulnerabilities,
    newVulnerabilities,
    upgradedPackages,
    addedPackages,
    removedPackages,
    licenseChanges,
  };
}
