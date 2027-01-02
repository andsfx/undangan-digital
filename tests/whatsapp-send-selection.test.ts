import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canToggleGuest, captureSendRequest, retainExistingSelection, sendSelection, historyApprovals } from "../app/dashboard/[invitationId]/whatsapp/send-selection";
import { commandFailureOutcome } from "../app/dashboard/[invitationId]/whatsapp/pilot-types";
import type { PilotGuest, PilotJob, PilotStatus } from "../app/dashboard/[invitationId]/whatsapp/pilot-types";

const guest: PilotGuest = {
  id: "guest", name: "Tamu", phone: "08123456789", canonical_phone: "628123456789",
  consent: true, consent_state: "granted", consent_source: "Percakapan pribadi", consent_at: "2027-01-01T00:00:00Z",
  conflict: false, selected: true, legacy: false, first_opened_at: null, text: "Halo Tamu, tautan pribadi",
  fingerprint: "preview", blockers: [], send_prior_job_id: null, requires_history_approval: false, history_version: "a".repeat(32),
};
const job: PilotJob = {
  id: "job", guest_id: guest.id, phone: guest.canonical_phone!, session_id: "session",
  state: "held", reason: "legacy_review", text: "pesan lama", prior_job_id: null, created_at: "2027-01-01T00:00:00Z",
  confirmed_at: null, explicit_resend: false, attempts: [],
};
const status: PilotStatus = { ok: true, site_url_available: true, blockers: [], session: null,
  sessions: [], guests: [guest], jobs: [], unresolved_stops: [] };
const choose = (change: Partial<PilotStatus> = {}, ids = new Set([guest.id])) => sendSelection({ ...status, ...change }, ids);

describe("pilihan kirim WhatsApp satu langkah", () => {
  it("mengizinkan penerima berizin dan menolak izin belum tercatat atau dicabut", () => {
    assert.equal(choose().allowed, true);
    for (const consent_state of ["unknown", "revoked"] as const)
      assert.equal(choose({ guests: [{ ...guest, consent_state }] }).allowed, false);
  });
  it("memerlukan metadata server dan pilihan lengkap yang valid", () => {
    assert.equal(choose({ guests: [{ ...guest, requires_history_approval: undefined }] }).allowed, false);
    assert.equal(choose({ guests: [{ ...guest, send_prior_job_id: undefined }] }).allowed, false);
    for (const history_version of [undefined, "", "invalid-version"])
      assert.equal(choose({ guests: [{ ...guest, history_version }] }).allowed, false);
    assert.equal(choose({}, new Set(["deleted"])).allowed, false);
    assert.equal(choose({ guests: [{ ...guest, blockers: ["phone_conflict"] }] }).allowed, false);
    assert.equal(choose({ guests: [guest, { ...guest, id: "same-phone" }] }, new Set([guest.id, "same-phone"])).allowed, false);
  });
  it("menggabungkan tinjau legacy dengan approval yang terikat pendahulu", () => {
    const legacy = { ...guest, legacy: true, blockers: ["already_queued", "legacy_review"],
      requires_history_approval: true, send_prior_job_id: job.id };
    const result = choose({ guests: [legacy], jobs: [job] });
    assert.equal(result.allowed, true);
    assert.equal(result.history.length, 1);
    assert.deepEqual(historyApprovals(result.guests, "  Sudah memeriksa percakapan  "), [
      { guest_id: guest.id, prior_job_id: job.id, history_version: guest.history_version, reason: "Sudah memeriksa percakapan" },
    ]);
    assert.deepEqual(historyApprovals([guest], ""), []);
    assert.equal(historyApprovals([{ ...legacy, send_prior_job_id: null }], "Periksa manual")[0].prior_job_id, null);
  });
  it("menolak melanjutkan antrean di luar tamu yang dipilih serta pesan sedang dikirim", () => {
    for (const other of [{ ...job, guest_id: "other" }, { ...job, guest_id: null }]) {
      assert.equal(choose({ jobs: [other] }).otherPending, true);
      assert.equal(choose({ jobs: [other] }).allowed, false);
    }
    assert.equal(choose({ jobs: [{ ...job, state: "dispatching" }] }).allowed, false);
    assert.equal(choose({ jobs: [{ ...job, state: "sent" }] }).otherPending, false);
  });
  it("mengizinkan koreksi nomor untuk pekerjaan milik tamu yang dipilih", () => {
    const corrected = choose({ jobs: [{ ...job, phone: "628999999999" }] });
    assert.equal(corrected.otherPending, false);
    assert.equal(corrected.allowed, true);
  });
  it("menghapus pilihan tamu yang dihapus tanpa menghapus pilihan tamu lain", () => {
    const ids = new Set([guest.id, "deleted"]);
    assert.deepEqual([...retainExistingSelection([guest], ids)], [guest.id]);
    assert.equal(ids.size, 2);
    const retained = retainExistingSelection([guest], new Set([guest.id]));
    assert.equal(retainExistingSelection([guest], retained), retained);
  });
  it("tamu terpilih tetap bisa dihapus dari pilihan setelah nomor atau izin berubah", () => {
    for (const changed of [{ ...guest, consent_state: "revoked" as const }, { ...guest, canonical_phone: null }]) {
      assert.equal(canToggleGuest(changed, new Set([guest.id])), true);
      assert.equal(canToggleGuest(changed, new Set()), false);
    }
  });
  it("penolakan HTTP pasti tidak menjadi percobaan ulang ambigu", () => {
    for (const code of [400, 401, 403, 409, 413, 429]) assert.equal(commandFailureOutcome(code), "rejected");
    for (const code of [500, 502, 503, 504]) assert.equal(commandFailureOutcome(code), "uncertain");
  });
  it("permintaan tersimpan menjaga tujuan dan payload awal saat daftar atau riwayat berubah", () => {
    const source = { ...guest, requires_history_approval: true, send_prior_job_id: "old-job" };
    const second = { ...guest, id: "second", name: "Tamu kedua", canonical_phone: "628123456788" };
    const saved = captureSendRequest({ id: "session", phone: "628123456780" }, [source, second], "Sudah memeriksa chat", "request-id");
    source.name = "Nama berubah"; source.text = "Pesan berubah"; source.send_prior_job_id = "new-job"; source.history_version = "b".repeat(32);
    const current = new Set([guest.id]);
    assert.equal(saved.guests.length, 2);
    assert.equal(saved.guests[0].name, "Tamu");
    assert.equal(saved.guests[0].text, guest.text);
    assert.equal(saved.sender, "628123456780");
    assert.deepEqual(saved.input.guest_ids, [guest.id, second.id]);
    assert.equal(saved.input.history_approvals[0].prior_job_id, "old-job");
    assert.equal(saved.input.history_approvals[0].history_version, guest.history_version);
    assert.equal(saved.input.request_id, "request-id");
    assert.equal(current.has(saved.guests[1].id), false);
  });
  it("membatalkan review jika pratinjau atau pendahulu berubah, mempertahankan identitas retry", () => {
    const original = choose();
    const history = choose({ guests: [{ ...guest, requires_history_approval: true, send_prior_job_id: job.id }] });
    assert.notEqual(original.signature, history.signature);
    assert.equal(original.identity, history.identity);
    assert.notEqual(original.signature, choose({ guests: [{ ...guest, fingerprint: "new-preview" }] }).signature);
    assert.notEqual(original.signature, choose({ guests: [{ ...guest, consent_state: "revoked" }] }).signature);
  });
  it("meminta persetujuan baru saat bukti pada pekerjaan riwayat yang sama bertambah", () => {
    const recipient = { ...guest, requires_history_approval: true, send_prior_job_id: job.id };
    const unknown = { ...job, state: "unknown", attempts: [{
      id: "attempt", status: "unknown", message_id: "message", sent_at: null,
      delivered_at: null, read_at: null, confirmed_at: null,
    }] };
    const original = choose({ guests: [recipient], jobs: [unknown] });
    const changes = [
      { state: "sent", status: "sent", sent_at: "2027-01-03T01:00:00Z" },
      { state: "sent", status: "sent", delivered_at: "2027-01-03T01:01:00Z" },
      { state: "sent", status: "sent", read_at: "2027-01-03T01:02:00Z" },
      { state: "confirmed", status: "unknown", confirmed_at: "2027-01-03T01:03:00Z" },
    ];
    for (const [index, change] of changes.entries()) {
      const { state, ...evidence } = change;
      const history_version = String(index + 1).repeat(32);
      const current = choose({
        guests: [{ ...recipient, history_version }],
        jobs: [{ ...unknown, state, attempts: [{ ...unknown.attempts[0], ...evidence }] }],
      });
      assert.equal(current.allowed, true);
      assert.equal(current.identity, original.identity);
      assert.equal(current.guests[0].send_prior_job_id, original.guests[0].send_prior_job_id);
      assert.notEqual(current.signature, original.signature);
      assert.equal(historyApprovals(current.guests, "Memeriksa bukti terbaru")[0].history_version, history_version);
    }
  });
});
