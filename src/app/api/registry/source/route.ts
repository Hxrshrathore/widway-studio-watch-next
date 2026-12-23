import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { getRequestOrigin } from '@/server/http.ts';
import { getPackageMeta } from '@/server/tarball.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const origin = getRequestOrigin(req);
  const meta = getPackageMeta();
  const pkgRoot = path.resolve(process.cwd(), 'packages/wid-way-next-watch');
  const allowlist = ['package.json', 'index.mjs', 'index.d.ts', 'bin/widway.mjs', 'README.md', 'CHANGELOG.md', 'PUBLISH.md', 'LICENSE'];
  const files: Array<{ path: string; content: string }> = [];
  for (const rel of allowlist) {
    const resolved = path.resolve(pkgRoot, rel);
    if (!resolved.startsWith(pkgRoot + path.sep)) continue;
    if (fs.existsSync(resolved)) {
      files.push({ path: rel, content: fs.readFileSync(resolved, 'utf8') });
    }
  }
  return NextResponse.json({
    name: meta.name,
    version: meta.version,
    registryUrl: `${origin}/registry/`,
    tarballUrl: `${origin}/registry/${meta.name}/-/${meta.name}-${meta.version}.tgz`,
    files,
  });
}
