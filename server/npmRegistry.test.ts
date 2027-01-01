import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  buildRegistryPackument,
  computeTarballFileId,
  getBuiltinPackageRecord,
  isValidRegistryTarballPath,
  sanitizeTarballFilename,
  searchRegistryPackages,
  validatePackageName,
} from './npmRegistry.ts';
import { buildPackageTarball, buildPackument } from './tarball.ts';

test('validatePackageName accepts valid npm names and blocks traversal', () => {
  assert.equal(validatePackageName('@wideway-studio/next-watch').valid, true);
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
  assert.equal(packument.name, '@wideway-studio/next-watch');
  assert.equal(packument['dist-tags'].latest, latestVer);
  const v = (packument.versions as Record<string, { dist: { integrity: string; tarball: string } }>)[latestVer];
  assert.ok(v.dist.integrity.startsWith('sha512-'));
  assert.ok(v.dist.tarball.includes('/registry/@wideway-studio/next-watch/-/'));
  assert.equal(sanitizeTarballFilename('@wideway-studio/next-watch', latestVer), `next-watch-${latestVer}.tgz`);

  const found = searchRegistryPackages([builtin], 'next-watch');
  assert.equal(found.length, 1);
  assert.equal(found[0].package.name, '@wideway-studio/next-watch');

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
    `https://example.test/registry/@wideway-studio/next-watch/-/next-watch-${ver}.tgz`
  );
});
