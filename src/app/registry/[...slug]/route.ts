import { NextResponse } from 'next/server';
import { getUserPlan } from '@/server/hub.ts';
import { getRequestOrigin, parseJsonBody, requireCaller } from '@/server/http.ts';
import {
  buildRegistryPackument,
  countPublishedByOwnerAsync,
  deleteRegistryPackageAsync,
  getAllPackagesAsync,
  getPackageRecordAsync,
  getPackageTarballBufferAsync,
  publishRegistryPackageAsync,
  searchRegistryPackages,
} from '@/server/npmRegistry.ts';
import { checkQuota } from '@/src/shared/plans.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function extractRegistryRel(req: Request): string {
  const pathname = new URL(req.url).pathname;
  return pathname.replace(/^\/registry\/?/, '');
}

function decodeSegment(raw: string): string {
  try {
    return decodeURIComponent(raw).replace(/^\/+|\/+$/g, '');
  } catch {
    return '';
  }
}

async function handleGetOrHead(req: Request, method: 'GET' | 'HEAD') {
  const url = new URL(req.url);
  const rel = extractRegistryRel(req);

  if (rel === '-/ping') {
    return method === 'HEAD' ? new NextResponse(null, { status: 200 }) : NextResponse.json({});
  }

  if (rel === '-/v1/search') {
    const text = url.searchParams.get('text') || '';
    const size = Number(url.searchParams.get('size') || '20');
    const objects = searchRegistryPackages(await getAllPackagesAsync(), text, size);
    return NextResponse.json({ objects, total: objects.length, time: new Date().toISOString() });
  }

  if (rel === '-/whoami') {
    const auth = await requireCaller(req);
    if ('response' in auth) return auth.response;
    const plan = await getUserPlan(auth.caller.uid);
    return NextResponse.json({
      username: auth.caller.email,
      uid: auth.caller.uid,
      plan: plan.tier,
      reportingMode: plan.reportingMode,
    });
  }

  if (!rel || rel.startsWith('-/')) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  // Tarball download: /registry/<pkg>/-/<filename.tgz>
  const tarballMarker = '/-/';
  const tarballIdx = rel.indexOf(tarballMarker);
  if (tarballIdx !== -1) {
    const pkgName = decodeSegment(rel.slice(0, tarballIdx));
    const tail = rel.slice(tarballIdx + tarballMarker.length);
    const parts = tail.split('/');
    const requestedFile = parts.length === 1 ? decodeSegment(parts[0]) : decodeSegment(tail);
    const tb = await getPackageTarballBufferAsync(pkgName, requestedFile);
    if (!tb) {
      return NextResponse.json({ error: `Tarball not found for ${pkgName}` }, { status: 404 });
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/gzip',
      'Content-Disposition': `attachment; filename="${tb.downloadName}"`,
      'Content-Length': String(tb.size),
      ETag: `"${tb.shasum}"`,
      'X-Integrity': tb.integrity,
    };
    if (tb.deprecated) {
      headers['Warning'] = `299 - "${tb.deprecated}"`;
      headers['X-Deprecated-Package'] = pkgName;
    }
    if (tb.replacedBy) {
      headers['X-Moved-To'] = tb.replacedBy;
    }
    if (method === 'HEAD') return new NextResponse(null, { status: 200, headers });
    return new NextResponse(new Uint8Array(tb.buffer), { status: 200, headers });
  }

  // Packument or single-version manifest
  const decodedFull = decodeSegment(rel);
  const parts = decodedFull.split('/').filter(Boolean);
  let pkgName = decodedFull;
  let requestedVersion: string | null = null;

  if (decodedFull.startsWith('@')) {
    if (parts.length >= 3) {
      pkgName = `${parts[0]}/${parts[1]}`;
      requestedVersion = parts[2];
    }
  } else if (parts.length >= 2) {
    pkgName = parts[0];
    requestedVersion = parts[1];
  }

  const pkg = await getPackageRecordAsync(pkgName);
  if (!pkg) {
    return NextResponse.json({ error: `Package "${pkgName}" not found in next-depwatcher registry.` }, { status: 404 });
  }

  const packument = buildRegistryPackument(pkg, getRequestOrigin(req));
  if (requestedVersion) {
    const resolvedVer =
      requestedVersion === 'latest'
        ? pkg.distTags.latest || Object.keys(pkg.versions)[0]
        : pkg.distTags[requestedVersion] || requestedVersion;
    const verObj = (packument.versions as Record<string, unknown>)[resolvedVer];
    if (!verObj) {
      return NextResponse.json({ error: `Version "${requestedVersion}" not found for ${pkgName}.` }, { status: 404 });
    }
    if (method === 'HEAD') {
      return new NextResponse(null, { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return NextResponse.json(verObj);
  }

  if (method === 'HEAD') {
    return new NextResponse(null, { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return NextResponse.json(packument);
}

export async function GET(req: Request) {
  return handleGetOrHead(req, 'GET');
}

export async function HEAD(req: Request) {
  return handleGetOrHead(req, 'HEAD');
}

export async function PUT(req: Request) {
  const rel = extractRegistryRel(req);
  if (!rel || rel.startsWith('-/')) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const { caller } = auth;

  const pkgName = decodeSegment(rel);
  const plan = await getUserPlan(caller.uid);
  const existing = await getPackageRecordAsync(pkgName);
  if (!existing) {
    const quota = checkQuota({
      tier: plan.tier,
      resource: 'publishedPackages',
      currentCount: await countPublishedByOwnerAsync(caller.uid),
    });
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `Published package limit reached (${quota.limit} on ${plan.tier} plan). Upgrade to Pro to publish up to 100 packages.`,
          quota,
        },
        { status: 429 }
      );
    }
  }

  const payload = await parseJsonBody<Record<string, unknown>>(req);
  const pub = await publishRegistryPackageAsync({
    pkgName,
    ownerId: caller.uid,
    ownerLabel: caller.email,
    payload,
  });
  if ('error' in pub) {
    return NextResponse.json({ error: pub.error }, { status: pub.status });
  }
  return NextResponse.json(
    {
      ok: true,
      id: `${pub.name}@${pub.version}`,
      name: pub.name,
      version: pub.version,
      shasum: pub.shasum,
      integrity: pub.integrity,
      size: pub.size,
      tarballUrl: `${getRequestOrigin(req)}/registry/${pub.name}/-/${pub.name.split('/').pop()}-${pub.version}.tgz`,
    },
    { status: 201 }
  );
}

export async function DELETE(req: Request) {
  const rel = extractRegistryRel(req);
  if (!rel || rel.startsWith('-/')) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  const auth = await requireCaller(req);
  if ('response' in auth) return auth.response;
  const revIdx = rel.indexOf('/-rev/');
  const pkgRaw = revIdx !== -1 ? rel.slice(0, revIdx) : rel;
  const pkgName = decodeSegment(pkgRaw);
  const result = await deleteRegistryPackageAsync(pkgName, auth.caller.uid);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, deleted: pkgName });
}
