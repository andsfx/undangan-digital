/**
 * Cetak status env tanpa pernah menampilkan nilai secret.
 * Pakai ini, jangan `read .env` atau `cat .env`.
 */
import "dotenv/config";

const SECRET_KEYS: Record<string, true> = {
  SUPABASE_SERVICE_ROLE_KEY: true,
  SUPABASE_SECRET_KEY: true,
  SUPABASE_JWKS_URL: true,
  IP_HASH_SALT: true,
  DATABASE_URL: true,
  DIRECT_URL: true,
  UPSTASH_REDIS_REST_TOKEN: true,
  KV_REST_API_TOKEN: true,
};

const KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_JWKS_URL",
  "NEXT_PUBLIC_BASE_URL",
  "IP_HASH_SALT",
  "DATABASE_URL",
  "DIRECT_URL",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
];

function describe(key: string, value: string | undefined): string {
  if (!value) return "MISSING";
  if (value.startsWith("http") || value.startsWith("postgres")) {
    try {
      const url = new URL(value);
      const user = url.username ? url.username.replace(/^postgres\.[^.]+$/, "postgres.<ref>") : "-";
      const parts = [`host=${url.hostname}`, `port=${url.port || "default"}`, `user=${user}`];
      if (url.search) parts.push(`query=${url.search.slice(1)}`);
      return parts.join(" ");
    } catch {
      return `INVALID_URL len=${value.length}`;
    }
  }
  if (SECRET_KEYS[key] === true) return `len=${value.length} (nilai disembunyikan)`;
  return `len=${value.length}`;
}

function main() {
  for (const key of KEYS) {
    console.log(key.padEnd(30), describe(key, process.env[key]));
  }

  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const salt = process.env.IP_HASH_SALT ?? "";
  const problems: string[] = [];

  if (anon.startsWith("sb_secret")) problems.push("anon key berisi secret key");
  if (service && anon && service === anon) problems.push("anon dan service key sama");
  if (salt.length < 32) problems.push(`IP_HASH_SALT terlalu pendek (${salt.length})`);
  if (process.env.DIRECT_URL?.includes("CHANGE_ME")) problems.push("DIRECT_URL masih placeholder");
  if (process.env.DATABASE_URL?.includes("CHANGE_ME")) problems.push("DATABASE_URL masih placeholder");

  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
  if (process.env.NODE_ENV === "production" && (!upstashUrl || !upstashToken)) {
    problems.push(
      "UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN (atau KV_REST_API_URL/KV_REST_API_TOKEN) kosong di production — rate limit hanya in-memory per instance",
    );
  } else if (!upstashUrl || !upstashToken) {
    console.warn(
      "\nPERINGATAN: kredensial Upstash/KV kosong; rate limit memakai fallback in-memory (tidak terdistribusi).",
    );
  }

  if (problems.length > 0) {
    console.error(`\nMASALAH: ${problems.join("; ")}`);
    process.exitCode = 1;
    return;
  }
  console.log("\nOK: tidak ada masalah env yang terdeteksi");
}

main();