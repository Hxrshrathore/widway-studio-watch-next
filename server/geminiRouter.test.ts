import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyGeminiError,
  estimateTotalTokens,
  extractJsonText,
  GEMINI_FALLBACK_CATALOG,
  getGeminiRouterSnapshot,
  getPacificDateKey,
  msUntilNextPacificMidnight,
  resetGeminiRouterStateForTests,
  resolveGeminiModelChain,
  runStructuredGeminiJson,
} from './geminiRouter.ts';

const baseSchema = {
  type: 'object',
  properties: { answer: { type: 'string' } },
  required: ['answer'],
};

test('resolveGeminiModelChain orders cheapest/largest free-tier first and respects overrides', () => {
  const autoChain = resolveGeminiModelChain({ task: 'advisory', preferredModel: 'auto', fallbackModelsEnv: '' });
  assert.equal(autoChain[0].id, 'gemma-4-26b-a4b-it');
  assert.equal(autoChain[1].id, 'gemma-4-31b-it');
  assert.equal(autoChain[2].id, 'gemini-3.1-flash-lite');
  assert.equal(autoChain[3].id, 'gemini-3.5-flash-lite');
  assert.equal(autoChain[autoChain.length - 1].id, 'gemini-4-helium');
  assert.ok(!autoChain.some((m) => m.id === 'gemini-2.5-flash' || m.id === 'gemini-2.5-flash-lite'));

  // Explicit model goes first without duplicating later in the chain
  const pinned = resolveGeminiModelChain({
    task: 'advisory',
    preferredModel: 'gemini-3.5-flash-lite',
    fallbackModelsEnv: '',
  });
  assert.equal(pinned[0].id, 'gemini-3.5-flash-lite');
  assert.equal(pinned.filter((m) => m.id === 'gemini-3.5-flash-lite').length, 1);
  assert.equal(pinned[1].id, 'gemma-4-26b-a4b-it');

  // Code tasks skip Gemma 4 and start at Flash-Lite
  const codeChain = resolveGeminiModelChain({ task: 'code', preferredModel: 'auto', fallbackModelsEnv: '' });
  assert.equal(codeChain[0].id, 'gemini-3.1-flash-lite');
  assert.equal(codeChain[1].id, 'gemini-3.5-flash-lite');
  assert.ok(!codeChain.some((m) => m.family === 'gemma'));
});

test('Pacific date key and midnight reset helper produce valid bounds', () => {
  // 2027-01-01T02:00:00Z is 2026-12-31 18:00 PST
  const ts = Date.parse('2027-01-01T02:00:00Z');
  assert.equal(getPacificDateKey(ts), '2026-12-31');
  const ms = msUntilNextPacificMidnight(ts);
  assert.ok(ms >= 5 * 60 * 1000 && ms <= 25 * 60 * 60 * 1000);
  // Roughly 6 hours left until PST midnight
  assert.ok(Math.abs(ms - 6 * 60 * 60 * 1000) <= 30 * 60 * 1000);
});

test('classifyGeminiError differentiates auth, daily RPD, burst RPM, 503, 404, timeout, and bad JSON', () => {
  const now = Date.parse('2027-01-01T02:00:00Z');
  assert.equal(classifyGeminiError({ status: 401, message: 'API key invalid' }, now).retryable, false);
  assert.equal(classifyGeminiError({ status: 403, message: 'Permission denied' }, now).kind, 'auth');

  const rpd = classifyGeminiError({ status: 429, message: 'Quota exceeded for metric requests per day' }, now);
  assert.equal(rpd.kind, 'daily_quota');
  assert.ok(rpd.cooldownMs > 60 * 60 * 1000);

  const rpm = classifyGeminiError({ status: 429, message: 'Rate limit exceeded, retry in 25s' }, now);
  assert.equal(rpm.kind, 'rate_limit');
  assert.equal(rpm.cooldownMs, 25_000);

  const spike = classifyGeminiError({ status: 503, message: 'currently experiencing high demand' }, now);
  assert.equal(spike.kind, 'unavailable');
  assert.equal(spike.cooldownMs, 45_000);

  const sunset = classifyGeminiError({ status: 404, message: 'no longer available to new users' }, now);
  assert.equal(sunset.kind, 'not_found');
  assert.equal(sunset.cooldownMs, 24 * 60 * 60 * 1000);

  const timeout = classifyGeminiError(new Error('Request timed out: TimeoutError'), now);
  assert.equal(timeout.kind, 'timeout');

  const badJson = classifyGeminiError(new Error('Failed to parse structured JSON advice'), now);
  assert.equal(badJson.kind, 'bad_output');
  assert.equal(badJson.cooldownMs, 0);
});

test('router skips Gemma 4 when prompt exceeds 80% of 16K TPM ceiling', async () => {
  resetGeminiRouterStateForTests();
  const called: string[] = [];
  const hugePrompt = 'a'.repeat(50_000);
  assert.ok(estimateTotalTokens('sys', hugePrompt, 1200) > 16_000 * 0.8);

  const res = await runStructuredGeminiJson<{ answer: string }>(
    {
      task: 'advisory',
      preferredModel: 'auto',
      fallbackModelsEnv: '',
      systemInstruction: 'sys',
      prompt: hugePrompt,
      schema: baseSchema,
    },
    {
      now: () => 1_000_000,
      useRedis: false,
      invoke: async ({ model }) => {
        called.push(model.id);
        return '{"answer":"ok"}';
      },
    }
  );

  assert.equal(res.modelUsed, 'gemini-3.1-flash-lite');
  assert.deepEqual(called, ['gemini-3.1-flash-lite']);
});

test('router fails over on 503 and skips cooled-down models on subsequent calls', async () => {
  resetGeminiRouterStateForTests();
  let now = 2_000_000;
  const firstCalls: string[] = [];

  const first = await runStructuredGeminiJson<{ answer: string }>(
    {
      task: 'advisory',
      preferredModel: 'auto',
      fallbackModelsEnv: '',
      systemInstruction: 'sys',
      prompt: 'hi',
      schema: baseSchema,
    },
    {
      now: () => now,
      useRedis: false,
      invoke: async ({ model }) => {
        firstCalls.push(model.id);
        if (model.id === 'gemma-4-26b-a4b-it') {
          throw Object.assign(new Error('high demand'), { status: 503 });
        }
        return '```json\n{"answer":"from 31b"}\n```';
      },
    }
  );

  assert.equal(first.modelUsed, 'gemma-4-31b-it');
  assert.equal(first.parsed.answer, 'from 31b');
  assert.deepEqual(firstCalls, ['gemma-4-26b-a4b-it', 'gemma-4-31b-it']);

  // Second call 5s later should skip gemma-4-26b-a4b-it immediately
  now += 5_000;
  const secondCalls: string[] = [];
  const second = await runStructuredGeminiJson<{ answer: string }>(
    {
      task: 'advisory',
      preferredModel: 'auto',
      fallbackModelsEnv: '',
      systemInstruction: 'sys',
      prompt: 'hi again',
      schema: baseSchema,
    },
    {
      now: () => now,
      useRedis: false,
      invoke: async ({ model }) => {
        secondCalls.push(model.id);
        return '{"answer":"cached skip"}';
      },
    }
  );
  assert.equal(second.modelUsed, 'gemma-4-31b-it');
  assert.deepEqual(secondCalls, ['gemma-4-31b-it']);

  const snap = getGeminiRouterSnapshot(now);
  const gemma26 = snap.models.find((m) => m.id === 'gemma-4-26b-a4b-it');
  assert.ok((gemma26?.coolingDownSeconds ?? 0) >= 35);
});

test('router aborts immediately on auth error and handles malformed JSON without cooling down', async () => {
  resetGeminiRouterStateForTests();
  const authCalls: string[] = [];
  await assert.rejects(
    () =>
      runStructuredGeminiJson(
        {
          task: 'advisory',
          preferredModel: 'auto',
          fallbackModelsEnv: '',
          systemInstruction: 'sys',
          prompt: 'hi',
          schema: baseSchema,
        },
        {
          now: () => 3_000_000,
          useRedis: false,
          invoke: async ({ model }) => {
            authCalls.push(model.id);
            throw Object.assign(new Error('API_KEY_INVALID'), { status: 403 });
          },
        }
      ),
    /authentication failed/i
  );
  assert.deepEqual(authCalls, ['gemma-4-26b-a4b-it']);

  resetGeminiRouterStateForTests();
  const res = await runStructuredGeminiJson<{ answer: string }>(
    {
      task: 'advisory',
      preferredModel: 'auto',
      fallbackModelsEnv: '',
      systemInstruction: 'sys',
      prompt: 'hi',
      schema: baseSchema,
    },
    {
      now: () => 3_000_000,
      useRedis: false,
      invoke: async ({ model }) => (model.id === 'gemma-4-26b-a4b-it' ? 'not json' : '{"answer":"recovered"}'),
    }
  );
  assert.equal(res.modelUsed, 'gemma-4-31b-it');
  assert.equal(res.parsed.answer, 'recovered');
  const snap = getGeminiRouterSnapshot(3_000_000);
  assert.equal(snap.models.find((m) => m.id === 'gemma-4-26b-a4b-it')?.coolingDownSeconds, 0);
  assert.equal(extractJsonText('```json\n{"a":1}\n```'), '{"a":1}');
  assert.ok(GEMINI_FALLBACK_CATALOG.length >= 8);
});
