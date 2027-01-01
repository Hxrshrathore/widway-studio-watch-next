import { GoogleGenAI } from '@google/genai';
import { getUpstashRedis } from './storage/upstash.ts';

export type GeminiTaskKind = 'advisory' | 'chat' | 'batch' | 'code';

export interface GeminiModelCandidate {
  id: string;
  family: 'gemma' | 'flash-lite' | 'flash' | 'pro';
  rpmLimit: number;
  tpmLimit: number;
  rpdLimit: number;
  supportsThinkingLevel: boolean;
  codeCapable: boolean;
  /** Free-tier daily capacity + standard paid USD rate (per 1M tokens) for ordering visibility */
  approxCostLabel: string;
  timeoutMs: number;
}

/**
 * Ordered strictly from cheapest / largest Free-tier daily quota to most expensive / smallest quota.
 * Verified live against Google AI Studio project limits and @google/genai interactions API.
 * Note: gemini-2.5-flash and gemini-2.5-flash-lite return 404 for new projects and are excluded.
 */
export const GEMINI_FALLBACK_CATALOG: readonly GeminiModelCandidate[] = [
  {
    id: 'gemma-4-26b-a4b-it',
    family: 'gemma',
    rpmLimit: 30,
    tpmLimit: 16_000,
    rpdLimit: 14_400,
    supportsThinkingLevel: false,
    codeCapable: false,
    approxCostLabel: 'Free 14.4K RPD (~$0.04-$0.14/1M in)',
    timeoutMs: 5_000,
  },
  {
    id: 'gemma-4-31b-it',
    family: 'gemma',
    rpmLimit: 30,
    tpmLimit: 16_000,
    rpdLimit: 14_400,
    supportsThinkingLevel: false,
    codeCapable: false,
    approxCostLabel: 'Free 14.4K RPD (~$0.04-$0.14/1M in)',
    timeoutMs: 5_000,
  },
  {
    id: 'gemini-3.1-flash-lite',
    family: 'flash-lite',
    rpmLimit: 15,
    tpmLimit: 250_000,
    rpdLimit: 500,
    supportsThinkingLevel: true,
    codeCapable: true,
    approxCostLabel: 'Free 500 RPD ($0.25/$1.50 per 1M)',
    timeoutMs: 8_000,
  },
  {
    id: 'gemini-3.5-flash-lite',
    family: 'flash-lite',
    rpmLimit: 15,
    tpmLimit: 250_000,
    rpdLimit: 500,
    supportsThinkingLevel: true,
    codeCapable: true,
    approxCostLabel: 'Free 500 RPD ($0.30/$2.50 per 1M)',
    timeoutMs: 9_000,
  },
  {
    id: 'gemini-3-flash-preview',
    family: 'flash',
    rpmLimit: 5,
    tpmLimit: 250_000,
    rpdLimit: 20,
    supportsThinkingLevel: true,
    codeCapable: true,
    approxCostLabel: 'Free 20 RPD (preview flash)',
    timeoutMs: 9_000,
  },
  {
    id: 'gemini-3.6-flash',
    family: 'flash',
    rpmLimit: 5,
    tpmLimit: 250_000,
    rpdLimit: 20,
    supportsThinkingLevel: true,
    codeCapable: true,
    approxCostLabel: 'Free 20 RPD ($1.50/$7.50 per 1M)',
    timeoutMs: 10_000,
  },
  {
    id: 'gemini-3.8-flash',
    family: 'flash',
    rpmLimit: 5,
    tpmLimit: 250_000,
    rpdLimit: 20,
    supportsThinkingLevel: true,
    codeCapable: true,
    approxCostLabel: 'Free 20 RPD ($1.50/$7.50 per 1M)',
    timeoutMs: 9_000,
  },
  {
    id: 'gemini-4-hydrogen',
    family: 'pro',
    rpmLimit: 5,
    tpmLimit: 250_000,
    rpdLimit: 20,
    supportsThinkingLevel: true,
    codeCapable: true,
    approxCostLabel: 'Free 20 RPD ($1.50/$7.50 per 1M)',
    timeoutMs: 9_000,
  },
  {
    id: 'gemini-4-helium',
    family: 'pro',
    rpmLimit: 5,
    tpmLimit: 250_000,
    rpdLimit: 20,
    supportsThinkingLevel: true,
    codeCapable: true,
    approxCostLabel: 'Free 20 RPD ($1.50/$7.50 per 1M)',
    timeoutMs: 9_000,
  },
];

const CATALOG_BY_ID = new Map(GEMINI_FALLBACK_CATALOG.map((m) => [m.id, m]));

const REDIS_COOLDOWN_CHECK_TTL_MS = 30_000;
const REDIS_RPD_CHECK_TTL_MS = 20_000;

export interface RouterErrorClassification {
  kind: 'auth' | 'daily_quota' | 'rate_limit' | 'unavailable' | 'not_found' | 'timeout' | 'bad_output' | 'other';
  cooldownMs: number;
  retryable: boolean;
  summary: string;
}

export interface RouterAttemptRecord {
  model: string;
  outcome: 'ok' | 'skipped' | 'failed';
  reason: string;
  durationMs?: number;
}

export interface GeminiJsonRequest {
  task: GeminiTaskKind;
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  /** Extra token budget reserved for JSON response output */
  outputTokenReserve?: number;
  /** Overall wall-clock budget across fallback attempts (keeps serverless fast) */
  totalBudgetMs?: number;
  /** Optional override for preferred model (defaults to process.env.GEMINI_MODEL) */
  preferredModel?: string;
  /** Optional override for custom comma-separated fallback chain (defaults to process.env.GEMINI_FALLBACK_MODELS) */
  fallbackModelsEnv?: string;
}

export interface GeminiJsonResult<T = unknown> {
  parsed: T;
  rawText: string;
  modelUsed: string;
  attempts: RouterAttemptRecord[];
}

export interface GeminiRouterDeps {
  apiKey?: string;
  now?: () => number;
  useRedis?: boolean;
  invoke?: (input: {
    model: GeminiModelCandidate;
    systemInstruction: string;
    prompt: string;
    schema: Record<string, unknown>;
    timeoutMs: number;
  }) => Promise<string>;
}

const memCooldownUntil = new Map<string, number>();
const memCooldownCheckedAt = new Map<string, number>();
const memRpmTimestamps = new Map<string, number[]>();
const memRpd = new Map<string, { date: string; count: number; checkedAt: number }>();

let cachedClient: GoogleGenAI | null = null;
let cachedApiKeySig = '';

export function resetGeminiRouterStateForTests(): void {
  memCooldownUntil.clear();
  memCooldownCheckedAt.clear();
  memRpmTimestamps.clear();
  memRpd.clear();
}

/** Google AI Studio resets Free-tier RPD quotas at midnight Pacific Time. */
export function getPacificDateKey(nowMs = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(nowMs));
}

export function msUntilNextPacificMidnight(nowMs = Date.now()): number {
  const today = getPacificDateKey(nowMs);
  // Step forward in 15-minute increments (max 26h to handle DST cleanly) until the PT date flips.
  const step = 15 * 60 * 1000;
  let probe = nowMs + step;
  const maxProbe = nowMs + 26 * 60 * 60 * 1000;
  while (probe < maxProbe && getPacificDateKey(probe) === today) {
    probe += step;
  }
  return Math.max(5 * 60 * 1000, Math.min(25 * 60 * 60 * 1000, probe - nowMs));
}

export function estimateTotalTokens(systemInstruction: string, prompt: string, outputTokenReserve = 1200): number {
  // Conservative ~3.5 chars/token estimate for JSON + code payloads
  const inputTokens = Math.ceil((systemInstruction.length + prompt.length) / 3.5);
  return inputTokens + Math.max(256, outputTokenReserve);
}

function unknownModelCandidate(id: string): GeminiModelCandidate {
  const isGemma = /^gemma-/i.test(id);
  return {
    id,
    family: isGemma ? 'gemma' : 'flash-lite',
    rpmLimit: isGemma ? 30 : 10,
    tpmLimit: isGemma ? 16_000 : 250_000,
    rpdLimit: isGemma ? 14_400 : 100,
    supportsThinkingLevel: !isGemma,
    codeCapable: !isGemma,
    approxCostLabel: 'Custom configured model',
    timeoutMs: 9_000,
  };
}

export function resolveGeminiModelChain(input?: {
  task?: GeminiTaskKind;
  preferredModel?: string;
  fallbackModelsEnv?: string;
}): GeminiModelCandidate[] {
  const task = input?.task ?? 'advisory';
  const rawPreferred = (input?.preferredModel ?? process.env.GEMINI_MODEL ?? 'auto').trim();
  const rawFallbackList = (input?.fallbackModelsEnv ?? process.env.GEMINI_FALLBACK_MODELS ?? '').trim();

  const baseIds = rawFallbackList
    ? rawFallbackList
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : GEMINI_FALLBACK_CATALOG.map((m) => m.id);

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  const addId = (id: string) => {
    const clean = id.trim();
    if (!clean || clean.toLowerCase() === 'auto' || seen.has(clean)) return;
    seen.add(clean);
    orderedIds.push(clean);
  };

  if (rawPreferred && rawPreferred.toLowerCase() !== 'auto') {
    addId(rawPreferred);
  }
  for (const id of baseIds) addId(id);

  const candidates = orderedIds.map((id) => CATALOG_BY_ID.get(id) ?? unknownModelCandidate(id));

  if (task === 'code') {
    // Keep explicitly pinned model first; otherwise filter/order so code generation starts with Flash-Lite.
    const pinned = rawPreferred && rawPreferred.toLowerCase() !== 'auto' ? rawPreferred : null;
    return candidates.filter((c) => c.codeCapable || c.id === pinned);
  }
  return candidates;
}

function parseRetryDelayMs(message: string): number | null {
  const m = message.match(/retry(?:delay["']?\s*[:=]\s*["']?|\s+(?:after|in)\s+)(\d+(?:\.\d+)?)\s*s/i);
  if (!m) return null;
  const seconds = Number(m[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.max(10_000, Math.min(300_000, Math.ceil(seconds * 1000)));
}

export function classifyGeminiError(err: unknown, nowMs = Date.now()): RouterErrorClassification {
  const obj = err && typeof err === 'object' ? (err as { status?: unknown; code?: unknown; message?: unknown }) : null;
  const status = Number(obj?.status ?? obj?.code ?? 0);
  const rawMessage = err instanceof Error ? err.message : obj?.message ?? err;
  const message = String(rawMessage || '').replace(/\s+/g, ' ').trim();
  const short = message.slice(0, 140) || `HTTP ${status || 'error'}`;

  if (
    status === 401 ||
    status === 403 ||
    /api[_ ]?key.*invalid|api_key_invalid|permission denied|unauthenticated/i.test(message)
  ) {
    return { kind: 'auth', cooldownMs: 0, retryable: false, summary: short };
  }

  if (status === 429 || /RESOURCE_EXHAUSTED|quota exceeded|rate limit/i.test(message)) {
    if (/per[_ ]?day|daily|\bRPD\b|requests per day/i.test(message)) {
      return {
        kind: 'daily_quota',
        cooldownMs: msUntilNextPacificMidnight(nowMs),
        retryable: true,
        summary: `Daily quota reached (${short})`,
      };
    }
    return {
      kind: 'rate_limit',
      cooldownMs: parseRetryDelayMs(message) ?? 65_000,
      retryable: true,
      summary: `Rate limited (${short})`,
    };
  }

  if (status === 404 || /no longer available|not found|not supported for generateContent/i.test(message)) {
    return {
      kind: 'not_found',
      cooldownMs: 24 * 60 * 60 * 1000,
      retryable: true,
      summary: `Model unavailable (${short})`,
    };
  }

  if (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    status === 500 ||
    /UNAVAILABLE|high demand|overloaded|try again later/i.test(message)
  ) {
    return {
      kind: 'unavailable',
      cooldownMs: 45_000,
      retryable: true,
      summary: `Transient spike (${short})`,
    };
  }

  if (/timed out|timeout|aborted|AbortError|TimeoutError/i.test(message)) {
    return {
      kind: 'timeout',
      cooldownMs: 30_000,
      retryable: true,
      summary: `Timed out (${short})`,
    };
  }

  if (/empty response|invalid json|parse.*json/i.test(message)) {
    return {
      kind: 'bad_output',
      cooldownMs: 0,
      retryable: true,
      summary: short,
    };
  }

  return {
    kind: 'other',
    cooldownMs: 15_000,
    retryable: true,
    summary: short,
  };
}

function getClient(apiKey: string): GoogleGenAI {
  const sig = `${apiKey.slice(0, 6)}:${apiKey.length}:${apiKey.slice(-4)}`;
  if (!cachedClient || cachedApiKeySig !== sig) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 10_000,
        retryOptions: { attempts: 1 },
      },
    });
    cachedApiKeySig = sig;
  }
  return cachedClient;
}

function effectiveRpmCap(limit: number): number {
  // Keep 1 RPM safety headroom on larger buckets to avoid clock-skew 429s
  return limit >= 10 ? limit - 1 : limit;
}

function effectiveRpdCap(limit: number): number {
  if (limit >= 1000) return limit - 20;
  if (limit >= 100) return limit - 5;
  return Math.max(1, limit - 1);
}

async function getCooldownUntil(modelId: string, nowMs: number, useRedis: boolean): Promise<number> {
  const localUntil = memCooldownUntil.get(modelId) ?? 0;
  if (localUntil > nowMs) return localUntil;
  if (!useRedis) return 0;

  const lastChecked = memCooldownCheckedAt.get(modelId) ?? 0;
  if (nowMs - lastChecked < REDIS_COOLDOWN_CHECK_TTL_MS) return 0;
  memCooldownCheckedAt.set(modelId, nowMs);

  try {
    const redis = getUpstashRedis();
    if (!redis) return 0;
    const raw = await redis.get<number | string>(`nw:ai:cd:${modelId}`);
    const parsed = Number(raw || 0);
    if (Number.isFinite(parsed) && parsed > nowMs) {
      memCooldownUntil.set(modelId, parsed);
      return parsed;
    }
  } catch {
    // Ignore transient Upstash errors — memory state still protects this instance
  }
  return 0;
}

async function setCooldown(modelId: string, cooldownMs: number, nowMs: number, useRedis: boolean): Promise<void> {
  if (cooldownMs <= 0) return;
  const until = nowMs + cooldownMs;
  const existing = memCooldownUntil.get(modelId) ?? 0;
  if (until > existing) {
    memCooldownUntil.set(modelId, until);
    memCooldownCheckedAt.set(modelId, nowMs);
  }
  if (!useRedis) return;
  try {
    const redis = getUpstashRedis();
    if (!redis) return;
    await redis.set(`nw:ai:cd:${modelId}`, String(until), {
      ex: Math.max(15, Math.ceil(cooldownMs / 1000)),
    });
  } catch {
    // Non-fatal
  }
}

function allowLocalRpm(model: GeminiModelCandidate, nowMs: number): boolean {
  const cap = effectiveRpmCap(model.rpmLimit);
  const cutoff = nowMs - 60_000;
  const recent = (memRpmTimestamps.get(model.id) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= cap) {
    memRpmTimestamps.set(model.id, recent);
    return false;
  }
  recent.push(nowMs);
  memRpmTimestamps.set(model.id, recent);
  return true;
}

async function isUnderRpdCap(model: GeminiModelCandidate, nowMs: number, useRedis: boolean): Promise<boolean> {
  const ptDate = getPacificDateKey(nowMs);
  const cap = effectiveRpdCap(model.rpdLimit);
  const cached = memRpd.get(model.id);

  if (cached && cached.date === ptDate) {
    if (cached.count >= cap) return false;
    if (!useRedis || nowMs - cached.checkedAt < REDIS_RPD_CHECK_TTL_MS) return true;
  }

  if (!useRedis) return true;
  try {
    const redis = getUpstashRedis();
    if (!redis) return true;
    const raw = await redis.get<number | string>(`nw:ai:rpd:${model.id}:${ptDate}`);
    const count = Number(raw || 0);
    memRpd.set(model.id, { date: ptDate, count, checkedAt: nowMs });
    return count < cap;
  } catch {
    return true;
  }
}

async function recordRpdSuccess(modelId: string, nowMs: number, useRedis: boolean): Promise<void> {
  const ptDate = getPacificDateKey(nowMs);
  const existing = memRpd.get(modelId);
  const nextCount = existing && existing.date === ptDate ? existing.count + 1 : 1;
  memRpd.set(modelId, { date: ptDate, count: nextCount, checkedAt: nowMs });

  if (!useRedis) return;
  try {
    const redis = getUpstashRedis();
    if (!redis) return;
    const key = `nw:ai:rpd:${modelId}:${ptDate}`;
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, Math.ceil(msUntilNextPacificMidnight(nowMs) / 1000) + 60);
    }
    memRpd.set(modelId, { date: ptDate, count, checkedAt: nowMs });
  } catch {
    // Non-fatal
  }
}

export function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Strip accidental markdown code fences if a model wraps valid JSON
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export async function runStructuredGeminiJson<T = unknown>(
  req: GeminiJsonRequest,
  deps?: GeminiRouterDeps
): Promise<GeminiJsonResult<T>> {
  const apiKey = (deps?.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey && !deps?.invoke) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment (Settings > Secrets).');
  }

  const nowFn = deps?.now ?? Date.now;
  const useRedis = deps?.useRedis ?? !deps?.invoke;
  const startMs = nowFn();
  const totalBudgetMs = req.totalBudgetMs ?? 24_000;
  const deadlineMs = startMs + totalBudgetMs;
  const estimatedTokens = estimateTotalTokens(req.systemInstruction, req.prompt, req.outputTokenReserve ?? 1200);

  const chain = resolveGeminiModelChain({
    task: req.task,
    preferredModel: req.preferredModel,
    fallbackModelsEnv: req.fallbackModelsEnv,
  });

  const attempts: RouterAttemptRecord[] = [];
  let madeNetworkCall = false;

  for (const candidate of chain) {
    const nowMs = nowFn();
    const remainingMs = deadlineMs - nowMs;
    if (madeNetworkCall && remainingMs < 2_000) {
      attempts.push({ model: candidate.id, outcome: 'skipped', reason: 'time budget exhausted' });
      break;
    }

    // 1. Respect TPM ceiling (e.g., skips Gemma 4 16K TPM on huge prompts)
    if (estimatedTokens > candidate.tpmLimit * 0.8) {
      attempts.push({
        model: candidate.id,
        outcome: 'skipped',
        reason: `est ${estimatedTokens} tokens > 80% of ${candidate.tpmLimit} TPM`,
      });
      continue;
    }

    // 2. Respect active cooldown from previous 429 / 503 / 404 / timeout
    const cooldownUntil = await getCooldownUntil(candidate.id, nowMs, useRedis);
    if (cooldownUntil > nowMs) {
      attempts.push({
        model: candidate.id,
        outcome: 'skipped',
        reason: `cooling down (${Math.ceil((cooldownUntil - nowMs) / 1000)}s left)`,
      });
      continue;
    }

    // 3. Respect daily Free-tier RPD budget
    if (!(await isUnderRpdCap(candidate, nowMs, useRedis))) {
      attempts.push({
        model: candidate.id,
        outcome: 'skipped',
        reason: `daily free-tier cap reached (${candidate.rpdLimit} RPD)`,
      });
      continue;
    }

    // 4. Respect per-minute Free-tier RPM budget on this instance
    if (!allowLocalRpm(candidate, nowMs)) {
      attempts.push({
        model: candidate.id,
        outcome: 'skipped',
        reason: `RPM window full (${candidate.rpmLimit} RPM)`,
      });
      continue;
    }

    const timeoutMs = Math.max(2_000, Math.min(candidate.timeoutMs, remainingMs));
    madeNetworkCall = true;
    const attemptStart = nowFn();

    try {
      let rawText: string;
      if (deps?.invoke) {
        rawText = await deps.invoke({
          model: candidate,
          systemInstruction: req.systemInstruction,
          prompt: req.prompt,
          schema: req.schema,
          timeoutMs,
        });
      } else {
        const ai = getClient(apiKey);
        const payload: {
          model: string;
          input: string;
          system_instruction: string;
          store: false;
          generation_config?: { thinking_level: 'low' };
          response_format: { type: 'text'; mime_type: 'application/json'; schema: Record<string, unknown> };
        } = {
          model: candidate.id,
          input: req.prompt,
          system_instruction: req.systemInstruction,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: req.schema,
          },
        };
        if (candidate.supportsThinkingLevel) {
          payload.generation_config = { thinking_level: 'low' };
        }
        const interaction = await ai.interactions.create(payload, { timeout: timeoutMs, maxRetries: 0 });
        rawText = interaction.output_text?.trim() ?? '';
      }

      const cleaned = extractJsonText(rawText);
      if (!cleaned) {
        throw new Error('The AI advisor returned an empty response.');
      }

      let parsed: T;
      try {
        parsed = JSON.parse(cleaned) as T;
      } catch {
        throw new Error('Failed to parse structured JSON advice from the AI advisor.');
      }

      const finishedAt = nowFn();
      await recordRpdSuccess(candidate.id, finishedAt, useRedis);
      attempts.push({
        model: candidate.id,
        outcome: 'ok',
        reason: 'success',
        durationMs: finishedAt - attemptStart,
      });

      return { parsed, rawText: cleaned, modelUsed: candidate.id, attempts };
    } catch (err) {
      const finishedAt = nowFn();
      const info = classifyGeminiError(err, finishedAt);
      attempts.push({
        model: candidate.id,
        outcome: 'failed',
        reason: info.summary,
        durationMs: finishedAt - attemptStart,
      });
      if (!info.retryable) {
        throw new Error(`Gemini authentication failed: ${info.summary}`);
      }
      await setCooldown(candidate.id, info.cooldownMs, finishedAt, useRedis);
    }
  }

  const summary = attempts
    .slice(-4)
    .map((a) => `${a.model}: ${a.reason}`)
    .join('; ');
  throw new Error(
    `All free-tier AI models are currently busy or at quota (${attempts.length} checked). Please try again shortly. [${summary}]`
  );
}

export function getGeminiRouterSnapshot(nowMs = Date.now()) {
  const ptDate = getPacificDateKey(nowMs);
  return {
    mode: (process.env.GEMINI_MODEL || 'auto').trim() || 'auto',
    pacificDate: ptDate,
    models: GEMINI_FALLBACK_CATALOG.map((m) => {
      const cd = memCooldownUntil.get(m.id) ?? 0;
      const rpd = memRpd.get(m.id);
      return {
        id: m.id,
        family: m.family,
        rpmLimit: m.rpmLimit,
        tpmLimit: m.tpmLimit,
        rpdLimit: m.rpdLimit,
        approxCostLabel: m.approxCostLabel,
        coolingDownSeconds: cd > nowMs ? Math.ceil((cd - nowMs) / 1000) : 0,
        usedTodayLocal: rpd && rpd.date === ptDate ? rpd.count : 0,
      };
    }),
  };
}
