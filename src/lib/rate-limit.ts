import { Ratelimit } from "@upstash/ratelimit";
import { Redis as UpstashRedis } from "@upstash/redis";
import IORedis from "ioredis";

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, MemoryBucket>();

const upstashUrl =
  process.env.UPSTASH_REDIS_REST_URL?.trim() ||
  process.env.KV_REST_API_URL?.trim() ||
  "";

const upstashToken =
  process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
  process.env.KV_REST_API_TOKEN?.trim() ||
  "";

const hasUpstashEnv = Boolean(upstashUrl) && Boolean(upstashToken);

const upstashRedis = hasUpstashEnv
  ? new UpstashRedis({
      url: upstashUrl,
      token: upstashToken,
    })
  : null;

const limiterCache = new Map<string, Ratelimit>();

function getUpstashLimiter(limit: number, windowSeconds: number): Ratelimit {
  const key = `${limit}:${windowSeconds}`;
  let limiter = limiterCache.get(key);
  if (!limiter && upstashRedis) {
    limiter = new Ratelimit({
      redis: upstashRedis,
      limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
      prefix: "rekberin:rl",
    });
    limiterCache.set(key, limiter);
  }
  return limiter!;
}

// Singleton ioredis client untuk Vercel Redis Cloud (`REDIS_URL` / `STORAGE_REDIS_URL`)
const globalForRedis = globalThis as unknown as { __rekberinIoRedis?: IORedis | null };

function getTcpRedis(): IORedis | null {
  const tcpUrl =
    process.env.REDIS_URL?.trim() ||
    process.env.STORAGE_REDIS_URL?.trim() ||
    "";
  if (!tcpUrl) return null;

  if (globalForRedis.__rekberinIoRedis === undefined) {
    const client = new IORedis(tcpUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      lazyConnect: true,
    });
    client.on("error", () => {
      // Abaikan unhandled error event; fallback in-memory akan menangani sementara
    });
    globalForRedis.__rekberinIoRedis = client;
  }
  return globalForRedis.__rekberinIoRedis;
}

const LUA_FIXED_WINDOW = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
return current
`;

export async function checkRateLimit(
  identifier: string,
  limit: number,
  windowSeconds = 60
): Promise<{ success: boolean; remaining: number }> {
  // 1. Prioritas: Upstash REST Redis
  if (hasUpstashEnv && upstashRedis) {
    try {
      const limiter = getUpstashLimiter(limit, windowSeconds);
      const res = await limiter.limit(identifier);
      return { success: res.success, remaining: res.remaining };
    } catch {
      // Fall back below if Upstash is temporarily unreachable
    }
  }

  // 2. Prioritas: Standard Redis TCP (`REDIS_URL` dari Vercel Storage / Redis Cloud)
  const tcpRedis = getTcpRedis();
  if (tcpRedis) {
    try {
      const key = `rekberin:rl:${windowSeconds}:${identifier}`;
      const count = Number(
        await tcpRedis.eval(LUA_FIXED_WINDOW, 1, key, String(windowSeconds))
      );
      if (Number.isFinite(count)) {
        return {
          success: count <= limit,
          remaining: Math.max(0, limit - count),
        };
      }
    } catch {
      // Fall back to in-memory if Redis TCP is temporarily unreachable
    }
  }

  // 3. Fallback aman untuk localhost / saat Redis tidak tersedia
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
