import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isEmailAlreadyInUseError,
  isValidEmail,
  LAST_LOGIN_METHOD_KEY,
  loadLastLoginMethod,
  mapFirebaseAuthError,
  normalizeEmail,
  resolveEmailFlow,
  saveLastLoginMethod,
  validatePasswordInput,
  validateSignupInput,
  type StorageLike,
} from './loginState.ts';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe('loginState helpers', () => {
  it('normalizes and validates email addresses', () => {
    assert.equal(normalizeEmail('  Dev@Wideway.Studio '), 'dev@wideway.studio');
    assert.equal(isValidEmail('dev@wideway.studio'), true);
    assert.equal(isValidEmail('not-an-email'), false);
    assert.equal(isValidEmail('a@b'), false);
    assert.equal(isValidEmail('   '), false);
  });

  it('resolves email sign-in methods to the right inline step', () => {
    assert.equal(resolveEmailFlow(['password']), 'login');
    assert.equal(resolveEmailFlow(['github.com', 'password']), 'login');
    assert.equal(resolveEmailFlow(['github.com']), 'github_only');
    assert.equal(resolveEmailFlow([]), 'signup');
  });

  it('validates sign-up and sign-in inputs cleanly', () => {
    assert.equal(
      validateSignupInput({ name: 'A', password: 'password123', confirmPassword: 'password123' }),
      'Please enter your name (at least 2 characters).'
    );
    assert.equal(
      validateSignupInput({ name: 'Riya', password: '123', confirmPassword: '123' }),
      'Password must be at least 6 characters long.'
    );
    assert.equal(
      validateSignupInput({ name: 'Riya', password: 'password123', confirmPassword: 'password999' }),
      'Passwords do not match. Please re-enter them.'
    );
    assert.equal(
      validateSignupInput({ name: 'Riya', password: 'password123', confirmPassword: 'password123' }),
      null
    );
    assert.equal(validatePasswordInput(''), 'Please enter your password.');
    assert.equal(validatePasswordInput('secret1'), null);
  });

  it('maps Firebase error codes to friendly messages', () => {
    assert.equal(isEmailAlreadyInUseError({ code: 'auth/email-already-in-use' }), true);
    assert.equal(isEmailAlreadyInUseError({ code: 'auth/wrong-password' }), false);
    assert.match(
      mapFirebaseAuthError({ code: 'auth/operation-not-allowed' }),
      /Firebase Console/i
    );
    assert.match(
      mapFirebaseAuthError({ code: 'auth/invalid-credential' }),
      /Incorrect email or password/i
    );
  });

  it('persists and loads the last used login method safely', () => {
    const storage = createMemoryStorage();
    assert.equal(loadLastLoginMethod(storage), null);

    saveLastLoginMethod('github', storage);
    assert.equal(loadLastLoginMethod(storage), 'github');

    saveLastLoginMethod('email', storage);
    assert.equal(loadLastLoginMethod(storage), 'email');

    storage.setItem(LAST_LOGIN_METHOD_KEY, 'google');
    assert.equal(loadLastLoginMethod(storage), null);

    assert.equal(loadLastLoginMethod(null), null);
  });
});
