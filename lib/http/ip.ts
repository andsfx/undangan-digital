import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";

/**
 * IP klien hanya dipakai untuk rate limit dan hash. IP mentah tidak pernah
 * disimpan ke database — semua tabel hanya menerima `ip_hash`.
 */
export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first;
  return request.headers.get("x-real-ip")?.trim() || "unknown";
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