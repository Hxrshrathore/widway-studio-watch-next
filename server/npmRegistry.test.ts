import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  buildRegistryPackument,
  computeTarballFileId,
  DEPRECATED_LEGACY_PKG_NAME,
  DEPRECATED_LEGACY_LAST_VERSION,
  DEPRECATION_MESSAGE,
  getBuiltinPackageRecord,
  getPackageRecord,
  getPackageTarballBuffer,
  isValidRegistryTarballPath,
  publishRegistryPackage,
  sanitizeTarballFilename,
  searchRegistryPackages,
  validatePackageName,
} from './npmRegistry.ts';
import { buildPackageTarball, buildPackument } from './tarball.ts';

test('validatePackageName accepts valid npm names and blocks traversal', () => {
  assert.equal(validatePackageName('next-depwatcher').valid, true);
  assert.equal(validatePackageName('@acme/next-depwatcher').valid, true);
  assert.equal(validatePackageName('my-pkg-1').valid, true);
  assert.equal(validatePackageName('../etc/passwd').valid, false);
  assert.equal(validatePackageName('@scope/../../secret').valid, false);
  assert.equal(validatePackageName('UPPERCASE').valid, false);
  assert.equal(validatePackageName('').valid, false);
});

test('isValidRegistryTarballPath strictly confines hashed tarball files', () => {
  const base = path.resolve('/tmp/widway-tarballs');
  const fileId = computeTarballFileId('@acme/demo', '1.0.0');
  const okPath = isValidRegistryTarballPath(base, fileId);
  assert.ok(okPath && okPath.startsWith(base + path.sep));
  assert.equal(isValidRegistryTarballPath(base, '../secret.tgz'), null);
  assert.equal(isValidRegistryTarballPath(base, 'not-a-hash.tgz'), null);
});

test('searchRegistryPackages and packument builder return npm-compatible metadata', () => {
  const builtin = getBuiltinPackageRecord();
  const packument = buildRegistryPackument(builtin, 'https://example.test');
  const latestVer = builtin.distTags.latest;
  assert.equal(packument.name, 'next-depwatcher');
  assert.equal(packument['dist-tags'].latest, latestVer);
  const v = (packument.versions as Record<string, { dist: { integrity: string; tarball: string } }>)[latestVer];
  assert.ok(v.dist.integrity.startsWith('sha512-'));
  assert.ok(v.dist.tarball.includes('/registry/next-depwatcher/-/'));
  assert.equal(sanitizeTarballFilename('next-depwatcher', latestVer), `next-depwatcher-${latestVer}.tgz`);

  const found = searchRegistryPackages([builtin], 'next-depwatcher');
  assert.equal(found.length, 1);
  assert.equal(found[0].package.name, 'next-depwatcher');

  const empty = searchRegistryPackages([builtin], 'nonexistent-xyz-pkg');
  assert.equal(empty.length, 0);
});

test('buildPackageTarball produces deterministic checksums and canonical tarball URL', () => {
  const first = buildPackageTarball();
  const second = buildPackageTarball();
  assert.equal(first.shasum, second.shasum);
  assert.equal(first.integrity, second.integrity);
  assert.equal(first.size, second.size);

  const packument = buildPackument('https://example.test');
  const ver = packument['dist-tags'].latest;
  assert.equal(
    packument.versions[ver].dist.tarball,
    `https://example.test/registry/next-depwatcher/-/next-depwatcher-${ver}.tgz`
  );
});

test('deprecated legacy package @wideway-studio/next-watch serves deprecation metadata and blocks overwrite', () => {
  const legacy = getPackageRecord(DEPRECATED_LEGACY_PKG_NAME);
  assert.ok(legacy);
  assert.equal(legacy.name, DEPRECATED_LEGACY_PKG_NAME);
  assert.equal(legacy.replacedBy, 'next-depwatcher');
  assert.equal(legacy.deprecated, DEPRECATION_MESSAGE);

  const packument = buildRegistryPackument(legacy, 'https://example.test') as {
    deprecated?: string;
    replacedBy?: string;
    versions: Record<string, { deprecated?: string; dist: { tarball: string } }>;
  };
  assert.equal(packument.deprecated, DEPRECATION_MESSAGE);
  assert.equal(packument.replacedBy, 'next-depwatcher');
  assert.equal(packument.versions[DEPRECATED_LEGACY_LAST_VERSION].deprecated, DEPRECATION_MESSAGE);
  assert.ok(
    packument.versions[DEPRECATED_LEGACY_LAST_VERSION].dist.tarball.includes(
      `/registry/${DEPRECATED_LEGACY_PKG_NAME}/-/next-watch-${DEPRECATED_LEGACY_LAST_VERSION}.tgz`
    )
  );

  const tb = getPackageTarballBuffer(DEPRECATED_LEGACY_PKG_NAME, `next-watch-${DEPRECATED_LEGACY_LAST_VERSION}.tgz`);
  assert.ok(tb);
  assert.equal(tb.deprecated, DEPRECATION_MESSAGE);
  assert.equal(tb.replacedBy, 'next-depwatcher');

  const blocked = publishRegistryPackage({
    pkgName: DEPRECATED_LEGACY_PKG_NAME,
    ownerId: 'user-1',
    ownerLabel: 'tester',
    payload: { versions: { '1.1.1': {} } },
  });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.status, 403);
});
