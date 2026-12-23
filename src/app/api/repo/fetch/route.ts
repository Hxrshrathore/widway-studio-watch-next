import { NextResponse } from 'next/server';
import { enforceRateLimit, parseJsonBody } from '@/server/http.ts';
import { runLiveDependencyScan } from '@/server/registry.ts';
import { detectFramework, detectHiddenDependencies } from '@/src/shared/hiddenDeps.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_REPO_FETCH_BYTES = 6 * 1024 * 1024;

function parseGitHubRepoUrl(rawUrl: string): { owner: string; repo: string; branch: string } {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new Error('Enter a valid HTTPS GitHub repository URL (e.g. https://github.com/owner/repo).');
  }
  if (url.protocol !== 'https:' || (url.hostname !== 'github.com' && url.hostname !== 'www.github.com')) {
    throw new Error('Only https://github.com repository URLs are permitted.');
  }
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length < 2) {
    throw new Error('GitHub URL must include both owner and repository name.');
  }
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/, '');
  const safeName = /^[a-zA-Z0-9._-]+$/;
  if (!safeName.test(owner) || !safeName.test(repo)) {
    throw new Error('Repository owner or name contains unsupported characters.');
  }
  const branch = parts[2] === 'tree' && parts[3] && safeName.test(parts[3]) ? parts[3] : 'main';
  return { owner, repo, branch };
}

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, { bucket: 'scan', limit: 20, windowSeconds: 60 });
  if (limited) return limited;

  try {
    const body = await parseJsonBody<{ repoUrl?: unknown }>(req);
    if (typeof body.repoUrl !== 'string' || !body.repoUrl.trim()) {
      return NextResponse.json({ error: 'Repository URL is required.' }, { status: 400 });
    }
    const { owner, repo, branch } = parseGitHubRepoUrl(body.repoUrl);
    const baseRaw = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}`;

    const fetchRaw = async (filename: string) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const r = await fetch(`${baseRaw}/${filename}`, {
          headers: { 'User-Agent': 'wid-way-dependency-studio/1.0' },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!r.ok) return null;
        const text = await r.text();
        if (text.length > MAX_REPO_FETCH_BYTES) return null;
        return text;
      } catch {
        clearTimeout(timer);
        return null;
      }
    };

    const pkgText = await fetchRaw('package.json');
    if (!pkgText) {
      return NextResponse.json(
        {
          error: `Could not locate package.json on branch "${branch}" of ${owner}/${repo}. Confirm the repository is public and uses branch main or specify the tree URL.`,
        },
        { status: 404 }
      );
    }

    let lockfileText: string | null = null;
    let lockfileName: string | null = null;
    for (const candidate of ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock']) {
      const content = await fetchRaw(candidate);
      if (content) {
        lockfileText = content;
        lockfileName = candidate;
        break;
      }
    }

    const nextConfigText =
      (await fetchRaw('next.config.mjs')) ||
      (await fetchRaw('next.config.ts')) ||
      (await fetchRaw('next.config.js'));

    const baseSnapshot = await runLiveDependencyScan({
      packageJsonText: pkgText,
      lockfileText,
      lockfileName,
      label: `${owner}/${repo} (${branch})`,
      sourceType: 'github',
      sourceRef: `https://github.com/${owner}/${repo}`,
    });

    const snapshot = {
      ...baseSnapshot,
      framework: detectFramework(pkgText, nextConfigText),
      hiddenDependencies: detectHiddenDependencies({
        packageJsonText: pkgText,
        nodes: baseSnapshot.nodes,
        nextConfigText,
      }),
    };

    return NextResponse.json({ snapshot });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch repository manifests.' },
      { status: 400 }
    );
  }
}
