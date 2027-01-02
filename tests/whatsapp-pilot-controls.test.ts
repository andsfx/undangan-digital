import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { jobControls } from "../app/dashboard/[invitationId]/whatsapp/pilot-controls";
import type { PilotGuest, PilotJob } from "../app/dashboard/[invitationId]/whatsapp/pilot-types";

const heldJob: PilotJob = {
  id: "job", guest_id: "guest", phone: "628123456789", session_id: "session",
  state: "held", reason: "phone_conflict", text: "Halo", prior_job_id: null,
  created_at: "2027-01-01T00:00:00Z", confirmed_at: null, explicit_resend: false, attempts: [], reviewed_history_version: "a".repeat(32),
};
const guest: PilotGuest = {
  id: "guest", name: "Tamu", phone: "+628123456789", canonical_phone: "628123456789",
  consent: true, consent_state: "granted", consent_source: "Percakapan", consent_at: "2027-01-01T00:00:00Z",
  conflict: false, selected: true, legacy: true, first_opened_at: null, text: "Halo",
  fingerprint: "preview", blockers: ["already_queued", "legacy_review"], history_version: "a".repeat(32),
};
const controls = (job = heldJob, currentGuest = guest, hasSuccessor = false, otherPending = false) =>
  jobControls({ job, guest: currentGuest, hasSuccessor, otherPending });

describe("kontrol pekerjaan pilot WhatsApp", () => {
  it("meminta kirim ulang setelah konflik diselesaikan meski alasan tertahan masih lama", () => {
    assert.deepEqual(controls(), { reviewable: false, resendable: true, currentAllowed: true });
    assert.deepEqual(controls(heldJob, { ...guest, blockers: ["already_queued", "history_requires_resend"] }),
      { reviewable: false, resendable: true, currentAllowed: true });
  });

  it("memakai peninjauan biasa setelah riwayat penghalang tidak lagi berlaku", () => {
    assert.deepEqual(controls({ ...heldJob, reason: "legacy_review" }, { ...guest, blockers: ["already_queued"] }),
      { reviewable: true, resendable: false, currentAllowed: true });
  });

  it("mempertahankan persetujuan kirim ulang eksplisit saat pekerjaan ditahan kembali", () => {
    assert.deepEqual(controls({ ...heldJob, explicit_resend: true, reason: "input_changed" }),
      { reviewable: true, resendable: false, currentAllowed: true });
  });

  it("meminta kirim ulang baru setelah tujuan atau bukti yang disetujui berubah", () => {
    const approved = { ...heldJob, explicit_resend: true, reason: "input_changed" };
    for (const current of [
      { ...guest, canonical_phone: "628999999999" },
      { ...guest, history_version: "b".repeat(32) },
    ]) {
      assert.deepEqual(controls(approved, current),
        { reviewable: false, resendable: true, currentAllowed: true });
      assert.equal(controls(approved, current, true).currentAllowed, false);
    }
  });

  it("menolak peninjauan ketika versi riwayat server belum tersedia", () => {
    assert.equal(controls(heldJob, { ...guest, history_version: undefined }).currentAllowed, false);
  });

  it("tetap menahan tindakan ketika konflik, pencabutan izin, atau antrean lain masih ada", () => {
    assert.equal(controls(heldJob, { ...guest, blockers: [...guest.blockers, "phone_conflict"] }).currentAllowed, false);
    assert.equal(controls(heldJob, { ...guest, consent_state: "revoked" }).currentAllowed, false);
    assert.equal(controls(heldJob, guest, false, true).currentAllowed, false);
  });

  it("tidak meninjau upaya lama atau membuat penerus kedua", () => {
    const attempted: PilotJob = { ...heldJob, state: "unknown", attempts: [{
      id: "attempt", status: "unknown", message_id: null, sent_at: null, delivered_at: null, read_at: null, confirmed_at: null,
    }] };
    assert.deepEqual(controls(attempted), { reviewable: false, resendable: true, currentAllowed: true });
    assert.equal(controls(attempted, guest, true).resendable, false);
    assert.equal(controls({ ...attempted, state: "held" }).reviewable, false);
  });
});
