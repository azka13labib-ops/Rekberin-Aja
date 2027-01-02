import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, MemoryBucket>();

const redisUrl =
  process.env.UPSTASH_REDIS_REST_URL?.trim() ||
  process.env.KV_REST_API_URL?.trim() ||
  "";

const redisToken =
  process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
  process.env.KV_REST_API_TOKEN?.trim() ||
  "";

const hasUpstashEnv = Boolean(redisUrl) && Boolean(redisToken);

const redis = hasUpstashEnv
  ? new Redis({
      url: redisUrl,
      token: redisToken,
    })
  : null;

const limiterCache = new Map<string, Ratelimit>();

function getUpstashLimiter(limit: number, windowSeconds: number): Ratelimit {
  const key = `${limit}:${windowSeconds}`;
  let limiter = limiterCache.get(key);
  if (!limiter && redis) {
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
      prefix: "rekberin:rl",
    });
    limiterCache.set(key, limiter);
  }
  return limiter!;
}

export async function checkRateLimit(
  identifier: string,
  limit: number,
  windowSeconds = 60
): Promise<{ success: boolean; remaining: number }> {
  if (hasUpstashEnv && redis) {
    try {
      const limiter = getUpstashLimiter(limit, windowSeconds);
      const res = await limiter.limit(identifier);
      return { success: res.success, remaining: res.remaining };
    } catch {
      // Fall back to in-memory if Redis is temporarily unreachable
    }
  }

  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const bucket = memoryStore.get(identifier);

  if (!bucket || now >= bucket.resetAt) {
    memoryStore.set(identifier, { count: 1, resetAt: now + windowMs });
    return { success: true, remaining: limit - 1 };
  }

  if (bucket.count >= limit) {
    return { success: false, remaining: 0 };
  }

  bucket.count += 1;
  return { success: true, remaining: Math.max(0, limit - bucket.count) };
}
