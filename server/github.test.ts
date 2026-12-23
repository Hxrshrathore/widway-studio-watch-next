import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedInstallPath,
  validateBranchName,
  validateRepoIdentifier,
} from './github.ts';

test('validateRepoIdentifier accepts valid owner/repo names and rejects traversal', () => {
  assert.equal(validateRepoIdentifier('wideway-studio'), 'wideway-studio');
  assert.equal(validateRepoIdentifier('next.js_app-1'), 'next.js_app-1');
  assert.throws(() => validateRepoIdentifier('../etc'));
  assert.throws(() => validateRepoIdentifier('owner/repo'));
  assert.throws(() => validateRepoIdentifier(''));
});

test('validateBranchName accepts standard git branches and rejects unsafe refs', () => {
  assert.equal(validateBranchName('main'), 'main');
  assert.equal(validateBranchName('feat/widway-watch'), 'feat/widway-watch');
  assert.equal(validateBranchName('release/v1.2.3'), 'release/v1.2.3');
  assert.throws(() => validateBranchName('-flag'));
  assert.throws(() => validateBranchName('main..other'));
  assert.throws(() => validateBranchName('bad branch'));
  assert.throws(() => validateBranchName('refs/heads/foo.lock'));
});

test('isAllowedInstallPath strictly allowlists expected Next.js config files', () => {
  assert.equal(isAllowedInstallPath('.npmrc'), true);
  assert.equal(isAllowedInstallPath('package.json'), true);
  assert.equal(isAllowedInstallPath('next.config.mjs'), true);
  assert.equal(isAllowedInstallPath('next.config.ts'), true);
  assert.equal(isAllowedInstallPath('.env'), false);
  assert.equal(isAllowedInstallPath('.github/workflows/ci.yml'), false);
  assert.equal(isAllowedInstallPath('../package.json'), false);
});
