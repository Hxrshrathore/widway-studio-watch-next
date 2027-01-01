import { NextResponse } from 'next/server';
import { getOwnerProjects, getUserPlan, hasOwnerProject, recordIngestedSnapshot } from '@/server/hub.ts';
import { enforceRateLimit, parseJsonBody, requireCaller } from '@/server/http.ts';
import { runLiveDependencyScan } from '@/server/registry.ts';
import { detectFramework, detectHiddenDependencies } from '@/src/shared/hiddenDeps.ts';
import { checkQuota } from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'scan', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  try {
    const body = await parseJsonBody<{
      packageJsonText?: unknown;
      lockfileText?: unknown;
      lockfileName?: unknown;
      nextConfigText?: unknown;
      sourceFiles?: unknown;
      importSpecifiers?: unknown;
      label?: unknown;
      sourceType?: unknown;
      repoFullName?: unknown;
    }>(req);

    if (typeof body.packageJsonText !== 'string' || !body.packageJsonText.trim()) {
      return NextResponse.json({ error: 'packageJsonText is required.' }, { status: 400 });
    }

    let incomingPkgName = '';
    try {
      const parsedPkg = JSON.parse(body.packageJsonText) as { name?: string };
      incomingPkgName = typeof parsedPkg.name === 'string' ? parsedPkg.name : '';
    } catch {
      // runLiveDependencyScan will report malformed JSON cleanly
    }

    const safeRepoFullName = typeof body.repoFullName === 'string' ? body.repoFullName.trim().slice(0, 140) : null;
    if (incomingPkgName && !(await hasOwnerProject(caller.uid, incomingPkgName, safeRepoFullName))) {
      const userPlan = await getUserPlan(caller.uid);
      const existingProjects = await getOwnerProjects(caller.uid);
      const repoQuota = checkQuota({
        tier: userPlan.tier,
        resource: 'projects',
        currentCount: existingProjects.length,
      });
      if (!repoQuota.allowed) {
        return NextResponse.json(
          {
            error: `Repository limit reached (${repoQuota.limit} repos on Free plan). Upgrade to Pro ($14.97/month, or 20% off annual) for unlimited repositories.`,
            upgradeTo: repoQuota.upgradeTo,
            quota: repoQuota,
          },
          { status: 429 }
        );
      }
    }

    const isHook = body.sourceType === 'registry-hook';
    const baseSnapshot = await runLiveDependencyScan({
      packageJsonText: body.packageJsonText,
      lockfileText: typeof body.lockfileText === 'string' ? body.lockfileText : null,
      lockfileName: typeof body.lockfileName === 'string' ? body.lockfileName : null,
      label: typeof body.label === 'string' ? body.label.slice(0, 100) : undefined,
      sourceType: isHook ? 'registry-hook' : 'cli',
      sourceRef: isHook ? '@wideway-studio/next-watch' : 'next-watch-cli',
    });

    const snapshot = {
      ...baseSnapshot,
      framework: detectFramework(
        body.packageJsonText,
        typeof body.nextConfigText === 'string' ? body.nextConfigText : null
      ),
      sourceType: isHook ? ('registry-hook' as const) : ('cli' as const),
      hiddenDependencies: detectHiddenDependencies({
        packageJsonText: body.packageJsonText,
        nodes: baseSnapshot.nodes,
        nextConfigText: typeof body.nextConfigText === 'string' ? body.nextConfigText : null,
        importSpecifiers:
          body.importSpecifiers && typeof body.importSpecifiers === 'object' && !Array.isArray(body.importSpecifiers)
            ? (body.importSpecifiers as Record<string, string[]>)
            : undefined,
        sourceFiles:
          body.sourceFiles && typeof body.sourceFiles === 'object' && !Array.isArray(body.sourceFiles)
            ? (body.sourceFiles as Record<string, string>)
            : undefined,
      }),
    };

    const { project, notification } = await recordIngestedSnapshot(caller.uid, caller.email, snapshot, {
      repoFullName: safeRepoFullName,
    });
    return NextResponse.json({ snapshot, project, notification });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to ingest project scan.' },
      { status: 400 }
    );
  }
}
