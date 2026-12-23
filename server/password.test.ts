import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from './password.ts';

test('hashPassword and verifyPassword use salted scrypt hashes and reject wrong passwords', () => {
  const h1 = hashPassword('correct-horse-battery');
  const h2 = hashPassword('correct-horse-battery');
  assert.ok(h1.startsWith('scrypt:'));
  assert.notEqual(h1, h2, 'each hash must use a unique random salt');
  assert.equal(verifyPassword('correct-horse-battery', h1), true);
  assert.equal(verifyPassword('wrong-password', h1), false);
  assert.equal(verifyPassword('', h1), false);
  assert.equal(verifyPassword('correct-horse-battery', 'invalid-format'), false);
  assert.equal(verifyPassword('correct-horse-battery', null), false);
});
