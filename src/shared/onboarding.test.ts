import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONBOARDING_STEPS,
  clampStepIndex,
  getOnboardingStorageKey,
  parseOnboardingStepParam,
  shouldAutoStartOnboarding,
  validateSelectedRepoList,
} from './onboarding';

test('ONBOARDING_STEPS defines 5 sequential post-login steps', () => {
  assert.deepEqual(
    ONBOARDING_STEPS.map((s) => s.id),
    ['welcome', 'repos', 'alerts', 'setup', 'done']
  );
  assert.equal(parseOnboardingStepParam('repos'), 1);
  assert.equal(parseOnboardingStepParam('alerts'), 2);
  assert.equal(parseOnboardingStepParam('4'), 3);
  assert.equal(parseOnboardingStepParam('invalid'), 0);
  assert.equal(clampStepIndex(-2), 0);
  assert.equal(clampStepIndex(99), 4);
});

test('shouldAutoStartOnboarding only redirects fresh accounts without projects or CLI codes', () => {
  assert.equal(shouldAutoStartOnboarding({ completed: false, connectedProjectCount: 0 }), true);
  assert.equal(shouldAutoStartOnboarding({ completed: true, connectedProjectCount: 0 }), false);
  assert.equal(shouldAutoStartOnboarding({ completed: false, connectedProjectCount: 2 }), false);
  assert.equal(
    shouldAutoStartOnboarding({ completed: false, connectedProjectCount: 0, hasPendingCliCode: true }),
    false
  );
  assert.equal(getOnboardingStorageKey('Dev@Example.com'), 'widway_onboarding_v1:dev@example.com');
});

test('validateSelectedRepoList accepts valid repos, deduplicates, and drops unsafe values', () => {
  const valid = validateSelectedRepoList([
    { owner: 'wideway-studio', name: 'next-app', branch: 'main', htmlUrl: 'https://github.com/wideway-studio/next-app' },
    { owner: 'wideway-studio', name: 'next-app', branch: 'dev' }, // duplicate
    { owner: '../bad', name: 'repo', branch: 'main' },
    { owner: 'acme', name: 'web', branch: '--evil' },
    { owner: 'acme', name: 'api', branch: 'release/v1.0', htmlUrl: 'javascript:alert(1)' },
  ]);

  assert.equal(valid.length, 2);
  assert.equal(valid[0].fullName, 'wideway-studio/next-app');
  assert.equal(valid[1].fullName, 'acme/api');
  assert.equal(valid[1].htmlUrl, 'https://github.com/acme/api');
});
