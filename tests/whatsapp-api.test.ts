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
const historyVersion = "b".repeat(32);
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

it("send mengikat pilihan, sesi, dan persetujuan riwayat secara ketat", () => {
  const input = { session_id: run, sender_phone: "081234567890", guest_ids: [guest],
    request_id: other, fingerprints: { [guest]: "a".repeat(32) } };
  const parsed = ownerCommandSchema.safeParse({ action: "send", input });
  assert.equal(parsed.success, true);
  if (parsed.success && parsed.data.action === "send") {
    assert.equal(parsed.data.input.sender_phone, "6281234567890");
    assert.deepEqual(parsed.data.input.history_approvals, []);
  }
  const approval = { guest_id: guest, prior_job_id: null, reason: "Riwayat manual sudah diperiksa", history_version: historyVersion };
  assert.equal(ownerCommandSchema.safeParse({ action: "send", input: { ...input, history_approvals: [approval] } }).success, true);
  for (const invalid of [
    { ...input, guest_ids: [guest, guest] },
    { ...input, fingerprints: {} },
    { ...input, fingerprints: { ...input.fingerprints, [other]: "b".repeat(32) } },
    { ...input, history_approvals: [approval, approval] },
    { ...input, history_approvals: [{ ...approval, guest_id: other }] },
    { ...input, history_approvals: [{ ...approval, prior_job_id: undefined }] },
    { ...input, history_approvals: [{ ...approval, reason: " " }] },
    ...[undefined, "B".repeat(32), "b".repeat(31), "b".repeat(33), "g".repeat(32)].map((history_version) =>
      ({ ...input, history_approvals: [{ ...approval, history_version }] })),
    { ...input, history_approvals: [{ ...approval, force: true }] },
    { ...input, force: true },
    { ...input, sender_phone: undefined },
    { ...input, session_id: undefined },
  ]) assert.equal(ownerCommandSchema.safeParse({ action: "send", input: invalid }).success, false);
});

it("send memakai RPC atomik dengan pemilik dan URL tepercaya", async () => {
  const input = { session_id: run, sender_phone: "081234567890", guest_ids: [guest],
    request_id: other, fingerprints: { [guest]: "a".repeat(32) } };
  const f = fixture({ result: { ok: true, job_ids: [run] } });
  assert.equal((await f.handlers.POST(ownerRequest({ action: "send", input }), context)).status, 200);
  assert.deepEqual(f.calls, [{ name: "wa_send", args: { p_invitation: invitation, p_owner_id: owner, p_input: {
    ...input, sender_phone: "6281234567890", history_approvals: [], site_url: origin,
  } } }]);
  const denied = fixture({ user: other });
  assert.equal((await denied.handlers.POST(ownerRequest({ action: "send", input }), context)).status, 403);
  assert.deepEqual(denied.calls, []);
  assert.equal((await f.handlers.POST(ownerRequest({ action: "send", input: { ...input, site_url: "https://foreign.example" } }), context)).status, 400);
  assert.equal(f.calls.length, 1);
});

it("review dan resend hanya menerima versi riwayat yang sedang ditinjau", async () => {
  for (const action of ["review", "resend"] as const) {
    const input = { job_id: run, reason: "Riwayat tujuan telah diperiksa", fingerprint: "a".repeat(32),
      history_version: historyVersion, ...(action === "resend" ? { request_id: other } : {}) };
    const f = fixture();
    assert.equal((await f.handlers.POST(ownerRequest({ action, input }), context)).status, 200);
    assert.deepEqual(f.calls, [{ name: "wa_owner", args: { p_invitation: invitation, p_owner_id: owner,
      p_action: action, p_input: { ...input, site_url: origin } } }]);
    for (const history_version of [undefined, "a".repeat(31), "a".repeat(64), "A".repeat(32)]) {
      assert.equal((await f.handlers.POST(ownerRequest({ action, input: { ...input, history_version } }), context)).status, 400);
    }
    assert.equal(f.calls.length, 1);
  }
});

it("send meneruskan versi persetujuan riwayat dan menolak versi hilang sebelum RPC", async () => {
  const approval = { guest_id: guest, prior_job_id: run, reason: "Sudah ditinjau", history_version: historyVersion };
  const input = { session_id: run, sender_phone: "081234567890", guest_ids: [guest], request_id: other,
    fingerprints: { [guest]: "a".repeat(32) }, history_approvals: [approval] };
  const f = fixture();
  assert.equal((await f.handlers.POST(ownerRequest({ action: "send", input }), context)).status, 200);
  assert.deepEqual((f.calls[0].args.p_input as Record<string, unknown>).history_approvals, [approval]);
  assert.equal((await f.handlers.POST(ownerRequest({ action: "send", input: { ...input,
    history_approvals: [{ ...approval, history_version: undefined }] } }), context)).status, 400);
  assert.equal(f.calls.length, 1);
});

it("send menerima 500 persetujuan dengan alasan Unicode dan JSON berukuran maksimum", async () => {
  const guestIds = Array.from({ length: 500 }, (_, index) =>
    `44444444-4444-4444-8444-${index.toString(16).padStart(12, "0")}`);
  for (const reason of ["界".repeat(1000), "\u0001".repeat(1000)]) {
    const approvals = guestIds.map((guestId) => ({ guest_id: guestId, prior_job_id: run, reason, history_version: historyVersion }));
    const input = { session_id: run, sender_phone: "081234567890", guest_ids: guestIds,
      request_id: other, fingerprints: Object.fromEntries(guestIds.map((id) => [id, "a".repeat(64)])),
      history_approvals: approvals };
    const f = fixture();
    const request = ownerRequest({ action: "send", input });
    assert.ok(Buffer.byteLength(JSON.stringify({ action: "send", input })) > 96 * 1024);
    assert.equal((await f.handlers.POST(request, context)).status, 200);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].name, "wa_send");
    assert.deepEqual((f.calls[0].args.p_input as Record<string, unknown>).history_approvals, approvals);
  }
});

it("send meneruskan konflik dan metadata replay tanpa menyembunyikannya", async () => {
  const input = { session_id: run, sender_phone: "081234567890", guest_ids: [guest],
    request_id: other, fingerprints: { [guest]: "a".repeat(32) } };
  const result = { ok: false, code: "history_changed", failures: [{ guest_id: guest, prior_job_id: run, blockers: ["history_changed"] }] };
  const f = fixture({ result });
  const response = await f.handlers.POST(ownerRequest({ action: "send", input }), context);
  assert.equal(response.status, 409);
  assert.deepEqual((await response.json()).failures, result.failures);
  const replay = fixture({ result: { ok: true, job_ids: [run], replayed: true } });
  assert.equal((await (await replay.handlers.POST(ownerRequest({ action: "send", input }), context)).json()).replayed, true);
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
    [ownerRequest({ action: "pause", input: {} }, { "content-length": String(4 * 1024 * 1024 + 1) }), 413],
  ] as const) {
    const f = fixture();
    assert.equal((await f.handlers.POST(request, context)).status, expected);
    assert.equal(f.calls.length, 0);
  }
});

it("membatasi streaming owner pada 4 MiB dan worker pada 96 KiB tanpa Content-Length", async () => {
  for (const [kind, limit] of [["owner", 4 * 1024 * 1024], ["worker", 96 * 1024]] as const) {
    for (const extra of [0, 1]) {
      const f = fixture();
      const payload = kind === "owner"
        ? { action: "pause", input: {} } : { run_id: run, action: "poll", input: {} };
      const bytes = new TextEncoder().encode(JSON.stringify(payload).padEnd(limit + extra));
      let offset = 0;
      let cancelled = false;
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (offset === bytes.length) { controller.close(); return; }
          const end = Math.min(offset + 16 * 1024, bytes.length);
          controller.enqueue(bytes.subarray(offset, end));
          offset = end;
        },
        cancel() { cancelled = true; },
      }, { highWaterMark: 0 });
      const init: RequestInit & { duplex: "half" } = {
        method: "POST", duplex: "half", body,
        headers: { origin, authorization: `Bearer ${token}`, "content-type": "application/json" },
      };
      const request = new Request(`${origin}/api/whatsapp/${kind === "owner" ? invitation : "worker"}`, init);
      assert.equal(request.headers.has("content-length"), false);
      const response = kind === "owner" ? await f.handlers.POST(request, context)
        : await createWorkerHandler({ client: () => f.client, siteUrl: () => origin })(request);
      assert.equal(response.status, extra ? 413 : 200, `${kind}: ${limit + extra} bytes`);
      assert.equal(f.calls.length, extra ? 0 : 1);
      assert.equal(cancelled, Boolean(extra));
      if (extra) assert.equal((await response.json()).code, "request_too_large");
    }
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

it("resolusi STOP di luar pilot memerlukan PN pasti dan tidak dapat mencampur jalur lain", async () => {
  const input = { out_of_scope: true, resolved_identity: "pending:12345@lid:message", pn: "14155551234" };
  const f = fixture();
  const handle = createWorkerHandler({ client: () => f.client, siteUrl: () => origin });
  assert.equal((await handle(workerRequest({ run_id: run, action: "stop", input }))).status, 200);
  assert.deepEqual(f.calls[0], { name: "wa_worker", args: { p_token_hash: hashWorkerToken(token), p_run: run,
    p_action: "stop", p_input: input } });
  for (const invalid of [
    { ...input, resolved_identity: undefined },
    { ...input, out_of_scope: undefined },
    { ...input, out_of_scope: false },
    ...[undefined, "+14155551234", "04155551234", "12345", "1".repeat(16), "6281234567890", "628123"].map((pn) => ({ ...input, pn })),
    { ...input, phone: "081234567890" },
    { ...input, identity: "12345@lid" },
    { ...input, unresolved: true },
    { ...input, unresolved: false },
    { ...input, non_stop: true },
    { ...input, non_stop: false },
    { ...input, kind: "stop" },
    { ...input, kind: "ciphertext" },
    { phone: "081234567890", pn: input.pn },
    { unresolved: true, identity: "12345@lid", pn: input.pn },
    { resolved_identity: input.resolved_identity, non_stop: true, pn: input.pn },
  ]) {
    assert.equal((await handle(workerRequest({ run_id: run, action: "stop", input: invalid }))).status, 400, JSON.stringify(invalid));
  }
  assert.equal(f.calls.length, 1);
});

it("bukti tidak ada perangkat terdaftar hanya dikirim bersama cleanup tanpa logout palsu", async () => {
  const input = { session_id: run, command_version: 2, logout: false, cleanup: true, no_device: true };
  const f = fixture();
  const handle = createWorkerHandler({ client: () => f.client, siteUrl: () => origin });
  assert.equal((await handle(workerRequest({ run_id: run, action: "terminate_ack", input }))).status, 200);
  assert.deepEqual(f.calls[0], { name: "wa_worker", args: { p_token_hash: hashWorkerToken(token), p_run: run,
    p_action: "terminate_ack", p_input: input } });
  for (const invalid of [
    { ...input, logout: true },
    { ...input, cleanup: false },
    { ...input, cleanup: undefined },
    { ...input, logout: undefined },
    { ...input, no_device: "true" },
  ]) assert.equal((await handle(workerRequest({ run_id: run, action: "terminate_ack", input: invalid }))).status, 400);
  assert.equal(f.calls.length, 1);
  assert.equal((await handle(workerRequest({ run_id: run, action: "terminate_ack", input: { ...input, logout: true, no_device: false } }))).status, 200);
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
