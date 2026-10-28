/**
 * Probe read-only sebelum migrasi: memastikan env konsisten dan role database
 * punya hak yang dibutuhkan (trigger di auth.users, policy di storage.objects).
 * Tidak pernah mencetak password/key utuh.
 */
import "dotenv/config";
import { Client } from "pg";

function redact(value: string | undefined): string {
  if (!value) return "MISSING";
  return `${value.slice(0, 7)}…(len=${value.length})`;
}

function parseUrl(name: string, value: string | undefined): URL {
  if (!value) throw new Error(`${name} kosong`);
  const url = new URL(value);
  if (!url.hostname) throw new Error(`${name} tidak punya host`);
  return url;
}

/** "42501 must be owner of table objects" — kode pg + baris pesan pertama. */
function describeError(error: unknown): string {
  if (!(error instanceof Error)) return "ERR";
  const code = "code" in error && typeof error.code === "string" ? error.code : "ERR";
  const firstLine = error.message.split("\n")[0].trim();
  return firstLine ? `${code} ${firstLine}` : code;
}

async function main() {
  const api = parseUrl("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
  const direct = parseUrl("DIRECT_URL", process.env.DIRECT_URL);
  const pooled = parseUrl("DATABASE_URL", process.env.DATABASE_URL);

  const projectRef = api.hostname.split(".")[0];
  const dbUser = decodeURIComponent(direct.username);
  const dbUserRef = dbUser.includes(".") ? dbUser.split(".")[1] : dbUser;

  const env = {
    apiHost: api.hostname,
    projectRefMatches: dbUserRef === projectRef,
    directHost: direct.hostname,
    directPort: direct.port || "(default)",
    pooledPort: pooled.port || "(default)",
    pgbouncer: pooled.searchParams.get("pgbouncer"),
    sslmodeDirect: direct.searchParams.get("sslmode"),
    anonKey: redact(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    serviceKey: redact(process.env.SUPABASE_SERVICE_ROLE_KEY),
    saltLength: (process.env.IP_HASH_SALT ?? "").length,
  };
  console.log("env:", JSON.stringify(env, null, 2));

  if (!env.projectRefMatches) throw new Error("ref di URL != user database");
  if (env.directPort !== "5432") throw new Error("DIRECT_URL harus port 5432");
  if (env.pooledPort !== "6543") throw new Error("DATABASE_URL harus port 6543");
  if (env.pgbouncer !== "true") throw new Error("DATABASE_URL harus punya pgbouncer=true");
  if (env.saltLength < 16) throw new Error("IP_HASH_SALT minimal 16 karakter");

  const client = new Client({
    connectionString: direct.toString(),
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });
  await client.connect();

  try {
    const authUid = await client.query<{ ok: boolean }>(
      `select exists(
         select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'auth' and p.proname = 'uid'
       ) as ok`,
    );
    const authTable = await client.query<{
      owner: string;
      member: boolean;
      can_trigger: boolean;
      can_select: boolean;
    }>(
      `select relowner::regrole::text as owner,
              pg_has_role(current_user, relowner, 'MEMBER') as member,
              has_table_privilege('auth.users','TRIGGER') as can_trigger,
              has_table_privilege('auth.users','SELECT') as can_select
         from pg_class where oid = 'auth.users'::regclass`,
    );
    const storage = await client.query<{ owner: string; member: boolean; rls: boolean }>(
      `select relowner::regrole::text as owner,
              pg_has_role(current_user, relowner, 'MEMBER') as member,
              relrowsecurity as rls
         from pg_class where oid = 'storage.objects'::regclass`,
    );
    const tables = await client.query<{ n: number }>(
      `select count(*)::int as n from information_schema.tables
        where table_schema = 'public' and table_type = 'BASE TABLE'`,
    );
    const migrations = await client.query<{ n: number }>(
      `select count(*)::int as n from information_schema.tables
        where table_schema = 'public' and table_name = '_prisma_migrations'`,
    );
    const identity = await client.query<{ current_user: string; server: string }>(
      "select current_user, version() as server",
    );

    // pg_has_role tidak cukup: Supabase memberi postgres hak membuat policy pada
    // storage.objects walau bukan owner/member. Uji DDL nyata, selalu rollback.
    let storagePolicyDdl = false;
    let storagePolicyError: string | null = null;
    try {
      await client.query("begin");
      await client.query(
        "create policy tmp_probe_policy on storage.objects for select to authenticated using (false)",
      );
      storagePolicyDdl = true;
    } catch (error) {
      storagePolicyError = describeError(error);
    } finally {
      try {
        await client.query("rollback");
      } catch {
        // koneksi sudah rusak; biarkan client.end() di finally luar yang menutup
      }
    }

    console.log("db:", JSON.stringify({
      current_user: identity.rows[0].current_user,
      server: identity.rows[0].server.split(" ").slice(0, 2).join(" "),
      auth_uid: authUid.rows[0].ok,
      auth_users: authTable.rows[0],
      storage_objects: storage.rows[0],
      storage_policy_ddl: storagePolicyDdl,
      storage_policy_error: storagePolicyError,
      public_tables: tables.rows[0].n,
      prisma_migrations_table: migrations.rows[0].n,
    }, null, 2));

    const problems: string[] = [];
    if (identity.rows[0].current_user !== "postgres") {
      problems.push(`current_user=${identity.rows[0].current_user}`);
    }
    if (!authUid.rows[0].ok) problems.push("auth.uid() tidak ada");
    if (!authTable.rows[0].can_trigger && !authTable.rows[0].member) {
      problems.push("tidak bisa CREATE TRIGGER di auth.users");
    }
    if (!storagePolicyDdl) {
      problems.push(`CREATE POLICY di storage.objects gagal (${storagePolicyError ?? "ERR"})`);
    }
    if (problems.length > 0) {
      console.error("BLOCKER:", problems.join("; "));
      process.exitCode = 1;
    }
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error("probe gagal:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});