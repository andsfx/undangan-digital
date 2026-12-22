/**
 * Rate limiter dengan dukungan terdistribusi (Upstash Redis REST) dan fallback
 * in-memory terbatas untuk pengembangan lokal / single-instance.
 *
 * Jika `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN` (atau nama yang
 * dipasang integrasi Vercel Marketplace: `KV_REST_API_URL` dan
 * `KV_REST_API_TOKEN`) terisi, hitungan dibagi lintas seluruh instance
 * serverless Vercel via pipeline REST (tanpa dependency tambahan). Jika tidak,
 * fallback ke Map in-memory dengan batas kapasitas agar memori tidak bisa
 * dibanjiri oleh key acak.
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

const MAX_BUCKETS = 10_000;
const buckets = new Map<string, Bucket>();

function prune(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  // Jika masih penuh (mis. serangan banyak IP acak), buang entri tertua.
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey === undefined) break;
    buckets.delete(oldestKey);
  }
}

/**
 * Jendela tetap in-memory yang dimulai pada request pertama. Request yang
 * ditolak tidak memperpanjang jendela, sehingga klien bisa mencoba lagi
 * setelah `resetAt`.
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

/** Hanya untuk kebutuhan pengujian. */
export function resetRateLimitBuckets(): void {
  buckets.clear();
}

/**
 * Rate limiter terdistribusi berbasis Upstash Redis REST API (`INCR` + `PEXPIRE`
 * dengan `NX` + `PTTL`). Jika kredensial Redis belum dikonfigurasi atau terjadi
 * gangguan jaringan sementara, otomatis jatuh kembali ke `checkRateLimit`.
 */
export async function checkRateLimitDistributed(input: RateLimitInput): Promise<RateLimitResult> {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

  if (!url || !token) {
    return checkRateLimit(input);
  }

  const redisKey = `rl:${input.key}`;
  try {
    const response = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["PEXPIRE", redisKey, input.windowMs, "NX"],
        ["PTTL", redisKey],
      ]),
      cache: "no-store",
    });

    if (!response.ok) {
      console.warn("[rate-limit] Upstash HTTP", response.status, "— fallback in-memory");
      return checkRateLimit(input);
    }

    const results = (await response.json()) as Array<{ result?: number }>;
    const count = Number(results[0]?.result ?? 0);
    const pttl = Number(results[2]?.result ?? input.windowMs);

    if (!Number.isFinite(count) || count <= 0) {
      return checkRateLimit(input);
    }

    if (count > input.limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: pttl > 0 ? pttl : input.windowMs,
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, input.limit - count),
      retryAfterMs: 0,
    };
  } catch (error) {
    console.warn(
      "[rate-limit] gagal menghubungi Upstash, fallback in-memory:",
      error instanceof Error ? error.message : "unknown",
    );
    return checkRateLimit(input);
  }
}