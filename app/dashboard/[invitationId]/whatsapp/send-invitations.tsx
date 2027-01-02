"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { INPUT_CLASS } from "@/components/dashboard/form-ui";
import { captureSendRequest, sendSelection } from "./send-selection";
import { pilotLabel, timestamp, type CommandOutcome, type PilotStatus } from "./pilot-types";

export function PendingSendReview({ request, selectedIds, busy, retryApproved, onRetryApproved, onRetry, onReview }: {
  request: ReturnType<typeof captureSendRequest>; selectedIds: Set<string>; busy: boolean; retryApproved: boolean;
  onRetryApproved: (value: boolean) => void; onRetry: () => void; onReview: () => void;
}) {
  const changed = request.guests.length !== selectedIds.size || request.guests.some((guest) => !selectedIds.has(guest.id));
  return <section className="bp-panel space-y-4 p-5" aria-labelledby="wa-send-heading">
    <h2 id="wa-send-heading" className="font-[family-name:var(--font-display)] text-2xl font-semibold">3. Periksa permintaan sebelumnya</h2>
    <p className="text-sm leading-relaxed">Respons pengiriman belum pasti. Permintaan tersimpan memakai pengirim +{request.sender} untuk {request.guests.length} tamu di bawah. Jika belum diproses, mencoba lagi dapat memulai pengiriman ke tujuan ini. Jika sudah diproses, sistem mengembalikan hasil yang sama tanpa kiriman kedua.</p>
    {changed ? <p role="status" className="text-sm text-[var(--bp-danger-strong)]">Pilihan tamu di atas sudah berubah. Tujuan permintaan tersimpan tetap seperti daftar di bawah.</p> : null}
    <div className="max-h-[32rem] space-y-3 overflow-y-auto">{request.guests.map((guest) => <details key={guest.id} className="rounded-[10px] border border-[var(--bp-line)] p-3"><summary className="min-h-11 cursor-pointer text-sm font-semibold">{guest.name} · +{guest.phone}</summary><p className="whitespace-pre-wrap break-words pt-2 text-sm leading-relaxed">{guest.text}</p></details>)}</div>
    <label className="flex min-h-11 items-start gap-2 text-sm leading-relaxed"><input type="checkbox" disabled={busy} checked={retryApproved} onChange={(event) => onRetryApproved(event.target.checked)} className="mt-1" /><span>Saya ingin mencoba permintaan tersimpan untuk {request.guests.length} tamu yang tercantum di sini.</span></label>
    <div className="flex flex-wrap gap-3"><button type="button" disabled={busy || !retryApproved} onClick={onRetry} className="bp-button bp-button--sm">Coba permintaan sebelumnya</button><button type="button" disabled={busy} onClick={onReview} className="bp-button bp-button--ghost bp-button--sm">Tinjau pilihan kembali</button></div>
    <p className="text-xs leading-relaxed text-[var(--bp-muted)]">Periksa Antrean &amp; riwayat. Meninjau pilihan kembali tidak membatalkan permintaan yang mungkin sudah diterima server. Gunakan Jeda bila perlu.</p>
  </section>;
}

export function SendInvitations({ status, selectedIds, ready, busy, send, onSent }: {
  status: PilotStatus; selectedIds: Set<string>; ready: boolean; busy: boolean;
  send: (input: Record<string, unknown>) => Promise<CommandOutcome>; onSent: () => void;
}) {
  const selection = sendSelection(status, selectedIds);
  const [reviewed, setReviewed] = useState("");
  const [reason, setReason] = useState("");
  const [pendingRequest, setPendingRequest] = useState<ReturnType<typeof captureSendRequest> | null>(null);
  const [retryApproved, setRetryApproved] = useState(false);
  const reviewSignature = JSON.stringify([selection.signature, reason.trim()]);
  const approved = reviewed === reviewSignature;
  const historyReady = !selection.history.length || reason.trim().length >= 3;
  const execute = async (request: ReturnType<typeof captureSendRequest>) => {
    const outcome = await send(request.input);
    if (outcome === "busy") return;
    setReviewed(""); setRetryApproved(false);
    if (outcome === "success") {
      setPendingRequest(null); setReason(""); onSent();
    } else setPendingRequest(outcome === "uncertain" ? request : null);
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pendingRequest) return;
    if (!ready || !selection.allowed || !approved || !historyReady || !status.session?.phone) return;
    await execute(captureSendRequest({ id: status.session.id, phone: status.session.phone }, selection.guests, reason, crypto.randomUUID()));
  };

  if (pendingRequest) return <PendingSendReview request={pendingRequest} selectedIds={selectedIds} busy={busy} retryApproved={retryApproved} onRetryApproved={setRetryApproved} onRetry={() => void execute(pendingRequest)} onReview={() => { setPendingRequest(null); setRetryApproved(false); setReviewed(""); }} />;

  return <form onSubmit={submit} className="bp-panel space-y-4 p-5" aria-labelledby="wa-send-heading">
    <div><h2 id="wa-send-heading" className="font-[family-name:var(--font-display)] text-2xl font-semibold">3. Kirim undangan</h2>
      <p className="mt-2 text-sm text-[var(--bp-muted)]">{selection.guests.length ? `${selection.guests.length} tamu dipilih. Periksa pesan di bawah, lalu kirim dari nomor +${status.session?.phone ?? "yang terhubung"}.` : "Pilih tamu pada daftar di atas untuk melihat pesan yang akan dikirim."}</p></div>
    {selection.guests.length ? <div className="max-h-[32rem] space-y-3 overflow-y-auto">{selection.guests.map((guest) => {
      const prior = status.jobs.find((job) => job.id === guest.send_prior_job_id);
      const history = status.jobs.filter((job) => job.phone === guest.canonical_phone);
      const manual = status.guests.some((alias) => alias.canonical_phone === guest.canonical_phone && alias.legacy);
      return <details key={guest.id} open={selection.guests.length === 1} className="rounded-[10px] border border-[var(--bp-line)] p-3">
        <summary className="min-h-11 cursor-pointer text-sm font-semibold">{guest.name} · +{guest.canonical_phone ?? "nomor belum valid"}{guest.requires_history_approval ? " · Perlu persetujuan kirim ulang" : ""}</summary>
        <p className="whitespace-pre-wrap break-words pt-2 text-sm leading-relaxed">{guest.text || "Perbaiki data tamu agar pesan dapat dibuat."}</p>
        {guest.requires_history_approval ? <div className="mt-3 space-y-2 text-xs text-[var(--bp-danger-strong)]"><p>{prior ? `Pekerjaan terakhir: ${pilotLabel(prior.state)}, ${timestamp(prior.created_at)}.` : "Ada riwayat lama pada nomor ini."} Pesan sebelumnya mungkin sudah diterima. Pembatalan pekerjaan berikutnya tidak membatalkan pesan sebelumnya.</p>{manual ? <p>Ada penandaan manual atau pembukaan tautan pada salah satu data nomor ini. Itu terpisah dari bukti WhatsApp.</p> : null}{history.length ? <ul className="list-inside list-disc space-y-1">{history.map((job) => <li key={job.id}>{pilotLabel(job.state)} · {timestamp(job.created_at)}{job.attempts.map((attempt) => ` · ${pilotLabel(attempt.status)}${attempt.delivered_at ? " · Diterima" : ""}${attempt.read_at ? " · Dibaca" : ""}`).join("")}</li>)}</ul> : null}<p>Periksa percakapan dan riwayat nomor ini, termasuk penandaan manual atau pembukaan tautan pada data lama.</p></div> : null}
      </details>;
    })}</div> : null}
    {selection.history.length ? <div className="space-y-3 rounded-[10px] border border-[var(--bp-line)] bg-[var(--bp-stub)] p-3">
      <p className="text-sm leading-relaxed">{selection.history.length} nomor memiliki riwayat. Periksa percakapan pengirim asal dan penolakan yang mungkin masuk sebelum mengizinkan kirim ulang. Tamu dapat menerima pesan ganda.</p>
      <label className="block text-sm">Alasan kirim ulang untuk penerima yang ditandai<input value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} required minLength={3} maxLength={1000} className={INPUT_CLASS} /></label>
    </div> : null}
    {selection.otherPending ? <p role="status" className="text-sm text-[var(--bp-danger-strong)]">Masih ada antrean untuk tamu di luar pilihan ini. Pilih juga tamu tersebut atau batalkan sisa antrean melalui Pengaturan lanjutan sebelum mengirim pilihan baru.</p> : selection.inFlight ? <p role="status" className="text-sm text-[var(--bp-muted)]">Ada pesan yang sedang dikirim. Tunggu hasilnya sebelum memulai pengiriman berikutnya.</p> : selectedIds.size && !selection.allowed ? <p className="text-sm text-[var(--bp-danger-strong)]">Periksa nomor, izin, atau konflik pada penerima yang dipilih. Maksimal 500 tamu per pengiriman. Muat ulang status setelah memperbaiki data.</p> : null}
    {!ready && selection.guests.length ? <p className="text-sm text-[var(--bp-muted)]">Hubungkan WhatsApp dan verifikasi nomor pengirim terlebih dahulu. Koneksi VPS dan rekonsiliasi pesan harus siap.</p> : null}
    <label className="flex min-h-11 items-start gap-2 text-sm leading-relaxed"><input type="checkbox" disabled={busy || !ready || !selection.allowed || !historyReady} checked={approved && selection.guests.length > 0} onChange={(event) => setReviewed(event.target.checked ? reviewSignature : "")} className="mt-1" /><span>Saya sudah memeriksa penerima, izin, pesan, dan tautan pribadi.{selection.history.length ? " Saya juga meminta kirim ulang untuk penerima yang ditandai dan memahami risiko pesan ganda." : ""}</span></label>
    <button disabled={busy || !ready || !selection.allowed || !approved || !historyReady} className="bp-button bp-button--sm">{busy ? "Memproses…" : `Kirim undangan${selection.guests.length ? ` ke ${selection.guests.length} tamu` : ""}`}</button>
    <p className="text-xs leading-relaxed text-[var(--bp-muted)]">Pengiriman berjalan bertahap di VPS dan tetap tercatat saat halaman ditutup. Gunakan Jeda untuk menghentikan sisa antrean sementara; pesan yang sedang dikirim masih bisa selesai.</p>
  </form>;
}
