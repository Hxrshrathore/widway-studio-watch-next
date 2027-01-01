import { NextResponse } from 'next/server';
import { getRepoFile, validateBranchName, validateRepoIdentifier } from '@/server/github.ts';
import { getOwnerProjects, getUserPlan, hasOwnerProject, recordIngestedSnapshot } from '@/server/hub.ts';
import { buildGitHubCaller, enforceRateLimit, parseJsonBody, requireGitHubSession } from '@/server/http.ts';
import { runLiveDependencyScan } from '@/server/registry.ts';
import { detectFramework, detectHiddenDependencies } from '@/src/shared/hiddenDeps.ts';
import { validateSelectedRepoList } from '@/src/shared/onboarding.ts';
import { getPlanDefinition } from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'scan', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  const gh = await requireGitHubSession(req);
  if ('response' in gh) return gh.response;

  try {
    const caller = await buildGitHubCaller(req);
    if (!caller) {
      return NextResponse.json({ error: 'Unable to resolve GitHub account identity.' }, { status: 401 });
    }

    const body = await parseJsonBody<{ repos?: unknown }>(req);
    const selected = validateSelectedRepoList(body.repos);
    if (selected.length === 0) {
      return NextResponse.json({ error: 'Select at least one valid GitHub repository to sync.' }, { status: 400 });
    }

    const ownerPlan = await getUserPlan(caller.uid);
    const repoLimit = getPlanDefinition(ownerPlan.tier).limits.maxProjects;

    const synced: Array<{
      fullName: string;
      branch: string;
      snapshotId: string;
      vulnCount: number;
      hiddenCount: number;
      riskScore: number;
    }> = [];
    const skipped: Array<{ fullName: string; reason: string }> = [];

    for (const r of selected) {
      try {
        const owner = validateRepoIdentifier(r.owner);
        const name = validateRepoIdentifier(r.name);
        const branch = validateBranchName(r.branch);

        const pkg = await getRepoFile(gh.session.accessToken, owner, name, 'package.json', branch);
        if (!pkg) {
          skipped.push({ fullName: r.fullName, reason: `No root package.json on branch "${branch}"` });
          continue;
        }

        const alreadyConnected = await hasOwnerProject(caller.uid, name, r.fullName);
        if (repoLimit !== null && !alreadyConnected) {
          const currentCount = (await getOwnerProjects(caller.uid)).length;
          if (currentCount >= repoLimit) {
            skipped.push({
              fullName: r.fullName,
              reason: `Free plan limit (${repoLimit} repos max). Upgrade to Pro for unlimited repos.`,
            });
            continue;
          }
        }

        const lock =
          (await getRepoFile(gh.session.accessToken, owner, name, 'package-lock.json', branch)) ||
          (await getRepoFile(gh.session.accessToken, owner, name, 'yarn.lock', branch)) ||
          (await getRepoFile(gh.session.accessToken, owner, name, 'pnpm-lock.yaml', branch));
        const nextCfg =
          (await getRepoFile(gh.session.accessToken, owner, name, 'next.config.mjs', branch)) ||
          (await getRepoFile(gh.session.accessToken, owner, name, 'next.config.ts', branch)) ||
          (await getRepoFile(gh.session.accessToken, owner, name, 'next.config.js', branch));

        const baseSnapshot = await runLiveDependencyScan({
          packageJsonText: pkg.content,
          lockfileText: lock?.content || null,
          lockfileName: lock?.path || null,
          label: `${r.fullName} (${branch})`,
          sourceType: 'github',
          sourceRef: r.htmlUrl,
        });

        const hiddenDependencies = detectHiddenDependencies({
          packageJsonText: pkg.content,
          nodes: baseSnapshot.nodes,
          nextConfigText: nextCfg?.content || null,
        });

        const snapshot = {
          ...baseSnapshot,
          framework: detectFramework(pkg.content, nextCfg?.content || null),
          hiddenDependencies,
        };

        await recordIngestedSnapshot(caller.uid, caller.email, snapshot, { repoFullName: r.fullName });
        synced.push({
          fullName: r.fullName,
          branch,
          snapshotId: snapshot.id,
          vulnCount: snapshot.summary.totalVulnerabilities,
          hiddenCount: hiddenDependencies.length,
          riskScore: snapshot.summary.projectRiskScore,
        });
      } catch (innerErr) {
        skipped.push({
          fullName: r.fullName,
          reason: innerErr instanceof Error ? innerErr.message : 'Scan failed',
        });
      }
    }

    return NextResponse.json({ synced, skipped });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to sync selected repositories.' },
      { status: 502 }
    );
  }
}
