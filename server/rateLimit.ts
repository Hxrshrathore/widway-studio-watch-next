import { checkUpstashRateLimit } from './storage/upstash.ts';

interface MemBucket {
  count: number;
  resetAt: number;
}

const memBuckets = new Map<string, MemBucket>();

function pruneMemBuckets(now: number) {
  if (memBuckets.size < 2000) return;
  for (const [k, v] of memBuckets.entries()) {
    if (v.resetAt <= now) memBuckets.delete(k);
  }
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export async function evaluateRateLimit(input: {
  bucket: string;
  identifier: string;
  limit: number;
  windowSeconds: number;
}): Promise<RateLimitDecision> {
  try {
    const upstashResult = await checkUpstashRateLimit({
      bucket: input.bucket,
      identifier: input.identifier,
      limit: input.limit,
      windowSeconds: input.windowSeconds,
    });
    if (upstashResult) {
      return {
        allowed: upstashResult.allowed,
        limit: input.limit,
        remaining: Math.max(0, upstashResult.remaining),
        retryAfterSeconds: Math.max(1, Math.ceil((upstashResult.resetAt - Date.now()) / 1000)),
      };
    }
  } catch {
    // Fall back to in-memory limiter if Upstash is transiently unreachable
  }

  const now = Date.now();
  pruneMemBuckets(now);
  const key = `${input.bucket}:${input.identifier}`;
  const existing = memBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    memBuckets.set(key, { count: 1, resetAt: now + input.windowSeconds * 1000 });
    return {
      allowed: true,
      limit: input.limit,
      remaining: Math.max(0, input.limit - 1),
      retryAfterSeconds: input.windowSeconds,
    };
  }
  existing.count += 1;
  return {
    allowed: existing.count <= input.limit,
    limit: input.limit,
    remaining: Math.max(0, input.limit - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}
