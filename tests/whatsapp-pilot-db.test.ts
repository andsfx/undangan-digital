import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

interface Session { id: string; state: string; queue_state: string; verified_phone: string | null; no_device_at: string | null; logout_at: string | null; cleanup_at: string | null }
interface Attempt { id: string; session_id: string; sender_phone: string; text: string; status: string; sent_at: string | null; delivered_at: string | null; read_at: string | null; confirmed_at: string | null }
interface Job { id: string; guest_id: string; session_id: string; phone: string; reviewed_history_version: string | null; state: string; reason: string | null; explicit_resend: boolean; prior_job_id: string | null; attempts: Attempt[] }
interface Guest { id: string; canonical_phone: string | null; consent_state: string; conflict: boolean; text: string | null; fingerprint: string | null; send_prior_job_id: string | null; requires_history_approval: boolean; history_version: string }
interface Result { ok: boolean; queue_paused?: boolean; code?: string; session?: Session; job_id?: string; job_ids?: string[]; replayed?: boolean; failures?: { guest_id: string; blockers: string[]; prior_job_id?: string | null }[]; attempt?: null; attempt_id?: string; message_id?: string; phone?: string; text?: string; termination?: { session_id: string; command_version: number; logout: boolean; cleanup: boolean } }
interface Status extends Result { session: Session; jobs: Job[]; guests: Guest[]; site_url_available: boolean; unresolved_stops: { identity: string; kind: string; session_id: string }[] }

it("menjaga kontrak database pilot WhatsApp", async (t) => {
  const db = new PGlite();
  const owner = randomUUID(), editor = randomUUID(), viewer = randomUUID(), admin = randomUUID(), outsider = randomUUID();
  const system = () => db.exec("reset role");
  const role = async (user?: string) => {
    await system();
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user ?? ""]);
    await db.exec(user ? "set role authenticated" : "set role service_role");
  };
  const migrate = async (name: string) => { await system(); return db.exec(readFileSync(resolve(`prisma/migrations/${name}/migration.sql`), "utf8")); };
  const fixture = async () => {
    const invitation = randomUUID(), guest = randomUUID(), second = randomUUID(), run = randomUUID();
    const hash = randomBytes(32).toString("hex");
    await system();
    await db.query("insert into invitations(id,owner_id,slug,groom_nickname,bride_nickname,status) values ($1,$2,$3,'Satu','Dua','active')", [invitation, owner, randomUUID()]);
    await db.query("insert into invitation_members(invitation_id,user_id,role) values ($1,$2,'editor'),($1,$3,'viewer')", [invitation, editor, viewer]);
    const addGuest = async (phone = "081234567890", id = randomUUID()) => {
      await system();
      await db.query("insert into guests(id,invitation_id,name,slug,phone) values ($1,$2,'Tamu',$3,$4)", [id, invitation, randomUUID(), phone]);
      return id;
    };
    await addGuest("081234567890", guest);
    await addGuest("081298765432", second);
    const ownerCall = async <T = Result>(action: string, input: object = {}, caller = owner): Promise<T> => {
      await role();
      return (await db.query<{ result: T }>("select public.wa_owner($1,$2,$3,$4) as result", [caller, invitation, action, JSON.stringify({ site_url: "https://example.test", ...input })])).rows[0].result;
    };
    const workerCall = async (action: string, input: object = {}, workerRun = run, token = hash): Promise<Result> => {
      await role();
      return (await db.query<{ result: Result }>("select public.wa_worker($1,$2,$3,$4) as result", [token, workerRun, action, JSON.stringify(input)])).rows[0].result;
    };
    assert.equal((await ownerCall("connect", { token_hash: hash })).ok, true);
    const status = () => ownerCall<Status>("status");
    const consent = (id = guest) => ownerCall("consent", { guest_id: id, source: "Pemilik mencatat izin percakapan sebelumnya", granted_at: "2026-12-01T00:00:00Z" });
    const preview = async (id: string = guest) => {
      const value = (await status()).guests.find((g) => g.id === id)?.fingerprint;
      assert.ok(value);
      return value;
    };
    const enqueue = async (ids = [guest], request = randomUUID(), supplied?: Record<string, string>) => {
      const fingerprints: Record<string, string> = supplied ?? {};
      if (!supplied) for (const id of ids) fingerprints[id] = await preview(id);
      return ownerCall("enqueue", { guest_ids: ids, request_id: request, fingerprints });
    };
    const sendCall = async (input: object, caller = owner): Promise<Result> => {
      await role();
      return (await db.query<{ result: Result }>("select public.wa_send($1,$2,$3) as result",
        [caller, invitation, JSON.stringify({ site_url: "https://example.test", ...input })])).rows[0].result;
    };
    const sendInput = async (ids = [guest], approvals: { guest_id: string; prior_job_id: string | null; reason: string; history_version?: string }[] = []) => {
      const state = await status();
      return { session_id: state.session.id, sender_phone: "6281311111111", guest_ids: ids, request_id: randomUUID(),
        fingerprints: Object.fromEntries(ids.map((id) => [id, state.guests.find((g) => g.id === id)?.fingerprint])), history_approvals: approvals.map((approval) => ({ ...approval, history_version: approval.history_version ?? state.guests.find((g) => g.id === approval.guest_id)?.history_version })) };
    };
    const ready = async (token = hash, workerRun = run) => {
      assert.equal((await workerCall("poll", {}, workerRun, token)).ok, true);
      assert.equal((await workerCall("heartbeat", { connection: "open", phone: "081311111111", offline_ready: true }, workerRun, token)).ok, true);
      assert.equal((await ownerCall("verify_sender", { session_id: (await status()).session.id, phone: "081311111111" })).ok, true);
    };
    const claim = async () => {
      assert.equal((await ownerCall("resume")).ok, true);
      const value = await workerCall("claim");
      assert.ok(value.attempt_id); assert.ok(value.message_id); assert.ok(value.phone);
      return { attempt_id: value.attempt_id, message_id: value.message_id, phone: value.phone };
    };
    const historyVersion = async (id: string = guest) => {
      const value = (await status()).guests.find((g) => g.id === id)?.history_version;
      assert.match(value ?? "", /^[a-f0-9]{32}$/);
      return value as string;
    };
    const review = async (job: Job) => ownerCall("review", { job_id: job.id, reason: "Meninjau ulang data terbaru", fingerprint: await preview(job.guest_id), history_version: await historyVersion(job.guest_id) });
    const terminate = async () => {
      const value = await workerCall("poll");
      assert.ok(value.termination);
      assert.equal((await workerCall("terminate_ack", value.termination)).ok, true);
    };
    return { invitation, guest, second, hash, run, addGuest, ownerCall, workerCall, status, consent, preview, enqueue, ready, claim, review, terminate, sendCall, sendInput, historyVersion };
  };
  try {
    await db.exec(`
      create schema auth;
      create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create role authenticated nologin; create role anon nologin; create role service_role nologin bypassrls;
    `);
    await migrate("20261027000000_init");
    await db.exec(`grant usage on schema public,auth to authenticated,anon,service_role;
      alter default privileges in schema public grant select,insert,update,delete on tables to authenticated,service_role;
      grant select,insert,update,delete on all tables in schema public to authenticated,service_role;`);
    for (const name of ["20261210090100_whatsapp_templates", "20261211010000_invitation_lifecycle", "20261224000000_platform_admins", "20270101010000_guest_state_consistency", "20270101020000_whatsapp_pilot", "20270102010000_whatsapp_direct_send"]) await migrate(name);
    await db.query("insert into auth.users(id) values ($1),($2),($3),($4),($5)", [owner, editor, viewer, admin, outsider]);
    await db.query("insert into platform_admins(user_id) values ($1)", [admin]);

    const pendingUpgrade = await fixture(); await pendingUpgrade.ready(); await pendingUpgrade.consent(); await pendingUpgrade.enqueue();
    const inFlightUpgrade = await fixture(); await inFlightUpgrade.ready(); await inFlightUpgrade.consent(); await inFlightUpgrade.enqueue();
    const priorAttempt = await inFlightUpgrade.claim();
    const explicitUpgrade = await fixture(); await explicitUpgrade.ready(); await explicitUpgrade.consent(); await explicitUpgrade.enqueue();
    const explicitAttempt = await explicitUpgrade.claim(); await explicitUpgrade.workerCall("result", { ...explicitAttempt, outcome: "unknown" });
    const explicitPrior = (await explicitUpgrade.status()).jobs[0];
    assert.equal((await explicitUpgrade.ownerCall("resend", { job_id: explicitPrior.id, reason: "Riwayat sebelum migrasi diperiksa", request_id: randomUUID(), fingerprint: await explicitUpgrade.preview() })).ok, true);
    const failedUpgrade = await fixture(); await failedUpgrade.ready(); await failedUpgrade.consent(); await failedUpgrade.enqueue();
    const failedAttempt = await failedUpgrade.claim();
    await failedUpgrade.workerCall("result", { ...failedAttempt, outcome: "unknown" });
    await failedUpgrade.workerCall("result", { ...failedAttempt, outcome: "failed", reason: "Pengiriman dibatalkan sebelum diteruskan" });
    const inconsistent = await failedUpgrade.status();
    assert.equal(inconsistent.jobs[0].state, "unknown"); assert.equal(inconsistent.jobs[0].attempts[0].status, "failed");
    const confirmedUpgrade = await fixture(); await confirmedUpgrade.ready(); await confirmedUpgrade.consent(); await confirmedUpgrade.enqueue();
    const confirmedAttempt = await confirmedUpgrade.claim();
    await confirmedUpgrade.workerCall("result", { ...confirmedAttempt, outcome: "unknown" });
    await confirmedUpgrade.workerCall("result", { ...confirmedAttempt, outcome: "failed" });
    const confirmedJob = (await confirmedUpgrade.status()).jobs[0];
    await confirmedUpgrade.ownerCall("confirm", { job_id: confirmedJob.id, reason: "Pemilik sudah memeriksa percakapan sebelum migrasi" });
    const confirmedBefore = (await confirmedUpgrade.status()).jobs[0];
    assert.equal(confirmedBefore.state, "confirmed"); assert.equal(confirmedBefore.attempts[0].status, "failed");
    assert.ok(confirmedBefore.attempts[0].confirmed_at);
    await migrate("20270103000000_whatsapp_review_fixes");

    await t.test("migrasi menahan reservasi lama tanpa mengubah percobaan yang sedang berlangsung", async () => {
      const state = await pendingUpgrade.status();
      assert.equal(state.session.queue_state, "paused");
      assert.equal(state.jobs[0].state, "held"); assert.equal(state.jobs[0].reason, "review_contract_updated");
      assert.equal((await pendingUpgrade.workerCall("claim")).attempt, null);
      assert.equal((await pendingUpgrade.review(state.jobs[0])).ok, true);
      const current = await inFlightUpgrade.status();
      assert.equal(current.jobs[0].state, "dispatching"); assert.equal(current.jobs[0].attempts[0].status, "dispatching");
      assert.equal(current.jobs[0].attempts[0].id, priorAttempt.attempt_id);
      const explicit = await explicitUpgrade.status();
      assert.equal(explicit.guests.find((g) => g.id === explicitUpgrade.guest)?.requires_history_approval, true);
      const held = explicit.jobs.find((job) => job.state === "held"); assert.ok(held);
      assert.equal((await explicitUpgrade.workerCall("claim")).attempt, null);
      assert.equal((await explicitUpgrade.review(held)).code, "explicit_resend_required");
      const renewed = await explicitUpgrade.sendCall(await explicitUpgrade.sendInput([explicitUpgrade.guest], [{ guest_id: explicitUpgrade.guest, prior_job_id: held.id, reason: "Persetujuan diperbarui setelah migrasi" }]));
      assert.equal(renewed.ok, true);
    });

    await t.test("migrasi menyelaraskan hasil gagal lama tanpa membuka antrean atau menurunkan konfirmasi", async () => {
      const failed = await failedUpgrade.status();
      assert.equal(failed.jobs[0].state, "failed"); assert.equal(failed.jobs[0].attempts[0].status, "failed");
      assert.equal(failed.jobs[0].attempts[0].id, failedAttempt.attempt_id);
      assert.equal(failed.session.queue_state, "paused");
      assert.equal((await failedUpgrade.workerCall("claim")).attempt, null);
      const confirmed = await confirmedUpgrade.status();
      assert.equal(confirmed.jobs[0].state, "confirmed"); assert.equal(confirmed.jobs[0].attempts[0].status, "failed");
      assert.equal(confirmed.jobs[0].attempts[0].confirmed_at, confirmedBefore.attempts[0].confirmed_at);
      assert.equal(confirmed.session.queue_state, "paused");
    });

    await t.test("RPC hanya menerima pemilik yang diverifikasi API; tabel dan helper tertutup", async () => {
      const f = await fixture();
      for (const user of [editor, viewer, admin, outsider]) assert.equal((await f.ownerCall("status", {}, user)).code, "forbidden");
      await role(owner);
      await assert.rejects(db.query("select public.wa_owner($1,$2,'status','{}')", [owner, f.invitation]), /permission denied/);
      await assert.rejects(db.query("select public.wa_worker($1,$2,'poll','{}')", [f.hash, f.run]), /permission denied/);
      await assert.rejects(db.query("select * from public.wa_sessions"), /permission denied/);
      await role();
      await assert.rejects(db.query("select * from public.wa_jobs"), /permission denied/);
      await assert.rejects(db.query("select public.wa_status($1)", [f.invitation]), /permission denied/);
      for (const phone of ["081234567890", "6281234567890", "+62 812-3456-7890", "‎+62(812)3456.7890⁩"]) {
        assert.equal((await db.query<{ phone: string }>("select public.wa_normalize_phone($1) as phone", [phone])).rows[0].phone, "6281234567890");
      }
      for (const phone of ["+62081234567890", "62081234567890", "+12025550123", "++6281234567890", "０８１２３４５６７８９０", "0812/34567890"]) {
        assert.equal((await db.query<{ phone: null }>("select public.wa_normalize_phone($1) as phone", [phone])).rows[0].phone, null);
      }
      const state = await f.status();
      assert.equal(state.guests.find((g) => g.id === f.guest)?.consent_state, "unknown");
      assert.equal(JSON.stringify(state).includes(f.hash), false);
    });

    await t.test("enqueue atomik, pratinjau terbaru wajib, dan request yang sama idempoten", async () => {
      const f = await fixture();
      assert.equal((await f.enqueue()).code, "consent_missing");
      await f.consent();
      assert.equal((await f.enqueue([f.guest, f.second])).code, "consent_missing");
      assert.equal((await f.status()).jobs.length, 0);
      await f.consent(f.second);
      const stale = await f.preview();
      await system(); await db.query("update guests set name='Nama terbaru' where id=$1", [f.guest]);
      assert.equal((await f.enqueue([f.guest], randomUUID(), { [f.guest]: stale })).code, "preview_changed");
      const request = randomUUID();
      const first = await f.enqueue([f.guest, f.second], request);
      assert.equal(first.ok, true);
      assert.deepEqual((await f.enqueue([f.guest, f.second], request)).job_ids, first.job_ids);
      assert.equal((await f.status()).jobs.length, 2);
      assert.equal((await f.enqueue()).code, "already_queued");
      assert.equal((await f.status()).session.queue_state, "paused");
    });

    await t.test("send hanya dapat dipanggil service role dengan pemilik aktual dan input valid", async () => {
      const f = await fixture(); await f.ready(); await f.consent();
      const input = await f.sendInput();
      for (const caller of [editor, viewer, admin, outsider]) assert.equal((await f.sendCall(input, caller)).code, "forbidden");
      await role(owner);
      await assert.rejects(db.query("select public.wa_send($1,$2,$3)", [owner, f.invitation, JSON.stringify(input)]), /permission denied/);
      await role();
      await assert.rejects(db.query("select * from public.wa_send_requests"), /permission denied/);
      await assert.rejects(db.query("select public.wa_send_history($1,$2)", [f.invitation, f.guest]), /permission denied/);
      for (const bad of [
        { ...input, guest_ids: [f.guest, f.guest] },
        { ...input, fingerprints: {} },
        { ...input, force: true },
        { ...input, history_approvals: [{ guest_id: f.second, prior_job_id: null, reason: "Ditinjau" }] },
        { ...input, history_approvals: [{ guest_id: f.guest, prior_job_id: null, reason: " " }] },
      ]) assert.equal((await f.sendCall(bad)).code, "invalid_input");
      assert.equal((await f.status()).jobs.length, 0);
    });

    await t.test("send memvalidasi seluruh pilihan tanpa membuat izin atau batch parsial", async () => {
      const f = await fixture(); await f.ready(); await f.consent();
      const rejected = await f.sendCall(await f.sendInput([f.guest, f.second]));
      assert.equal(rejected.code, "selection_blocked");
      assert.ok(rejected.failures?.some((failure) => failure.guest_id === f.second && failure.blockers.includes("consent_missing")));
      let state = await f.status();
      assert.equal(state.jobs.length, 0); assert.equal(state.session.queue_state, "paused");
      assert.equal(state.guests.find((g) => g.id === f.second)?.consent_state, "unknown");
      await f.workerCall("stop", { phone: "081234567890" });
      const stopped = await f.sendCall(await f.sendInput());
      assert.equal(stopped.code, "selection_blocked");
      assert.ok(stopped.failures?.[0].blockers.includes("consent_revoked"));
      state = await f.status(); assert.equal(state.jobs.length, 0);
    });

    await t.test("send menolak preview, sesi, pengirim, koneksi dan lease yang berubah", async () => {
      const f = await fixture(); await f.ready(); await f.consent();
      const input = await f.sendInput();
      assert.equal((await f.sendCall({ ...input, session_id: randomUUID() })).code, "session_changed");
      assert.equal((await f.sendCall({ ...input, sender_phone: "081322222222" })).code, "sender_changed");
      await system(); await db.query("update guests set name='Tamu terbaru' where id=$1", [f.guest]);
      assert.equal((await f.sendCall(input)).code, "preview_changed");
      const current = await f.sendInput();
      await f.workerCall("heartbeat", { connection: "open", phone: "081311111111", offline_ready: false });
      assert.equal((await f.sendCall(current)).code, "session_not_ready");
      await f.ready();
      await system(); await db.query("update wa_sessions set heartbeat_at=null where invitation_id=$1", [f.invitation]);
      assert.equal((await f.sendCall(current)).code, "worker_unavailable");
      await f.ready();
      assert.equal((await f.sendCall({ ...current, site_url: "" })).code, "site_url_unavailable");
      assert.equal((await f.sendCall({ ...current, site_url: "https://changed.example.test" })).code, "base_url_changed");
      assert.equal((await f.status()).jobs.length, 0);
      await f.workerCall("stop", { unresolved: true, identity: "unmapped-stop", kind: "stop" });
      assert.equal((await f.sendCall(await f.sendInput())).code, "unresolved_stop");
    });

    await t.test("send hanya menjalankan pilihan dan menolak antrean lain atau pesan in flight", async () => {
      const f = await fixture(); await f.ready(); await f.consent(); await f.consent(f.second); await f.enqueue([f.second]);
      const old = (await f.status()).jobs[0];
      assert.equal((await f.sendCall(await f.sendInput())).code, "queue_has_other_jobs");
      assert.equal((await f.status()).session.queue_state, "paused");
      const sent = await f.sendCall(await f.sendInput([f.guest, f.second]));
      assert.equal(sent.ok, true); assert.equal(sent.job_ids?.length, 2); assert.ok(sent.job_ids?.includes(old.id));
      const state = await f.status(); assert.equal(state.session.queue_state, "running"); assert.equal(state.jobs.length, 2);
      const attempt = await f.workerCall("claim"); assert.ok(attempt.attempt_id);
      assert.equal((await f.sendCall(await f.sendInput([f.guest, f.second]))).code, "in_flight");
    });

    await t.test("replay send mempertahankan jeda dan menolak request_id yang diikat ulang", async () => {
      const f = await fixture(); await f.ready(); await f.consent(); await f.consent(f.second);
      const input = await f.sendInput(); const first = await f.sendCall(input); assert.equal(first.ok, true);
      await f.ownerCall("pause");
      await system(); await db.query("update guests set name='Data sesudah permintaan' where id=$1", [f.guest]);
      const replay = await f.sendCall(input);
      assert.equal(replay.ok, true); assert.equal(replay.replayed, true); assert.deepEqual(replay.job_ids, first.job_ids);
      assert.equal((await f.status()).session.queue_state, "paused");
      const rebound = { ...await f.sendInput([f.second]), request_id: input.request_id };
      assert.equal((await f.sendCall(rebound)).code, "request_conflict");
      assert.equal((await f.sendCall({ ...input, fingerprints: { [f.guest]: "a".repeat(32) } })).code, "request_conflict");
      assert.equal((await f.status()).jobs.length, 1);
      assert.equal((await f.workerCall("claim")).attempt, null);
    });

    await t.test("held legacy memerlukan approval pendahulu terkini dan mencatat audit kirim ulang", async () => {
      const f = await fixture(); await f.ready(); await f.consent();
      await system(); await db.query("update guests set delivery='terkirim',sent_at=now() where id=$1", [f.guest]);
      await f.enqueue();
      let state = await f.status(); const old = state.jobs[0];
      assert.equal(state.guests.find((g) => g.id === f.guest)?.send_prior_job_id, old.id);
      assert.equal(state.guests.find((g) => g.id === f.guest)?.requires_history_approval, true);
      assert.equal((await f.sendCall(await f.sendInput())).code, "history_approval_required");
      const reason = "Pemilik memeriksa riwayat manual dan meminta kirim melalui WhatsApp";
      const input = await f.sendInput([f.guest], [{ guest_id: f.guest, prior_job_id: old.id, reason }]);
      const sent = await f.sendCall(input); assert.equal(sent.ok, true);
      state = await f.status();
      const replacement = state.jobs.find((j) => j.id === sent.job_ids?.[0]); assert.ok(replacement);
      assert.equal(replacement.explicit_resend, true); assert.equal(replacement.prior_job_id, old.id);
      assert.equal(state.jobs.find((j) => j.id === old.id)?.state, "cancelled");
      assert.equal(state.guests.find((g) => g.id === f.guest)?.requires_history_approval, false);
      await system();
      const audit = await db.query<{ reason: string }>("select reason from wa_audit where job_id=$1 and action='send_history_approval'", [replacement.id]);
      assert.equal(audit.rows[0].reason, reason);
      await f.ownerCall("pause");
      const reused = await f.sendCall(await f.sendInput());
      assert.equal(reused.ok, true); assert.deepEqual(reused.job_ids, [replacement.id]);
      assert.equal((await f.status()).jobs.length, 2);
      await f.ownerCall("pause");
      assert.equal((await f.sendCall({ ...input, request_id: randomUUID() })).code, "history_changed");
      assert.equal((await f.status()).session.queue_state, "paused");
    });

    await t.test("legacy tanpa job mengizinkan prior null; kegagalan batch tidak membatalkan held", async () => {
      const f = await fixture(); await f.ready(); await f.consent();
      await system(); await db.query("update guests set first_opened_at=now() where id=$1", [f.guest]);
      let state = await f.status();
      assert.equal(state.guests.find((g) => g.id === f.guest)?.send_prior_job_id, null);
      const approval = { guest_id: f.guest, prior_job_id: null as string | null, reason: "Riwayat tautan sudah diperiksa" };
      const result = await f.sendCall(await f.sendInput([f.guest], [approval]));
      assert.equal(result.ok, true);
      state = await f.status(); assert.equal(state.jobs[0].explicit_resend, true); assert.equal(state.jobs[0].prior_job_id, null);
      await f.ownerCall("cancel"); await f.enqueue();
      state = await f.status(); const held = state.jobs.find((j) => j.state === "held"); assert.ok(held);
      const rejected = await f.sendCall(await f.sendInput([f.guest, f.second], [{ ...approval, prior_job_id: held.id }]));
      assert.equal(rejected.ok, false);
      state = await f.status(); assert.equal(state.jobs.find((j) => j.id === held.id)?.state, "held");
      assert.equal(state.session.queue_state, "paused");
    });

    await t.test("unknown tidak otomatis dicoba lagi dan approval terikat latest history", async () => {
      const f = await fixture(); await f.ready(); await f.consent();
      const input = await f.sendInput(); const sent = await f.sendCall(input); assert.equal(sent.ok, true);
      const attempt = await f.workerCall("claim"); assert.ok(attempt.attempt_id);
      await f.workerCall("result", { attempt_id: attempt.attempt_id, message_id: attempt.message_id, outcome: "unknown" });
      assert.equal((await f.sendCall(input)).replayed, true);
      let state = await f.status(); assert.equal(state.session.queue_state, "paused"); assert.equal(state.jobs[0].attempts.length, 1);
      assert.equal((await f.workerCall("claim")).attempt, null);
      assert.equal((await f.sendCall(await f.sendInput())).code, "history_approval_required");
      const prior = state.jobs[0].id;
      const resend = await f.sendCall(await f.sendInput([f.guest], [{ guest_id: f.guest, prior_job_id: prior, reason: "Pemilik memeriksa chat dan meminta kirim ulang" }]));
      assert.equal(resend.ok, true);
      state = await f.status(); assert.equal(state.jobs.length, 2);
      assert.equal(state.jobs.find((j) => j.id === resend.job_ids?.[0])?.prior_job_id, prior);
      assert.equal(state.jobs.find((j) => j.id === prior)?.state, "unknown");
      assert.equal(state.jobs.find((j) => j.id === prior)?.attempts.length, 1);
    });

    await t.test("send meninjau held dengan data terbaru tanpa membuat duplikat", async () => {
      const f = await fixture(); await f.ready(); await f.consent(); await f.enqueue();
      const old = (await f.status()).jobs[0];
      await system(); await db.query("update guests set name='Nama setelah koreksi' where id=$1", [f.guest]);
      assert.equal((await f.status()).jobs[0].state, "held");
      const result = await f.sendCall(await f.sendInput());
      assert.equal(result.ok, true); assert.deepEqual(result.job_ids, [old.id]);
      const attempt = await f.workerCall("claim"); assert.ok(attempt.attempt_id);
      assert.ok(attempt.text?.includes("Nama setelah koreksi"));
      assert.equal((await f.status()).jobs.length, 1);
    });

    await t.test("koreksi dua nomor terpilih mengganti reservasi secara atomik", async () => {
      const f = await fixture(); await f.ready(); await f.consent(); await f.consent(f.second); await f.enqueue([f.guest, f.second]);
      const oldIds = (await f.status()).jobs.map((j) => j.id);
      await system();
      await db.query("update guests set phone=case when id=$1 then '081298765432' else '081234567890' end where id in ($1,$2)", [f.guest, f.second]);
      const sent = await f.sendCall(await f.sendInput([f.guest, f.second])); assert.equal(sent.ok, true);
      const state = await f.status();
      assert.equal(state.jobs.filter((j) => j.state === "waiting").length, 2);
      assert.ok(oldIds.every((id) => state.jobs.find((j) => j.id === id)?.state === "cancelled"));
      const attempt = await f.workerCall("claim"); assert.ok(attempt.attempt_id);
      assert.ok(["6281298765432", "6281234567890"].includes(attempt.phone ?? ""));
    });

    await t.test("riwayat gagal dan riwayat alias yang dihapus tetap meminta approval", async () => {
      const f = await fixture(); await f.ready(); await f.consent(); await f.enqueue();
      const old = (await f.status()).jobs[0];
      await system(); await db.query("update wa_jobs set state='failed' where id=$1", [old.id]);
      await db.query("delete from guests where id=$1", [f.guest]);
      const replacement = await f.addGuest();
      await f.ownerCall("resolve_conflict", { guest_id: replacement, reason: "Nomor diperiksa setelah impor ulang" });
      const state = await f.status(); const preview = state.guests.find((g) => g.id === replacement); assert.ok(preview);
      assert.equal(preview.send_prior_job_id, old.id); assert.equal(preview.requires_history_approval, true);
      assert.equal((await f.sendCall(await f.sendInput([replacement]))).code, "history_approval_required");
      const sent = await f.sendCall(await f.sendInput([replacement], [{ guest_id: replacement, prior_job_id: old.id, reason: "Riwayat gagal sudah diperiksa" }]));
      assert.equal(sent.ok, true);
      assert.equal((await f.status()).jobs.find((j) => j.id === sent.job_ids?.[0])?.explicit_resend, true);
    });

    await t.test("alias baru dan alias dihapus membatalkan persetujuan konflik lama", async () => {
      const f = await fixture(); await f.consent(); await f.enqueue();
      const alias = await f.addGuest("+62 812-3456-7890");
      let job = (await f.status()).jobs[0];
      assert.equal(job.state, "held"); assert.equal(job.reason, "phone_conflict");
      assert.equal((await f.enqueue([f.guest, alias])).code, "phone_conflict");
      assert.equal((await f.ownerCall("resolve_conflict", { guest_id: f.guest, reason: "Satu tujuan disepakati" })).ok, true);
      assert.equal((await f.review(job)).ok, true);
      await system(); await db.query("update guests set deleted_at=now() where id=$1", [alias]);
      job = (await f.status()).jobs[0];
      assert.equal(job.state, "held"); assert.equal(job.reason, "phone_conflict");
      assert.equal((await f.status()).guests.find((g) => g.id === f.guest)?.conflict, true);
    });

    await t.test("satu lease dan satu percobaan aktif; crash menghasilkan status tidak pasti", async () => {
      const f = await fixture(); await f.consent(); await f.enqueue();
      assert.equal((await f.ownerCall("resume")).code, "sender_not_ready");
      assert.equal((await f.workerCall("heartbeat", { connection: "open" })).code, "lease_required");
      await f.workerCall("poll");
      assert.equal((await f.workerCall("poll", {}, randomUUID())).code, "worker_busy");
      await f.workerCall("heartbeat", { connection: "open", phone: "081311111111", offline_ready: false });
      assert.equal((await f.ownerCall("verify_sender", { session_id: (await f.status()).session.id, phone: "081322222222" })).code, "sender_mismatch");
      await f.ready();
      assert.equal((await f.review((await f.status()).jobs[0])).ok, true);
      await f.claim();
      assert.equal((await f.workerCall("claim")).attempt, null);
      await system(); await db.query("update wa_sessions set lease_until=now()-interval '1 second' where invitation_id=$1", [f.invitation]);
      const state = await f.status();
      assert.equal(state.jobs[0].state, "unknown"); assert.equal(state.jobs[0].attempts[0].status, "unknown");
      assert.equal(state.session.queue_state, "paused");
      assert.equal((await f.workerCall("poll", {}, randomUUID())).ok, true);
      assert.equal((await f.review(state.jobs[0])).code, "explicit_resend_required");
    });

    await t.test("bukti terikat percobaan dan tujuan; bukti lebih kuat tidak dapat turun", async () => {
      const f = await fixture(); await f.ready(); await f.consent(); await f.enqueue();
      const claim = await f.claim();
      const initial = (await f.status()).jobs[0].attempts[0];
      assert.equal(initial.sent_at, null); assert.equal(initial.sender_phone, "6281311111111");
      assert.equal((await f.workerCall("evidence", { ...claim, phone: "081298765432", status: "read" })).code, "evidence_mismatch");
      assert.equal((await f.workerCall("evidence", { ...claim, attempt_id: randomUUID(), status: "read" })).code, "attempt_mismatch");
      await f.workerCall("result", { ...claim, outcome: "unknown" });
      assert.equal((await f.status()).session.queue_state, "paused");
      assert.equal((await f.workerCall("evidence", { ...claim, status: "read" })).ok, true);
      await f.workerCall("result", { ...claim, outcome: "failed" });
      await f.workerCall("evidence", { ...claim, status: "sent" });
      let state = await f.status();
      assert.equal(state.jobs[0].state, "sent");
      assert.ok(state.jobs[0].attempts[0].sent_at); assert.ok(state.jobs[0].attempts[0].delivered_at); assert.ok(state.jobs[0].attempts[0].read_at);
      assert.equal((await f.ownerCall("confirm", { job_id: state.jobs[0].id, reason: "Pemilik memeriksa chat" })).ok, true);
      await f.workerCall("heartbeat", { connection: "open", phone: "081322222222", offline_ready: true });
      state = await f.status();
      assert.equal(state.session.verified_phone, null);
      assert.equal(state.jobs[0].attempts[0].sender_phone, initial.sender_phone);
      assert.equal(state.jobs[0].attempts[0].session_id, initial.session_id);
      assert.equal(state.jobs[0].attempts[0].text, initial.text);
      assert.ok(state.jobs[0].attempts[0].confirmed_at);
    });

    await t.test("riwayat manual tidak menjadi bukti WA dan hanya dikirim ulang secara eksplisit", async () => {
      const f = await fixture(); await f.consent();
      await system(); await db.query("update guests set delivery='terkirim',sent_at=now() where id=$1", [f.guest]);
      await f.enqueue();
      const old = (await f.status()).jobs[0];
      assert.equal(old.state, "held"); assert.equal(old.reason, "legacy_review"); assert.deepEqual(old.attempts, []);
      assert.equal((await f.review(old)).code, "explicit_resend_required");
      assert.equal((await f.ownerCall("confirm", { job_id: old.id, reason: "Sudah diperiksa pemilik" })).ok, true);
      const input = { job_id: old.id, reason: "Pemilik meminta kirim ulang", request_id: randomUUID(), fingerprint: await f.preview(), history_version: await f.historyVersion() };
      const resend = await f.ownerCall("resend", input);
      assert.equal(resend.ok, true); assert.equal((await f.ownerCall("resend", input)).job_id, resend.job_id);
      const state = await f.status();
      assert.equal(state.jobs.length, 2);
      assert.equal(state.jobs.find((j) => j.id === resend.job_id)?.prior_job_id, old.id);
      assert.equal(state.jobs.find((j) => j.id === resend.job_id)?.explicit_resend, true);
      assert.deepEqual(state.jobs.find((j) => j.id === old.id)?.attempts, []);
    });

    await t.test("perubahan data, template, acara dan origin menahan pesan sampai tinjauan baru", async () => {
      const f = await fixture(); await f.consent(); await f.enqueue();
      const held = async () => { const job = (await f.status()).jobs[0]; assert.equal(job.state, "held"); assert.equal((await f.review(job)).ok, true); };
      await system(); await db.query("update guests set seats=2 where id=$1", [f.guest]); await held();
      await system(); await db.query("update invitation_settings set whatsapp_templates=$2 where invitation_id=$1", [f.invitation, JSON.stringify({ bodies: { "formal-keluarga": "Halo {nama}, {link}" } })]); await held();
      const event = randomUUID();
      await system(); await db.query("insert into events(id,invitation_id,title,starts_at) values($1,$2,'Resepsi',now())", [event, f.invitation]);
      await db.query("insert into guest_events(guest_id,event_id) values($1,$2)", [f.guest, event]); await held();
      await system(); await db.query("update events set title='Acara terbaru' where id=$1", [event]); await held();
      await system(); await db.query("delete from guest_events where guest_id=$1 and event_id=$2", [f.guest, event]); await held();
      const changed = await f.ownerCall<Status>("status", { site_url: "https://new.example.test" });
      assert.equal(changed.jobs[0].reason, "base_url_changed");
      assert.ok(changed.guests.find((g) => g.id === f.guest)?.text?.includes("https://new.example.test/"));
      const invalid = await f.ownerCall<Status>("status", { site_url: "" });
      assert.equal(invalid.site_url_available, false); assert.equal(invalid.guests[0].fingerprint, null); assert.equal(invalid.guests[0].text, null);
      assert.equal((await f.ownerCall("resume", { site_url: "" })).code, "site_url_unavailable");
      assert.equal((await f.ownerCall("pause", { site_url: "" })).ok, true);
      await system(); await db.query("update guests set deleted_at=now() where id=$1", [f.guest]);
      assert.equal((await f.status()).jobs[0].state, "cancelled");
    });

    await t.test("STOP bertahan setelah hapus, impor ulang dan penggantian sesi", async () => {
      const f = await fixture(); await f.ready(); await f.consent(); await f.enqueue();
      assert.equal((await f.workerCall("stop", { phone: "+62 812-3456-7890" })).ok, true);
      assert.equal((await f.status()).jobs[0].state, "cancelled");
      await system(); await db.query("delete from guests where id=$1", [f.guest]);
      const reimported = await f.addGuest();
      assert.equal((await f.consent(reimported)).code, "consent_revoked");
      await f.ownerCall("disconnect"); await f.terminate();
      assert.equal((await f.ownerCall("connect", { token_hash: randomBytes(32).toString("hex") })).ok, true);
      assert.equal((await f.status()).guests.find((g) => g.id === reimported)?.consent_state, "revoked");
      assert.equal((await f.enqueue([reimported])).code, "consent_revoked");
    });

    await t.test("identitas STOP diselesaikan satu per satu; ciphertext tidak dapat menurunkan STOP", async () => {
      const f = await fixture(); await f.ready();
      await f.workerCall("stop", { unresolved: true, identity: "lid-one", kind: "stop" });
      await f.workerCall("stop", { unresolved: true, identity: "lid-two", kind: "ciphertext" });
      assert.equal((await f.status()).unresolved_stops.length, 2);
      assert.equal((await f.ownerCall("resume")).code, "unresolved_stop");
      assert.equal((await f.workerCall("stop", { resolved_identity: "lid-one", non_stop: true })).code, "stop_resolution_mismatch");
      assert.equal((await f.workerCall("stop", { resolved_identity: "lid-two", non_stop: true })).ok, true);
      assert.equal((await f.status()).unresolved_stops.length, 1);
      await f.workerCall("stop", { unresolved: true, identity: "lid-two", kind: "stop" });
      await f.workerCall("stop", { unresolved: true, identity: "lid-two", kind: "ciphertext" });
      assert.equal((await f.status()).unresolved_stops.find((s) => s.identity === "lid-two")?.kind, "stop");
      await f.workerCall("stop", { resolved_identity: "lid-one", phone: "081234567890" });
      assert.equal((await f.status()).unresolved_stops.length, 1);
      await f.workerCall("stop", { resolved_identity: "lid-two", phone: "081298765432" });
      const state = await f.status(); assert.equal(state.unresolved_stops.length, 0); assert.equal(state.session.queue_state, "paused");
      assert.ok(state.guests.every((g) => g.consent_state === "revoked"));
    });

    await t.test("STOP belum terpetakan dari sesi lama tetap menahan sesi pengganti", async () => {
      const f = await fixture(); await f.ready();
      const original = (await f.status()).session.id;
      assert.equal((await f.workerCall("stop", { unresolved: true, identity: "old-session-lid", kind: "stop" })).ok, true);
      await f.ownerCall("disconnect"); await f.terminate();
      assert.equal((await f.workerCall("stop", { resolved_identity: "old-session-lid", phone: "081234567890" })).code, "revoked");
      const nextToken = randomBytes(32).toString("hex"), nextRun = randomUUID();
      assert.equal((await f.ownerCall("connect", { token_hash: nextToken })).ok, true);
      await f.ready(nextToken, nextRun);
      assert.equal((await f.workerCall("stop", { resolved_identity: "old-session-lid", non_stop: true }, nextRun, nextToken)).code, "stop_resolution_mismatch");
      assert.equal((await f.workerCall("stop", { resolved_identity: "old-session-lid", phone: "081234567890" }, nextRun, nextToken)).ok, true);
      const state = await f.status();
      assert.equal(state.unresolved_stops.length, 1); assert.equal(state.unresolved_stops[0].session_id, original);
      assert.equal((await f.ownerCall("resume")).code, "unresolved_stop");
    });

    await t.test("token dicabut hanya untuk terminasi; logout dan pembersihan diakui terpisah", async () => {
      const f = await fixture(); await f.ready(); await f.consent(); await f.enqueue(); const claim = await f.claim();
      const original = (await f.status()).session.id;
      await f.ownerCall("disconnect");
      const poll = await f.workerCall("poll", { site_url: "" });
      assert.deepEqual(Object.keys(poll).sort(), ["ok", "termination"]); assert.ok(poll.termination);
      assert.equal((await f.workerCall("evidence", { ...claim, status: "sent" })).code, "revoked");
      assert.equal((await f.workerCall("claim")).code, "revoked");
      assert.equal((await f.workerCall("terminate_ack", { ...poll.termination, command_version: 999 })).code, "termination_mismatch");
      const next = randomBytes(32).toString("hex");
      assert.equal((await f.ownerCall("connect", { token_hash: next })).code, "termination_pending");
      await f.workerCall("terminate_ack", { ...poll.termination, cleanup: false });
      assert.equal((await f.ownerCall("connect", { token_hash: next })).code, "termination_pending");
      await f.workerCall("terminate_ack", { ...poll.termination, logout: false });
      assert.equal((await f.ownerCall("connect", { token_hash: next })).ok, true);
      assert.equal((await f.workerCall("terminate_ack", poll.termination)).ok, true);
      const old = (await f.status()).jobs[0]; assert.equal(old.state, "unknown"); assert.equal(old.attempts[0].session_id, original);
      assert.equal((await f.review(old)).code, "explicit_resend_required");
      await system(); await db.query("update wa_sessions set revoked_at=now()-interval '16 minutes' where id=$1", [original]);
      assert.equal((await f.workerCall("poll")).code, "termination_expired");
    });

    await t.test("hanya job tanpa percobaan dapat ditinjau ke sesi baru; akhiri membatalkan sisanya", async () => {
      const f = await fixture(); await f.consent(); await f.enqueue(); await f.workerCall("poll");
      const original = (await f.status()).jobs[0];
      await f.ownerCall("disconnect"); await f.terminate();
      const newSession = await f.ownerCall("connect", { token_hash: randomBytes(32).toString("hex") });
      assert.equal((await f.review(original)).ok, true);
      const state = await f.status(); assert.equal(state.jobs[0].session_id, newSession.session?.id); assert.deepEqual(state.jobs[0].attempts, []);
      assert.equal(state.session.queue_state, "paused");
      await f.ownerCall("end");
      assert.equal((await f.status()).jobs[0].state, "cancelled"); assert.equal((await f.status()).session.queue_state, "ended");
    });

    await t.test("approval riwayat berubah ketika bukti pendahulu yang sama bertambah", async () => {
      const f = await fixture(); await f.ready(); await f.consent();
      const original = await f.sendInput(); assert.equal((await f.sendCall(original)).ok, true);
      const claim = await f.workerCall("claim"); assert.ok(claim.attempt_id);
      await f.workerCall("result", { attempt_id: claim.attempt_id, message_id: claim.message_id, outcome: "unknown" });
      const prior = (await f.status()).jobs[0].id;
      for (const status of ["sent", "delivered", "read", "confirmed"] as const) {
        const stale = await f.sendInput([f.guest], [{ guest_id: f.guest, prior_job_id: prior, reason: "Riwayat sudah diperiksa" }]);
        if (status === "confirmed") await f.ownerCall("confirm", { job_id: prior, reason: "Pemilik memeriksa percakapan" });
        else await f.workerCall("evidence", { attempt_id: claim.attempt_id, message_id: claim.message_id, phone: claim.phone, status });
        const fresh = await f.sendInput();
        assert.equal((await f.status()).guests.find((g) => g.id === f.guest)?.send_prior_job_id, prior);
        assert.equal((await f.sendCall({ ...stale, fingerprints: fresh.fingerprints })).code, "history_changed");
        assert.equal((await f.status()).jobs.length, 1);
      }
      assert.equal((await f.sendCall(original)).replayed, true);
    });

    await t.test("bukti manual dan tautan baru membatalkan persetujuan kirim ulang yang menunggu", async () => {
      for (const evidence of ["manual", "tautan"] as const) {
        const f = await fixture(); await f.ready(); await f.consent();
        await f.enqueue(); const attempt = await f.claim();
        await f.workerCall("result", { ...attempt, outcome: "unknown" });
        const prior = (await f.status()).jobs[0];
        const approved = await f.sendInput([f.guest], [{ guest_id: f.guest, prior_job_id: prior.id, reason: "Pemilik meninjau riwayat awal" }]);
        const sent = await f.sendCall(approved); assert.equal(sent.ok, true);
        const pending = (await f.status()).jobs.find((job) => job.id === sent.job_ids?.[0]); assert.ok(pending);
        const version = await f.historyVersion();
        assert.equal(pending.reviewed_history_version, version);
        await system();
        if (evidence === "manual") await db.query("update guests set delivery='terkirim',sent_at=now() where id=$1", [f.guest]);
        else await db.query("update guests set first_opened_at=now() where id=$1", [f.guest]);
        const state = await f.status();
        assert.equal(state.jobs.find((job) => job.id === pending.id)?.state, "held");
        assert.equal(state.guests.find((g) => g.id === f.guest)?.requires_history_approval, true);
        assert.notEqual(await f.historyVersion(), version);
        assert.equal((await f.ownerCall("review", { job_id: pending.id, reason: "Tinjauan lama", fingerprint: await f.preview(), history_version: version })).code, "history_changed");
        assert.equal((await f.review(pending)).code, "explicit_resend_required");
        assert.equal((await f.sendCall(await f.sendInput())).code, "history_approval_required");
        assert.equal((await f.workerCall("claim")).attempt, null);
      }
    });

    await t.test("review lanjutan mengikat kirim ulang ke nomor dan riwayat tujuan terbaru", async () => {
      const f = await fixture(); await f.ready(); await f.consent(); await f.consent(f.second);
      await system(); await db.query("update guests set first_opened_at=now() where id in ($1,$2)", [f.guest, f.second]);
      const sent = await f.sendCall(await f.sendInput([f.guest], [{ guest_id: f.guest, prior_job_id: null, reason: "Periksa riwayat nomor awal" }]));
      assert.equal(sent.ok, true); const pending = (await f.status()).jobs[0];
      await system(); await db.query("update guests set phone='081298765432' where id=$1", [f.guest]);
      await f.ownerCall("resolve_conflict", { guest_id: f.guest, reason: "Pilih tujuan terbaru" });
      assert.equal((await f.review(pending)).code, "explicit_resend_required");
      const resend = await f.ownerCall("resend", { job_id: pending.id, reason: "Periksa riwayat nomor pengganti", request_id: randomUUID(), fingerprint: await f.preview(), history_version: await f.historyVersion() });
      assert.equal(resend.ok, true);
      const replacement = (await f.status()).jobs.find((job) => job.id === resend.job_id); assert.ok(replacement);
      assert.equal(replacement.phone, "6281298765432"); assert.equal(replacement.explicit_resend, true);
      assert.equal(replacement.reviewed_history_version, await f.historyVersion());
    });

    await t.test("review nomor baru tanpa riwayat menghapus penanda kirim ulang nomor lama", async () => {
      const f = await fixture(); await f.ready(); await f.consent();
      await f.enqueue(); const attempt = await f.claim(); await f.workerCall("result", { ...attempt, outcome: "unknown" });
      const prior = (await f.status()).jobs[0];
      const sent = await f.sendCall(await f.sendInput([f.guest], [{ guest_id: f.guest, prior_job_id: prior.id, reason: "Riwayat nomor awal sudah diperiksa" }]));
      assert.equal(sent.ok, true);
      const pending = (await f.status()).jobs.find((job) => job.id === sent.job_ids?.[0]); assert.ok(pending);
      await system(); await db.query("update guests set phone='081355555555' where id=$1", [f.guest]);
      await f.consent();
      const reviewed = await f.review(pending);
      assert.equal(reviewed.ok, true);
      const job = (await f.status()).jobs.find((j) => j.id === pending.id); assert.ok(job);
      assert.equal(job.phone, "6281355555555"); assert.equal(job.explicit_resend, false); assert.equal(job.prior_job_id, null);
      assert.equal(job.reviewed_history_version, await f.historyVersion());
    });

    await t.test("hasil tidak pasti yang terlambat tidak menjeda bukti terkirim atau gagal", async () => {
      for (const terminal of ["sent", "failed", "confirmed"] as const) {
        const f = await fixture(); await f.ready(); await f.consent(); await f.consent(f.second); await f.enqueue([f.guest, f.second]);
        const claim = await f.claim();
        if (terminal === "failed") await f.workerCall("result", { ...claim, outcome: "failed" });
        else await f.workerCall("evidence", { ...claim, status: "sent" });
        if (terminal === "confirmed") await f.ownerCall("confirm", { job_id: (await f.status()).jobs.find((j) => j.attempts.some((a) => a.id === claim.attempt_id))?.id, reason: "Pemilik sudah memeriksa chat" });
        const late = await f.workerCall("result", { ...claim, outcome: "unknown" });
        assert.equal(late.ok, true); assert.equal(late.queue_paused, false);
        const state = await f.status();
        assert.equal(state.session.queue_state, "running");
        assert.equal(state.jobs.find((j) => j.attempts.some((a) => a.id === claim.attempt_id))?.state, terminal);
        assert.equal(state.jobs.filter((j) => j.state === "waiting").length, 1);
      }
    });

    await t.test("hasil unknown ke failed menyelaraskan job tanpa menghapus konfirmasi pemilik", async () => {
      for (const confirmed of [false, true]) {
        const f = await fixture(); await f.ready(); await f.consent(); await f.enqueue(); const claim = await f.claim();
        assert.equal((await f.workerCall("result", { ...claim, outcome: "unknown" })).queue_paused, true);
        const job = (await f.status()).jobs[0];
        if (confirmed) await f.ownerCall("confirm", { job_id: job.id, reason: "Pemilik memastikan lewat chat" });
        const result = await f.workerCall("result", { ...claim, outcome: "failed" });
        assert.equal(result.ok, true); assert.equal(result.queue_paused, false);
        const current = (await f.status()).jobs[0];
        assert.equal(current.state, confirmed ? "confirmed" : "failed");
        assert.equal(current.attempts[0].status, "failed");
        assert.equal(Boolean(current.attempts[0].confirmed_at), confirmed);
      }
    });

    await t.test("sesi pairing tanpa perangkat dibersihkan dengan bukti terpisah dari logout", async () => {
      const f = await fixture(); await f.workerCall("poll"); await f.ownerCall("disconnect");
      const poll = await f.workerCall("poll"); assert.ok(poll.termination);
      for (const ack of [{ no_device: true, logout: true, cleanup: true }, { no_device: true, logout: false, cleanup: false }]) {
        assert.equal((await f.workerCall("terminate_ack", { ...poll.termination, ...ack })).ok, false);
        assert.equal((await f.status()).session.no_device_at, null);
      }
      assert.equal((await f.workerCall("terminate_ack", { ...poll.termination, no_device: true, logout: false, cleanup: true })).ok, true);
      const state = await f.status();
      assert.ok(state.session.no_device_at); assert.ok(state.session.cleanup_at); assert.equal(state.session.logout_at, null);
      assert.equal((await f.ownerCall("connect", { token_hash: randomBytes(32).toString("hex") })).ok, true);
    });

    await t.test("bukti no_device ditolak setelah pengirim pernah tercatat", async () => {
      const f = await fixture(); await f.ready(); await f.ownerCall("disconnect");
      const poll = await f.workerCall("poll"); assert.ok(poll.termination);
      assert.equal((await f.workerCall("terminate_ack", { ...poll.termination, no_device: true, logout: false, cleanup: true })).ok, false);
      const state = await f.status(); assert.equal(state.session.no_device_at, null); assert.equal(state.session.cleanup_at, null);
      assert.equal((await f.ownerCall("connect", { token_hash: randomBytes(32).toString("hex") })).code, "termination_pending");
    });

    await t.test("STOP di luar cakupan menyelesaikan guard tanpa mencabut izin tujuan pilot", async () => {
      const f = await fixture(); await f.ready(); await f.consent(); await f.enqueue();
      await f.workerCall("stop", { unresolved: true, identity: "outside-lid", kind: "stop" });
      for (const invalid of [
        { pn: "6281234567890" }, { pn: "628123" }, { pn: "+12025550123" }, { pn: "abc" },
        { pn: "12025550123", phone: "081234567890" }, { pn: "12025550123", non_stop: true },
        { pn: "12025550123", unresolved: true, identity: "other" },
      ]) {
        const result = await f.workerCall("stop", { out_of_scope: true, resolved_identity: "outside-lid", ...invalid });
        assert.equal(result.ok, false); assert.equal((await f.status()).unresolved_stops.length, 1);
      }
      assert.equal((await f.workerCall("stop", { out_of_scope: true, resolved_identity: "outside-lid", pn: "12025550123" })).ok, true);
      const state = await f.status(); assert.equal(state.unresolved_stops.length, 0); assert.equal(state.session.queue_state, "paused");
      assert.equal(state.guests.find((g) => g.id === f.guest)?.consent_state, "granted");
      assert.equal((await f.workerCall("claim")).attempt, null);
    });

    await t.test("peralihan pemilik mencabut sesi dan akses pemilik lama", async () => {
      const f = await fixture(); await f.consent(); await f.enqueue();
      await system(); await db.query("update invitations set owner_id=$2 where id=$1", [f.invitation, outsider]);
      assert.equal((await f.status()).code, "forbidden");
      const state = await f.ownerCall<Status>("status", {}, outsider);
      assert.equal(state.session.state, "revoked"); assert.equal(state.jobs[0].state, "held");
      assert.ok((await f.workerCall("poll")).termination);
    });
  } finally { await db.close(); }
});
