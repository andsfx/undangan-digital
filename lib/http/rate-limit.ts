/**
 * Rate limiter in-memory.
 *
 * Map ini hidup per instance Node (dan per bundel route di dev/build), jadi
 * hitungan tidak dibagi antar instance. Cukup untuk satu container; kalau
 * aplikasi di-scale horizontal, ganti dengan Redis/DB.
 */
export interface RateLimitInput {
  key: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function prune(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/**
 * Jendela tetap yang dimulai pada request pertama. Request yang ditolak tidak
 * memperpanjang jendela, sehingga klien bisa mencoba lagi setelah `resetAt`.
 */
export function checkRateLimit({ key, limit, windowMs }: RateLimitInput): RateLimitResult {
  const now = Date.now();
  prune(now);

  const bucket = buckets.get(key);

  if (!bucket) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterMs: 0 };
  }

  if (bucket.count >= limit) {
    return { allowed: false, remaining: 0, retryAfterMs: Math.max(0, bucket.resetAt - now) };
  }

  bucket.count += 1;
  return { allowed: true, remaining: Math.max(0, limit - bucket.count), retryAfterMs: 0 };
}