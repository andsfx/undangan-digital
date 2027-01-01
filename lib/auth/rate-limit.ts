import { checkRateLimitDistributed } from "@/lib/http/rate-limit";

export type AuthActionKind = "login" | "register" | "reset";

const AUTH_RATE_WINDOW_MS = 15 * 60_000;

export interface AuthRateLimitScope {
  key: string;
  limit: number;
  windowMs: number;
}

/**
 * Cakupan rate limit untuk aksi auth.
 *
 * Login memakai tiga lapis:
 * - `auth:login:ip:<ip>:<email>` (10/15 mnt) membatasi brute-force satu akun
 *   dari satu IP tanpa bisa mengunci akun korban dari IP lain;
 * - `auth:login:ip:<ip>` (60/15 mnt) membatasi credential stuffing lintas email;
 * - `auth:login:<email>` (30/15 mnt) tetap ada sebagai batas global per akun,
 *   sengaja di atas batas per-IP+email agar satu IP tidak bisa memicunya
 *   (mencegah lockout akun oleh satu penyerang).
 *
 * Register & reset memakai batas per email + per IP hash.
 */
export function authRateLimitScopes(
  kind: AuthActionKind,
  email: string,
  ipHash: string,
): AuthRateLimitScope[] {
  if (kind === "login") {
    return [
      {
        key: `auth:login:ip:${ipHash}:${email}`,
        limit: 10,
        windowMs: AUTH_RATE_WINDOW_MS,
      },
      {
        key: `auth:login:ip:${ipHash}`,
        limit: 60,
        windowMs: AUTH_RATE_WINDOW_MS,
      },
      {
        key: `auth:login:${email}`,
        limit: 30,
        windowMs: AUTH_RATE_WINDOW_MS,
      },
    ];
  }

  const limits: Record<Exclude<AuthActionKind, "login">, { email: number; ip: number }> = {
    register: { email: 5, ip: 10 },
    reset: { email: 5, ip: 10 },
  };

  return [
    {
      key: `auth:${kind}:ip:${ipHash}`,
      limit: limits[kind].ip,
      windowMs: AUTH_RATE_WINDOW_MS,
    },
    {
      key: `auth:${kind}:${email}`,
      limit: limits[kind].email,
      windowMs: AUTH_RATE_WINDOW_MS,
    },
  ];
}

/** Mengembalikan true bila semua cakupan (email dan IP) masih diizinkan. */
export async function checkAuthRateLimits(
  kind: AuthActionKind,
  email: string,
  ipHash: string,
): Promise<boolean> {
  // Batas lokal selalu lebih dulu: permintaan yang sudah ditolak tidak boleh
  // menghabiskan kuota identitas yang juga dipakai pengguna dari IP lain.
  for (const scope of authRateLimitScopes(kind, email, ipHash)) {
    const result = await checkRateLimitDistributed(scope);
    if (!result.allowed) return false;
  }
  return true;
}
