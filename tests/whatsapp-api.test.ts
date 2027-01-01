import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { it } from "node:test";
import { createOwnerHandlers, createWorkerHandler, hashWorkerToken, publicInvitationUrl } from "../lib/whatsapp/http";
import { normalizeWhatsappPhone } from "../lib/whatsapp/phone";
import { ownerCommandSchema, workerCommandSchema, workerTokenSchema } from "../lib/whatsapp/protocol";

const invitation = "11111111-1111-4111-8111-111111111111";
const owner = "22222222-2222-4222-8222-222222222222";
const other = "33333333-3333-4333-8333-333333333333";
const guest = "44444444-4444-4444-8444-444444444444";
const run = "55555555-5555-4555-8555-555555555555";
const context = { params: Promise.resolve({ invitationId: invitation }) };
const origin = "https://undangan.example";
const token = randomBytes(32).toString("base64url");
type Client = Awaited<ReturnType<Parameters<typeof createOwnerHandlers>[0]["client"]>> & ReturnType<Parameters<typeof createOwnerHandlers>[0]["rpcClient"]>;

function fixture(options: { user?: string | null; actualOwner?: string | null; result?: unknown; error?: boolean } = {}) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const filters: [string, unknown][] = [];
  const query = {
    select: () => query,
    eq: (key: string, value: unknown) => { filters.push([key, value]); return query; },
    maybeSingle: async () => ({ data: options.actualOwner === null ? null : { id: invitation, owner_id: options.actualOwner ?? owner }, error: null }),
  };
  const client = {
    auth: { getUser: async () => ({ data: { user: options.user === null ? null : { id: options.user ?? owner } }, error: null }) },
    from: () => query,
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push({ name, args });
      return { data: options.result ?? { ok: true }, error: options.error ? { message: "private database detail" } : null };
    },
  } as unknown as Client;
  return { client, calls, filters, handlers: createOwnerHandlers({ client: async () => client, rpcClient: () => client, siteUrl: () => origin }) };
}

function ownerRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${origin}/api/whatsapp/${invitation}`, {
    method: "POST", headers: { origin, "content-type": "application/json", ...headers }, body: JSON.stringify(body),
  });
}

function workerRequest(body: unknown, bearer = token) {
  return new Request(`${origin}/api/whatsapp/worker`, {
    method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" }, body: JSON.stringify(body),
  });
}

it("menyamakan nomor pilot dan menolak format yang harus dikoreksi", () => {
  for (const value of ["081234567890", "6281234567890", "+62 812-3456-7890", "(0812).3456-7890", "\u200b+62\u200e81234567890\ufeff"]) {
    assert.equal(normalizeWhatsappPhone(value), "6281234567890");
  }
  for (const value of ["+62 081234567890", "62081234567890", "+14155551234", "0812/34567890", "628١٢٣٤٥٦٧٨٩", "628123", "6281234567890123"]) {
    assert.equal(normalizeWhatsappPhone(value), null, value);
  }
});

it("memerlukan token kanonis acak 32 byte dan kontrak perintah yang ketat", () => {
  assert.equal(workerTokenSchema.safeParse(token).success, true);
  assert.equal(workerTokenSchema.safeParse(`${token}=`).success, false);
  assert.equal(workerTokenSchema.safeParse("A".repeat(42) + "B").success, false);
  assert.equal(ownerCommandSchema.safeParse({ action: "resume", input: { force: true } }).success, false);
  assert.equal(ownerCommandSchema.safeParse({ action: "consent", input: { guest_id: guest, source: "Telepon", granted_at: "2099-01-01T00:00:00Z" } }).success, false);
  const enqueue = { action: "enqueue", input: { guest_ids: [guest], request_id: run, fingerprints: { [guest]: "a".repeat(32) } } };
  assert.equal(ownerCommandSchema.safeParse(enqueue).success, true);
  assert.equal(ownerCommandSchema.safeParse({ ...enqueue, input: { ...enqueue.input, fingerprints: {} } }).success, false);
  assert.equal(workerCommandSchema.safeParse({ run_id: run, action: "stop", input: { unresolved: true, identity: "abc@lid" } }).success, true);
  assert.equal(workerCommandSchema.safeParse({ run_id: run, action: "stop", input: {} }).success, false);
  assert.equal(workerCommandSchema.safeParse({ run_id: run, action: "stop", input: { unresolved: true, identity: "pending:abc@lid:123", kind: "ciphertext" } }).success, true);
  assert.equal(workerCommandSchema.safeParse({ run_id: run, action: "stop", input: { resolved_identity: "pending:abc@lid:123", non_stop: true } }).success, true);
  assert.equal(workerCommandSchema.safeParse({ run_id: run, action: "stop", input: { resolved_identity: "abc@lid", non_stop: true, kind: "stop" } }).success, false);
  assert.equal(workerCommandSchema.safeParse({ run_id: run, action: "stop", input: { resolved_identity: "abc@lid", non_stop: true, phone: "081234567890" } }).success, false);
  assert.equal(workerCommandSchema.safeParse({ run_id: run, action: "stop", input: { unresolved: true, identity: "abc@lid", phone: "081234567890" } }).success, false);
  assert.equal(workerCommandSchema.safeParse({ run_id: run, action: "claim", input: {}, extra: true }).success, false);
});

it("membatasi QR pada koneksi pairing dan umur pendek", () => {
  const qr = { run_id: run, action: "heartbeat", input: { connection: "connecting", qr: "data:image/png;base64,YQ==", qr_expires_at: new Date(Date.now() + 30_000).toISOString() } };
  assert.equal(workerCommandSchema.safeParse(qr).success, true);
  assert.equal(workerCommandSchema.safeParse({ ...qr, input: { ...qr.input, connection: "open" } }).success, false);
  assert.equal(workerCommandSchema.safeParse({ ...qr, input: { ...qr.input, qr_expires_at: new Date(Date.now() - 1000).toISOString() } }).success, false);
});

it("menolak pengguna anonim dan anggota yang bukan pemilik sebenarnya sebelum RPC", async () => {
  for (const options of [{ user: null }, { user: other }, { actualOwner: null }]) {
    const f = fixture(options);
    const result = await f.handlers.GET(new Request(`${origin}/api/whatsapp/${invitation}`), context);
    assert.ok([401, 403].includes(result.status));
    assert.equal(f.calls.length, 0);
  }
});

it("memeriksa owner_id secara eksplisit dan menjaga respons status dari cache", async () => {
  const f = fixture({ result: { ok: true, session: null, guests: [] } });
  const result = await f.handlers.GET(new Request(`${origin}/api/whatsapp/${invitation}`), context);
  assert.equal(result.status, 200);
  assert.deepEqual(f.filters, [["id", invitation], ["owner_id", owner]]);
  assert.deepEqual(f.calls, [{ name: "wa_owner", args: { p_invitation: invitation, p_owner_id: owner, p_action: "status", p_input: { site_url: origin } } }]);
  assert.match(result.headers.get("cache-control") ?? "", /no-store/);
  assert.equal(result.headers.get("referrer-policy"), "no-referrer");
});

it("menolak origin asing, tipe isi salah, dan payload besar tanpa menjalankan perintah", async () => {
  for (const [request, expected] of [
    [ownerRequest({ action: "pause", input: {} }, { origin: "https://other.example" }), 403],
    [ownerRequest({ action: "pause", input: {} }, { "sec-fetch-site": "cross-site" }), 403],
    [ownerRequest({ action: "pause", input: {} }, { "content-type": "text/plain" }), 415],
    [ownerRequest({ action: "pause", input: { padding: "x".repeat(100_000) } }), 413],
  ] as const) {
    const f = fixture();
    assert.equal((await f.handlers.POST(request, context)).status, expected);
    assert.equal(f.calls.length, 0);
  }
});

it("mengirim hanya hash token ke database dan mengikat URL dari konfigurasi server", async () => {
  const f = fixture({ result: { ok: true, session: { id: run } } });
  const result = await f.handlers.POST(ownerRequest({ action: "connect", input: { token } }), context);
  assert.equal(result.status, 200);
  assert.equal((await result.json()).token, token);
  assert.deepEqual(f.calls[0].args.p_input, { token_hash: hashWorkerToken(token), site_url: origin });
  assert.equal(JSON.stringify(f.calls).includes(token), false);
});

it("menolak penggantian konfigurasi publik dari browser", async () => {
  const f = fixture();
  const result = await f.handlers.POST(ownerRequest({ action: "connect", input: { token, site_url: "https://other.example" } }), context);
  assert.equal(result.status, 400);
  assert.equal(f.calls.length, 0);
  assert.equal(publicInvitationUrl("https://undangan.example/"), origin);
  assert.equal(publicInvitationUrl("http://localhost:3000"), "http://localhost:3000");
  for (const url of ["http://undangan.example", "https://user:pass@undangan.example", "https://undangan.example/path", "https://undangan.example?token=abc"]) {
    assert.throws(() => publicInvitationUrl(url));
  }
});

it("worker hanya memakai RPC terbatas dengan token hash dan payload tervalidasi", async () => {
  const f = fixture();
  const handle = createWorkerHandler({ client: () => f.client, siteUrl: () => origin });
  const result = await handle(workerRequest({ run_id: run, action: "poll", input: {} }));
  assert.equal(result.status, 200);
  assert.deepEqual(f.calls, [{ name: "wa_worker", args: { p_token_hash: hashWorkerToken(token), p_run: run, p_action: "poll", p_input: { site_url: origin } } }]);
  assert.equal((await handle(workerRequest({ run_id: run, action: "poll", input: {} }, "invalid"))).status, 401);
  assert.equal((await handle(workerRequest({ run_id: run, action: "resume", input: {} }))).status, 400);
  assert.equal(f.calls.length, 1);
});

it("mengirim konfigurasi URL invalid sebagai penahanan tanpa memutus jalur penghentian", async () => {
  const f = fixture();
  const handlers = createOwnerHandlers({ client: async () => f.client, rpcClient: () => f.client, siteUrl: () => "https://invalid.example/path" });
  assert.equal((await handlers.POST(ownerRequest({ action: "disconnect", input: {} }), context)).status, 200);
  assert.deepEqual(f.calls[0].args.p_input, { site_url: "" });
  const handle = createWorkerHandler({ client: () => f.client, siteUrl: () => { throw new Error("missing setting"); } });
  assert.equal((await handle(workerRequest({ run_id: run, action: "poll", input: {} }))).status, 200);
  assert.deepEqual(f.calls[1].args.p_input, { site_url: "" });
  assert.equal((await handle(workerRequest({ run_id: run, action: "terminate_ack", input: { session_id: run, command_version: 1, logout: false, cleanup: true } }))).status, 200);
  assert.deepEqual(f.calls[2].args.p_input, { session_id: run, command_version: 1, logout: false, cleanup: true });
});

it("mengembalikan konflik pratinjau dan menyembunyikan detail kegagalan database", async () => {
  const changed = fixture({ result: { ok: false, code: "preview_changed" } });
  const conflict = await changed.handlers.POST(ownerRequest({ action: "resume", input: {} }), context);
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).code, "preview_changed");
  const unavailable = fixture({ error: true });
  const result = await unavailable.handlers.GET(new Request(origin), context);
  assert.equal(result.status, 503);
  assert.equal((await result.text()).includes("private database detail"), false);
});
