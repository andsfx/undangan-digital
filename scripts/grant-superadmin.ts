/**
 * Memberi atau mencabut peran superadmin untuk akun yang sudah terdaftar.
 *
 * Pemakaian:
 *   npx tsx scripts/grant-superadmin.ts email@contoh.com
 *   npx tsx scripts/grant-superadmin.ts email@contoh.com --revoke
 *
 * Butuh DIRECT_URL (atau DATABASE_URL). Superadmin pertama harus dibuat lewat
 * skrip/SQL; setelah itu superadmin bisa mengangkat pengguna lain lewat
 * /dashboard/admin.
 */
import "dotenv/config";
import { Client } from "pg";

async function main() {
  const args = process.argv.slice(2);
  const revoke = args.includes("--revoke");
  const email = (args.find((arg) => !arg.startsWith("--")) ?? "").trim().toLowerCase();

  if (!email) {
    console.error("Pakai: npx tsx scripts/grant-superadmin.ts <email> [--revoke]");
    process.exitCode = 1;
    return;
  }

  const connectionString = (process.env.DIRECT_URL ?? "").trim() || (process.env.DATABASE_URL ?? "").trim();
  if (!connectionString) {
    console.error("DIRECT_URL/DATABASE_URL belum diisi di .env");
    process.exitCode = 1;
    return;
  }

  const client = new Client({ connectionString });
  await client.connect();
  try {
    const found = await client.query<{ id: string }>(
      "select id from auth.users where lower(email) = $1 limit 1",
      [email],
    );
    const userId = found.rows[0]?.id;
    if (!userId) {
      console.error(`Akun ${email} belum terdaftar. Daftar dulu lewat /register, lalu jalankan skrip ini.`);
      process.exitCode = 1;
      return;
    }

    if (revoke) {
      await client.query("delete from public.platform_admins where user_id = $1", [userId]);
      console.log(`${email} bukan lagi superadmin.`);
    } else {
      await client.query(
        "insert into public.platform_admins (user_id) values ($1) on conflict (user_id) do nothing",
        [userId],
      );
      console.log(`${email} sekarang superadmin. Buka /dashboard/admin setelah login.`);
    }
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
