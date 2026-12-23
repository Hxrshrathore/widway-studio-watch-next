import { NextResponse } from 'next/server';
import { getRepoFile, listUserRepos } from '@/server/github.ts';
import { getOwnerProjects, getUserPlan, hasOwnerProject, recordIngestedSnapshot } from '@/server/hub.ts';
import { buildGitHubCaller, enforceRateLimit, requireGitHubSession } from '@/server/http.ts';
import { runLiveDependencyScan } from '@/server/registry.ts';
import { detectFramework, detectHiddenDependencies } from '@/src/shared/hiddenDeps.ts';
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
    const repos = await listUserRepos(gh.session.accessToken);
    const ownerPlan = await getUserPlan(caller.uid);
    const repoLimit = getPlanDefinition(ownerPlan.tier).limits.maxProjects;

    const synced: Array<{ fullName: string; branch: string; snapshotId: string; hiddenCount: number }> = [];
    const skipped: Array<{ fullName: string; reason: string }> = [];

    for (const r of repos.slice(0, 25)) {
      try {
        const pkg = await getRepoFile(gh.session.accessToken, r.owner, r.name, 'package.json', r.defaultBranch);
        if (!pkg) {
          skipped.push({ fullName: r.fullName, reason: 'No root package.json' });
          continue;
        }
        const alreadyConnected = await hasOwnerProject(caller.uid, r.name, r.fullName);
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
          (await getRepoFile(gh.session.accessToken, r.owner, r.name, 'package-lock.json', r.defaultBranch)) ||
          (await getRepoFile(gh.session.accessToken, r.owner, r.name, 'yarn.lock', r.defaultBranch)) ||
          (await getRepoFile(gh.session.accessToken, r.owner, r.name, 'pnpm-lock.yaml', r.defaultBranch));
        const nextCfg =
          (await getRepoFile(gh.session.accessToken, r.owner, r.name, 'next.config.mjs', r.defaultBranch)) ||
          (await getRepoFile(gh.session.accessToken, r.owner, r.name, 'next.config.ts', r.defaultBranch)) ||
          (await getRepoFile(gh.session.accessToken, r.owner, r.name, 'next.config.js', r.defaultBranch));

        const baseSnapshot = await runLiveDependencyScan({
          packageJsonText: pkg.content,
          lockfileText: lock?.content || null,
          lockfileName: lock?.path || null,
          label: `${r.fullName} (${r.defaultBranch})`,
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
          branch: r.defaultBranch,
          snapshotId: snapshot.id,
          hiddenCount: hiddenDependencies.length,
        });
      } catch (innerErr) {
        skipped.push({
          fullName: r.fullName,
          reason: innerErr instanceof Error ? innerErr.message : 'Scan failed',
        });
      }
    }

    return NextResponse.json({ totalRepos: repos.length, synced, skipped });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to sync repositories.' },
      { status: 502 }
    );
  }
}
