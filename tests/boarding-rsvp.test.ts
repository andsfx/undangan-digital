import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, beforeEach, describe, it, type TestContext } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { POST } from "../app/api/rsvp/route";
import { hashIp } from "../lib/http/ip";
import { resetRateLimitBuckets } from "../lib/http/rate-limit";
import { rsvpBodySchema } from "../lib/invitation/rsvp-store";

const invitation = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const guest = "33333333-3333-4333-8333-333333333333";
const akad = "44444444-4444-4444-8444-444444444444";
const reception = "55555555-5555-4555-8555-555555555555";
const foreign = "66666666-6666-4666-8666-666666666666";
const inactive = "77777777-7777-4777-8777-777777777777";
const answer = { eventId: akad, attendance: "hadir", paxCount: 2 };
const body = { invitation: "satu", guest: "ani", responses: [answer], message: "Selamat!", shareAsWish: true };

async function migrate(db: PGlite) {
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create role authenticated nologin;
    create role anon nologin;
    create role service_role nologin bypassrls;
  `);
  await db.exec(readFileSync(resolve("prisma/migrations/20261027000000_init/migration.sql"), "utf8"));
  await db.exec(`
    grant usage on schema public to service_role, anon, authenticated;
    grant select, insert, update, delete on all tables in schema public to service_role, anon, authenticated;
    insert into auth.users(id) values (gen_random_uuid());
  `);
  await db.exec(readFileSync(resolve("prisma/migrations/20261229000000_save_rsvp/migration.sql"), "utf8"));
}

async function seed(db: PGlite) {
  await db.exec("truncate invitations cascade");
  await db.query(`insert into invitations(id, owner_id, slug, groom_nickname, bride_nickname, status)
    values ($1, (select id from auth.users), 'satu', 'Adi', 'Dina', 'active'),
           ($2, (select id from auth.users), 'dua', 'Rio', 'Nisa', 'active')`, [invitation, other]);
  await db.query(`insert into guests(id, invitation_id, slug, name, title, seats) values
    ($1, $2, 'ani', 'Ani', 'ibu', 2),
    (gen_random_uuid(), $3, 'ani', 'Ani lain', 'ibu', 2),
    (gen_random_uuid(), $3, 'budi', 'Budi', 'bapak', 2)`, [guest, invitation, other]);
  await db.query(`insert into events(id, invitation_id, title, starts_at, is_active) values
    ($1, $5, 'Akad', now(), true), ($2, $5, 'Resepsi', now(), true),
    ($3, $6, 'Acara lain', now(), true), ($4, $5, 'Batal', now(), false)`,
    [akad, reception, foreign, inactive, invitation, other]);
}

it("Zod memangkas pesan dan menerima RSVP tanpa pesan atau pilihan berbagi", () => {
  assert.deepEqual(rsvpBodySchema.parse({ ...body, message: " Selamat! " }), body);
  assert.equal(rsvpBodySchema.parse({ ...body, message: "   " }).message, "");
  const minimal = { invitation: "satu", guest: "ani", responses: [answer] };
  assert.deepEqual(rsvpBodySchema.parse(minimal), minimal);
});

it("Zod hanya menerima Hadir atau Tidak hadir untuk jawaban baru", () => {
  for (const attendance of ["hadir", "tidak_hadir"]) {
    assert.equal(rsvpBodySchema.safeParse({
      ...body, responses: [{ ...answer, attendance, paxCount: attendance === "hadir" ? 2 : 0 }],
    }).success, true);
  }
  for (const paxCount of [0, 2]) {
    assert.equal(rsvpBodySchema.safeParse({
      ...body, responses: [{ ...answer, attendance: "ragu", paxCount }],
    }).success, false);
  }
});

const eventId = "aa111111-1111-4111-8111-111111111111";
const invalidResponses = [
  null, {}, [], [null], [{}], [answer, answer],
  [{ ...answer, eventId }, { ...answer, eventId: eventId.toUpperCase() }],
  [{ ...answer, eventId: "bukan-uuid" }],
  ...[-1, 21, 1.5, "2", null].map((paxCount) => [{ ...answer, paxCount }]),
];

it("Zod menolak acara duplikat, jawaban kosong, dan jumlah tamu di luar rentang", () => {
  for (const responses of invalidResponses) {
    assert.equal(rsvpBodySchema.safeParse({ ...body, responses }).success, false);
  }
});

function localApi(t: TestContext, respond: (args: Record<string, unknown>) => Promise<Response>) {
  const originalEnv = process.env;
  process.env = {
    NODE_ENV: "test",
    NEXT_PUBLIC_SUPABASE_URL: "https://rsvp.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "local-test-only",
    IP_HASH_SALT: "local-salt",
  };
  resetRateLimitBuckets();
  t.after(() => {
    process.env = originalEnv;
    resetRateLimitBuckets();
  });
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://rsvp.invalid/rest/v1/rpc/save_rsvp");
    assert.equal(init.method, "POST");
    return respond(JSON.parse(String(init.body)));
  });
  return async (payload: unknown, status: number, code?: string) => {
    const response = await POST(new NextRequest("https://invitation.invalid/api/rsvp", {
      method: "POST",
      headers: { "x-real-ip": "203.0.113.9", "content-type": "application/json" },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    }));
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), code ? { ok: false, code } : { ok: true });
  };
}

it("POST /api/rsvp tidak melaporkan sukses bila RPC gagal atau hasilnya tidak dikenal", async (t) => {
  const logs = t.mock.method(console, "error", () => {});
  const failures = [
    () => Response.json({ code: "42501", message: "detail privat" }, { status: 403 }),
    () => new Response(null, { status: 204 }),
    () => Response.json("hasil asing"),
    () => { throw new TypeError("koneksi terputus"); },
  ];
  const post = localApi(t, async () => failures.shift()!());
  const attempts = failures.length;
  for (let i = 0; i < attempts; i++) await post(body, 500, "server");
  assert.equal(failures.length, 0);
  assert.doesNotMatch(JSON.stringify(logs.mock.calls.map((call) => call.arguments)), /detail privat|Selamat!|203\.0\.113\.9/);
});

describe("public.save_rsvp", () => {
  let db: PGlite;
  before(async () => {
    db = new PGlite();
    await migrate(db);
  });
  beforeEach(() => seed(db));
  after(() => db.close());

  type Role = "service_role" | "anon" | "authenticated";

  async function rpc(args: Record<string, unknown>, role: Role = "service_role") {
    await db.exec(`set role ${role}`);
    try {
      const { rows } = await db.query<{ result: string }>(`select public.save_rsvp(
        p_invitation => $1, p_guest => $2, p_responses => $3::jsonb,
        p_message => $4, p_share_as_wish => $5, p_ip_hash => $6
      ) as result`, [args.p_invitation, args.p_guest, JSON.stringify(args.p_responses),
        args.p_message, args.p_share_as_wish, args.p_ip_hash]);
      return rows[0].result;
    } finally {
      await db.exec("reset role");
    }
  }

  function submit(
    changes: Partial<Omit<typeof body, "message" | "responses">> & { message?: string | null; responses?: unknown } = {},
    ipHash: string | null = null,
    role: Role = "service_role",
  ) {
    const payload = { ...body, ...changes };
    return rpc({
      p_invitation: payload.invitation,
      p_guest: payload.guest,
      p_responses: payload.responses,
      p_message: payload.message,
      p_share_as_wish: payload.shareAsWish,
      p_ip_hash: ipHash,
    }, role);
  }

  const answers = async () => (await db.query<{ id: string }>(
    "select id, guest_id, event_id, attendance, pax_count, message from rsvp order by event_id",
  )).rows;
  const wishes = async () => (await db.query("select invitation_id, guest_id, name, message, status, ip_hash from wishes")).rows;

  it("POST /api/rsvp menyimpan data resmi dan memetakan penolakan tanpa mengubah jawaban", async (t) => {
    const post = localApi(t, async (args) => Response.json(await rpc(args)));
    await post("{", 400, "invalid");
    await post({ ...body, responses: [] }, 400, "invalid");
    await post({ ...body, name: "Nama lain", ipHash: "palsu", message: " Selamat! " }, 200);
    assert.deepEqual(await wishes(), [{
      invitation_id: invitation, guest_id: guest, name: "Ibu Ani", message: "Selamat!",
      status: "pending", ip_hash: hashIp("203.0.113.9", "local-salt"),
    }]);
    const initial = await answers();
    await post({ ...body, invitation: "hilang" }, 404, "not_found");
    await post({ ...body, responses: [{ ...answer, paxCount: 3 }] }, 400, "seats");
    await post({ ...body, responses: [{ ...answer, paxCount: 0 }] }, 400, "invalid");
    await post({ ...body, responses: [{ ...answer, eventId: foreign }] }, 400, "event");
    await post({ ...body, message: "www.spam.test" }, 400, "url");
    await db.query("update invitation_settings set allow_guest_message = false where invitation_id = $1", [invitation]);
    await post(body, 403, "closed");
    await db.query("update invitation_settings set rsvp_deadline = '2000-01-01' where invitation_id = $1", [invitation]);
    await post({ ...body, now: "1999-01-01", shareAsWish: false }, 403, "deadline");
    await post(body, 403, "deadline");
    await post(body, 403, "deadline");
    await post(body, 429, "rate_limited");
    assert.deepEqual(await answers(), initial);
  });

  it("menolak EXECUTE untuk anon dan authenticated meski keduanya punya hak tabel", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await assert.rejects(() => submit({}, null, role), {
        code: "42501", message: /permission denied for function save_rsvp/i,
      });
    }
    assert.deepEqual(await answers(), []);
    assert.deepEqual(await wishes(), []);
  });

  it("POST /api/rsvp menjaga riwayat Ragu dan hanya menerima perubahan ke jawaban yang tersedia", async (t) => {
    await db.query(`insert into rsvp(guest_id, event_id, attendance, pax_count, message)
      values ($1, $2, 'ragu', 2, 'Pesan lama')`, [guest, akad]);
    const initial = await answers();
    let rpcCalls = 0;
    const post = localApi(t, async (args) => {
      rpcCalls += 1;
      return Response.json(await rpc(args));
    });

    await post({ ...body, responses: [{ ...answer, attendance: "ragu" }] }, 400, "invalid");
    assert.equal(rpcCalls, 0);
    assert.deepEqual(await answers(), initial);
    assert.deepEqual(await wishes(), []);

    await post({ ...body, shareAsWish: false }, 200);
    assert.equal(rpcCalls, 1);
    assert.deepEqual(await answers(), [{ ...initial[0], attendance: "hadir", message: "Selamat!" }]);

    await post({
      ...body, shareAsWish: false, responses: [{ ...answer, attendance: "tidak_hadir", paxCount: 0 }],
    }, 200);
    assert.equal(rpcCalls, 2);
    assert.deepEqual(await answers(), [{
      ...initial[0], attendance: "tidak_hadir", pax_count: 0, message: "Selamat!",
    }]);
    assert.deepEqual(await wishes(), []);
  });

  it("membatalkan semua perubahan RSVP jika ucapan gagal, lalu menyimpan ulang tanpa duplikasi", async () => {
    assert.equal(await submit({ message: "Pribadi", shareAsWish: false }), "ok");
    const initial = await answers();
    assert.deepEqual(initial, [{ id: initial[0].id, guest_id: guest, event_id: akad, attendance: "hadir", pax_count: 2, message: "Pribadi" }]);
    assert.deepEqual(await wishes(), []);

    const changes = { ...body, responses: [
      { ...answer, attendance: "tidak_hadir", paxCount: 0 },
      { ...answer, eventId: reception },
    ] };
    await db.exec("revoke insert on wishes from service_role");
    try {
      await assert.rejects(() => submit(changes, "hash-ip"), /permission denied for table wishes/i);
      assert.deepEqual(await answers(), initial);
      assert.deepEqual(await wishes(), []);
    } finally {
      await db.exec("grant insert on wishes to service_role");
    }
    assert.equal(await submit(changes, "hash-ip"), "ok");
    const saved = await answers();
    assert.deepEqual(saved, [
      { ...initial[0], attendance: "tidak_hadir", pax_count: 0, message: "Selamat!" },
      { id: saved[1].id, guest_id: guest, event_id: reception, attendance: "hadir", pax_count: 2, message: null },
    ]);
    const wish = { invitation_id: invitation, guest_id: guest, name: "Ibu Ani", message: "Selamat!", status: "pending", ip_hash: "hash-ip" };
    assert.deepEqual(await wishes(), [wish]);
    await db.exec("update wishes set status = 'approved'");
    assert.equal(await submit(changes, "hash-ip"), "ok");
    assert.deepEqual(await answers(), saved);
    assert.deepEqual(await wishes(), [{ ...wish, status: "approved" }]);

    assert.equal(await submit({ invitation: "dua", responses: [{ ...answer, eventId: foreign }] }), "ok");
    assert.deepEqual((await db.query(`select i.slug, g.name, w.status, r.event_id
      from wishes w join invitations i on i.id = w.invitation_id
      join guests g on g.id = w.guest_id and g.invitation_id = i.id
      join rsvp r on r.guest_id = g.id
      where w.message = 'Selamat!' and r.message = w.message order by r.event_id`)).rows, [
      { slug: "satu", name: "Ani", status: "approved", event_id: akad },
      { slug: "dua", name: "Ani lain", status: "pending", event_id: foreign },
    ]);
  });

  it("membuat ucapan pending dengan nama resmi saat tamu memilih berbagi", async () => {
    const message = "Selamat menempuh hidup baru";
    assert.equal(await submit({ message }), "ok");
    assert.deepEqual(await wishes(), [
      { invitation_id: invitation, guest_id: guest, name: "Ibu Ani", message, status: "pending", ip_hash: null },
    ]);
  });

  it("menyimpan RSVP tanpa ucapan jika pesan pribadi, kosong, atau tidak ada", async () => {
    for (const [message, shareAsWish, expected] of [
      ["Halo", false, "Halo"], ["https://example.test", false, "https://example.test"],
      ["   ", true, null], [null, true, null],
    ] as const) {
      assert.equal(await submit({ message, shareAsWish }), "ok");
      assert.deepEqual((await db.query("select guest_id, event_id, message from rsvp")).rows,
        [{ guest_id: guest, event_id: akad, message: expected }]);
      assert.deepEqual(await wishes(), []);
    }
  });

  it("menolak tautan dan ucapan yang dinonaktifkan tanpa menyimpan RSVP", async () => {
    for (const message of ["https://example.test", "cek https://spam.test", "www.spam.test", "wa.me/628123", "t.me/spam"]) {
      assert.equal(await submit({ message }), "url", message);
    }
    await db.query("update invitation_settings set allow_guest_message = false where invitation_id = $1", [invitation]);
    assert.equal(await submit({ message: "Halo" }), "closed");
    assert.deepEqual(await answers(), []);
    assert.deepEqual(await wishes(), []);
  });

  it("menolak jawaban kosong, duplikat, atau tidak valid tanpa menyimpan sebagian", async () => {
    for (const responses of [...invalidResponses, [{ ...answer, paxCount: 0 }],
      [{ ...answer, attendance: "tidak_hadir" }], [answer, { ...answer, eventId: reception, attendance: "salah" }]]) {
      assert.equal(await submit({ responses }), "invalid");
    }
    assert.deepEqual(await answers(), []);
    assert.deepEqual(await wishes(), []);
  });

  it("hanya menyimpan pesan pribadi pada jawaban pertama sesuai urutan kiriman", async () => {
    const responses = [
      { eventId: reception, attendance: "tidak_hadir", paxCount: 0 },
      answer,
    ];
    assert.equal(await submit({ responses, shareAsWish: false }), "ok");
    assert.deepEqual((await db.query("select event_id, pax_count, message from rsvp order by event_id")).rows, [
      { event_id: akad, pax_count: 2, message: null },
      { event_id: reception, pax_count: 0, message: "Selamat!" },
    ]);
  });

  it("membatasi acara, kuota, dan ucapan per undangan sampai akhir hari di Jakarta", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2030-01-01T16:59:59Z") });
    assert.equal(await submit({ guest: "budi" }), "not_found");
    assert.equal(await submit({ invitation: "dua" }), "event");
    for (const eventId of [foreign, inactive]) {
      assert.equal(await submit({ responses: [answer, { ...answer, eventId }] }), "event");
    }
    await db.query("insert into guest_events values ($1, $2)", [guest, akad]);
    assert.equal(await submit({ responses: [answer, { ...answer, eventId: reception }] }), "event");
    assert.equal(await submit({ responses: [{ ...answer, paxCount: 3 }] }), "seats");
    await db.query(`update invitation_settings set allow_guest_message = false,
      rsvp_deadline = '2030-01-01' where invitation_id = $1`, [invitation]);
    assert.equal(await submit({}), "closed");
    assert.deepEqual(await answers(), []);
    assert.deepEqual(await wishes(), []);
    assert.equal(await submit({ shareAsWish: false }), "ok");
    t.mock.timers.tick(1000);
    assert.equal(await submit({ shareAsWish: false, message: "Terlambat" }), "deadline");
    assert.deepEqual((await db.query("select guest_id, event_id, message from rsvp")).rows,
      [{ guest_id: guest, event_id: akad, message: "Selamat!" }]);
    assert.deepEqual((await db.query("select id from wishes")).rows, []);
  });

  it("menolak tamu yang dihapus serta undangan yang diarsipkan atau dihapus", async () => {
    assert.equal(await submit({ shareAsWish: false }), "ok");
    const initial = await answers();
    await db.query("update guests set deleted_at = now() where id = $1", [guest]);
    assert.equal(await submit({ shareAsWish: false, message: "Perubahan" }), "not_found");
    await db.query("update invitations set status = 'archived' where id = $1", [other]);
    assert.equal(await submit({ invitation: "dua", responses: [{ ...answer, eventId: foreign }] }), "not_found");
    await db.query("update invitations set status = 'active', deleted_at = now() where id = $1", [other]);
    assert.equal(await submit({ invitation: "dua", responses: [{ ...answer, eventId: foreign }] }), "not_found");
    assert.deepEqual(await answers(), initial);
    assert.deepEqual(await wishes(), []);
  });
});
