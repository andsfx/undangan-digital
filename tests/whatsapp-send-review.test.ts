import assert from "node:assert/strict";
import { it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PendingSendReview, SendInvitations } from "../app/dashboard/[invitationId]/whatsapp/send-invitations";
import { captureSendRequest } from "../app/dashboard/[invitationId]/whatsapp/send-selection";
import type { PilotGuest, PilotJob, PilotSession, PilotStatus } from "../app/dashboard/[invitationId]/whatsapp/pilot-types";

const session: PilotSession = {
  id: "session", state: "active", queue_state: "paused", connection: "open",
  phone: "628111222333", verified_phone: "628111222333", offline_ready: true, unresolved_stop: false,
  qr: null, qr_expires_at: null, heartbeat_at: "2027-01-02T00:00:00Z", revoked_at: null,
  logout_at: null, cleanup_at: null, command_version: 1,
};
const guest: PilotGuest = {
  id: "guest-one", name: "Tamu Pertama", phone: "08123456789", canonical_phone: "628123456789",
  consent: true, consent_state: "granted", consent_source: "Percakapan pribadi", consent_at: "2027-01-01T00:00:00Z",
  conflict: false, selected: true, legacy: false, first_opened_at: null, text: "Halo Tamu Pertama, tautan pribadi pertama",
  fingerprint: "preview-one", blockers: [], send_prior_job_id: null, requires_history_approval: false, history_version: "a".repeat(32),
};
const otherGuest: PilotGuest = {
  ...guest, id: "guest-two", name: "Tamu Kedua", phone: "08987654321", canonical_phone: "628987654321",
  text: "Halo Tamu Kedua, tautan pribadi kedua", fingerprint: "preview-two",
};
const job: PilotJob = {
  id: "last-cancelled", guest_id: guest.id, phone: guest.canonical_phone!, session_id: session.id,
  state: "cancelled", reason: "owner_cancelled", text: "pesan terbaru dibatalkan", prior_job_id: "earlier-sent",
  created_at: "2027-01-02T00:00:00Z", confirmed_at: null, explicit_resend: true, attempts: [],
};

function retryButtonAttributes(html: string) {
  const match = html.match(/<button([^>]*)>Coba permintaan sebelumnya<[/]button>/);
  assert.ok(match, "Tombol mencoba permintaan tersimpan harus tersedia");
  return match[1];
}

it("review retry menampilkan dua tujuan tersimpan meski pilihan sekarang tinggal satu", () => {
  const request = captureSendRequest({ id: session.id, phone: session.phone! }, [guest, otherGuest], "", "request");
  let approvedCalls = 0;
  let retryCalls = 0;
  let reviewCalls = 0;
  const html = renderToStaticMarkup(createElement(PendingSendReview, {
    request, selectedIds: new Set([guest.id]), busy: false, retryApproved: false,
    onRetryApproved: () => { approvedCalls++; }, onRetry: () => { retryCalls++; }, onReview: () => { reviewCalls++; },
  }));

  assert.ok(html.includes("pengirim +628111222333 untuk 2 tamu"));
  for (const saved of [guest, otherGuest]) {
    assert.ok(html.includes(saved.name));
    assert.ok(html.includes(`+${saved.canonical_phone}`));
    assert.ok(html.includes(saved.text!));
  }
  assert.match(html, /Pilihan tamu di atas sudah berubah/);
  assert.match(html, /Tujuan permintaan tersimpan tetap seperti daftar di bawah/);
  assert.ok(retryButtonAttributes(html).includes('disabled=""'));
  assert.deepEqual([approvedCalls, retryCalls, reviewCalls], [0, 0, 0]);
});

it("retry baru tersedia sesudah pengakuan dan tetap ditahan selama proses berlangsung", () => {
  const request = captureSendRequest({ id: session.id, phone: session.phone! }, [guest, otherGuest], "", "request");
  let callbackCalls = 0;
  for (const busy of [false, true]) {
    const html = renderToStaticMarkup(createElement(PendingSendReview, {
      request, selectedIds: new Set([guest.id]), busy, retryApproved: true,
      onRetryApproved: () => { callbackCalls++; }, onRetry: () => { callbackCalls++; }, onReview: () => { callbackCalls++; },
    }));
    assert.match(html, /type="checkbox"[^>]*checked=""/);
    assert.equal(retryButtonAttributes(html).includes('disabled=""'), busy);
  }
  assert.equal(callbackCalls, 0);
});

it("review kirim ulang mempertahankan bukti sent dan unknown lama setelah pekerjaan terakhir dibatalkan", () => {
  const withHistory: PilotGuest = { ...guest, send_prior_job_id: job.id, requires_history_approval: true };
  const earlierSent: PilotJob = {
    ...job, id: "earlier-sent", state: "sent", text: "pesan lama terkirim", reason: null,
    created_at: "2027-01-01T02:00:00Z", prior_job_id: "earlier-unknown", attempts: [{
      id: "sent-attempt", status: "sent", message_id: "sent-message", sent_at: "2027-01-01T02:00:00Z",
      delivered_at: "2027-01-01T02:01:00Z", read_at: "2027-01-01T02:02:00Z", confirmed_at: null,
    }],
  };
  const earlierUnknown: PilotJob = {
    ...job, id: "earlier-unknown", state: "unknown", text: "hasil pesan lama belum diketahui", reason: null,
    created_at: "2027-01-01T01:00:00Z", prior_job_id: null, attempts: [{
      id: "unknown-attempt", status: "unknown", message_id: null, sent_at: null,
      delivered_at: null, read_at: null, confirmed_at: null,
    }],
  };
  const status: PilotStatus = {
    ok: true, site_url_available: true, blockers: [], session, sessions: [session], unresolved_stops: [],
    guests: [withHistory, { ...guest, id: "old-alias", legacy: true, first_opened_at: "2027-01-01T03:00:00Z" }],
    jobs: [job, earlierSent, earlierUnknown],
  };
  let sendCalls = 0;
  let sentCalls = 0;
  const html = renderToStaticMarkup(createElement(SendInvitations, {
    status, selectedIds: new Set([guest.id]), ready: true, busy: false,
    send: async () => { sendCalls++; return "success" as const; }, onSent: () => { sentCalls++; },
  }));

  assert.match(html, /Pekerjaan terakhir: Dibatalkan/);
  assert.match(html, /Terkirim/);
  assert.match(html, /Hasil pengiriman belum diketahui/);
  assert.match(html, /Diterima/);
  assert.match(html, /Dibaca/);
  assert.match(html, /Pembatalan pekerjaan berikutnya tidak membatalkan pesan sebelumnya/);
  assert.match(html, /Ada penandaan manual atau pembukaan tautan pada salah satu data nomor ini/);
  assert.match(html, /terpisah dari bukti WhatsApp/);
  assert.match(html, /Perlu persetujuan kirim ulang/);
  assert.deepEqual([sendCalls, sentCalls], [0, 0]);
});
