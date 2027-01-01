"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { markSent } from "@/lib/dashboard/actions/guests";
import { INITIAL_ACTION_STATE } from "@/lib/dashboard/form-state";
import {
  GUEST_CATEGORIES,
  normalizeWhatsAppPhone,
} from "@/lib/dashboard/guest-utils";
import {
  presetForCategory,
  renderTemplate,
  type WhatsappTemplates,
} from "@/lib/dashboard/whatsapp";
import { guestDisplayName } from "@/lib/invitation/guest-name";
import {
  countRemaining,
  countSent,
  selectActiveGuest,
} from "@/lib/dashboard/send-queue-utils";
import type { EventOption } from "./guest-fields";
import type { GuestRecord } from "./guests-manager";

function buildLink(baseUrl: string, invitationSlug: string, guestSlug: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${invitationSlug}/${guestSlug}`;
}

export function SendQueue({
  invitationId,
  invitationSlug,
  couple,
  baseUrl,
  events,
  guests,
  templates,
  templatesUnavailable,
  canEdit,
  onCloseAction,
}: {
  invitationId: string;
  invitationSlug: string;
  couple: string;
  baseUrl: string;
  events: EventOption[];
  guests: GuestRecord[];
  templates: WhatsappTemplates;
  templatesUnavailable: boolean;
  canEdit: boolean;
  onCloseAction: () => void;
}) {
  const router = useRouter();
  const eventsById = useMemo(() => new Map(events.map((event) => [event.id, event])), [events]);

  const [skippedIds, setSkippedIds] = useState<Set<string>>(new Set());
  const [localSent, setLocalSent] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null);

  const queue = useMemo(
    () => (templatesUnavailable ? [] : guests),
    [guests, templatesUnavailable],
  );
  const queueState = useMemo(() => ({ localSent, skippedIds }), [localSent, skippedIds]);
  const active = useMemo(
    () => selectActiveGuest(queue, queueState),
    [queue, queueState],
  );
  const remainingCount = useMemo(
    () => countRemaining(queue, queueState),
    [queue, queueState],
  );

  const waEligible = useMemo(
    () => guests.filter((guest) => normalizeWhatsAppPhone(guest.phone ?? "") !== null),
    [guests],
  );
  const sentTotal = countSent(guests, localSent);
  const progress = waEligible.length > 0 ? Math.round((sentTotal / waEligible.length) * 100) : 0;

  function clearFeedback() {
    setError(null);
    setBlockedUrl(null);
  }

  function skip() {
    if (!active) return;
    setSkippedIds((current) => new Set(current).add(active.id));
    clearFeedback();
  }

  async function sendAndMark() {
    if (!active || busy) return;
    if (!canEdit) {
      setError("Akses Anda hanya lihat. Pemilik atau editor dapat mengirim dan menandai tamu.");
      return;
    }

    const phone = normalizeWhatsAppPhone(active.phone ?? "");
    if (!phone) {
      setError("Nomor WhatsApp tamu ini tidak valid. Lewati atau perbarui datanya.");
      return;
    }

    const link = buildLink(baseUrl, invitationSlug, active.slug);
    const eventTitles = active.eventIds
      .map((id) => eventsById.get(id)?.title)
      .filter((title): title is string => Boolean(title));
    const message = renderTemplate(
      templates.bodies[presetForCategory(active.category, templates.preset)],
      {
        nama: guestDisplayName(active.title, active.name),
        mempelai: couple,
        link,
        acara: eventTitles.length > 0 ? eventTitles.join(" dan ") : "acara pernikahan",
        kursi: `${active.seats} orang`,
      },
    );
    const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

    // Buka WA sinkron di dalam gesture klik agar tidak diblokir popup blocker.
    const waWindow = window.open(waUrl, "_blank");
    if (!waWindow) {
      setBlockedUrl(waUrl);
      setError("WhatsApp belum terbuka. Izinkan popup lalu coba lagi, atau gunakan tautan di bawah.");
      return;
    }
    waWindow.opener = null;

    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("invitationId", invitationId);
      fd.set("guest_id", active.id);
      const result = await markSent(INITIAL_ACTION_STATE, fd);
      if (!result.ok) {
        setError(result.message ?? "Gagal menandai terkirim. Tamu belum dipindahkan.");
        return;
      }
      setLocalSent((current) => new Set(current).add(active.id));
      router.refresh();
      clearFeedback();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal menandai terkirim.");
    } finally {
      setBusy(false);
    }
  }

  const activeLink = active ? buildLink(baseUrl, invitationSlug, active.slug) : null;
  const activePhone = active ? normalizeWhatsAppPhone(active.phone ?? "") : null;
  const activeCategory = active
    ? (GUEST_CATEGORIES.find((option) => option.value === active.category)?.label ??
      active.category)
    : null;
  const activeEventTitles = active
    ? active.eventIds
        .map((id) => eventsById.get(id)?.title)
        .filter((title): title is string => Boolean(title))
    : [];
  const activeMessage =
    active && activeLink
      ? renderTemplate(
          templates.bodies[presetForCategory(active.category, templates.preset)],
          {
            nama: guestDisplayName(active.title, active.name),
            mempelai: couple,
            link: activeLink,
            acara:
              activeEventTitles.length > 0
                ? activeEventTitles.join(" dan ")
                : "acara pernikahan",
            kursi: `${active.seats} orang`,
          },
        )
      : "";

  return (
    <section aria-label="Mode Sebar Cepat" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
            Mode Sebar Cepat
          </h2>
          <p className="mt-1 text-sm text-[var(--bp-muted)]">
            Satu tamu per kartu. Tombol utama membuka WhatsApp lalu menandai tamu terkirim dan
            lanjut ke antrean berikutnya.
          </p>
        </div>
        <button type="button" onClick={onCloseAction} className="bp-button bp-button--ghost">
          Tutup
        </button>
      </div>

      {templatesUnavailable ? (
        <p role="alert" className="text-sm text-[var(--bp-danger-strong)]">
          Template WhatsApp belum dimuat. Muat ulang halaman sebelum memakai mode ini.
        </p>
      ) : (
        <>
          <div>
            <div className="flex items-center justify-between gap-3 text-xs text-[var(--bp-muted)]">
              <span>
                {sentTotal} / {waEligible.length} terkirim
              </span>
              <span>{progress}%</span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={waEligible.length}
              aria-valuenow={sentTotal}
              aria-label="Progres pengiriman WhatsApp"
              className="mt-1 h-3 overflow-hidden rounded-full bg-[var(--bp-stub)]"
            >
              <div
                className="h-full bg-[var(--bp-deep)] transition-[width]"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-[var(--bp-muted)]">
              {remainingCount > 0
                ? `Sisa antrean: ${remainingCount} tamu belum dikirim yang punya nomor WA.`
                : "Antrean selesai."}
              {skippedIds.size > 0 ? ` · ${skippedIds.size} dilewati` : ""}
            </p>
          </div>

          {active ? (
            <article key={active.id} className="rounded-xl border border-[var(--bp-line)] bg-[var(--bp-paper)] p-4">
              <p className="bp-label">Tamu aktif</p>
              <h3 className="mt-1 break-words font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em]">
                {guestDisplayName(active.title, active.name)}
              </h3>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-[var(--bp-muted)]">WhatsApp</dt>
                  <dd className="break-all font-medium">{activePhone ?? "Tidak valid"}</dd>
                </div>
                <div>
                  <dt className="text-[var(--bp-muted)]">Kategori</dt>
                  <dd className="font-medium">{activeCategory}</dd>
                </div>
                <div>
                  <dt className="text-[var(--bp-muted)]">Kursi</dt>
                  <dd className="font-medium">{active.seats} orang</dd>
                </div>
              </dl>
              <p className="mt-2 break-all text-xs text-[var(--bp-muted)]">{activeLink}</p>

              <div className="mt-3 rounded-lg border border-[var(--bp-line)] bg-[var(--bp-paper-bright)] p-3">
                <p className="bp-label">Pratinjau pesan</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[var(--bp-ink)]">
                  {activeMessage}
                </p>
              </div>

              {error ? (
                <p role="alert" className="mt-3 text-sm text-[var(--bp-danger-strong)]">
                  {error}
                </p>
              ) : null}
              {blockedUrl ? (
                <p className="mt-2 text-xs text-[var(--bp-muted)]">
                  Popup diblokir browser.{" "}
                  <a
                    href={blockedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-medium text-[var(--bp-gold-text)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
                  >
                    Buka WhatsApp untuk tamu ini
                  </a>
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || !canEdit || !activePhone}
                  onClick={() => void sendAndMark()}
                  className="bp-button min-h-12 flex-1 px-5 text-sm sm:flex-none"
                >
                  {busy ? "Menandai & menyiapkan…" : "Kirim WA & Tandai Terkirim"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={skip}
                  className="bp-button bp-button--ghost"
                >
                  Lewati
                </button>
              </div>
            </article>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--bp-line-strong)] p-5 text-sm text-[var(--bp-muted)]">
              {queue.some((guest) => guest.delivery === "belum_dikirim")
                ? "Semua tamu di antrean sudah diproses."
                : "Tidak ada tamu berstatus belum dikirim yang punya nomor WhatsApp."}
            </div>
          )}
        </>
      )}
    </section>
  );
}
