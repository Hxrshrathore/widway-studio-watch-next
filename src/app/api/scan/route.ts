import { NextResponse } from 'next/server';
import { enforceRateLimit, parseJsonBody } from '@/server/http.ts';
import { runLiveDependencyScan } from '@/server/registry.ts';
import { detectFramework, detectHiddenDependencies } from '@/src/shared/hiddenDeps.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'scan', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  try {
    const body = await parseJsonBody<{
      packageJsonText?: unknown;
      lockfileText?: unknown;
      lockfileName?: unknown;
      label?: unknown;
      sourceType?: unknown;
      sourceRef?: unknown;
    }>(req);

    if (typeof body.packageJsonText !== 'string' || !body.packageJsonText.trim()) {
      return NextResponse.json({ error: 'package.json text is required to run a scan.' }, { status: 400 });
    }

    const baseSnapshot = await runLiveDependencyScan({
      packageJsonText: body.packageJsonText,
      lockfileText: typeof body.lockfileText === 'string' ? body.lockfileText : null,
      lockfileName: typeof body.lockfileName === 'string' ? body.lockfileName : null,
      label: typeof body.label === 'string' ? body.label.slice(0, 100) : undefined,
      sourceType:
        body.sourceType === 'paste' || body.sourceType === 'upload' || body.sourceType === 'github'
          ? body.sourceType
          : 'upload',
      sourceRef: typeof body.sourceRef === 'string' ? body.sourceRef.slice(0, 200) : 'uploaded-manifest',
    });

    const snapshot = {
      ...baseSnapshot,
      framework: detectFramework(body.packageJsonText),
      hiddenDependencies: detectHiddenDependencies({
        packageJsonText: body.packageJsonText,
        nodes: baseSnapshot.nodes,
      }),
    };

    return NextResponse.json({ snapshot });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to scan the uploaded files.' },
      { status: 400 }
    );
  }
}
