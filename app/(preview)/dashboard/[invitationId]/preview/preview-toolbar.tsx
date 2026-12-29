"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { invitationStatusLabel } from "@/lib/dashboard/labels";

export interface PreviewGuestOption {
  slug: string;
  label: string;
}

export type PreviewMode = "contoh" | "umum" | "tamu";
export type PreviewViewport = "hp" | "desktop";

export function PreviewToolbar({
  invitationId,
  status,
  mode,
  viewport,
  guestSlug,
  guests,
}: {
  invitationId: string;
  status: string;
  mode: PreviewMode;
  viewport: PreviewViewport;
  guestSlug: string;
  guests: PreviewGuestOption[];
}) {
  const router = useRouter();
  const base = `/dashboard/${invitationId}/preview`;

  function href(next: { mode?: PreviewMode; viewport?: PreviewViewport; guest?: string }) {
    const params = new URLSearchParams();
    const nextMode = next.mode ?? mode;
    const nextViewport = next.viewport ?? viewport;
    params.set("mode", nextMode);
    params.set("viewport", nextViewport);
    if (nextMode === "tamu") {
      const nextGuest = next.guest ?? guestSlug ?? guests[0]?.slug ?? "";
      if (nextGuest) params.set("guest", nextGuest);
    }
    return `${base}?${params.toString()}`;
  }

  function selectGuest(value: string) {
    router.push(href({ mode: "tamu", guest: value }));
  }

  const modeLink = (target: PreviewMode, label: string) => {
    const active = mode === target;
    return (
      <Link
        key={target}
        href={href({ mode: target })}
        aria-current={active ? "true" : undefined}
        className={`bp-seg-btn ${active ? "is-active" : ""}`}
      >
        {label}
      </Link>
    );
  };

  const viewportLink = (target: PreviewViewport, label: string) => {
    const active = viewport === target;
    return (
      <Link
        key={target}
        href={href({ viewport: target })}
        aria-current={active ? "true" : undefined}
        className={`bp-seg-btn ${active ? "is-active" : ""}`}
      >
        {label}
      </Link>
    );
  };

  return (
    <div className="bp-ticket-card space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          role="status"
          className="flex-1 rounded-[10px] border border-[rgba(184,150,90,0.55)] bg-[var(--bp-gold-soft)] px-3 py-2 text-sm font-medium text-[var(--bp-ink)]"
        >
          Pratinjau undangan
          <span className="ml-2 font-normal text-[var(--bp-gold-text)]">
            Status: {invitationStatusLabel(status)}. Jawaban dan ucapan tidak dikirim.
          </span>
        </p>
        <Link
          href={`/dashboard/${invitationId}`}
          className="bp-button bp-button--ghost shrink-0"
        >
          Kembali ke dashboard
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="bp-label">Tampilan</span>
          <div className="bp-seg">
            {viewportLink("hp", "HP 390px")}
            {viewportLink("desktop", "Desktop")}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="bp-label">Tamu</span>
          <div className="bp-seg">
            {modeLink("contoh", "Tamu Contoh")}
            {modeLink("umum", "Umum")}
            {modeLink("tamu", "Tamu Nyata")}
          </div>
        </div>
      </div>

      {mode === "tamu" ? (
        guests.length > 0 ? (
          <label className="flex flex-wrap items-center gap-2 text-sm">
            <span className="bp-label">Pilih tamu</span>
            <select
              className="bp-field w-full max-w-xs min-w-0"
              value={guestSlug}
              onChange={(event) => selectGuest(event.target.value)}
            >
              {guests.map((guest) => (
                <option key={guest.slug} value={guest.slug}>
                  {guest.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="text-sm text-[var(--bp-muted)]">
            Belum ada tamu. Tambahkan tamu di tab Tamu untuk mencoba tampilan personal.
          </p>
        )
      ) : null}
    </div>
  );
}
