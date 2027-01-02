"use client";

import { useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { INPUT_CLASS } from "@/components/dashboard/form-ui";
import { jobControls } from "./pilot-controls";
import { pilotLabel, reasonLabel, timestamp, type MutatePilot, type PilotGuest, type PilotJob, type PilotSession } from "./pilot-types";

function JobActions({ job, guest, hasSuccessor, otherPending, busy, mutate }: {
  job: PilotJob; guest?: PilotGuest; hasSuccessor: boolean; otherPending: boolean; busy: boolean; mutate: MutatePilot;
}) {
  const resendRequest = useRef<{ signature: string; id: string } | null>(null);
  const { reviewable, resendable, currentAllowed } = jobControls({ job, guest, hasSuccessor, otherPending });
  const submit = async (event: FormEvent<HTMLFormElement>, action: "review" | "confirm" | "resend") => {
    event.preventDefault();
    const form = event.currentTarget;
    const reason = String(new FormData(form).get("reason") ?? "").trim();
    const input: Record<string, unknown> = { job_id: job.id, reason };
    if (action !== "confirm") {
      input.fingerprint = guest?.fingerprint;
      input.history_version = guest?.history_version;
    }
    if (action === "resend") {
      const signature = JSON.stringify([job.id, reason, guest?.fingerprint, guest?.history_version]);
      if (resendRequest.current?.signature !== signature) resendRequest.current = { signature, id: crypto.randomUUID() };
      input.request_id = resendRequest.current.id;
    }
    if (await mutate(action, input)) form.reset();
  };
  return (
    <div className="space-y-4">
      {reviewable ? <form onSubmit={(event) => void submit(event, "review")}><fieldset disabled={busy || !currentAllowed} className="space-y-3">
        <legend className="text-sm font-semibold">Tinjau ulang pekerjaan tertahan</legend>
        <p className="text-xs text-[var(--bp-muted)]">Pekerjaan ini belum memulai upaya kirim. Peninjauan memakai pratinjau dan pengirim aktif terbaru; antrean tetap perlu dilanjutkan.</p>
        <CurrentPreview guest={guest} />
        <label className="block text-xs">Alasan peninjauan<input name="reason" minLength={3} maxLength={1000} required className={INPUT_CLASS} /></label>
        <label className="flex min-h-11 items-start gap-2 text-xs leading-relaxed"><input type="checkbox" required className="mt-1" /><span>Saya telah memeriksa penerima, izin, isi, tautan, dan pengirim yang berlaku.</span></label>
        <button className="bp-button bp-button--ghost bp-button--sm">Simpan peninjauan</button>
      </fieldset></form> : null}
      {resendable ? <form onSubmit={(event) => void submit(event, "resend")}><fieldset disabled={busy || !currentAllowed} className="space-y-3">
        <legend className="text-sm font-semibold">Permintaan kirim ulang</legend>
        <p className="text-xs text-[var(--bp-muted)]">Membuat pekerjaan baru yang terhubung ke riwayat ini. Pesan lama mungkin sudah diterima. Periksa percakapan dan penolakan yang masuk ke nomor pengirim lama terlebih dahulu.</p>
        <CurrentPreview guest={guest} />
        <label className="block text-xs">Alasan kirim ulang<input name="reason" minLength={3} maxLength={1000} required className={INPUT_CLASS} /></label>
        <label className="flex min-h-11 items-start gap-2 text-xs leading-relaxed"><input type="checkbox" required className="mt-1" /><span>Saya sudah meninjau izin, penerima, isi, tautan, serta riwayat, dan memahami tamu dapat menerima pesan ganda.</span></label>
        <button className="bp-button bp-button--ghost bp-button--sm">Buat permintaan kirim ulang</button>
      </fieldset></form> : null}
      {(reviewable || resendable) && !currentAllowed ? <p className="text-xs text-[var(--bp-danger-strong)]">Perbaiki data, persetujuan, atau konflik pada penerima sebelum melanjutkan. Tamu yang dihapus tidak dapat dikirim ulang.</p> : null}
      {hasSuccessor ? <p className="text-xs text-[var(--bp-muted)]">Sudah ada pekerjaan lanjutan dari riwayat ini. Periksa pekerjaan tersebut sebelum membuat permintaan lain.</p> : null}
      {["unknown", "sent", "held", "failed"].includes(job.state) ? <form onSubmit={(event) => void submit(event, "confirm")}><fieldset disabled={busy} className="space-y-3">
        <legend className="text-sm font-semibold">Catat pemeriksaan percakapan</legend>
        <label className="block text-xs">Catatan pemeriksaan<input name="reason" minLength={3} maxLength={1000} required className={INPUT_CLASS} /></label>
        <label className="flex min-h-11 items-start gap-2 text-xs leading-relaxed"><input type="checkbox" required className="mt-1" /><span>Saya melihat pesan ini di percakapan pengirim asal. Catatan pemilik ini terpisah dari bukti Terkirim, Diterima, atau Dibaca dari WhatsApp.</span></label>
        <button className="bp-button bp-button--ghost bp-button--sm">Catat Dikonfirmasi pemilik</button>
      </fieldset></form> : null}
    </div>
  );
}

function CurrentPreview({ guest }: { guest?: PilotGuest }) {
  return guest ? <div className="rounded-[10px] border border-[var(--bp-line)] bg-[var(--bp-stub)] p-3"><p className="mb-2 text-xs font-semibold">Pratinjau terbaru untuk {guest.name} · +{guest.canonical_phone ?? "nomor tidak valid"}</p><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{guest.text || "Pratinjau belum tersedia. Perbaiki data yang ditandai sebelum meninjau pengiriman."}</p></div> : <p className="text-xs text-[var(--bp-muted)]">Data tamu sudah tidak tersedia.</p>;
}

export function PilotJobs({ jobs, guests, sessions, busy, mutate }: { jobs: PilotJob[]; guests: PilotGuest[]; sessions: PilotSession[]; busy: boolean; mutate: MutatePilot }) {
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const guestMap = useMemo(() => new Map(guests.map((guest) => [guest.id, guest])), [guests]);
  const sessionMap = useMemo(() => new Map(sessions.map((session) => [session.id, session])), [sessions]);
  const successors = useMemo(() => new Set(jobs.map((job) => job.prior_job_id).filter(Boolean)), [jobs]);
  const activeSession = sessions.find((session) => session.state === "active" && !session.revoked_at);
  const filtered = jobs.filter((job) => filter === "all" || job.state === filter);
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pages - 1);
  return <section aria-labelledby="wa-jobs-heading" className="bp-panel space-y-5 p-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="wa-jobs-heading" className="font-[family-name:var(--font-display)] text-2xl font-semibold">Antrean &amp; riwayat</h2><p className="mt-2 text-sm text-[var(--bp-muted)]">Hasil yang belum diketahui tidak dicoba ulang otomatis. Bukti dicatat per upaya dan pengirim asal.</p></div><label className="text-xs">Tampilkan<select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(0); }} className={INPUT_CLASS}><option value="all">Semua ({jobs.length})</option>{["waiting", "held", "dispatching", "unknown", "sent", "confirmed", "failed", "cancelled"].map((state) => <option key={state} value={state}>{pilotLabel(state)}</option>)}</select></label></div>
    <div className="space-y-3">{filtered.slice(currentPage * 20, (currentPage + 1) * 20).map((job) => {
      const guest = job.guest_id ? guestMap.get(job.guest_id) : undefined;
      const sender = sessionMap.get(job.session_id);
      return <details id={`wa-job-${job.id}`} key={job.id} className="rounded-[10px] border border-[var(--bp-line)] p-3">
        <summary className="min-h-11 cursor-pointer text-sm"><span className="font-semibold">{guest?.name ?? "Data tamu telah dihapus"}</span><span className="ml-2">+{job.phone}</span><span className="mt-1 block text-xs text-[var(--bp-muted)]">{pilotLabel(job.state)}{job.reason ? ` · ${reasonLabel(job.reason)}` : ""} · {timestamp(job.created_at)}</span></summary>
        <div className="space-y-5 pt-4">
          <p className="break-words text-xs text-[var(--bp-muted)]">Pengirim pekerjaan: {sender?.phone ? `+${sender.phone}` : "belum tercatat"} · Sesi {job.session_id ?? "belum tercatat"}. {job.prior_job_id ? <>Lanjutan dari pekerjaan <a className="underline underline-offset-4" href={`#wa-job-${job.prior_job_id}`}>{job.prior_job_id}</a>.</> : null}</p>
          <div><h3 className="mb-2 text-xs font-semibold">Isi yang ditinjau untuk pekerjaan ini</h3><p className="whitespace-pre-wrap break-words rounded-[10px] bg-[var(--bp-stub)] p-3 text-sm leading-relaxed">{job.text}</p></div>
          {!job.attempts.length ? <p className="text-xs text-[var(--bp-muted)]">Belum ada upaya pengiriman WhatsApp.</p> : job.attempts.map((attempt, index) => <div key={attempt.id} className="rounded-[10px] border border-[var(--bp-line)] p-3">
            <h3 className="text-sm font-semibold">Upaya {index + 1}: {pilotLabel(attempt.status)}</h3><p className="mt-1 break-words text-xs text-[var(--bp-muted)]">Pengirim asal: {attempt.sender_phone ? `+${attempt.sender_phone}` : "belum tercatat"} · Sesi {attempt.session_id ?? job.session_id}. ID pesan: {attempt.message_id ?? "belum tersedia"}.</p>
            <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">{[["Terkirim (bukti WhatsApp)", attempt.sent_at], ["Diterima (bukti WhatsApp)", attempt.delivered_at], ["Dibaca (bukti WhatsApp)", attempt.read_at], ["Dikonfirmasi pemilik", attempt.confirmed_at]].map(([label, value]) => <div key={label}><dt className="text-[var(--bp-muted)]">{label}</dt><dd className="mt-1 font-medium">{timestamp(value)}</dd></div>)}</dl>
          </div>)}
          {job.confirmed_at && !job.attempts.length ? <p className="text-xs text-[var(--bp-muted)]">Dikonfirmasi pemilik: {timestamp(job.confirmed_at)}. Belum ada bukti pengiriman WhatsApp pada pekerjaan ini.</p> : null}
          <JobActions key={JSON.stringify([job.id, job.state, job.reason, guest?.fingerprint, guest?.history_version, guest?.consent_state, guest?.selected, guest?.blockers, activeSession?.id, activeSession?.phone])} job={job} guest={guest} hasSuccessor={successors.has(job.id)} otherPending={jobs.some((other) => other.id !== job.id && other.phone === (guest?.canonical_phone ?? job.phone) && ["waiting", "held", "dispatching"].includes(other.state))} busy={busy} mutate={mutate} />
        </div>
      </details>;
    })}{!filtered.length ? <p className="py-3 text-sm text-[var(--bp-muted)]">Belum ada pekerjaan pada pilihan ini.</p> : null}</div>
    {pages > 1 ? <div className="flex items-center justify-between gap-2 text-xs"><button type="button" disabled={!currentPage} onClick={() => setPage(currentPage - 1)} className="bp-button bp-button--ghost bp-button--sm">Sebelumnya</button><span>Halaman {currentPage + 1} dari {pages}</span><button type="button" disabled={currentPage + 1 >= pages} onClick={() => setPage(currentPage + 1)} className="bp-button bp-button--ghost bp-button--sm">Berikutnya</button></div> : null}
  </section>;
}
