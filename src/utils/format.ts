import type { PriorityTier, ScanSnapshot, SeverityLevel } from '../shared/types';

export const SEVERITY_HEX: Record<SeverityLevel, string> = {
  CRITICAL: '#D70015',
  HIGH: '#C93400',
  MODERATE: '#9A6700',
  LOW: '#0066CC',
  NONE: '#248A3D',
};

export const SEVERITY_3D_INT: Record<SeverityLevel, number> = {
  CRITICAL: 0xff3b30,
  HIGH: 0xff9500,
  MODERATE: 0xeab308,
  LOW: 0x007aff,
  NONE: 0x34c759,
};

export const SEVERITY_INT = SEVERITY_3D_INT;

export const SEVERITY_TEXT_CLASS: Record<SeverityLevel, string> = {
  CRITICAL: 'text-[#D70015]',
  HIGH: 'text-[#C93400]',
  MODERATE: 'text-[#9A6700]',
  LOW: 'text-[#0066CC]',
  NONE: 'text-[#248A3D]',
};

export const SEVERITY_LABEL: Record<SeverityLevel, string> = {
  CRITICAL: 'Critical',
  HIGH: 'High',
  MODERATE: 'Moderate',
  LOW: 'Low',
  NONE: 'Clean',
};

export const PRIORITY_TEXT_CLASS: Record<PriorityTier, string> = {
  P0: 'text-[#D70015]',
  P1: 'text-[#C93400]',
  P2: 'text-[#9A6700]',
  P3: 'text-[#0066CC]',
  CLEAR: 'text-[#248A3D]',
};

export function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function exportSnapshotCsv(snapshot: ScanSnapshot): string {
  const header = [
    'package',
    'installed_version',
    'latest_version',
    'scope',
    'direct',
    'depth',
    'highest_severity',
    'vuln_count',
    'risk_score',
    'priority_tier',
    'suggested_fix',
    'license',
    'license_category',
    'shortest_path',
  ];
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const rows = snapshot.nodes.map((n) =>
    [
      n.name,
      n.version,
      n.latestVersion ?? '',
      n.scope,
      n.direct ? 'direct' : 'transitive',
      n.depth,
      n.highestSeverity,
      n.vulnerabilities.length,
      n.risk.finalScore,
      n.risk.priorityTier,
      n.suggestedFixVersion ?? '',
      n.license,
      n.licenseCategory,
      (n.paths[0] || []).join(' > '),
    ]
      .map(escape)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
