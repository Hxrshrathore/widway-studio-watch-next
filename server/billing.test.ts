import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyPolarSignature, verifyRazorpaySignature } from './storage/billing.ts';

test('verifyRazorpaySignature validates HMAC-SHA256 hex signatures in constant time', () => {
  const secret = 'rzp_wh_test_secret_123';
  const rawBody = Buffer.from(JSON.stringify({ event: 'subscription.activated' }), 'utf8');
  const validSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  assert.equal(verifyRazorpaySignature(rawBody, validSig, secret), true);
  assert.equal(verifyRazorpaySignature(rawBody, 'deadbeef', secret), false);
  assert.equal(verifyRazorpaySignature(Buffer.from('{"event":"tampered"}'), validSig, secret), false);
  assert.equal(verifyRazorpaySignature(rawBody, undefined, secret), false);
});

test('verifyPolarSignature validates Standard Webhooks HMAC signatures and rejects stale timestamps', () => {
  const rawSecretBytes = Buffer.from('polar_test_secret_bytes_32chars!');
  const secret = `whsec_${rawSecretBytes.toString('base64')}`;
  const rawBody = Buffer.from(JSON.stringify({ type: 'subscription.active' }), 'utf8');
  const webhookId = 'msg_12345';
  const nowSec = String(Math.floor(Date.now() / 1000));

  const signed = `${webhookId}.${nowSec}.${rawBody.toString('utf8')}`;
  const validB64 = crypto.createHmac('sha256', rawSecretBytes).update(signed).digest('base64');

  assert.equal(
    verifyPolarSignature({
      rawBody,
      webhookId,
      webhookTimestamp: nowSec,
      webhookSignature: `v1,${validB64}`,
      secret,
    }),
    true
  );

  // Stale timestamp (> 5 min old) must be rejected
  const staleSec = String(Math.floor(Date.now() / 1000) - 600);
  const staleSigned = `${webhookId}.${staleSec}.${rawBody.toString('utf8')}`;
  const staleB64 = crypto.createHmac('sha256', rawSecretBytes).update(staleSigned).digest('base64');
  assert.equal(
    verifyPolarSignature({
      rawBody,
      webhookId,
      webhookTimestamp: staleSec,
      webhookSignature: `v1,${staleB64}`,
      secret,
    }),
    false
  );

  assert.equal(
    verifyPolarSignature({
      rawBody,
      webhookId,
      webhookTimestamp: nowSec,
      webhookSignature: 'v1,invalidSignature==',
      secret,
    }),
    false
  );
});
