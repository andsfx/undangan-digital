/**
 * Verifikasi skema + RLS terhadap Postgres Supabase yang sebenarnya.
 *
 * Berbeda dari scripts/verify-schema.ts (PGlite, database kosong), harness ini
 * menempel ke database Supabase sungguhan. Karena itu:
 *   - preflight dulu: kalau kredensial masih placeholder -> SKIP (exit 3),
 *   - semua uji perilaku dijalankan dalam SATU transaksi yang selalu di-ROLLBACK,
 *     jadi tidak ada data uji yang tertinggal di database produksi,
 *   - tidak pernah mencetak connection string / password / API key.
 *
 * Catatan semantik penting: `now()` di Postgres = waktu mulai transaksi
 * (transaction_timestamp), bukan waktu statement. Karena seluruh uji perilaku
 * ada dalam satu transaksi, trigger touch_updated_at tidak akan terlihat
 * "menaikkan" nilai bila baris uji dibuat dengan default now(). Baris uji
 * khusus karena itu di-backdate satu jam lebih dulu, lalu di-update; nilai
 * updated_at harus melompat ke waktu transaksi.
 */
import "dotenv/config";
import { readdirSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "pg";
import type { QueryResultRow } from "pg";

type Result = { name: string; ok: boolean; detail?: string };
const results: Result[] = [];

function record(name: string, ok: boolean, detail?: string) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  [${detail}]` : ""}`);
}

function eq(name: string, actual: unknown, expected: unknown) {
  record(name, Object.is(actual, expected), `actual=${String(actual)} expected=${String(expected)}`);
}

function errorCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error) {
    return typeof error.code === "string" ? error.code : undefined;
  }
  return undefined;
}

/** Pesan error tanpa URL/kredensial dan tanpa baris baru. */
function safeMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw
    .replace(/postgres(?:ql)?:\/\/\S+/gi, "<redacted-url>")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

const EXPECTED_TABLES = [
  "events",
  "gifts",
  "guest_events",
  "guests",
  "invitation_invites",
  "invitation_members",
  "invitation_settings",
  "invitation_views",
  "invitations",
  "media",
  "platform_admins",
  "profiles",
  "rsvp",
  "vendor_contacts",
  "vendors",
  "wishes",
];

const TOUCH_TABLES = [
  "profiles",
  "invitations",
  "invitation_settings",
  "events",
  "guests",
  "rsvp",
  "vendors",
];

const RUN_ID = Date.now().toString(36);
const MAIN_SLUG = `verify-remote-${RUN_ID}`;
const TOUCH_SLUG = `verify-remote-touch-${RUN_ID}`;

let db: Client;

async function q<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
) {
  return db.query<T>(text, params);
}

async function count(text: string, params: unknown[] = []): Promise<number> {
  const result = await q<{ n: number }>(text, params);
  return Number(result.rows[0]?.n ?? 0);
}

function changed(result: { rowCount: number | null }): number {
  return result.rowCount ?? 0;
}

/** Ganti identitas sesi secara lokal transaksi (otomatis kembali saat ROLLBACK). */
async function actAs(uid: string | null, role: "authenticated" | "service_role") {
  await q("RESET ROLE");
  await q("SELECT set_config('request.jwt.claim.sub', $1, true)", [uid ?? ""]);
  await q("SELECT set_config('request.jwt.claims', $1, true)", [
    uid ? JSON.stringify({ sub: uid }) : "",
  ]);
  await q(`SET LOCAL ROLE ${role}`);
}

type Attempt = { ok: true } | { ok: false; code?: string; message: string };

/**
 * Jalankan statement yang diharapkan gagal. Error Postgres membatalkan seluruh
 * transaksi, jadi setiap percobaan dibungkus SAVEPOINT dan di-ROLLBACK ke situ.
 */
async function attempt(fn: () => Promise<unknown>): Promise<Attempt> {
  await q("SAVEPOINT verify_sp");
  try {
    await fn();
    await q("RELEASE SAVEPOINT verify_sp");
    return { ok: true };
  } catch (error) {
    await q("ROLLBACK TO SAVEPOINT verify_sp");
    await q("RELEASE SAVEPOINT verify_sp");
    return { ok: false, code: errorCode(error), message: safeMessage(error) };
  }
}

async function expectDenied(name: string, fn: () => Promise<unknown>) {
  const outcome = await attempt(fn);
  const ok =
    !outcome.ok &&
    (outcome.code === "42501" || /row-level security|permission denied/i.test(outcome.message));
  record(name, ok, `actual=${outcome.ok ? "no-error" : outcome.code ?? "?"} expected=42501`);
}

async function expectCode(name: string, code: string, fn: () => Promise<unknown>) {
  const outcome = await attempt(fn);
  record(
    name,
    !outcome.ok && outcome.code === code,
    `actual=${outcome.ok ? "no-error" : outcome.code ?? "?"} expected=${code}`,
  );
}

// ---------------------------------------------------------------- struktur

async function checkStructure() {
  const tables = (
    await q<{ table_name: string }>(
      `select table_name from information_schema.tables
        where table_schema = 'public' and table_type = 'BASE TABLE'
          and table_name <> '_prisma_migrations'
        order by table_name`,
    )
  ).rows.map((row) => row.table_name);

  eq("16 tabel public", tables.length, EXPECTED_TABLES.length);
  eq("nama 16 tabel sesuai dokumen", tables.join(","), EXPECTED_TABLES.join(","));

  eq(
    "13 enum public",
    await count(
      `select count(*)::int as n from pg_type t
         join pg_namespace n on n.oid = t.typnamespace
        where n.nspname = 'public' and t.typtype = 'e'`,
    ),
    13,
  );

  const rlsRows = (
    await q<{ relname: string; relrowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
          and c.relname = any($1::text[])`,
      [EXPECTED_TABLES],
    )
  ).rows;
  const rlsOff = EXPECTED_TABLES.filter(
    (table) => !rlsRows.some((row) => row.relname === table && row.relrowsecurity),
  );
  record(
    "RLS aktif 16/16 tabel",
    rlsOff.length === 0,
    `actual=${EXPECTED_TABLES.length - rlsOff.length}/16 expected=16/16${
      rlsOff.length > 0 ? ` off=${rlsOff.join(",")}` : ""
    }`,
  );

  eq(
    "platform_admins tanpa policy",
    await count(
      `select count(*)::int as n from pg_policies
        where schemaname = 'public' and tablename = 'platform_admins'`,
    ),
    0,
  );

  eq(
    "rsvp tidak punya policy INSERT/UPDATE/DELETE",
    await count(
      `select count(*)::int as n from pg_policies
        where schemaname = 'public' and tablename = 'rsvp'
          and cmd in ('INSERT','UPDATE','DELETE')`,
    ),
    0,
  );
  eq(
    "wishes tidak punya policy INSERT",
    await count(
      `select count(*)::int as n from pg_policies
        where schemaname = 'public' and tablename = 'wishes' and cmd = 'INSERT'`,
    ),
    0,
  );
  eq(
    "invitation_views tidak punya policy INSERT",
    await count(
      `select count(*)::int as n from pg_policies
        where schemaname = 'public' and tablename = 'invitation_views' and cmd = 'INSERT'`,
    ),
    0,
  );

  const buckets = (
    await q<{ id: string; public: boolean }>(
      "select id, public from storage.buckets where id = any($1::text[])",
      [["covers", "invitation-media"]],
    )
  ).rows;
  eq(
    "bucket covers ada dan public",
    buckets.find((bucket) => bucket.id === "covers")?.public,
    true,
  );
  eq(
    "bucket invitation-media ada dan privat",
    buckets.find((bucket) => bucket.id === "invitation-media")?.public,
    false,
  );

  const triggers = (
    await q<{ tgname: string; schema: string; table: string; func: string }>(
      `select t.tgname,
              n.nspname as schema,
              c.relname as table,
              pn.nspname || '.' || p.proname as func
         from pg_trigger t
         join pg_class c on c.oid = t.tgrelid
         join pg_namespace n on n.oid = c.relnamespace
         join pg_proc p on p.oid = t.tgfoid
         join pg_namespace pn on pn.oid = p.pronamespace
        where not t.tgisinternal`,
    )
  ).rows;

  record(
    "trigger on_auth_user_created ada di auth.users",
    triggers.some(
      (trigger) =>
        trigger.tgname === "on_auth_user_created" &&
        trigger.schema === "auth" &&
        trigger.table === "users",
    ),
    `actual=${
      triggers.filter((trigger) => trigger.tgname === "on_auth_user_created").length
    } expected=1`,
  );
  record(
    "trigger on_invitation_created ada di invitations",
    triggers.some(
      (trigger) =>
        trigger.tgname === "on_invitation_created" &&
        trigger.schema === "public" &&
        trigger.table === "invitations",
    ),
    `actual=${
      triggers.filter((trigger) => trigger.tgname === "on_invitation_created").length
    } expected=1`,
  );

  const missingTouch = TOUCH_TABLES.filter(
    (table) =>
      !triggers.some(
        (trigger) =>
          trigger.schema === "public" &&
          trigger.table === table &&
          trigger.func === "public.touch_updated_at",
      ),
  );
  record(
    "trigger touch_updated_at 7 tabel",
    missingTouch.length === 0,
    `actual=${TOUCH_TABLES.length - missingTouch.length}/7 expected=7/7${
      missingTouch.length > 0 ? ` missing=${missingTouch.join(",")}` : ""
    }`,
  );

  const hasMigrationsTable = await count(
    `select count(*)::int as n from information_schema.tables
      where table_schema = 'public' and table_name = '_prisma_migrations'`,
  );
  const applied = hasMigrationsTable
    ? await count(
        `select count(*)::int as n from public._prisma_migrations
          where finished_at is not null`,
      )
    : 0;
  const expectedMigrations = readdirSync(path.join(process.cwd(), "prisma/migrations"), {
    withFileTypes: true,
  }).filter((entry) => entry.isDirectory()).length;
  eq(`${expectedMigrations} migrasi tercatat sukses`, applied, expectedMigrations);
}

// ---------------------------------------------------------------- perilaku

async function checkBehavior() {
  let inTransaction = false;
  try {
    await q("BEGIN");
    inTransaction = true;

    // --- fixture user: trigger handle_new_user harus membuat profile ---
    await q(
      `insert into auth.users (id, raw_user_meta_data) values
         ($1, '{"full_name":"User A"}'::jsonb),
         ($2, '{"full_name":"User B"}'::jsonb),
         ($3, '{"full_name":"User C"}'::jsonb)`,
      [A, B, C],
    );
    eq(
      "trigger auth membuat 3 profile",
      await count("select count(*)::int as n from profiles where id = any($1::uuid[])", [
        [A, B, C],
      ]),
      3,
    );
    eq(
      "profile berisi full_name dari metadata",
      await count(
        `select count(*)::int as n from profiles
          where (id = $1 and full_name = 'User A')
             or (id = $2 and full_name = 'User B')
             or (id = $3 and full_name = 'User C')`,
        [A, B, C],
      ),
      3,
    );

    // --- a. A membuat invitation; trigger membuat membership + settings ---
    await actAs(A, "authenticated");
    await q(
      `insert into invitations
         (owner_id, slug, groom_nickname, bride_nickname, created_at, updated_at)
       values ($1, $2, 'Andi', 'Nama', now() - interval '1 hour', now() - interval '1 hour')`,
      [A, MAIN_SLUG],
    );
    const invId = (
      await q<{ id: string }>("select id from invitations where slug = $1", [MAIN_SLUG])
    ).rows[0]?.id;
    record("A bisa insert invitation", Boolean(invId), invId ? `id=${invId}` : "tidak ada baris");
    if (!invId) throw new Error("invitation uji tidak terbentuk");

    eq(
      "trigger membuat membership owner",
      await count(
        `select count(*)::int as n from invitation_members
          where invitation_id = $1 and user_id = $2 and role = 'owner'`,
        [invId, A],
      ),
      1,
    );
    eq(
      "trigger membuat invitation_settings",
      await count(
        "select count(*)::int as n from invitation_settings where invitation_id = $1",
        [invId],
      ),
      1,
    );

    // --- b. B belum member: tidak lihat, tidak update, tidak insert atas nama A ---
    await actAs(B, "authenticated");
    eq(
      "B tidak melihat invitation A",
      await count("select count(*)::int as n from invitations"),
      0,
    );
    eq(
      "B tidak bisa update invitation A",
      changed(await q("update invitations set groom_nickname = 'hack' where id = $1", [invId])),
      0,
    );
    await expectDenied("B tidak bisa insert invitation atas nama A", () =>
      q(
        `insert into invitations (owner_id, slug, groom_nickname, bride_nickname)
         values ($1, $2, 'X', 'Y')`,
        [A, `verify-remote-palsu-${RUN_ID}`],
      ),
    );

    // --- c. A menambah B (viewer) dan C (editor) ---
    await actAs(A, "authenticated");
    await q(
      `insert into invitation_members (invitation_id, user_id, role)
       values ($1, $2, 'viewer'), ($1, $3, 'editor')`,
      [invId, B, C],
    );

    // --- d. viewer: baca boleh, tulis tidak ---
    await actAs(B, "authenticated");
    eq(
      "viewer B bisa membaca invitation",
      await count("select count(*)::int as n from invitations where id = $1", [invId]),
      1,
    );
    eq(
      "viewer B tidak bisa update invitation",
      changed(await q("update invitations set groom_nickname = 'hack' where id = $1", [invId])),
      0,
    );
    await expectDenied("viewer B tidak bisa insert guest", () =>
      q("insert into guests (invitation_id, name, slug) values ($1, 'X', 'x')", [invId]),
    );

    // --- e. editor: update boleh, delete/member tidak ---
    await actAs(C, "authenticated");
    eq(
      "editor C bisa update invitation",
      changed(await q("update invitations set quote_text = 'quote' where id = $1", [invId])),
      1,
    );
    eq(
      "editor C tidak bisa delete invitation",
      changed(await q("delete from invitations where id = $1", [invId])),
      0,
    );
    eq(
      "editor C tidak bisa ubah member",
      changed(
        await q(
          "update invitation_members set role = 'viewer' where invitation_id = $1",
          [invId],
        ),
      ),
      0,
    );

    // --- f. editor: insert guest, slug duplikat ditolak unique ---
    await q(
      "insert into guests (invitation_id, name, slug) values ($1, 'Budi', 'budi')",
      [invId],
    );
    const guestId = (
      await q<{ id: string }>(
        "select id from guests where invitation_id = $1 and slug = 'budi'",
        [invId],
      )
    ).rows[0]?.id;
    record("editor C bisa insert guest", Boolean(guestId), guestId ? `id=${guestId}` : "tidak ada baris");
    if (!guestId) throw new Error("guest uji tidak terbentuk");

    await expectCode("slug tamu duplikat ditolak unique index", "23505", () =>
      q("insert into guests (invitation_id, name, slug) values ($1, 'Budi 2', 'budi')", [
        invId,
      ]),
    );

    await q(
      "insert into events (invitation_id, kind, title, starts_at) values ($1, 'akad', 'Akad', now())",
      [invId],
    );
    const eventId = (
      await q<{ id: string }>("select id from events where invitation_id = $1", [invId])
    ).rows[0]?.id;
    if (!eventId) throw new Error("event uji tidak terbentuk");

    // --- g. jalur tulis yang sengaja ditutup untuk authenticated ---
    await expectDenied("editor C tidak bisa insert rsvp", () =>
      q("insert into rsvp (guest_id, event_id, attendance) values ($1,$2,'hadir')", [
        guestId,
        eventId,
      ]),
    );
    await expectDenied("editor C tidak bisa insert wishes", () =>
      q("insert into wishes (invitation_id, name, message) values ($1,'Budi','Halo')", [
        invId,
      ]),
    );
    await expectDenied("editor C tidak bisa insert invitation_views", () =>
      q("insert into invitation_views (invitation_id, guest_id) values ($1,$2)", [
        invId,
        guestId,
      ]),
    );

    // --- h. service_role: upsert rsvp idempoten ---
    await actAs(null, "service_role");
    await q(
      `insert into rsvp (guest_id, event_id, attendance, pax_count)
       values ($1,$2,'hadir',2)
       on conflict (guest_id, event_id)
       do update set attendance = excluded.attendance, pax_count = excluded.pax_count`,
      [guestId, eventId],
    );
    await q(
      `insert into rsvp (guest_id, event_id, attendance, pax_count)
       values ($1,$2,'hadir',3)
       on conflict (guest_id, event_id)
       do update set attendance = excluded.attendance, pax_count = excluded.pax_count`,
      [guestId, eventId],
    );
    eq(
      "rsvp dobel tetap 1 baris",
      await count("select count(*)::int as n from rsvp where guest_id = $1 and event_id = $2", [
        guestId,
        eventId,
      ]),
      1,
    );
    eq(
      "rsvp kedua = update pax_count",
      await count(
        "select count(*)::int as n from rsvp where guest_id = $1 and pax_count = 3",
        [guestId],
      ),
      1,
    );

    // --- i. service_role: wish & view ---
    await q(
      "insert into wishes (invitation_id, name, message, ip_hash) values ($1,'Budi','Selamat','hash')",
      [invId],
    );
    eq(
      "wish default pending",
      await count(
        "select count(*)::int as n from wishes where invitation_id = $1 and status = 'pending'",
        [invId],
      ),
      1,
    );

    await q(
      "insert into invitation_views (invitation_id, guest_id, ua_hash) values ($1,$2,'ua')",
      [invId, guestId],
    );
    eq(
      "invitation_views tercatat 1 baris",
      await count(
        "select count(*)::int as n from invitation_views where invitation_id = $1",
        [invId],
      ),
      1,
    );

    // --- j. trigger updated_at ---
    // now() stabil per transaksi, jadi baris uji di-backdate agar perubahan
    // yang dilakukan trigger benar-benar terlihat.
    await q(
      `insert into invitations
         (owner_id, slug, groom_nickname, bride_nickname, created_at, updated_at)
       values ($1, $2, 'Touch', 'Clock', now() - interval '1 hour', now() - interval '1 hour')`,
      [A, TOUCH_SLUG],
    );
    const touchId = (
      await q<{ id: string }>("select id from invitations where slug = $1", [TOUCH_SLUG])
    ).rows[0]?.id;
    if (!touchId) throw new Error("invitation uji trigger tidak terbentuk");
    const before = (
      await q<{ updated_at: Date }>("select updated_at from invitations where id = $1", [touchId])
    ).rows[0].updated_at;
    await delay(20);
    await q("update invitations set quote_source = 'src' where id = $1", [touchId]);
    const after = (
      await q<{ updated_at: Date }>("select updated_at from invitations where id = $1", [touchId])
    ).rows[0].updated_at;
    record(
      "trigger updated_at menaikkan nilai",
      new Date(after).getTime() > new Date(before).getTime(),
      `actual=${new Date(after).toISOString()} expected=>${new Date(before).toISOString()}`,
    );

    // --- k. cascade delete ---
    await q("insert into gifts (invitation_id, provider) values ($1, 'BCA')", [invId]);
    await q("insert into media (invitation_id, storage_path) values ($1, $2)", [
      invId, invId + "/gallery/foto.webp",
    ]);
    await q("insert into guest_events (guest_id, event_id) values ($1, $2)", [guestId, eventId]);

    await q("delete from invitations where id = $1", [invId]);

    eq(
      "cascade: invitation_members",
      await count("select count(*)::int as n from invitation_members where invitation_id = $1", [
        invId,
      ]),
      0,
    );
    eq(
      "cascade: invitation_settings",
      await count("select count(*)::int as n from invitation_settings where invitation_id = $1", [
        invId,
      ]),
      0,
    );
    eq(
      "cascade: events",
      await count("select count(*)::int as n from events where invitation_id = $1", [invId]),
      0,
    );
    eq(
      "cascade: guests",
      await count("select count(*)::int as n from guests where invitation_id = $1", [invId]),
      0,
    );
    eq(
      "cascade: rsvp",
      await count("select count(*)::int as n from rsvp where guest_id = $1", [guestId]),
      0,
    );
    eq(
      "cascade: wishes",
      await count("select count(*)::int as n from wishes where invitation_id = $1", [invId]),
      0,
    );
    eq(
      "cascade: invitation_views",
      await count("select count(*)::int as n from invitation_views where invitation_id = $1", [
        invId,
      ]),
      0,
    );
    eq(
      "cascade: gifts",
      await count("select count(*)::int as n from gifts where invitation_id = $1", [invId]),
      0,
    );
    eq(
      "cascade: media",
      await count("select count(*)::int as n from media where invitation_id = $1", [invId]),
      0,
    );
    eq(
      "cascade: guest_events",
      await count("select count(*)::int as n from guest_events where guest_id = $1", [guestId]),
      0,
    );
  } catch (error) {
    record(
      "blok perilaku selesai tanpa error tak terduga",
      false,
      `actual=${safeMessage(error)} expected=selesai`,
    );
  } finally {
    if (inTransaction) {
      try {
        await q("ROLLBACK");
      } catch (error) {
        record("rollback transaksi berhasil", false, `actual=${safeMessage(error)} expected=ok`);
      }
    }
  }
}

// ---------------------------------------------------------------- utama

async function main(): Promise<number> {
  const connectionString =
    (process.env.DIRECT_URL ?? "").trim() || (process.env.DATABASE_URL ?? "").trim();

  if (
    !connectionString ||
    connectionString.includes("CHANGE_ME") ||
    connectionString.includes("projectref")
  ) {
    console.log(
      "SKIP: kredensial database belum tersedia (DIRECT_URL placeholder). Jalankan setelah password DB diisi.",
    );
    return 3;
  }

  let host = "?";
  let port = "?";
  try {
    const parsed = new URL(connectionString);
    host = parsed.hostname || "?";
    port = parsed.port || "5432";
  } catch {
    // Biarkan pg yang melaporkan; connection string tidak boleh dicetak.
  }
  console.log(`DB target: host=${host} port=${port}`);

  db = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
    application_name: "verify-remote",
  });

  try {
    await db.connect();
  } catch (error) {
    console.error(`KONEKSI GAGAL: code=${errorCode(error) ?? "?"} — ${safeMessage(error)}`);
    return 1;
  }

  const usersBefore = await count("select count(*)::int as n from auth.users");

  try {
    await checkStructure();
    await checkBehavior();

    // --- residu setelah ROLLBACK ---
    eq(
      "tidak ada residu invitation uji",
      await count("select count(*)::int as n from invitations where slug like 'verify-remote-%'"),
      0,
    );
    eq(
      "jumlah auth.users kembali seperti semula",
      await count("select count(*)::int as n from auth.users"),
      usersBefore,
    );
  } finally {
    await db.end().catch(() => undefined);
  }

  const failed = results.filter((result) => !result.ok);
  console.log(`\n${results.length - failed.length}/${results.length} lulus, ${failed.length} gagal`);
  if (failed.length > 0) {
    console.error("GAGAL:", failed.map((result) => result.name).join("; "));
    return 1;
  }
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(`GAGAL: ${safeMessage(error)}`);
    process.exit(1);
  });
