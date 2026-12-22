import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";

function firstIpFromHeader(value: string | null): string | null {
  if (!value) return null;
  const candidate = value.split(",")[0]?.trim();
  return candidate && candidate.length > 0 ? candidate : null;
}

/**
 * IP klien hanya dipakai untuk rate limit dan hash. IP mentah tidak pernah
 * disimpan ke database — semua tabel hanya menerima `ip_hash`.
 *
 * Prioritaskan header yang ditetapkan platform proxy (Vercel / Cloudflare)
 * sebelum `x-forwarded-for` agar klien tidak mudah memalsukan IP.
 */
export function getClientIpFromHeaders(headers: { get(name: string): string | null }): string {
  return (
    firstIpFromHeader(headers.get("x-vercel-forwarded-for")) ??
    firstIpFromHeader(headers.get("cf-connecting-ip")) ??
    firstIpFromHeader(headers.get("x-real-ip")) ??
    firstIpFromHeader(headers.get("x-forwarded-for")) ??
    "unknown"
  );
}

export function getClientIp(request: NextRequest): string {
  return getClientIpFromHeaders(request.headers);
}

export function getIpHashSalt(): string | null {
  const salt = process.env.IP_HASH_SALT;
  return salt && salt.length > 0 ? salt : null;
}

/**
 * SHA-256(ip + IP_HASH_SALT). Salt wajib; pemanggil yang tidak yakin harus
 * memeriksa `getIpHashSalt()` lebih dulu agar tidak menyimpan hash tanpa salt.
 */
export function hashIp(ip: string, salt: string = process.env.IP_HASH_SALT ?? ""): string {
  if (!salt) throw new Error("IP_HASH_SALT belum diisi");
  return createHash("sha256").update(`${ip}${salt}`).digest("hex");
}