import test from 'node:test';
import assert from 'node:assert/strict';
import { getAppUrl, getCookieOptions, isHttpsRequest } from './config.ts';

test('getAppUrl and isHttpsRequest use localhost origin during non-production dev even when APP_URL points to prod', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAppUrl = process.env.APP_URL;
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'development';
    process.env.APP_URL = 'https://widway-studio-watch-next.vercel.app';
    const localReq = new Request('http://localhost:3000/api/auth/github/url', {
      headers: { host: 'localhost:3000' },
    });

    assert.equal(getAppUrl(localReq), 'http://localhost:3000');
    assert.equal(isHttpsRequest(localReq), false);
    assert.equal(getCookieOptions(localReq, '/auth/callback').secure, false);
    assert.equal(getCookieOptions(localReq, '/auth/callback').sameSite, 'lax');
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
    process.env.APP_URL = prevAppUrl;
  }
});

test('getAppUrl and isHttpsRequest strictly honor APP_URL in production against Host spoofing', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAppUrl = process.env.APP_URL;
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    process.env.APP_URL = 'https://widway-studio-watch-next.vercel.app';
    const spoofReq = new Request('http://localhost:3000/api/auth/github/url', {
      headers: { host: 'localhost:3000' },
    });

    assert.equal(getAppUrl(spoofReq), 'https://widway-studio-watch-next.vercel.app');
    assert.equal(isHttpsRequest(spoofReq), true);
    assert.equal(getCookieOptions(spoofReq, '/auth/callback').secure, true);
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
    process.env.APP_URL = prevAppUrl;
  }
});
