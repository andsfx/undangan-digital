/**
 * Verifikasi lokal skema tanpa Docker/Supabase: menjalankan SQL migrasi yang
 * sama persis ke Postgres (WASM) lalu menguji RLS, trigger, unique, upsert,
 * cascade, dan seed vendor.
 *
 * Yang di-stub hanya bagian milik Supabase: schema auth + auth.uid(),
 * schema storage + foldername(), dan role/privilege default.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { PGlite } from "@electric-sql/pglite";
import {
  buildVendorUpsertBatches,
  parseVendorsCsv,
} from "../lib/vendors/seed-sql";

type Result = { name: string; ok: boolean; detail?: string };
const results: Result[] = [];

function record(name: string, ok: boolean, detail?: string) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  [${detail}]` : ""}`);
}

function eq(name: string, actual: unknown, expected: unknown) {
  record(name, Object.is(actual, expected), `actual=${String(actual)} expected=${String(expected)}`);
}

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

const db = new PGlite();

async function count(text: string, params: unknown[] = []) {
  const result = await db.query<{ count: number }>(text, params);
  return result.rows[0].count;
}

function changed(result: { affectedRows?: number; rowCount?: number }) {
  return result.affectedRows ?? result.rowCount ?? 0;
}

async function actAs(uid: string | null, role: "authenticated" | "service_role" | "anon") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid ?? ""]);
  await db.query("select set_config('request.jwt.claims', $1, false)", [
    uid ? JSON.stringify({ sub: uid }) : "",
  ]);
  await db.exec(`set role ${role}`);
}

async function expectDenied(name: string, fn: () => Promise<unknown>) {
  try {
    await fn();
    record(name, false, "tidak ditolak");
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? error.code
      : undefined;
    const message = error instanceof Error ? error.message : String(error);
    record(
      name,
      code === "42501" || /row-level security|permission denied/i.test(message),
      `code=${code ?? "?"}`,
    );
  }
}

async function expectCode(name: string, code: string, fn: () => Promise<unknown>) {
  try {
    await fn();
    record(name, false, "tidak error");
  } catch (error) {
    const actual = error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? error.code
      : undefined;
    record(name, actual === code, `code=${actual ?? "?"}`);
  }
}

const SUPABASE_STUBS = `
create schema auth;
create table auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);
create or replace function auth.uid() returns uuid
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), '')::uuid,
    ((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'sub')::uuid
  );
$$;

create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz not null default now()
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets(id),
  name text not null,
  owner uuid,
  created_at timestamptz not null default now()
);
-- Supabase sudah mengaktifkan RLS pada storage.objects. Migrasi tidak lagi
-- menjalankan ALTER TABLE (role postgres bukan owner), jadi stub harus
-- menyalakannya sendiri agar uji policy lokal tidak lolos palsu.
alter table storage.objects enable row level security;
create or replace function storage.foldername(p_name text) returns text[]
language sql immutable as $$
  select (string_to_array(p_name, '/'))[1:greatest(array_length(string_to_array(p_name, '/'), 1) - 1, 0)];
$$;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;
`;

const GRANTS = `
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant select on storage.buckets to authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
grant select, insert, update, delete on storage.objects to service_role;
grant select on storage.objects to anon;
`;

async function main() {
  await db.exec(SUPABASE_STUBS);
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261027000000_init/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261027000001_storage/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261210000000_security_hardening/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(GRANTS);
  await db.exec("reset role");
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261210090000_team_invites/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261210090001_accept_invite_function/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261210090100_whatsapp_templates/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261211000000_gift_qris/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261211001000_gift_qris_scope/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261211010000_invitation_lifecycle/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261222000000_storage_bucket_limits/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261223000000_read_rpcs/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261224000000_platform_admins/migration.sql"),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(
        process.cwd(),
        "prisma/migrations/20261225000000_paket_lengkap_activation/migration.sql",
      ),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      path.join(process.cwd(), "prisma/migrations/20261229000000_save_rsvp/migration.sql"),
      "utf8",
    ),
  );
  for (const migration of [
    "20261229010000_superadmin_duplication",
    "20270101000000_media_path_scope",
    "20270101010000_guest_state_consistency",
  ]) {
    await db.exec(readFileSync(path.join(process.cwd(), "prisma/migrations", migration, "migration.sql"), "utf8"));
  }
  await db.exec(
    "grant select, insert, delete on table public.invitation_invites to authenticated",
  );
  await db.exec(
    "grant select, insert, update, delete on table public.invitation_invites to service_role",
  );
  await db.exec("reset role");

  // ---------- Struktur ----------
  const tables = (
    await db.query<{ table_name: string }>(
      `select table_name from information_schema.tables
        where table_schema = 'public' and table_type = 'BASE TABLE'
          and table_name not like '\\_prisma%'
        order by table_name`,
    )
  ).rows.map((r) => r.table_name);
  const expectedTables = [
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
  eq("16 tabel", tables.length, 16);
  eq("nama 16 tabel sesuai dokumen", tables.join(","), expectedTables.join(","));

  const enums = await count(
    `select count(*)::int as count from pg_type t
       join pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'public' and t.typtype = 'e'`,
  );
  eq("13 enum", enums, 13);

  const rlsOff = await count(
    `select count(*)::int as count from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and c.relname <> '_prisma_migrations' and not c.relrowsecurity`,
  );
  eq("RLS aktif di semua tabel", rlsOff, 0);

  eq(
    "rsvp tidak punya policy tulis",
    await count(
      `select count(*)::int as count from pg_policies
        where schemaname='public' and tablename='rsvp' and cmd in ('INSERT','UPDATE','DELETE')`,
    ),
    0,
  );
  eq(
    "wishes tidak punya policy insert",
    await count(
      `select count(*)::int as count from pg_policies
        where schemaname='public' and tablename='wishes' and cmd='INSERT'`,
    ),
    0,
  );
  eq(
    "invitation_views tidak punya policy insert",
    await count(
      `select count(*)::int as count from pg_policies
        where schemaname='public' and tablename='invitation_views' and cmd='INSERT'`,
    ),
    0,
  );
  await actAs(A, "authenticated");
  await expectDenied("authenticated tidak bisa menjalankan accept_invitation_invite", () =>
    db.query(
      "select * from public.accept_invitation_invite($1, $2, $3)",
      [A, B, "guest@example.test"],
    ),
  );
  await db.exec("reset role");

  // ---------- Trigger auth -> profiles ----------
  await db.query(
    `insert into auth.users (id, raw_user_meta_data) values
       ($1, '{"full_name":"User A"}'),
       ($2, '{"full_name":"User B"}'),
       ($3, '{"full_name":"User C"}')`,
    [A, B, C],
  );
  eq("trigger auth membuat 3 profile", await count("select count(*)::int as count from profiles"), 3);

  // ---------- Isolasi tenant ----------
  await actAs(A, "authenticated");
  await db.query(
    `insert into invitations (owner_id, slug, groom_nickname, bride_nickname)
     values ($1, 'andi-nama', 'Andi', 'Nama')`,
    [A],
  );
  const invitation = await db.query<{ id: string }>("select id from invitations where slug = 'andi-nama'");
  const invId = invitation.rows[0]?.id;
  record("A bisa insert invitation + baca hasilnya", Boolean(invId), invId ?? "tidak ada baris");

  eq("trigger membuat membership owner", await count(
    "select count(*)::int as count from invitation_members where invitation_id = $1 and role = 'owner'",
    [invId],
  ), 1);
  eq("trigger membuat invitation_settings", await count(
    "select count(*)::int as count from invitation_settings where invitation_id = $1",
    [invId],
  ), 1);

  await actAs(B, "authenticated");
  eq("B tidak melihat invitation A", await count("select count(*)::int as count from invitations"), 0);
  eq(
    "B tidak bisa update invitation A",
    changed(await db.query("update invitations set groom_nickname = 'hack' where id = $1", [invId])),
    0,
  );
  await expectDenied("B tidak bisa insert invitation atas nama A", () =>
    db.query(
      `insert into invitations (owner_id, slug, groom_nickname, bride_nickname)
       values ($1, 'palsu', 'X', 'Y')`,
      [A],
    ),
  );

  // A menambah B (viewer) dan C (editor).
  await actAs(A, "authenticated");
  await db.query(
    `insert into invitation_members (invitation_id, user_id, role) values ($1, $2, 'viewer'), ($1, $3, 'editor')`,
    [invId, B, C],
  );

  await actAs(B, "authenticated");
  eq("viewer B bisa membaca invitation", await count("select count(*)::int as count from invitations"), 1);
  eq(
    "viewer B tidak bisa update invitation",
    changed(await db.query("update invitations set groom_nickname = 'hack' where id = $1", [invId])),
    0,
  );
  eq(
    "viewer B tidak bisa insert guest",
    await (async () => {
      try {
        await db.query("insert into guests (invitation_id, name, slug) values ($1,'X','x')", [invId]);
        return 1;
      } catch {
        return 0;
      }
    })(),
    0,
  );

  await actAs(C, "authenticated");
  eq(
    "editor C bisa update invitation",
    changed(await db.query("update invitations set quote_text = 'quote' where id = $1", [invId])),
    1,
  );
  eq(
    "editor C tidak bisa delete invitation",
    changed(await db.query("delete from invitations where id = $1", [invId])),
    0,
  );
  eq(
    "editor C tidak bisa ubah member",
    changed(await db.query("update invitation_members set role = 'viewer' where invitation_id = $1", [invId])),
    0,
  );

  await db.query(
    "insert into guests (invitation_id, name, slug) values ($1, 'Budi', 'budi')",
    [invId],
  );
  const guest = await db.query<{ id: string }>("select id from guests where invitation_id = $1 and slug = 'budi'", [invId]);
  const guestId = guest.rows[0].id;
  record("editor C bisa insert guest", Boolean(guestId));

  await expectCode("slug tamu duplikat ditolak unique index", "23505", () =>
    db.query("insert into guests (invitation_id, name, slug) values ($1, 'Budi 2', 'budi')", [invId]),
  );

  await db.query(
    "insert into events (invitation_id, kind, title, starts_at) values ($1, 'akad', 'Akad', now())",
    [invId],
  );
  const event = await db.query<{ id: string }>("select id from events where invitation_id = $1", [invId]);
  const eventId = event.rows[0].id;

  await expectDenied("editor C tidak bisa insert rsvp", () =>
    db.query("insert into rsvp (guest_id, event_id, attendance) values ($1,$2,'hadir')", [guestId, eventId]),
  );
  await expectDenied("editor C tidak bisa insert wishes", () =>
    db.query("insert into wishes (invitation_id, name, message) values ($1,'Budi','Halo')", [invId]),
  );
  await expectDenied("editor C tidak bisa insert invitation_views", () =>
    db.query("insert into invitation_views (invitation_id, guest_id) values ($1,$2)", [invId, guestId]),
  );

  const submitRsvp = async (paxCount: number) => {
    const result = await db.query<{ code: string }>(
      "select public.save_rsvp('andi-nama', 'budi', $1::jsonb, null, false, null) as code",
      [JSON.stringify([{ eventId, attendance: "hadir", paxCount }])],
    );
    return result.rows[0].code;
  };
  await expectDenied("editor tidak bisa memanggil save_rsvp", () => submitRsvp(1));
  await actAs(null, "anon");
  await expectDenied("anon tidak bisa memanggil save_rsvp", () => submitRsvp(1));
  await actAs(null, "service_role");
  eq("RPC menolak RSVP untuk draf", await submitRsvp(1), "not_found");
  await db.query("update invitations set activated_at = now(), status = 'active' where id = $1", [invId]);
  await db.query("update guests set seats = 3 where id = $1", [guestId]);
  eq("RPC menyimpan RSVP", await submitRsvp(2), "ok");
  eq("RPC memperbarui RSVP", await submitRsvp(3), "ok");
  eq("rsvp dobel tetap 1 baris", await count(
    "select count(*)::int as count from rsvp where guest_id = $1 and event_id = $2",
    [guestId, eventId],
  ), 1);
  eq("rsvp kedua = update", await count(
    "select count(*)::int as count from rsvp where guest_id = $1 and pax_count = 3",
    [guestId],
  ), 1);

  await db.query(
    "insert into wishes (invitation_id, name, message, ip_hash) values ($1,'Budi','Selamat', 'hash')",
    [invId],
  );
  eq("wish default pending", await count(
    "select count(*)::int as count from wishes where invitation_id = $1 and status = 'pending'",
    [invId],
  ), 1);
  eq("wish tidak punya ip mentah", await count(
    "select count(*)::int as count from wishes where invitation_id = $1 and ip_hash = 'hash'",
    [invId],
  ), 1);

  await db.query("insert into invitation_views (invitation_id, guest_id, ua_hash) values ($1,$2,'ua')", [invId, guestId]);
  eq("kunjungan tercatat", await count(
    "select count(*)::int as count from invitation_views where invitation_id = $1",
    [invId],
  ), 1);

  // ---------- RPC statistik kunjungan ----------
  await actAs(B, "authenticated");
  const viewStats = await db.query<{
    total_views: number | string;
    recent_views: number | string;
    daily_counts: { day: string; count: number | string }[];
  }>("select * from public.get_invitation_view_stats($1)", [invId]);
  eq("rpc view stats total", Number(viewStats.rows[0]?.total_views), 1);
  eq("rpc view stats recent", Number(viewStats.rows[0]?.recent_views), 1);
  eq("rpc view stats 7 hari", viewStats.rows[0]?.daily_counts.length, 7);
  eq(
    "rpc view stats hari ini",
    Number(viewStats.rows[0]?.daily_counts.at(-1)?.count),
    1,
  );
  await actAs(null, "anon");
  await expectDenied("anon tidak bisa panggil rpc view stats", () =>
    db.query("select * from public.get_invitation_view_stats($1)", [invId]),
  );
  // Non-member terautentikasi tidak boleh membaca statistik undangan orang lain.
  await db.exec("reset role");
  const D = "44444444-4444-4444-8444-444444444444";
  await db.query(
    "insert into auth.users (id, raw_user_meta_data) values ($1, '{\"full_name\":\"User D\"}')",
    [D],
  );
  await actAs(D, "authenticated");
  await expectDenied("non-member tidak bisa panggil rpc view stats", () =>
    db.query("select * from public.get_invitation_view_stats($1)", [invId]),
  );
  await actAs(null, "service_role");

  await db.query("update guests set first_opened_at = now() where id = $1", [guestId]);
  eq("first_opened_at terisi", await count(
    "select count(*)::int as count from guests where id = $1 and first_opened_at is not null",
    [guestId],
  ), 1);

  await db.query("update guests set deleted_at = now() where id = $1", [guestId]);
  eq("soft delete menyisakan baris", await count(
    "select count(*)::int as count from guests where id = $1 and deleted_at is not null",
    [guestId],
  ), 1);

  const before = await db.query<{ updated_at: string }>("select updated_at from invitations where id = $1", [invId]);
  await delay(20);
  await db.query("update invitations set quote_source = 'src' where id = $1", [invId]);
  const after = await db.query<{ updated_at: string }>("select updated_at from invitations where id = $1", [invId]);
  record(
    "trigger updated_at jalan",
    new Date(after.rows[0].updated_at).getTime() > new Date(before.rows[0].updated_at).getTime(),
  );

  // ---------- Seed vendor ----------
  const rows = parseVendorsCsv(path.join(process.cwd(), "prisma/data/vendors_seed.csv"));
  eq("CSV 581 baris", rows.length, 581);
  for (const batch of buildVendorUpsertBatches(rows)) {
    await db.query(batch.text, batch.values);
  }
  for (const batch of buildVendorUpsertBatches(rows)) {
    await db.query(batch.text, batch.values);
  }
  eq("seed idempoten 581", await count("select count(*)::int as count from vendors"), 581);
  eq("0 duplikat source_url", await count(
    `select count(*)::int as count from (
       select source_url from vendors where source_url is not null
        group by source_url having count(*) > 1
     ) d`,
  ), 0);
  eq("543 weddingku + 38 instagram", await count(
    "select count(*)::int as count from vendors where source = 'weddingku'",
  ) + await count("select count(*)::int as count from vendors where source = 'instagram'"), 581);

  // ---------- RLS vendor untuk anon/authenticated ----------
  await actAs(null, "anon");
  await expectDenied("anon tidak bisa baca vendors", () => db.query("select * from vendors limit 1"));

  await actAs(A, "authenticated");
  eq("authenticated baca katalog vendors", await count("select count(*)::int as count from vendors"), 581);
  await db.query(
    "insert into vendors (name, category, city, source_url, created_by) values ('Test Vendor A','lainnya','Kota Unik A','https://example.test/v-a', $1)",
    [A],
  );
  const citiesA = await db.query<{ city: string }>("select * from public.get_vendor_cities()");
  eq("rpc kota memuat kota katalog + milik sendiri", citiesA.rows.some((row) => row.city === "Kota Unik A"), true);
  await actAs(B, "authenticated");
  const citiesB = await db.query<{ city: string }>("select * from public.get_vendor_cities()");
  eq("rpc kota tidak bocor ke user lain", citiesB.rows.some((row) => row.city === "Kota Unik A"), false);
  await actAs(A, "authenticated");
  eq("user A baca vendor buatannya sendiri", await count(
    "select count(*)::int as count from vendors where source_url = 'https://example.test/v-a'",
  ), 1);
  // User A tidak bisa mengedit katalog vendor bawaan (created_by is null).
  const seededUpdate = await db.query(
    "update vendors set name = 'Dibajak' where created_by is null returning id",
  );
  eq("katalog vendor bawaan read-only bagi user A", seededUpdate.rows.length, 0);

  // User B tidak bisa melihat atau menghapus vendor buatan user A.
  await actAs(B, "authenticated");
  eq("user B tidak melihat vendor pribadi user A", await count(
    "select count(*)::int as count from vendors where source_url = 'https://example.test/v-a'",
  ), 0);
  await db.query("delete from vendors where source_url = 'https://example.test/v-a'");

  // User A tetap bisa menghapus vendor buatannya sendiri.
  await actAs(A, "authenticated");
  eq("vendor user A masih utuh setelah percobaan hapus user B", await count(
    "select count(*)::int as count from vendors where source_url = 'https://example.test/v-a'",
  ), 1);
  await db.query("delete from vendors where source_url = 'https://example.test/v-a'");

  // ---------- Superadmin ----------
  eq("platform_admins tanpa policy (deny total)", await count(
    `select count(*)::int as count from pg_policies
      where schemaname='public' and tablename='platform_admins'`,
  ), 0);
  await actAs(A, "authenticated");
  await expectDenied("user tidak bisa menulis platform_admins", () =>
    db.query("insert into platform_admins (user_id) values ($1)", [A]),
  );
  await expectDenied("user tidak bisa membaca platform_admins", () =>
    db.query("select count(*)::int as count from platform_admins"),
  );
  eq("non-superadmin is_superadmin false", await count(
    "select count(*)::int as count from (select public.is_superadmin() as v) x where v",
  ), 0);

  await actAs(null, "service_role");
  await db.query("insert into platform_admins (user_id) values ($1)", [B]);
  await actAs(B, "authenticated");
  eq("superadmin dikenali helper", await count(
    "select count(*)::int as count from (select public.is_superadmin() as v) x where v",
  ), 1);
  eq("superadmin bisa baca undangan orang lain", await count(
    "select count(*)::int as count from invitations where id = $1",
    [invId],
  ), 1);
  const superUpdate = await db.query(
    "update invitations set quote_source = 'superadmin' where id = $1 returning id",
    [invId],
  );
  eq("superadmin bisa ubah undangan orang lain", superUpdate.rows.length, 1);

  await actAs(A, "authenticated");
  await expectDenied("user biasa tidak bisa mencabut superadmin", () =>
    db.query("delete from platform_admins where user_id = $1", [B]),
  );
  await actAs(null, "service_role");
  eq("platform_admins B tetap ada", await count(
    "select count(*)::int as count from platform_admins where user_id = $1",
    [B],
  ), 1);
  await db.query("delete from platform_admins where user_id = $1", [B]);
  eq("platform_admins kosong lagi", await count(
    "select count(*)::int as count from platform_admins",
  ), 0);

  // ---------- Storage policy ----------
  await actAs(null, "service_role");
  const buckets = await db.query<{
    id: string;
    public: boolean;
    file_size_limit: number | string | null;
    allowed_mime_types: string[] | null;
  }>(
    "select id, public, file_size_limit, allowed_mime_types from storage.buckets order by id",
  );
  eq("2 bucket", buckets.rows.length, 2);
  eq("covers public", buckets.rows.find((b) => b.id === "covers")?.public, true);
  eq("invitation-media private", buckets.rows.find((b) => b.id === "invitation-media")?.public, false);
  eq("covers size limit 4 MB", Number(buckets.rows.find((b) => b.id === "covers")?.file_size_limit), 4194304);
  eq("invitation-media size limit 4 MB", Number(buckets.rows.find((b) => b.id === "invitation-media")?.file_size_limit), 4194304);
  eq(
    "covers mime dibatasi",
    buckets.rows.find((b) => b.id === "covers")?.allowed_mime_types?.join(","),
    "image/jpeg,image/png,image/webp",
  );
  eq(
    "invitation-media mime mencakup audio",
    buckets.rows.find((b) => b.id === "invitation-media")?.allowed_mime_types?.includes("audio/mpeg"),
    true,
  );

  await db.query(
    "insert into storage.objects (bucket_id, name) values ('covers', $1), ('invitation-media', $2)",
    [`${invId}/cover.webp`, `${invId}/gallery.webp`],
  );

  await actAs(null, "anon");
  eq("anon bisa baca cover publik", await count(
    "select count(*)::int as count from storage.objects where bucket_id = 'covers'",
  ), 1);
  eq("anon tidak bisa baca galeri privat", await count(
    "select count(*)::int as count from storage.objects where bucket_id = 'invitation-media'",
  ), 0);

  await actAs(B, "authenticated");
  eq("viewer member bisa baca galeri", await count(
    "select count(*)::int as count from storage.objects where bucket_id = 'invitation-media'",
  ), 1);
  await expectDenied("viewer tidak bisa upload cover", () =>
    db.query("insert into storage.objects (bucket_id, name) values ('covers', $1)", [`${invId}/x.webp`]),
  );

  await actAs(C, "authenticated");
  await db.query("insert into storage.objects (bucket_id, name) values ('covers', $1)", [`${invId}/new.webp`]);

  // ---------- Cascade ----------
  await actAs(null, "service_role");
  await db.query("insert into gifts (invitation_id, provider) values ($1, 'BCA')", [invId]);
  await db.query(
    "insert into media (invitation_id, storage_path) values ($1, $2)",
    [invId, invId + "/gallery/foto.webp"],
  );
  await db.query("insert into guest_events (guest_id, event_id) values ($1, $2)", [guestId, eventId]);
  await db.query("delete from invitations where id = $1", [invId]);
  eq("cascade: members", await count("select count(*)::int as count from invitation_members where invitation_id = $1", [invId]), 0);
  eq("cascade: settings", await count("select count(*)::int as count from invitation_settings where invitation_id = $1", [invId]), 0);
  eq("cascade: events", await count("select count(*)::int as count from events where invitation_id = $1", [invId]), 0);
  eq("cascade: guests", await count("select count(*)::int as count from guests where invitation_id = $1", [invId]), 0);
  eq("cascade: rsvp", await count("select count(*)::int as count from rsvp where guest_id = $1", [guestId]), 0);
  eq("cascade: wishes", await count("select count(*)::int as count from wishes where invitation_id = $1", [invId]), 0);
  eq("cascade: views", await count("select count(*)::int as count from invitation_views where invitation_id = $1", [invId]), 0);
  eq("cascade: gifts", await count("select count(*)::int as count from gifts where invitation_id = $1", [invId]), 0);
  eq("cascade: media", await count("select count(*)::int as count from media where invitation_id = $1", [invId]), 0);
  eq("cascade: guest_events", await count("select count(*)::int as count from guest_events where guest_id = $1", [guestId]), 0);
  eq("vendor tidak ikut terhapus", await count("select count(*)::int as count from vendors"), 581);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} lulus, ${failed.length} gagal`);
  if (failed.length > 0) {
    console.error("GAGAL:", failed.map((f) => f.name).join("; "));
    process.exit(1);
  }
}

main()
  .then(() => db.close())
  .catch(async (error) => {
    console.error(error);
    await db.close();
    process.exit(1);
  });
