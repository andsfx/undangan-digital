"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { INPUT_CLASS } from "@/components/dashboard/form-ui";
import { GuestRecipients } from "./guest-recipients";
import { PilotJobs } from "./pilot-jobs";
import { pilotLabel, timestamp, type MutatePilot, type OwnerAction, type PilotSession, type PilotStatus } from "./pilot-types";

const SUCCESS: Partial<Record<OwnerAction, string>> = {
  connect: "Sesi disiapkan. Pasang token pada worker VPS untuk menampilkan QR.",
  verify_sender: "Nomor pengirim telah diverifikasi.", consent: "Catatan izin disimpan.",
  revoke: "Persetujuan nomor dicabut dan sisa pesan dibatalkan.", resolve_conflict: "Pilihan penerima disimpan.",
  enqueue: "Penerima telah diperiksa. Tinjau antrean sebelum menekan Lanjutkan.",
  review: "Peninjauan disimpan. Tinjau status antrean sebelum melanjutkan.",
  confirm: "Pemeriksaan percakapan dicatat sebagai Dikonfirmasi pemilik.",
  resend: "Permintaan kirim ulang disimpan. Tinjau antrean sebelum melanjutkan.",
  pause: "Antrean dijeda. Pesan yang sedang dikirim masih bisa selesai.",
  resume: "Permintaan melanjutkan antrean disimpan.",
  cancel: "Sisa antrean dibatalkan. Pesan yang sedang dikirim masih bisa selesai.",
  disconnect: "Wewenang pengiriman dicabut. Periksa konfirmasi logout dan pembersihan VPS.",
  end: "Pilot diakhiri dan sisa antrean dibatalkan. Periksa konfirmasi logout dan pembersihan VPS.",
  cancel_unused_session: "Penyiapan sesi yang belum digunakan dibatalkan.",
};

function errorText(result: Record<string, unknown>): string {
  const code = typeof result.code === "string" ? result.code : "unknown";
  const known: Record<string, string> = {
    cleanup_pending: "Logout atau pembersihan sesi lama belum terkonfirmasi. Periksa VPS dan perangkat tertaut.",
    preview_changed: "Data berubah sejak pratinjau. Periksa isi terbaru, lalu setujui kembali.",
    sender_unverified: "Verifikasi nomor pengirim yang benar-benar terhubung terlebih dahulu.",
    offline_not_ready: "Worker masih memproses pesan yang diterima selama offline. Tunggu sebelum melanjutkan.",
    unresolved_stop: "Ada penolakan yang identitasnya belum dapat dicocokkan. Worker perlu menyelesaikannya sebelum antrean dapat dilanjutkan.",
  };
  const message = known[code] ?? (typeof result.message === "string" ? result.message : "Perintah belum dapat dijalankan. Periksa kembali status pilot.");
  return `${message} (${code})`;
}

function randomToken(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function WorkerSetupValue({ name, label, description, value, secret = false }: { name: string; label: string; description: string; value: string; secret?: boolean }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState("");

  const copy = async () => {
    setFeedback("");
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(`${name} disalin.`);
    } catch {
      input.current?.focus();
      input.current?.select();
      setFeedback("Belum dapat menyalin otomatis. Nilai sudah dipilih; gunakan perintah Salin di perangkat Anda.");
    }
  };

  return <div className="space-y-2">
    <label htmlFor={id} className="block text-xs font-semibold">{name}</label>
    <p id={`${id}-description`} className="text-xs leading-relaxed text-[var(--bp-muted)]">{description}</p>
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <input id={id} ref={input} type={secret ? "password" : "text"} readOnly value={value} autoComplete="off" autoCapitalize="none" spellCheck={false} onFocus={(event) => event.currentTarget.select()} aria-describedby={`${id}-description`} className={`${INPUT_CLASS} min-w-0 flex-1 font-mono`} />
      <button type="button" onClick={() => void copy()} className="bp-button bp-button--ghost bp-button--sm shrink-0">Salin {label}</button>
    </div>
    <p role="status" aria-atomic="true" className="min-h-4 text-xs leading-relaxed text-[var(--bp-muted)]">{feedback}</p>
  </div>;
}

function Termination({ session }: { session: PilotSession }) {
  const pending = Boolean(session.revoked_at && (!session.logout_at || !session.cleanup_at));
  return <div className="space-y-2 text-xs"><dl className="grid gap-3 sm:grid-cols-3">
    <div><dt className="text-[var(--bp-muted)]">Wewenang dicabut</dt><dd className="mt-1 font-medium">{timestamp(session.revoked_at)}</dd></div>
    <div><dt className="text-[var(--bp-muted)]">Logout dikonfirmasi</dt><dd className="mt-1 font-medium">{timestamp(session.logout_at)}</dd></div>
    <div><dt className="text-[var(--bp-muted)]">Berkas sesi dibersihkan</dt><dd className="mt-1 font-medium">{timestamp(session.cleanup_at)}</dd></div>
  </dl>{pending ? <p className="rounded-[10px] border border-[var(--bp-line)] bg-[var(--bp-stub)] p-3 leading-relaxed">Pembersihan tertunda. Pada WhatsApp di ponsel pengirim, buka Setelan/Pengaturan → Perangkat tertaut, lalu keluarkan perangkat VPS. Pelepasan perangkat tidak membuktikan berkas sesi di VPS telah dihapus. Periksa worker dan lakukan rekonsiliasi pemeliharaan sebelum mengganti pengirim.</p> : null}</div>;
}

function ConfirmControl({ action, label, description, busy, mutate }: { action: "cancel" | "disconnect" | "end" | "cancel_unused_session"; label: string; description: string; busy: boolean; mutate: MutatePilot }) {
  return <details className="rounded-[10px] border border-[var(--bp-line)] p-3"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">{label}</summary><form className="space-y-3 pt-2" onSubmit={async (event) => { event.preventDefault(); const form = event.currentTarget; if (await mutate(action)) form.reset(); }}><fieldset disabled={busy} className="space-y-3"><p className="text-xs leading-relaxed text-[var(--bp-muted)]">{description}</p><label className="flex min-h-11 items-start gap-2 text-xs"><input type="checkbox" required className="mt-1" /><span>Saya memahami dampak tindakan ini.</span></label><button className="bp-button bp-button--ghost bp-button--sm">{label}</button></fieldset></form></details>;
}

export function WhatsappPilot({ invitationId }: { invitationId: string }) {
  const endpoint = `/api/whatsapp/${invitationId}`;
  const [status, setStatus] = useState<PilotStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set<string>());
  const [reviewedSelection, setReviewedSelection] = useState("");
  const [visibleToken, setVisibleToken] = useState<{ token: string; session: string } | null>(null);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [clock, setClock] = useState(0);
  const requestSequence = useRef(0);
  const refreshing = useRef(false);
  const busyRef = useRef(false);
  const enqueueRequest = useRef<{ signature: string; id: string } | null>(null);

  const refresh = useCallback(async (quiet = false) => {
    if (quiet && refreshing.current) return;
    const sequence = ++requestSequence.current;
    refreshing.current = true;
    try {
      const response = await fetch(endpoint, { cache: "no-store", credentials: "same-origin" });
      const result = await response.json();
      if (sequence !== requestSequence.current) return;
      if (!response.ok || result.ok !== true) { if (!quiet) setError(errorText(result)); return; }
      const nextStatus = result as PilotStatus;
      setStatus(nextStatus);
      if (!nextStatus.session || nextStatus.session.state !== "active" || nextStatus.session.revoked_at) {
        setPendingToken(null);
        setVisibleToken(null);
      } else {
        setVisibleToken((current) => current?.session === nextStatus.session?.id ? current : null);
      }
      setClock(Date.now());
      if (!quiet) setError(null);
    } catch {
      if (sequence === requestSequence.current && !quiet) setError("Status belum dapat dimuat. Periksa koneksi, lalu muat ulang status.");
    } finally { if (sequence === requestSequence.current) { refreshing.current = false; setLoading(false); } }
  }, [endpoint]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => { if (document.visibilityState === "visible" && !busyRef.current) void refresh(true); }, 10_000);
    const clockTimer = setInterval(() => setClock(Date.now()), 1_000);
    return () => { clearInterval(timer); clearInterval(clockTimer); requestSequence.current += 1; refreshing.current = false; };
  }, [refresh]);

  const mutate: MutatePilot = async (action, input = {}) => {
    if (busyRef.current) return false;
    busyRef.current = true; setBusy(true); setError(null); setNotice(null);
    requestSequence.current += 1;
    refreshing.current = false;
    try {
      const response = await fetch(endpoint, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, input }) });
      const result = await response.json();
      if (!response.ok || result.ok !== true) {
        setError(errorText(result));
        await refresh(true);
        return false;
      }
      if (action === "connect" && typeof result.token === "string" && typeof result.session?.id === "string") {
        setVisibleToken({ token: result.token, session: result.session.id });
        setPendingToken(null);
      }
      if (["cancel_unused_session", "disconnect", "end"].includes(action)) { setVisibleToken(null); setPendingToken(null); }
      setNotice(SUCCESS[action] ?? "Perubahan disimpan.");
      await refresh(true);
      return true;
    } catch {
      setError("Respons belum diterima. Periksa status sebelum mengulangi. Permintaan antrean dan penyiapan yang sama memakai identitas tetap saat dicoba ulang dari halaman ini.");
      await refresh(true);
      return false;
    } finally { busyRef.current = false; setBusy(false); setLoading(false); }
  };

  const session = status?.session;
  const operational = Boolean(session && session.state === "active" && !session.revoked_at);
  const incompleteCleanup = status?.sessions.some((item) => Boolean(item.revoked_at && (!item.logout_at || !item.cleanup_at))) ?? false;
  const canConnect = Boolean(status?.site_url_available && !operational && !incompleteCleanup);
  const canResume = Boolean(status?.site_url_available && operational && session?.connection === "open" && session.phone && session.phone === session.verified_phone && session.offline_ready && !session.unresolved_stop && !status?.unresolved_stops.length && status?.invitation?.status === "active");
  const qr = operational && session?.qr && new RegExp("^data:image/png;base64,[A-Za-z0-9+/=]+$").test(session.qr) && Date.parse(session.qr_expires_at ?? "") > clock ? session.qr : null;
  const chosenGuests = status?.guests.filter((guest) => selectedIds.has(guest.id)) ?? [];
  const selectionSignature = JSON.stringify([session?.id, session?.phone, chosenGuests.map((guest) => [guest.id, guest.fingerprint]).sort()]);
  const selectionAllowed = Boolean(status?.site_url_available) && chosenGuests.length > 0 && chosenGuests.length === selectedIds.size && chosenGuests.length <= 500 && chosenGuests.every((guest) => guest.fingerprint && guest.blockers.every((blocker) => ["legacy_review", "history_requires_resend"].includes(blocker)) && guest.consent_state === "granted");
  const enqueue = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectionAllowed || reviewedSelection !== selectionSignature) return;
    if (enqueueRequest.current?.signature !== selectionSignature) enqueueRequest.current = { signature: selectionSignature, id: crypto.randomUUID() };
    const ok = await mutate("enqueue", { guest_ids: chosenGuests.map((guest) => guest.id), request_id: enqueueRequest.current.id, fingerprints: Object.fromEntries(chosenGuests.map((guest) => [guest.id, guest.fingerprint])) });
    if (ok) { setSelectedIds(new Set()); setReviewedSelection(""); }
  };

  return <div className="mx-auto max-w-5xl space-y-6 pb-12">
    <header className="space-y-3"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--bp-muted)]">Pilot satu undangan</p><h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold">Pengiriman WhatsApp</h1><p className="max-w-3xl text-sm leading-relaxed text-[var(--bp-muted)]">Kirim satu pesan teks dengan tautan pribadi memakai nomor pemilik dan Baileys di VPS. Izin harus diperoleh terlebih dahulu. Asumsi kapasitas 300 nomor unik per hari adalah perkiraan operasi; tidak ada jaminan akun bebas pemblokiran.</p></header>
    <div aria-live="polite" aria-atomic="true">{error ? <p role="alert" className="rounded-[10px] border border-[var(--bp-line)] bg-[var(--bp-stub)] p-4 text-sm text-[var(--bp-danger-strong)]">{error}</p> : notice ? <p className="rounded-[10px] border border-[var(--bp-line)] bg-[var(--bp-stub)] p-4 text-sm">{notice}</p> : null}</div>
    <div className="flex justify-end"><button type="button" disabled={busy || loading} onClick={() => void refresh()} className="bp-button bp-button--ghost bp-button--sm">{loading ? "Memuat status…" : "Muat ulang status"}</button></div>
    {loading && !status ? <p className="text-sm text-[var(--bp-muted)]" role="status">Memuat pilot WhatsApp…</p> : null}
    {status ? <>
      {!status.site_url_available ? <p role="alert" className="rounded-[10px] border border-[var(--bp-line)] bg-[var(--bp-stub)] p-4 text-sm text-[var(--bp-danger-strong)]">Alamat situs untuk tautan undangan belum tersedia atau belum valid. Perbaiki konfigurasi alamat situs sebelum menyiapkan sesi, meninjau pesan, atau melanjutkan pengiriman. Kontrol penghentian tetap tersedia.</p> : null}
      <section aria-labelledby="wa-sender-heading" className="bp-panel space-y-5 p-5">
        <div><h2 id="wa-sender-heading" className="font-[family-name:var(--font-display)] text-2xl font-semibold">Nomor pengirim</h2><p className="mt-2 text-sm text-[var(--bp-muted)]">Pindai QR sendiri melalui Perangkat tertaut pada WhatsApp. Verifikasi nomor yang terhubung sebelum melanjutkan antrean.</p></div>
        {session ? <><dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4"><div><dt className="text-xs text-[var(--bp-muted)]">Nomor terhubung</dt><dd className="mt-1 font-semibold">{session.phone ? `+${session.phone}` : "Belum terhubung"}</dd></div><div><dt className="text-xs text-[var(--bp-muted)]">Sesi &amp; koneksi</dt><dd className="mt-1">{pilotLabel(session.state)} · {pilotLabel(session.connection)}</dd></div><div><dt className="text-xs text-[var(--bp-muted)]">Status antrean</dt><dd className="mt-1">{pilotLabel(session.queue_state)}</dd></div><div><dt className="text-xs text-[var(--bp-muted)]">Kabar terakhir dari VPS</dt><dd className="mt-1">{timestamp(session.heartbeat_at)}</dd></div></dl>
          <p className="text-xs text-[var(--bp-muted)]">Rekonsiliasi pesan offline: {session.offline_ready ? "selesai" : "belum selesai"}. Verifikasi pemilik: {session.verified_phone && session.verified_phone === session.phone ? `+${session.verified_phone}` : "belum cocok"}.</p>
          {qr ? <div className="space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- QR privat berumur pendek dari worker, tidak diproses layanan gambar. */}
            <img src={qr} width={256} height={256} alt="Kode QR untuk menautkan WhatsApp pemilik ke worker VPS" className="max-w-full rounded-[10px] bg-white p-2" /><p className="text-xs text-[var(--bp-muted)]">QR berlaku sampai {timestamp(session.qr_expires_at)}. Jika kedaluwarsa, tunggu QR berikutnya.</p></div> : operational && !session.phone ? <p className="text-sm text-[var(--bp-muted)]">Menunggu worker VPS dan QR yang masih berlaku.</p> : null}
          {operational && session.phone && session.phone !== session.verified_phone ? <form key={`${session.id}:${session.phone}`} className="space-y-3 rounded-[10px] border border-[var(--bp-line)] p-3" onSubmit={async (event) => { event.preventDefault(); const form = event.currentTarget; if (await mutate("verify_sender", { session_id: session.id, phone: String(new FormData(form).get("phone") ?? "").trim() })) form.reset(); }}><fieldset disabled={busy} className="space-y-3"><legend className="text-sm font-semibold">Verifikasi nomor pengirim</legend><label className="block text-xs">Ketik nomor milik Anda yang terhubung<input name="phone" type="tel" inputMode="tel" required maxLength={80} placeholder="+628…" className={INPUT_CLASS} /></label><label className="flex min-h-11 items-start gap-2 text-xs"><input type="checkbox" required className="mt-1" /><span>Saya mengenali nomor ini dan mengizinkannya mengirim undangan ini.</span></label><button className="bp-button bp-button--sm">Verifikasi nomor</button></fieldset></form> : null}
          {operational && !session.heartbeat_at && !session.phone && !visibleToken && !pendingToken ? <p className="rounded-[10px] border border-[var(--bp-line)] bg-[var(--bp-stub)] p-3 text-sm leading-relaxed">Token sesi ini tidak tersedia di halaman. Jika token belum disimpan, buka <strong>Batalkan penyiapan yang belum digunakan</strong> di bawah, lalu siapkan sesi baru. Setelah itu, gunakan <strong>Salin token</strong> sebelum menutup atau memuat ulang halaman.</p> : null}
          <Termination session={session} />
        </> : <p className="text-sm text-[var(--bp-muted)]">Belum ada sesi WhatsApp untuk undangan ini.</p>}
        {visibleToken && operational && visibleToken.session === session?.id ? <div key={visibleToken.session} className="space-y-3 rounded-[10px] border border-[var(--bp-line)] bg-[var(--bp-stub)] p-4">
          <h3 className="text-sm font-semibold">Token penyiapan worker VPS</h3>
          <p className="text-xs leading-relaxed text-[var(--bp-muted)]">Salin kedua nilai berikut ke konfigurasi worker melalui akses VPS yang terlindung. Token memberi akses khusus sesi ini. Token hanya tersedia di memori halaman ini dan hilang saat halaman ditutup atau dimuat ulang. Jangan kirim lewat chat, simpan di tautan, atau masukkan ke log.</p>
          <WorkerSetupValue name="WA_SESSION_ID" label="ID sesi" description="Pengenal sesi berupa UUID sepanjang 36 karakter." value={visibleToken.session} />
          <WorkerSetupValue name="WA_SESSION_TOKEN" label="token" description="Kunci rahasia sepanjang 43 karakter. Gunakan tombol Salin token untuk mengambil nilainya." value={visibleToken.token} secret />
          <button type="button" onClick={() => { setVisibleToken(null); setPendingToken(null); }} className="bp-button bp-button--ghost bp-button--sm">Sudah disimpan, hapus dari halaman</button>
        </div> : null}
        {canConnect || (operational && !session?.heartbeat_at && pendingToken && !visibleToken) ? <button disabled={busy} type="button" onClick={() => { if (busyRef.current) return; const token = pendingToken ?? randomToken(); setPendingToken(token); void mutate("connect", { token }); }} className="bp-button bp-button--sm">{pendingToken ? "Coba lagi penyiapan yang sama" : "Siapkan sesi WhatsApp"}</button> : null}
        {operational && !session?.heartbeat_at && !session?.phone ? <ConfirmControl key={`unused:${session?.id}`} action="cancel_unused_session" label="Batalkan penyiapan yang belum digunakan" description="Gunakan bila token hilang dan worker belum pernah terhubung. Server hanya membatalkan sesi yang belum digunakan. Setelah dibatalkan, Anda dapat menyiapkan sesi baru." busy={busy} mutate={mutate} /> : null}
        {status.sessions.length > 1 ? <details><summary className="min-h-11 cursor-pointer text-xs font-semibold">Riwayat sesi pengirim ({status.sessions.length})</summary><div className="space-y-4 pt-3">{status.sessions.filter((item) => item.id !== session?.id).map((item) => <div key={item.id} className="space-y-3 rounded-[10px] border border-[var(--bp-line)] p-3"><p className="break-words text-xs font-semibold">{item.phone ? `+${item.phone}` : "Nomor belum tercatat"} · {pilotLabel(item.state)} · {item.id}</p><Termination session={item} /></div>)}</div></details> : null}
      </section>
      <section aria-labelledby="wa-controls-heading" className="bp-panel space-y-4 p-5"><h2 id="wa-controls-heading" className="font-[family-name:var(--font-display)] text-2xl font-semibold">Kontrol antrean</h2><p className="text-sm leading-relaxed text-[var(--bp-muted)]">Jeda menyimpan sisa antrean. Batalkan membatalkan pesan yang belum dikirim. Pesan yang sedang dikirim masih bisa selesai setelah semua tindakan penghentian.</p>
        {status.unresolved_stops.length || session?.unresolved_stop ? <div role="status" className="rounded-[10px] border border-[var(--bp-line)] bg-[var(--bp-stub)] p-3 text-sm">Antrean ditahan: ada STOP/BERHENTI dengan identitas WhatsApp yang belum dapat dicocokkan. Worker harus menyelesaikan pemetaan dari bukti WhatsApp sebelum antrean boleh dilanjutkan.{status.unresolved_stops.length ? <ul className="mt-2 list-inside list-disc break-words text-xs">{status.unresolved_stops.map((stop) => <li key={stop.identity}>{stop.identity} · {timestamp(stop.created_at)}</li>)}</ul> : null}</div> : null}
        {!canResume && operational ? <p className="text-xs text-[var(--bp-muted)]">Untuk melanjutkan: undangan aktif, koneksi terbuka, nomor cocok dengan verifikasi pemilik, rekonsiliasi offline selesai, dan tidak ada penolakan yang belum terpetakan.</p> : null}
        <div className="flex flex-wrap gap-3"><button type="button" disabled={busy || !operational || session?.queue_state !== "running"} onClick={() => void mutate("pause")} className="bp-button bp-button--ghost bp-button--sm">Jeda</button><button type="button" disabled={busy || !canResume || session?.queue_state === "running"} onClick={() => void mutate("resume")} className="bp-button bp-button--sm">Lanjutkan antrean</button></div>
        <div className="grid gap-3 md:grid-cols-3"><ConfirmControl key={`cancel:${session?.id}`} action="cancel" label="Batalkan sisa pesan" description="Semua pekerjaan yang belum dikirim dibatalkan. Riwayat upaya tetap tersimpan." busy={busy} mutate={mutate} /><ConfirmControl key={`disconnect:${session?.id}`} action="disconnect" label="Putuskan Nomor" description="Wewenang worker langsung dicabut. Sisa antrean ditahan. Logout WhatsApp dan pembersihan sesi dicatat terpisah; penggantian pengirim menunggu keduanya terkonfirmasi." busy={busy || !operational} mutate={mutate} /><ConfirmControl key={`end:${session?.id}`} action="end" label="Akhiri Pilot" description="Wewenang worker dicabut dan sisa antrean dibatalkan. Riwayat izin dan pengiriman tetap disimpan. Periksa hasil logout dan pembersihan sesi." busy={busy || !session} mutate={mutate} /></div>
      </section>
      <GuestRecipients invitationId={invitationId} guests={status.guests} selectedIds={selectedIds} setSelectedIds={setSelectedIds} busy={busy} mutate={mutate} />
      <form onSubmit={enqueue} className="bp-panel space-y-4 p-5"><h2 className="text-lg font-semibold">Masukkan {chosenGuests.length} penerima ke antrean</h2><p className="text-sm text-[var(--bp-muted)]">Server memeriksa ulang seluruh nomor pada undangan ini, termasuk batch dan riwayat sebelumnya. Antrean baru disimpan dalam keadaan dijeda. Riwayat manual dan hasil belum diketahui memerlukan peninjauan tersendiri.</p><label className="flex min-h-11 items-start gap-2 text-sm"><input type="checkbox" disabled={busy || !selectionAllowed || !operational} checked={reviewedSelection === selectionSignature && chosenGuests.length > 0} onChange={(event) => setReviewedSelection(event.target.checked ? selectionSignature : "")} className="mt-1" /><span>Saya telah meninjau nama, nomor, izin yang sudah diperoleh, pesan, dan tautan pribadi setiap penerima yang dipilih.</span></label>{selectedIds.size && !selectionAllowed ? <p className="text-xs text-[var(--bp-danger-strong)]">Pilihan memuat data yang perlu diperbaiki atau belum memiliki izin. Periksa penerima yang ditandai; maksimal 500 tamu per permintaan.</p> : null}<button disabled={busy || !operational || !selectionAllowed || reviewedSelection !== selectionSignature} className="bp-button bp-button--sm">Simpan ke antrean yang dijeda</button></form>
      <PilotJobs jobs={status.jobs} guests={status.guests} sessions={status.sessions} busy={busy} mutate={mutate} />
    </> : null}
  </div>;
}
