"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { INPUT_CLASS } from "@/components/dashboard/form-ui";
import { reasonLabel, timestamp, type MutatePilot, type PilotGuest } from "./pilot-types";
import { canToggleGuest } from "./send-selection";

function formValue(form: HTMLFormElement, name: string): string {
  return String(new FormData(form).get(name) ?? "").trim();
}

function GuestPermission({ guest, busy, mutate }: { guest: PilotGuest; busy: boolean; mutate: MutatePilot }) {
  const submitConsent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const localDate = formValue(form, "granted_at");
    const date = new Date(localDate);
    if (!Number.isFinite(date.valueOf())) return;
    const ok = await mutate("consent", { guest_id: guest.id, source: formValue(form, "source"), granted_at: date.toISOString() });
    if (ok) form.reset();
  };
  const submitRevoke = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const ok = await mutate("revoke", { guest_id: guest.id, reason: formValue(form, "reason") });
    if (ok) form.reset();
  };
  if (guest.consent_state === "revoked") {
    return <p className="text-sm text-[var(--bp-danger-strong)]">Persetujuan nomor ini telah dicabut untuk seluruh undangan. Tidak dapat diaktifkan kembali selama pilot, termasuk setelah impor ulang.</p>;
  }
  if (!guest.canonical_phone) return <p className="text-sm text-[var(--bp-muted)]">Perbaiki nomor tamu sebelum mencatat persetujuan.</p>;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={submitConsent} className="space-y-3">
        <fieldset disabled={busy} className="space-y-3">
        <h4 className="text-sm font-semibold">Catat izin yang sudah diperoleh</h4>
        {guest.consent_state === "granted" ? <p className="text-xs text-[var(--bp-muted)]">Izin tercatat {timestamp(guest.consent_at)}. Sumber: {guest.consent_source}.</p> : null}
        <label className="block text-sm">
          Sumber izin
          <input name="source" required minLength={3} maxLength={300} placeholder="Contoh: percakapan pribadi pada 1 Januari" className={INPUT_CLASS} />
        </label>
        <label className="block text-sm">
          Waktu izin diberikan
          <input name="granted_at" type="datetime-local" required className={INPUT_CLASS} />
        </label>
        <label className="flex min-h-11 items-start gap-2 text-xs leading-relaxed">
          <input name="permission_obtained" type="checkbox" required className="mt-1 accent-[var(--bp-deep)]" />
          <span>Tamu sudah memberi izin menerima pesan undangan ini. Daftar tamu dan centang ini sendiri bukan persetujuan.</span>
        </label>
        <button disabled={busy} className="bp-button bp-button--sm">Simpan catatan izin</button>
        </fieldset>
      </form>
      <form onSubmit={submitRevoke} className="space-y-3">
        <fieldset disabled={busy} className="space-y-3">
        <h4 className="text-sm font-semibold">Catat penolakan tamu</h4>
        <p className="text-xs text-[var(--bp-muted)]">Berlaku untuk semua data dengan nomor ini pada undangan ini, termasuk impor berikutnya. Sisa pesan dibatalkan.</p>
        <label className="block text-sm">
          Catatan penolakan
          <input name="reason" required minLength={3} maxLength={500} placeholder="Contoh: meminta berhenti lewat telepon" className={INPUT_CLASS} />
        </label>
        <label className="flex min-h-11 items-start gap-2 text-xs leading-relaxed">
          <input type="checkbox" required className="mt-1 accent-[var(--bp-deep)]" />
          <span>Saya memahami bahwa pencabutan tidak dapat dipulihkan selama pilot.</span>
        </label>
        <button disabled={busy} className="bp-button bp-button--ghost bp-button--sm">Cabut persetujuan nomor ini</button>
        </fieldset>
      </form>
    </div>
  );
}

export function GuestRecipients({
  invitationId, guests, selectedIds, setSelectedIds, busy, mutate,
}: {
  invitationId: string; guests: PilotGuest[]; selectedIds: Set<string>;
  setSelectedIds: (ids: Set<string>) => void; busy: boolean; mutate: MutatePilot;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => {
    const q = search.toLocaleLowerCase("id").trim();
    return guests.filter((guest) => `${guest.name} ${guest.phone ?? ""} ${guest.canonical_phone ?? ""}`.toLocaleLowerCase("id").includes(q));
  }, [guests, search]);
  const pages = Math.max(1, Math.ceil(filtered.length / 25));
  const currentPage = Math.min(page, pages - 1);
  const visible = filtered.slice(currentPage * 25, (currentPage + 1) * 25);
  const canSelect = (guest: PilotGuest) => Boolean(guest.canonical_phone && guest.consent_state !== "revoked");
  const toggle = (guest: PilotGuest, checked: boolean) => {
    const next = new Set(selectedIds);
    if (checked) next.add(guest.id);
    else next.delete(guest.id);
    setSelectedIds(next);
  };
  const conflicts = useMemo(() => {
    const grouped = new Map<string, PilotGuest[]>();
    for (const guest of guests) {
      if (!guest.conflict || !guest.canonical_phone) continue;
      const group = grouped.get(guest.canonical_phone) ?? [];
      group.push(guest);
      grouped.set(guest.canonical_phone, group);
    }
    return [...grouped.entries()];
  }, [guests]);

  return (
    <section aria-labelledby="wa-recipients-heading" className="bp-panel space-y-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="wa-recipients-heading" className="font-[family-name:var(--font-display)] text-2xl font-semibold">2. Pilih tamu</h2>
          <p className="mt-2 text-sm text-[var(--bp-muted)]">Pilih tamu tujuan. Pesan memakai nama, nomor, dan tautan undangan dari data tamu.</p>
        </div>
        <Link href={`/dashboard/${invitationId}/guests`} className="bp-button bp-button--ghost bp-button--sm">Ubah tamu atau template</Link>
      </div>
      {conflicts.length ? (
        <details className="rounded-[10px] border border-[var(--bp-line)] bg-[var(--bp-stub)] p-3" open>
          <summary className="cursor-pointer text-sm font-semibold">{conflicts.length} nomor digunakan oleh lebih dari satu tamu</summary>
          <p className="mt-2 text-xs text-[var(--bp-muted)]">Pilih satu data beserta tautannya untuk setiap nomor. Pilihan ini tidak menghapus riwayat pengiriman atau mengizinkan kirim ulang.</p>
          <div className="mt-4 space-y-4">
            {conflicts.map(([phone, group]) => (
              <form key={`${phone}:${group.find((guest) => guest.selected)?.id ?? "unresolved"}:${group.map((guest) => guest.id).join(",")}`} className="space-y-2 border-t border-[var(--bp-line)] pt-3" onSubmit={async (event) => {
                event.preventDefault();
                const form = event.currentTarget;
                await mutate("resolve_conflict", { guest_id: formValue(form, "guest_id"), reason: formValue(form, "reason") });
              }}>
                <fieldset disabled={busy} className="space-y-1">
                  <legend className="text-sm font-semibold">+{phone}</legend>
                  {group.map((guest) => <label key={guest.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="guest_id" value={guest.id} defaultChecked={guest.selected} required className="accent-[var(--bp-deep)]" />{guest.name}{guest.selected ? <span className="text-xs text-[var(--bp-muted)]">(pilihan tersimpan)</span> : null}</label>)}
                  <label className="block text-xs">Alasan pemilihan<input name="reason" required minLength={3} maxLength={500} className={INPUT_CLASS} /></label>
                  <button className="bp-button bp-button--ghost bp-button--sm">Simpan pilihan nomor ini</button>
                </fieldset>
              </form>
            ))}
          </div>
        </details>
      ) : null}
      <div className="flex flex-wrap items-end gap-3">
        <label className="block min-w-44 flex-1 text-sm">Cari tamu atau nomor<input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} className={INPUT_CLASS} /></label>
        <button type="button" disabled={busy || !visible.some(canSelect)} onClick={() => setSelectedIds(new Set([...selectedIds, ...visible.filter(canSelect).map((g) => g.id)]))} className="bp-button bp-button--ghost bp-button--sm">Pilih halaman ini</button>
        <button type="button" disabled={busy || !selectedIds.size} onClick={() => setSelectedIds(new Set())} className="bp-button bp-button--ghost bp-button--sm">Hapus pilihan</button>
      </div>
      <p className="text-xs text-[var(--bp-muted)]">{selectedIds.size} dipilih dari {guests.length} tamu. Nomor yang belum valid atau dicabut tidak dapat dipilih.</p>
      <div className="divide-y divide-[var(--bp-line)] border-y border-[var(--bp-line)]">
        {visible.map((guest) => (
          <div key={guest.id} className="py-3">
            <div className="flex items-start gap-3">
              <label className="flex min-h-11 min-w-11 items-center justify-center">
                <input type="checkbox" checked={selectedIds.has(guest.id)} disabled={busy || !canToggleGuest(guest, selectedIds)} onChange={(event) => toggle(guest, event.target.checked)} aria-label={`Pilih ${guest.name}`} className="size-4 accent-[var(--bp-deep)]" />
              </label>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="break-words text-sm font-semibold">{guest.name}</h3><span className="text-xs text-[var(--bp-muted)]">{guest.canonical_phone ? `+${guest.canonical_phone}` : guest.phone ?? "Tanpa nomor"}</span></div>
                <p className={`mt-1 text-xs ${guest.consent_state === "revoked" ? "text-[var(--bp-danger-strong)]" : "text-[var(--bp-muted)]"}`}>{guest.consent_state === "granted" ? "Izin tercatat" : guest.consent_state === "revoked" ? "Izin dicabut" : "Persetujuan belum tercatat"}{guest.conflict ? ` · Konflik nomor${guest.selected ? " — data ini dipilih" : ""}` : ""}</p>
                {guest.blockers.length ? <p className="mt-1 text-xs text-[var(--bp-danger-strong)]">{guest.blockers.map(reasonLabel).join(" · ")}</p> : null}
                <details className="mt-2">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs font-semibold underline underline-offset-4">Tinjau pesan &amp; persetujuan</summary>
                  <div className="space-y-5 pb-3 pt-2">
                    <div>
                      <h4 className="mb-2 text-sm font-semibold">Pratinjau pesan tersimpan</h4>
                      <p className="whitespace-pre-wrap break-words rounded-[10px] border border-[var(--bp-line)] bg-[var(--bp-stub)] p-3 text-sm leading-relaxed">{guest.text || "Pesan belum dapat dibuat. Perbaiki data yang ditandai."}</p>
                      <p className="mt-2 text-xs text-[var(--bp-muted)]">Tautan undangan dibuka: {timestamp(guest.first_opened_at)}. Ini terpisah dari bukti WhatsApp.</p>
                      {guest.legacy ? <p className="mt-2 text-xs text-[var(--bp-danger-strong)]">Ada riwayat penandaan manual atau tautan dibuka. Persetujuan kirim ulang akan ditampilkan pada langkah Kirim undangan.</p> : null}
                    </div>
                    <GuestPermission key={JSON.stringify([guest.id, guest.canonical_phone, guest.consent_state, guest.consent_at])} guest={guest} busy={busy} mutate={mutate} />
                  </div>
                </details>
              </div>
            </div>
          </div>
        ))}
        {!visible.length ? <p className="py-5 text-sm text-[var(--bp-muted)]">{guests.length ? "Tidak ada tamu yang cocok dengan pencarian." : "Belum ada tamu. Tambahkan tamu di halaman Tamu terlebih dahulu."}</p> : null}
      </div>
      {pages > 1 ? <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="bp-button bp-button--ghost bp-button--sm">Sebelumnya</button><span>Halaman {currentPage + 1} dari {pages}</span><button type="button" disabled={currentPage + 1 >= pages} onClick={() => setPage(currentPage + 1)} className="bp-button bp-button--ghost bp-button--sm">Berikutnya</button></div> : null}
    </section>
  );
}
