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
import { randomBytes, randomUUID } from "node:crypto";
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

const WA_TABLES = [
  "wa_attempts",
  "wa_audit",
  "wa_jobs",
  "wa_recipients",
  "wa_send_requests",
  "wa_sessions",
  "wa_unresolved_stops",
];
const WA_OWNER_READ_TABLES = WA_TABLES.filter((table) => table !== "wa_send_requests");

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
  ...WA_TABLES,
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
const WA_SLUG = `verify-remote-wa-${RUN_ID}`;
const WA_SITE_URL = "https://example.test";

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
async function actAs(uid: string | null, role: "anon" | "authenticated" | "service_role") {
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

  eq(`${EXPECTED_TABLES.length} tabel public`, tables.length, EXPECTED_TABLES.length);
  eq(`nama ${EXPECTED_TABLES.length} tabel sesuai dokumen`, tables.join(","), EXPECTED_TABLES.join(","));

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
    `RLS aktif ${EXPECTED_TABLES.length}/${EXPECTED_TABLES.length} tabel`,
    rlsOff.length === 0,
    `actual=${EXPECTED_TABLES.length - rlsOff.length}/${EXPECTED_TABLES.length} expected=${EXPECTED_TABLES.length}/${EXPECTED_TABLES.length}${
      rlsOff.length > 0 ? ` off=${rlsOff.join(",")}` : ""
    }`,
  );
  await checkWhatsAppStructure();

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

async function checkWhatsAppStructure() {
  eq(
    "WA: kolom versi tinjauan dan bukti tanpa perangkat tersedia",
    await count(
      `select count(*)::int as n from information_schema.columns
        where table_schema = 'public' and is_nullable = 'YES'
          and (table_name, column_name, data_type) in
            (('wa_jobs', 'reviewed_history_version', 'text'),
             ('wa_sessions', 'no_device_at', 'timestamp with time zone'))`,
    ),
    2,
  );
  eq(
    "WA: enam policy SELECT memakai pemilik aktual",
    await count(
      `select count(*)::int as n from pg_policies
        where schemaname = 'public' and tablename = any($1::text[])
          and policyname = 'wa_actual_owner_read' and cmd = 'SELECT'
          and roles = array['authenticated']::name[]
          and position('owner_id = auth.uid()' in qual) > 0
          and position('invitation_id' in qual) > 0
          and position('invitations' in qual) > 0`,
      [WA_OWNER_READ_TABLES],
    ),
    WA_OWNER_READ_TABLES.length,
  );
  eq(
    "WA: idempotensi pengiriman internal tanpa policy browser",
    await count(
      `select count(*)::int as n from pg_policies
        where schemaname = 'public' and tablename = 'wa_send_requests'`,
    ),
    0,
  );
  eq(
    "WA: tidak ada policy tulis browser",
    await count(
      `select count(*)::int as n from pg_policies
        where schemaname = 'public' and tablename = any($1::text[])
          and cmd in ('ALL', 'INSERT', 'UPDATE', 'DELETE')`,
      [WA_TABLES],
    ),
    0,
  );
  const tableGrants = (
    await q<{ role: string; table_name: string }>(
      `select r.role, c.relname as table_name
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
         cross join (values ('anon'), ('authenticated'), ('service_role')) r(role)
        where n.nspname = 'public' and c.relname = any($1::text[])
          and (has_table_privilege(r.role, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
            or has_any_column_privilege(r.role, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES'))`,
      [WA_TABLES],
    )
  ).rows;
  record(
    "WA: anon, authenticated, service_role tanpa akses tabel langsung",
    tableGrants.length === 0,
    `actual=${tableGrants.map((row) => `${row.role}:${row.table_name}`).join(',') || 'none'} expected=none`,
  );

  const entrypoints = (
    await q<{ signature: string; exists: boolean; prosecdef: boolean | null; proconfig: string[] | null }>(
      `select e.signature, p.oid is not null as exists, p.prosecdef, p.proconfig
         from (values ('public.wa_owner(uuid,uuid,text,jsonb)'),
                      ('public.wa_send(uuid,uuid,jsonb)'),
                      ('public.wa_worker(text,uuid,text,jsonb)'),
                      ('public.wa_history_version(uuid,text)'),
                      ('public.wa_hold_changed_history(uuid)')) e(signature)
         left join pg_proc p on p.oid = to_regprocedure(e.signature)`,
    )
  ).rows;
  for (const entry of entrypoints) {
    record(
      `WA: ${entry.signature} SECURITY DEFINER dengan search_path kosong`,
      entry.exists && entry.prosecdef === true && Boolean(
        entry.proconfig?.some((setting) => setting === 'search_path=""' || setting === 'search_path='),
      ),
    );
  }
  eq(
    "WA: helper normalisasi tersedia dengan signature yang sesuai",
    await count(
      `select count(*)::int as n from pg_proc
        where oid = to_regprocedure('public.wa_normalize_phone(text)') and provolatile = 'i'`,
    ),
    1,
  );
  const rpcGrants = (
    await q<{ signature: string; role: string }>(
      `select p.oid::regprocedure::text as signature, r.role
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         cross join (values ('anon'), ('authenticated'), ('service_role')) r(role)
        where n.nspname = 'public' and left(p.proname, 3) = 'wa_'
          and has_function_privilege(r.role, p.oid, 'EXECUTE') is distinct from
            case when p.oid in (to_regprocedure('public.wa_owner(uuid,uuid,text,jsonb)'),
                               to_regprocedure('public.wa_send(uuid,uuid,jsonb)'),
                               to_regprocedure('public.wa_worker(text,uuid,text,jsonb)'))
                   then r.role = 'service_role'
                 when p.oid = to_regprocedure('public.wa_normalize_phone(text)')
                   then r.role in ('authenticated', 'service_role')
                 else false end`,
    )
  ).rows;
  record(
    "WA: izin RPC server dan helper privat sesuai kontrak",
    rpcGrants.length === 0,
    `actual=${rpcGrants.map((row) => `${row.role}:${row.signature}`).join(',') || 'sesuai'} expected=sesuai`,
  );
}

// ---------------------------------------------------------------- perilaku

type WaSession = {
  id: string;
  state: string;
  queue_state: string;
  command_version: number;
  logout_at: string | null;
  no_device_at: string | null;
  cleanup_at: string | null;
};

type WaAttempt = {
  id: string;
  message_id: string;
  phone: string;
  text: string;
  status: string;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  confirmed_at: string | null;
};

type WaJob = {
  id: string;
  guest_id: string;
  phone: string;
  state: string;
  reason: string | null;
  explicit_resend: boolean;
  reviewed_history_version: string | null;
  text: string;
  attempts: WaAttempt[];
};

type WaGuest = {
  id: string;
  consent_state: string;
  fingerprint: string;
  text: string;
  blockers: string[];
  send_prior_job_id: string | null;
  history_version: string;
  requires_history_approval: boolean;
};

type WaReply = {
  ok: boolean;
  code?: string;
  session?: WaSession;
  jobs?: WaJob[];
  guests?: WaGuest[];
  job_ids?: string[];
  replayed?: boolean;
  queue_paused?: boolean;
  unresolved_stops?: { identity: string; kind: string; session_id: string }[];
  attempt?: null;
  attempt_id?: string;
  job_id?: string;
  message_id?: string;
  phone?: string;
  text?: string;
  termination?: {
    session_id: string;
    command_version: number;
    logout: boolean;
    cleanup: boolean;
  };
};

function waOk(name: string, reply: WaReply): WaReply {
  record(name, reply.ok, reply.code ? "actual=" + reply.code + " expected=ok" : undefined);
  if (!reply.ok) throw new Error(name + ": " + (reply.code ?? "unknown"));
  return reply;
}

function waCode(name: string, reply: WaReply, code: string) {
  record(name, !reply.ok && reply.code === code,
    "actual=" + (reply.ok ? "ok" : reply.code ?? "unknown") + " expected=" + code);
}

function waGuest(reply: WaReply, id: string): WaGuest {
  const guest = reply.guests?.find((row) => row.id === id);
  if (!guest) throw new Error("WA: guest fixture tidak ditemukan");
  return guest;
}

function waJob(reply: WaReply, id: string): WaJob {
  const job = reply.jobs?.find((row) => row.id === id);
  if (!job) throw new Error("WA: job fixture tidak ditemukan");
  return job;
}

/** Dipanggil di dalam transaksi checkBehavior; fixture WA tidak dihapus manual. */
async function checkWhatsAppBehavior() {
  await actAs(A, "authenticated");
  await q(
    "insert into invitations (owner_id,slug,groom_nickname,bride_nickname,status) " +
      "values ($1,$2,'Andi','Nama','draft')", [A, WA_SLUG],
  );
  // SELECT terpisah menunggu AFTER INSERT membuat membership pemilik.
  const invId = (await q<{ id: string }>(
    "select id from invitations where slug=$1", [WA_SLUG],
  )).rows[0].id;
  await actAs(null, "service_role");
  await q("update invitations set activated_at=now() where id=$1", [invId]);
  await actAs(A, "authenticated");
  await q("update invitations set status='active' where id=$1", [invId]);
  await q(
    "insert into invitation_members (invitation_id,user_id,role) " +
      "values ($1,$2,'viewer'),($1,$3,'editor')", [invId, B, C],
  );
  const guests = (await q<{ id: string; name: string; phone: string }>(
    "insert into guests (invitation_id,name,slug,phone) values " +
      "($1,'Budi WA','budi-wa','628123450001')," +
      "($1,'Ani WA','ani-wa','628123450002')," +
      "($1,'Citra WA','citra-wa','628123450003') returning id,name,phone", [invId],
  )).rows;
  const tokenHash = randomBytes(32).toString("hex");
  const runId = randomUUID();
  const owner = async (
    action: string, input: Record<string, unknown> = {}, ownerId = A, invitationId = invId,
  ) =>
    (await q<{ result: WaReply }>(
      "select public.wa_owner($1::uuid,$2::uuid,$3::text,$4::jsonb) as result",
      [ownerId, invitationId, action, JSON.stringify({ site_url: WA_SITE_URL, ...input })],
    )).rows[0].result;
  const worker = async (
    action: string, input: Record<string, unknown> = {}, hash = tokenHash, run = runId,
  ) => (await q<{ result: WaReply }>(
    "select public.wa_worker($1::text,$2::uuid,$3::text,$4::jsonb) as result",
    [hash, run, action, JSON.stringify(input)],
  )).rows[0].result;
  const send = async (input: Record<string, unknown>, ownerId = A) =>
    (await q<{ result: WaReply }>(
      "select public.wa_send($1::uuid,$2::uuid,$3::jsonb) as result",
      [ownerId, invId, JSON.stringify({ site_url: WA_SITE_URL, ...input })],
    )).rows[0].result;

  for (const table of WA_TABLES) {
    await expectDenied("WA: browser owner tidak membaca langsung " + table,
      () => q("select * from public." + table + " limit 1"));
  }
  await expectDenied("WA: authenticated tidak memanggil RPC owner", () => owner("status"));
  await expectDenied("WA: authenticated tidak memanggil RPC worker", () => worker("poll"));
  await expectDenied("WA: authenticated tidak memanggil RPC send", () => send({}));
  for (const phone of ["08123450001", "+62 812-345-0001"]) {
    eq("WA: normalisasi nomor " + phone, (await q<{ phone: string }>(
      "select public.wa_normalize_phone($1) as phone", [phone],
    )).rows[0].phone, "628123450001");
  }
  await actAs(null, "anon");
  await expectDenied("WA: anon tidak memanggil RPC owner", () => owner("status"));
  await expectDenied("WA: anon tidak memanggil RPC worker", () => worker("poll"));
  await expectDenied("WA: anon tidak memanggil RPC send", () => send({}));

  await actAs(null, "service_role");
  for (const table of WA_TABLES) {
    await expectDenied("WA: service_role tanpa akses langsung " + table,
      () => q("select * from public." + table + " limit 1"));
  }
  waCode("WA: viewer bukan pemilik pengirim", await owner("status", {}, B), "forbidden");
  waCode("WA: editor bukan pemilik pengirim", await owner("status", {}, C), "forbidden");
  waCode("WA: send tidak menerima pemilik palsu", await send({}, B), "forbidden");
  const connected = waOk("WA: owner membuat sesi", await owner("connect", { token_hash: tokenHash }));
  if (!connected.session) throw new Error("WA: session fixture tidak terbentuk");
  const sessionId = connected.session.id;
  eq("WA: sesi baru dimulai dengan antrean jeda", connected.session.queue_state, "paused");
  let status = waOk("WA: owner membaca status", await owner("status"));
  record("WA: status tidak membocorkan token_hash", !JSON.stringify(status).includes(tokenHash));
  eq("WA: seluruh tamu baru berstatus persetujuan belum tercatat",
    status.guests?.filter((guest) => guest.consent_state === "unknown" && guest.blockers.includes("consent_missing")).length, 3);
  const budi = guests.find((guest) => guest.name === "Budi WA");
  if (!budi) throw new Error("WA: Budi fixture tidak terbentuk");
  const budiPreview = waGuest(status, budi.id);
  record("WA: pratinjau berisi nama dan tautan pribadi", budiPreview.text.includes("Budi WA") &&
    budiPreview.text.includes(WA_SITE_URL + "/" + WA_SLUG + "/budi-wa"));
  waCode("WA: daftar tamu saja tidak memberi izin kirim", await owner("enqueue", {
    request_id: randomUUID(), guest_ids: [budi.id], fingerprints: { [budi.id]: budiPreview.fingerprint },
  }), "consent_missing");
  waCode("WA: resume memerlukan pengirim siap", await owner("resume"), "sender_not_ready");
  waCode("WA: token worker salah ditolak", await worker("poll", {}, "0".repeat(64)), "unauthorized");
  waOk("WA: worker memperoleh lease", await worker("poll"));
  waCode("WA: lease mencegah worker kedua", await worker("poll", {}, tokenHash, randomUUID()), "worker_busy");
  waOk("WA: worker melaporkan koneksi siap", await worker("heartbeat", {
    connection: "open", phone: "081311111111", offline_ready: true,
  }));
  waOk("WA: owner memverifikasi nomor pengirim", await owner("verify_sender", {
    session_id: sessionId, phone: "6281311111111",
  }));

  const grantedAt = (await q<{ granted_at: string }>(
    "select (now()-interval '1 hour')::text as granted_at",
  )).rows[0].granted_at;
  for (const guest of guests) {
    waOk("WA: catat izin yang diperoleh untuk " + guest.name, await owner("consent", {
      guest_id: guest.id, source: "Izin fixture verifier", granted_at: grantedAt,
    }));
  }
  status = waOk("WA: pratinjau setelah persetujuan", await owner("status"));
  const guestIds = guests.map((guest) => guest.id);
  const fingerprints = Object.fromEntries(guests.map((guest) => [guest.id, waGuest(status, guest.id).fingerprint]));
  waCode("WA: satu pratinjau usang menolak seluruh batch", await owner("enqueue", {
    request_id: randomUUID(), guest_ids: guestIds, fingerprints: { ...fingerprints, [budi.id]: "stale" },
  }), "preview_changed");
  eq("WA: batch ditolak tidak meninggalkan job", (await owner("status")).jobs?.length, 0);
  const requestId = randomUUID();
  const enqueueInput = { request_id: requestId, guest_ids: guestIds, fingerprints };
  const queued = waOk("WA: antrekan tiga penerima", await owner("enqueue", enqueueInput));
  const replayed = waOk("WA: pengulangan request enqueue idempoten", await owner("enqueue", enqueueInput));
  eq("WA: pengulangan memakai job yang sama", [...(replayed.job_ids ?? [])].sort().join(","),
    [...(queued.job_ids ?? [])].sort().join(","));
  eq("WA: pengulangan tidak menambah job", (await owner("status")).jobs?.length, 3);
  waCode("WA: tujuan yang sudah antre tidak masuk dua kali", await owner("enqueue", {
    ...enqueueInput, request_id: randomUUID(),
  }), "already_queued");
  waOk("WA: owner melanjutkan antrean", await owner("resume"));
  const first = waOk("WA: worker claim pesan pertama", await worker("claim"));
  if (!first.job_id || !first.attempt_id || !first.message_id || !first.phone || !first.text) {
    throw new Error("WA: claim pertama tidak berisi attempt lengkap");
  }
  status = waOk("WA: status sesudah claim", await owner("status"));
  const firstJob = waJob(status, first.job_id);
  const firstAttempt = firstJob.attempts[0];
  eq("WA: claim menandai job dispatching", firstJob.state, "dispatching");
  record("WA: attempt disimpan sebelum kirim", firstJob.attempts.length === 1 &&
    firstAttempt.id === first.attempt_id && firstAttempt.message_id === first.message_id &&
    firstAttempt.phone === first.phone && firstAttempt.text === first.text);
  eq("WA: hanya satu pesan boleh sedang dikirim", (await worker("claim")).attempt, null);
  waCode("WA: bukti nomor berbeda ditolak", await worker("evidence", {
    attempt_id: first.attempt_id, message_id: first.message_id, phone: "628199999999", status: "read",
  }), "evidence_mismatch");
  waCode("WA: bukti message ID berbeda ditolak", await worker("evidence", {
    attempt_id: first.attempt_id, message_id: "unrelated", phone: first.phone, status: "read",
  }), "attempt_mismatch");
  waOk("WA: bukti dibaca dicatat", await worker("evidence", {
    attempt_id: first.attempt_id, message_id: first.message_id, phone: first.phone, status: "read",
  }));
  waOk("WA: bukti terkirim terlambat diterima", await worker("evidence", {
    attempt_id: first.attempt_id, message_id: first.message_id, phone: first.phone, status: "sent",
  }));
  const evidenced = waJob(await owner("status"), first.job_id).attempts[0];
  record("WA: bukti lebih lemah tidak menghapus diterima/dibaca",
    Boolean(evidenced.sent_at && evidenced.delivered_at && evidenced.read_at));
  const lateSent = waOk("WA: timeout terlambat sesudah bukti dibaca diterima", await worker("result", {
    attempt_id: first.attempt_id, message_id: first.message_id, outcome: "unknown",
  }));
  eq("WA: timeout sesudah bukti tidak melaporkan jeda baru", lateSent.queue_paused, false);
  status = waOk("WA: status sesudah timeout terlambat", await owner("status"));
  record("WA: timeout terlambat mempertahankan antrean dan bukti terkirim",
    status.session?.queue_state === "running" && waJob(status, first.job_id).state === "sent" &&
    JSON.stringify(waJob(status, first.job_id).attempts[0]) === JSON.stringify(evidenced) &&
    status.jobs?.filter((job) => job.state === "waiting").length === 2);

  const second = waOk("WA: worker claim pesan kedua", await worker("claim"));
  if (!second.job_id || !second.attempt_id || !second.message_id) {
    throw new Error("WA: claim kedua tidak berisi attempt lengkap");
  }
  const ambiguous = waOk("WA: hasil ambigu dicatat", await worker("result", {
    attempt_id: second.attempt_id, message_id: second.message_id,
    outcome: "unknown", reason: "Fixture timeout setelah dispatch",
  }));
  eq("WA: hasil ambigu melaporkan antrean baru dijeda", ambiguous.queue_paused, true);
  status = waOk("WA: status setelah hasil ambigu", await owner("status"));
  eq("WA: hasil ambigu menjeda antrean", status.session?.queue_state, "paused");
  eq("WA: hasil ambigu menahan job tersisa", status.jobs?.filter((job) => job.state === "held").length, 1);
  eq("WA: attempt ambigu tetap unknown", waJob(status, second.job_id).attempts[0].status, "unknown");
  waOk("WA: pemilik mengonfirmasi pemeriksaan chat", await owner("confirm", {
    job_id: second.job_id, reason: "Pemilik memeriksa chat fixture",
  }));
  const confirmed = waJob(await owner("status"), second.job_id);
  eq("WA: konfirmasi pemilik disimpan terpisah", confirmed.state, "confirmed");
  record("WA: konfirmasi tidak membuat bukti terkirim palsu",
    Boolean(confirmed.attempts[0].confirmed_at) && confirmed.attempts[0].sent_at === null);
  const confirmedFailure = waOk("WA: hasil gagal sesudah konfirmasi dicatat", await worker("result", {
    attempt_id: second.attempt_id, message_id: second.message_id, outcome: "failed",
    reason: "Kegagalan lokal fixture dipastikan sesudah pemeriksaan pemilik",
  }));
  eq("WA: hasil gagal sesudah konfirmasi tidak menjeda ulang", confirmedFailure.queue_paused, false);
  const confirmedAfterFailure = waJob(await owner("status"), second.job_id);
  record("WA: unknown ke failed mempertahankan konfirmasi pemilik",
    confirmedAfterFailure.state === "confirmed" && confirmedAfterFailure.attempts[0].status === "failed" &&
    confirmedAfterFailure.attempts[0].confirmed_at === confirmed.attempts[0].confirmed_at);
  waOk("WA: pemilik melanjutkan sesudah pemeriksaan hasil", await owner("resume"));
  const lateConfirmed = waOk("WA: timeout terlambat sesudah konfirmasi diterima", await worker("result", {
    attempt_id: second.attempt_id, message_id: second.message_id, outcome: "unknown",
  }));
  eq("WA: timeout sesudah konfirmasi tidak melaporkan jeda", lateConfirmed.queue_paused, false);
  status = waOk("WA: status konfirmasi sesudah timeout", await owner("status"));
  record("WA: timeout terlambat mempertahankan konfirmasi dan antrean berjalan",
    status.session?.queue_state === "running" && waJob(status, second.job_id).state === "confirmed" &&
    JSON.stringify(waJob(status, second.job_id).attempts[0]) === JSON.stringify(confirmedAfterFailure.attempts[0]));
  const held = status.jobs?.find((job) => job.state === "held");
  if (!held) throw new Error("WA: job held fixture tidak ditemukan");
  waOk("WA: STOP mencabut izin nomor", await worker("stop", { phone: held.phone }));
  eq("WA: STOP membatalkan job tersisa", waJob(await owner("status"), held.id).state, "cancelled");
  await actAs(A, "authenticated");
  await q("update guests set deleted_at=now() where id=$1", [held.guest_id]);
  const reimportedId = (await q<{ id: string }>(
    "insert into guests (invitation_id,name,slug,phone) values ($1,'Impor Ulang WA','wa-reimport',$2) returning id",
    [invId, held.phone],
  )).rows[0].id;
  await actAs(null, "service_role");
  eq("WA: impor ulang tidak menghapus STOP", waGuest(await owner("status"), reimportedId).consent_state, "revoked");
  waCode("WA: persetujuan tidak menimpa STOP", await owner("consent", {
    guest_id: reimportedId, source: "Percobaan impor ulang", granted_at: grantedAt,
  }), "consent_revoked");
  const identity = "verify-remote-" + RUN_ID + "@lid";
  waOk("WA: STOP identitas belum terpetakan menahan antrean", await worker("stop", {
    unresolved: true, identity, kind: "stop",
  }));
  waCode("WA: STOP belum terpetakan memblokir resume", await owner("resume"), "unresolved_stop");
  waCode("WA: STOP nyata tidak dapat diabaikan sebagai non-STOP", await worker("stop", {
    non_stop: true, resolved_identity: identity,
  }), "stop_resolution_mismatch");
  waOk("WA: pemetaan identitas STOP ke nomor", await worker("stop", {
    phone: held.phone, resolved_identity: identity,
  }));
  eq("WA: pemetaan STOP mempertahankan pencabutan izin",
    waGuest(await owner("status"), reimportedId).consent_state, "revoked");
  const outsideIdentity = "verify-remote-outside-" + RUN_ID + "@lid";
  waOk("WA: STOP belum terpetakan di luar cakupan menahan antrean", await worker("stop", {
    unresolved: true, identity: outsideIdentity, kind: "stop",
  }));
  for (const invalid of [
    { pn: "628123450001" }, { pn: "628123" }, { pn: "+12025550123" }, { pn: "abc" },
    { pn: "12025550123", phone: first.phone }, { pn: "12025550123", non_stop: true },
    { pn: "12025550123", unresolved: true, identity: "other" },
  ]) {
    waCode("WA: payload STOP di luar cakupan yang tidak sah ditolak", await worker("stop", {
      out_of_scope: true, resolved_identity: outsideIdentity, ...invalid,
    }), "invalid_input");
    eq("WA: payload STOP ditolak tetap menyimpan guard",
      (await owner("status")).unresolved_stops?.length, 1);
  }
  waOk("WA: PN di luar cakupan menyelesaikan guard STOP", await worker("stop", {
    out_of_scope: true, resolved_identity: outsideIdentity, pn: "12025550123",
  }));
  status = waOk("WA: status setelah STOP di luar cakupan", await owner("status"));
  record("WA: STOP di luar cakupan tidak mencabut izin atau melanjutkan antrean",
    status.unresolved_stops?.length === 0 && status.session?.queue_state === "paused" &&
    waGuest(status, firstJob.guest_id).consent_state === "granted");
  eq("WA: guard selesai tetap memerlukan tindakan pemilik untuk kirim", (await worker("claim")).attempt, null);

  // The direct-send path prepares exactly the selected guest and starts the
  // queue in one transaction. No real worker or external message is involved.
  await actAs(A, "authenticated");
  const directGuest = (await q<{ id: string }>(
    "insert into guests (invitation_id,name,slug,phone) values ($1,'Tamu Kirim Langsung','wa-direct','628123450004') returning id", [invId],
  )).rows[0].id;
  await actAs(null, "service_role");
  waOk("WA: izin tamu direct send dicatat", await owner("consent", {
    guest_id: directGuest, source: "Izin fixture direct send", granted_at: grantedAt,
  }));
  status = waOk("WA: pratinjau direct send", await owner("status"));
  const directPreview = waGuest(status, directGuest);
  record("WA: metadata riwayat direct send tersedia", directPreview.send_prior_job_id === null &&
    directPreview.requires_history_approval === false && /^[a-f0-9]{32}$/.test(directPreview.history_version));
  const beforeDirect = status.jobs?.length ?? 0;
  const directInput = { session_id: sessionId, sender_phone: "6281311111111", guest_ids: [directGuest],
    request_id: randomUUID(), fingerprints: { [directGuest]: directPreview.fingerprint }, history_approvals: [] };
  const direct = waOk("WA: send menyiapkan dan menjalankan pilihan", await send(directInput));
  status = waOk("WA: status sesudah direct send", await owner("status"));
  eq("WA: send mengaktifkan antrean", status.session?.queue_state, "running");
  eq("WA: send membuat tepat satu job pilihan", status.jobs?.length, beforeDirect + 1);
  eq("WA: job direct send terikat tamu pilihan", waJob(status, direct.job_ids?.[0] ?? "").guest_id, directGuest);
  waOk("WA: jeda sesudah direct send", await owner("pause"));
  const directReplay = waOk("WA: replay direct send membaca hasil lama", await send(directInput));
  record("WA: replay direct send ditandai", directReplay.replayed === true);
  eq("WA: replay direct send memakai job yang sama", directReplay.job_ids?.join(","), direct.job_ids?.join(","));
  status = waOk("WA: status sesudah replay direct send", await owner("status"));
  eq("WA: replay tidak melanjutkan antrean yang dijeda", status.session?.queue_state, "paused");
  eq("WA: replay tidak menambah job", status.jobs?.length, beforeDirect + 1);

  waOk("WA: lanjutkan fixture direct send untuk hasil gagal", await owner("resume"));
  const directAttempt = waOk("WA: claim fixture direct send", await worker("claim"));
  if (!directAttempt.job_id || !directAttempt.attempt_id || !directAttempt.message_id || !directAttempt.phone) {
    throw new Error("WA: claim direct send tidak berisi attempt lengkap");
  }
  const directResult = { attempt_id: directAttempt.attempt_id, message_id: directAttempt.message_id };
  const directUnknown = waOk("WA: timeout direct send dicatat", await worker("result", {
    ...directResult, outcome: "unknown",
  }));
  eq("WA: timeout direct send menjeda antrean", directUnknown.queue_paused, true);
  const directFailed = waOk("WA: kegagalan definitif menyelesaikan timeout", await worker("result", {
    ...directResult, outcome: "failed", reason: "Fixture dipastikan gagal sebelum diteruskan",
  }));
  eq("WA: penyelesaian failed tidak menjeda ulang", directFailed.queue_paused, false);
  status = waOk("WA: status sesudah unknown ke failed", await owner("status"));
  const failedJob = waJob(status, directAttempt.job_id);
  record("WA: unknown ke failed menyelaraskan job dan attempt tanpa membuka antrean",
    failedJob.state === "failed" && failedJob.attempts[0].status === "failed" &&
    failedJob.attempts[0].confirmed_at === null && status.session?.queue_state === "paused");
  waOk("WA: lanjutkan antrean sesudah kegagalan definitif", await owner("resume"));
  const lateFailed = waOk("WA: timeout terlambat sesudah failed diterima", await worker("result", {
    ...directResult, outcome: "unknown",
  }));
  eq("WA: timeout sesudah failed tidak melaporkan jeda", lateFailed.queue_paused, false);
  status = waOk("WA: status failed sesudah timeout terlambat", await owner("status"));
  record("WA: timeout terlambat tidak menurunkan hasil failed atau menjeda antrean",
    status.session?.queue_state === "running" && waJob(status, failedJob.id).state === "failed" &&
    JSON.stringify(waJob(status, failedJob.id).attempts[0]) === JSON.stringify(failedJob.attempts[0]));

  // now() stays fixed in this rollback transaction. Backdate only this fixture's
  // old job so the new reservation is unambiguously the latest history entry.
  await q("RESET ROLE");
  await q("update public.wa_jobs set created_at=now()-interval '1 second' where invitation_id=$1 and id=$2",
    [invId, failedJob.id]);
  await actAs(null, "service_role");
  status = waOk("WA: pratinjau riwayat sebelum persetujuan ulang", await owner("status"));
  const historyPreview = waGuest(status, directGuest);
  record("WA: riwayat gagal memerlukan persetujuan versi saat ini",
    historyPreview.requires_history_approval && historyPreview.send_prior_job_id === failedJob.id &&
    /^[a-f0-9]{32}$/.test(historyPreview.history_version));
  const historyApproval = { guest_id: directGuest, prior_job_id: historyPreview.send_prior_job_id,
    reason: "Pemilik meninjau riwayat fixture sebelum mengirim ulang" };
  const historyInput = { session_id: sessionId, sender_phone: "6281311111111", guest_ids: [directGuest],
    fingerprints: { [directGuest]: historyPreview.fingerprint } };
  waCode("WA: persetujuan riwayat tanpa versi ditolak", await send({
    ...historyInput, request_id: randomUUID(), history_approvals: [historyApproval],
  }), "invalid_input");
  waCode("WA: riwayat tidak dikirim ulang tanpa persetujuan", await send({
    ...historyInput, request_id: randomUUID(), history_approvals: [],
  }), "history_approval_required");
  const approved = waOk("WA: persetujuan versi saat ini menyiapkan kirim ulang", await send({
    ...historyInput, request_id: randomUUID(),
    history_approvals: [{ ...historyApproval, history_version: historyPreview.history_version }],
  }));
  const pendingId = approved.job_ids?.[0];
  if (!pendingId) throw new Error("WA: reservasi kirim ulang fixture tidak terbentuk");
  status = waOk("WA: status reservasi sesudah persetujuan", await owner("status"));
  const approvedPreview = waGuest(status, directGuest);
  record("WA: persetujuan terikat versi bukti tanpa dibatalkan reservasinya sendiri",
    approvedPreview.send_prior_job_id === pendingId && !approvedPreview.requires_history_approval &&
    approvedPreview.history_version === historyPreview.history_version &&
    waJob(status, pendingId).reviewed_history_version === historyPreview.history_version);
  waOk("WA: jeda reservasi sebelum bukti baru", await owner("pause"));
  waOk("WA: bukti diterima baru memperbarui attempt lama", await worker("evidence", {
    ...directResult, phone: directAttempt.phone, status: "delivered",
  }));
  status = waOk("WA: status setelah bukti riwayat berubah", await owner("status"));
  const changedHistory = waGuest(status, directGuest);
  record("WA: bukti baru mengganti versi dengan prior job yang sama dan menahan reservasi",
    changedHistory.send_prior_job_id === approvedPreview.send_prior_job_id &&
    changedHistory.history_version !== approvedPreview.history_version && changedHistory.requires_history_approval &&
    waJob(status, pendingId).state === "held" && waJob(status, pendingId).reason === "history_changed");
  const changedInput = { ...historyInput, fingerprints: { [directGuest]: changedHistory.fingerprint } };
  const staleApproval = { ...historyApproval, prior_job_id: changedHistory.send_prior_job_id,
    history_version: approvedPreview.history_version };
  const beforeStale = status.jobs?.length;
  waCode("WA: pratinjau baru tidak mengesahkan persetujuan riwayat usang", await send({
    ...changedInput, request_id: randomUUID(), history_approvals: [staleApproval],
  }), "history_changed");
  status = waOk("WA: status setelah persetujuan usang ditolak", await owner("status"));
  record("WA: penolakan persetujuan usang tidak menambah job atau membuka antrean",
    status.jobs?.length === beforeStale && status.session?.queue_state === "paused" &&
    waJob(status, pendingId).state === "held");
  const reapproved = waOk("WA: persetujuan bukti terbaru mengganti reservasi usang", await send({
    ...changedInput, request_id: randomUUID(),
    history_approvals: [{ ...staleApproval, history_version: changedHistory.history_version }],
  }));
  status = waOk("WA: status setelah persetujuan diperbarui", await owner("status"));
  const replacement = waJob(status, reapproved.job_ids?.[0] ?? "");
  record("WA: hanya reservasi dengan versi terbaru siap dijalankan",
    waJob(status, pendingId).state === "cancelled" && replacement.state === "waiting" &&
    replacement.explicit_resend && replacement.reviewed_history_version === changedHistory.history_version &&
    status.jobs?.filter((job) => job.state === "waiting" || job.state === "held").length === 1);
  waOk("WA: jeda sesudah pemeriksaan riwayat fixture", await owner("pause"));

  waOk("WA: pemilik memutus nomor", await owner("disconnect"));
  waCode("WA: token dicabut tidak boleh claim", await worker("claim"), "revoked");
  waCode("WA: token dicabut tidak boleh menulis bukti", await worker("evidence", {
    attempt_id: first.attempt_id, message_id: first.message_id, phone: first.phone, status: "sent",
  }), "revoked");
  const terminated = waOk("WA: token dicabut tetap menerima perintah pembersihan", await worker("poll"));
  if (!terminated.termination) throw new Error("WA: perintah termination tidak terbentuk");
  const termination = terminated.termination;
  record("WA: perintah logout dan cleanup terikat sesi", termination.session_id === sessionId &&
    termination.logout === true && termination.cleanup === true);
  waCode("WA: ack perintah usang ditolak", await worker("terminate_ack", {
    session_id: sessionId, command_version: termination.command_version - 1, logout: true, cleanup: true,
  }), "termination_mismatch");
  waCode("WA: sesi pernah terdaftar menolak bukti tanpa perangkat", await worker("terminate_ack", {
    session_id: sessionId, command_version: termination.command_version, no_device: true, logout: false, cleanup: true,
  }), "termination_mismatch");
  status = waOk("WA: status sesudah bukti tanpa perangkat ditolak", await owner("status"));
  record("WA: bukti tanpa perangkat ditolak tidak memalsukan pembersihan",
    status.session?.no_device_at === null && status.session?.logout_at === null && status.session?.cleanup_at === null);
  waOk("WA: logout dapat diakui sebelum cleanup", await worker("terminate_ack", {
    session_id: sessionId, command_version: termination.command_version, logout: true, cleanup: false,
  }));
  status = waOk("WA: status pembersihan parsial", await owner("status"));
  record("WA: logout selesai dan cleanup tertunda ditampilkan terpisah",
    Boolean(status.session?.logout_at) && status.session?.cleanup_at === null);
  waCode("WA: sesi pengganti menunggu cleanup", await owner("connect", {
    token_hash: randomBytes(32).toString("hex"),
  }), "termination_pending");
  waOk("WA: cleanup diakui secara terpisah", await worker("terminate_ack", {
    session_id: sessionId, command_version: termination.command_version, logout: false, cleanup: true,
  }));
  status = waOk("WA: status pembersihan selesai", await owner("status"));
  record("WA: kedua hasil pembersihan tersimpan tanpa mengaktifkan sesi",
    Boolean(status.session?.logout_at && status.session.cleanup_at) && status.session?.state === "revoked");

  // A separate invitation avoids ordering sessions with identical transaction
  // timestamps. It has no guests or attempts and is rolled back with this block.
  const pairingInvitation = (await q<{ id: string }>(
    "insert into invitations (owner_id,slug,groom_nickname,bride_nickname,status,activated_at) " +
      "values ($1,$2,'Pairing','Fixture','active',now()) returning id", [A, WA_SLUG + "-pairing"],
  )).rows[0].id;
  const pairingHash = randomBytes(32).toString("hex");
  const pairingRun = randomUUID();
  const pairingOwner = (action: string, input: Record<string, unknown> = {}) => owner(action, input, A, pairingInvitation);
  waOk("WA: buat sesi pairing tanpa perangkat", await pairingOwner("connect", { token_hash: pairingHash }));
  waOk("WA: worker pairing memperoleh lease tanpa mendaftarkan nomor", await worker("poll", {}, pairingHash, pairingRun));
  waOk("WA: batalkan pairing sebelum perangkat terdaftar", await pairingOwner("disconnect"));
  const pairingPoll = waOk("WA: worker pairing memperoleh perintah pembersihan", await worker("poll", {}, pairingHash, pairingRun));
  if (!pairingPoll.termination) throw new Error("WA: perintah pembersihan pairing tidak terbentuk");
  for (const invalid of [
    { no_device: true, logout: true, cleanup: true },
    { no_device: true, logout: false, cleanup: false },
  ]) {
    waCode("WA: bukti tanpa perangkat yang tidak konsisten ditolak", await worker("terminate_ack", {
      ...pairingPoll.termination, ...invalid,
    }, pairingHash, pairingRun), "termination_mismatch");
  }
  status = waOk("WA: status pairing setelah ack tidak sah", await pairingOwner("status"));
  record("WA: ack pairing ditolak tidak mencatat bukti pembersihan",
    status.session?.no_device_at === null && status.session?.logout_at === null && status.session?.cleanup_at === null);
  waOk("WA: pembersihan pairing menyimpan bukti tanpa perangkat", await worker("terminate_ack", {
    ...pairingPoll.termination, no_device: true, logout: false, cleanup: true,
  }, pairingHash, pairingRun));
  status = waOk("WA: status pairing setelah pembersihan", await pairingOwner("status"));
  record("WA: tanpa perangkat tersimpan terpisah dari logout nyata",
    Boolean(status.session?.no_device_at && status.session.cleanup_at) &&
    status.session?.logout_at === null && status.session?.state === "revoked");
  const repairedPairing = waOk("WA: bukti tanpa perangkat mengizinkan sesi pengganti", await pairingOwner("connect", {
    token_hash: randomBytes(32).toString("hex"),
  }));
  record("WA: sesi pengganti tetap dimulai dengan antrean jeda",
    repairedPairing.session?.id !== pairingPoll.termination.session_id && repairedPairing.session?.queue_state === "paused");
}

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
    await checkWhatsAppBehavior();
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
  const waRowsBefore = new Map<string, number>();
  for (const table of WA_TABLES) {
    waRowsBefore.set(table, await count("select count(*)::int as n from public." + table));
  }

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
    for (const table of WA_TABLES) {
      eq("WA: tidak ada residu fixture " + table,
        await count("select count(*)::int as n from public." + table), waRowsBefore.get(table));
    }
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
