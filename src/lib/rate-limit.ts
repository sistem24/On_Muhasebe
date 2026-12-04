import { NextResponse } from "next/server";

/**
 * Süreç içi kayan pencere hız sınırı. Uygulama VPS'te tek PM2 sürecinde (fork modu) çalıştığı için yeterlidir;
 * küme moduna geçilirse paylaşılan bir depoya (PostgreSQL/Redis) taşınmalıdır.
 */
interface Bucket {
  hits: number[];
}

const buckets = new Map<string, Bucket>();
const MAX_KEYS = 10_000;

export interface RateLimitRule {
  /** Kural adı (ör. "ai", "mail") */
  name: string;
  /** Pencere içindeki en fazla istek */
  limit: number;
  /** Pencere süresi (ms) */
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(rule: RateLimitRule, key: string, now: number = Date.now()): RateLimitResult {
  const id = `${rule.name}:${key}`;
  const windowStart = now - rule.windowMs;
  const bucket = buckets.get(id) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => t > windowStart);

  if (bucket.hits.length >= rule.limit) {
    const oldest = bucket.hits[0] ?? now;
    buckets.set(id, bucket);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((oldest + rule.windowMs - now) / 1000)),
    };
  }

  bucket.hits.push(now);
  if (!buckets.has(id) && buckets.size >= MAX_KEYS) pruneExpired(now);
  buckets.set(id, bucket);
  return { allowed: true, remaining: rule.limit - bucket.hits.length, retryAfterSeconds: 0 };
}

/** Sınır aşıldıysa 429 yanıtı, değilse null döner. */
export function rateLimitResponse(rule: RateLimitRule, key: string): NextResponse | null {
  const result = checkRateLimit(rule, key);
  if (result.allowed) return null;
  return NextResponse.json(
    { error: `Çok fazla istek. Lütfen ${result.retryAfterSeconds} saniye sonra tekrar deneyin.` },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
  );
}

function pruneExpired(now: number) {
  const DAY = 24 * 60 * 60 * 1000;
  for (const [id, bucket] of buckets) {
    if (bucket.hits.every((t) => t < now - DAY)) buckets.delete(id);
  }
  // Hâlâ doluysa en eski anahtarları at (Map ekleme sırasını korur).
  while (buckets.size >= MAX_KEYS) {
    const first = buckets.keys().next();
    if (first.done) break;
    buckets.delete(first.value);
  }
}

/** Testler için */
export function resetRateLimits() {
  buckets.clear();
}

export const RATE_LIMITS = {
  ai: { name: "ai", limit: 20, windowMs: 60_000 },
  mail: { name: "mail", limit: 10, windowMs: 10 * 60_000 },
  export: { name: "export", limit: 30, windowMs: 60_000 },
  import: { name: "import", limit: 5, windowMs: 10 * 60_000 },
  privacyRequest: { name: "privacy-request", limit: 3, windowMs: 24 * 60 * 60_000 },
} satisfies Record<string, RateLimitRule>;
