import { NextResponse } from 'next/server';
import { AUDIT_BENCHMARKS } from '@/src/shared/demoProjects.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const totals = AUDIT_BENCHMARKS.reduce(
    (acc, p) => {
      acc.projects += 1;
      acc.totalPackages += p.totalPackages;
      acc.matches += p.matches;
      acc.misses += p.misses;
      acc.extras += p.extras;
      acc.npmAuditTotal += p.npmAuditTotal;
      acc.widwayTotal += p.widwayTotal;
      acc.scanTimeMs += p.scanTimeMs;
      acc.npmAuditTimeMs += p.npmAuditTimeMs;
      acc.suggestedUpgradesTotal += p.suggestedUpgradesTotal;
      acc.upgradesInstalledAndPassed += p.upgradesInstalledAndPassed;
      return acc;
    },
    {
      projects: 0,
      totalPackages: 0,
      matches: 0,
      misses: 0,
      extras: 0,
      npmAuditTotal: 0,
      widwayTotal: 0,
      scanTimeMs: 0,
      npmAuditTimeMs: 0,
      suggestedUpgradesTotal: 0,
      upgradesInstalledAndPassed: 0,
    }
  );

  const recall = totals.npmAuditTotal > 0 ? totals.matches / totals.npmAuditTotal : 1;
  const precision = totals.widwayTotal > 0 ? totals.matches / totals.widwayTotal : 1;
  const upgradePassRate =
    totals.suggestedUpgradesTotal > 0
      ? totals.upgradesInstalledAndPassed / totals.suggestedUpgradesTotal
      : 1;

  return NextResponse.json({
    dataSource: 'illustrative-baseline',
    note: 'Curated fixture benchmark projects evaluated against recorded npm audit baselines.',
    projects: AUDIT_BENCHMARKS,
    summary: {
      ...totals,
      recall: Number((recall * 100).toFixed(1)),
      precision: Number((precision * 100).toFixed(1)),
      avgScanTimeMs: Math.round(totals.scanTimeMs / Math.max(1, totals.projects)),
      avgNpmAuditTimeMs: Math.round(totals.npmAuditTimeMs / Math.max(1, totals.projects)),
      upgradePassRate: Number((upgradePassRate * 100).toFixed(1)),
    },
  });
}
