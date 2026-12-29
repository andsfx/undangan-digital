"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { normalizeWhatsAppPhone } from "@/lib/dashboard/guest-utils";
import { filterRsvpRows } from "@/lib/dashboard/list-filters";
import {
  ATTENDANCE_FILTERS,
  ATTENDANCE_LABELS,
  formatJakartaDateTime,
} from "@/lib/dashboard/rsvp-utils";
import {
  renderTemplate,
  type WhatsappTemplates,
} from "@/lib/dashboard/whatsapp";
import { eventKindLabel } from "@/lib/invitation/format";
import { guestDisplayName } from "@/lib/invitation/guest-name";

export interface RsvpEventInfo {
  id: string;
  kind: string;
  title: string;
  starts_at: string;
}

export interface RsvpGuestSummaryRow {
  id: string;
  name: string;
  title: string;
  slug: string;
  phone: string | null;
  seats: number;
  delivery: string;
  first_opened_at: string | null;
}

export interface RsvpTableRow {
  id: string;
  guest_id: string;
  event_id: string;
  attendance: string;
  pax_count: number;
  message: string | null;
  updated_at: string;
  guest:
    | { name: string; title: string; deleted_at: string | null }
    | { name: string; title: string; deleted_at: string | null }[]
    | null;
}

export interface RsvpEventStat {
  hadir: number;
  pax: number;
  tidakHadir: number;
  ragu: number;
  raguPax: number;
  total: number;
}

const EMPTY_STAT: RsvpEventStat = {
  hadir: 0,
  pax: 0,
  tidakHadir: 0,
  ragu: 0,
  raguPax: 0,
  total: 0,
};

function firstGuest(
  value: RsvpTableRow["guest"],
): { name: string; title: string } | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function reminderWhatsappUrl(
  guest: RsvpGuestSummaryRow,
  invitationSlug: string,
  baseUrl: string,
  templates: WhatsappTemplates,
  couple: string,
): string | null {
  const waNumber = guest.phone ? normalizeWhatsAppPhone(guest.phone) : null;
  if (!waNumber) return null;
  const link = `${baseUrl.replace(/\/+$/, "")}/${invitationSlug}/${guest.slug}`;
  const text = renderTemplate(templates.reminder, {
    nama: guestDisplayName(guest.title, guest.name),
    mempelai: couple,
    link,
  });
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
}

export function RsvpClient({
  invitationId,
  invitationSlug,
  events,
  rows,
  statsByEvent,
  totalGuests,
  sentGuests,
  openedGuests,
  respondedCount,
  responseRate,
  followUpGuests,
  visibleFollowUp,
  showAllFollowUp,
  initialEventFilter,
  initialAttendanceFilter,
  baseUrl,
  templates,
  couple,
  rowsError,
}: {
  invitationId: string;
  invitationSlug: string;
  events: RsvpEventInfo[];
  rows: RsvpTableRow[];
  statsByEvent: Record<string, RsvpEventStat>;
  totalGuests: number;
  sentGuests: number;
  openedGuests: number;
  respondedCount: number;
  responseRate: number;
  followUpGuests: RsvpGuestSummaryRow[];
  visibleFollowUp: RsvpGuestSummaryRow[];
  showAllFollowUp: boolean;
  initialEventFilter: string;
  initialAttendanceFilter: string;
  baseUrl: string;
  templates: WhatsappTemplates;
  couple: string;
  rowsError: string | null;
}) {
  const [eventFilter, setEventFilter] = useState(initialEventFilter);
  const [attendanceFilter, setAttendanceFilter] = useState(initialAttendanceFilter);
  const [query, setQuery] = useState("");
  const [remindedIds, setRemindedIds] = useState<Set<string>>(new Set());

  function syncUrl(nextEvent: string, nextAttendance: string) {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (nextEvent === "semua") params.delete("event");
    else params.set("event", nextEvent);
    if (nextAttendance === "semua") params.delete("attendance");
    else params.set("attendance", nextAttendance);
    const search = params.toString();
    const url = `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`;
    window.history.replaceState(window.history.state, "", url);
  }

  function changeEvent(next: string) {
    setEventFilter(next);
    syncUrl(next, attendanceFilter);
  }

  function changeAttendance(next: string) {
    setAttendanceFilter(next);
    syncUrl(eventFilter, next);
  }

  function toggleEventCard(eventId: string) {
    changeEvent(eventFilter === eventId ? "semua" : eventId);
  }

  function markReminded(guestId: string) {
    setRemindedIds((current) => {
      if (current.has(guestId)) return current;
      const next = new Set(current);
      next.add(guestId);
      return next;
    });
  }

  const filteredRows = useMemo(
    () =>
      filterRsvpRows(rows, {
        eventId: eventFilter,
        attendance: attendanceFilter,
        query,
      }),
    [rows, eventFilter, attendanceFilter, query],
  );

  const eventById = useMemo(
    () => new Map(events.map((event) => [event.id, event])),
    [events],
  );

  return (
    <div className="space-y-6">
      {rowsError ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          Gagal memuat RSVP. Coba muat ulang halaman.
        </p>
      ) : null}

      {totalGuests > 0 ? (
        <section aria-label="Corong konversi tamu" className="bp-panel p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-xl tracking-[-0.02em]">
              Corong konversi tamu
            </h2>
            <span className="text-xs font-medium text-[var(--bp-muted)]">
              Tingkat respons: {responseRate}% ({respondedCount} dari {totalGuests} tamu)
            </span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div className="rounded-xl bg-[var(--bp-stub)] p-3">
              <dt className="bp-label">Total tamu</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">{totalGuests}</dd>
            </div>
            <div className="rounded-xl bg-[var(--bp-stub)] p-3">
              <dt className="bp-label">Sudah dikirim</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">{sentGuests}</dd>
            </div>
            <div className="rounded-xl bg-[var(--bp-stub)] p-3">
              <dt className="bp-label">Sudah dibuka</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">{openedGuests}</dd>
            </div>
            <div className="rounded-xl bg-[var(--bp-stub)] p-3">
              <dt className="bp-label">Sudah RSVP</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">{respondedCount}</dd>
            </div>
          </dl>
        </section>
      ) : null}

      {events.length === 0 ? (
        <p className="bp-panel p-6 text-sm text-[var(--bp-muted)]">
          Belum ada acara. RSVP muncul setelah acara dibuat dan tamu mengisi formulir.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {events.map((event) => {
            const stat = statsByEvent[event.id] ?? EMPTY_STAT;
            const active = eventFilter === event.id;
            return (
              <li
                key={event.id}
                className={`bp-panel relative p-5 transition-colors ${
                  active ? "bp-panel--active" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleEventCard(event.id)}
                  aria-pressed={active}
                  aria-label={
                    active
                      ? `Tampilkan semua acara (saat ini memfilter ${event.title})`
                      : `Filter respons untuk ${event.title}`
                  }
                  className="absolute inset-0 rounded-[14px]"
                />
                <div className="pointer-events-none relative">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="bp-label">
                        {eventKindLabel(
                          event.kind === "akad" || event.kind === "lainnya"
                            ? event.kind
                            : "resepsi",
                        )}
                      </p>
                      <h2 className="mt-1 font-medium">{event.title}</h2>
                    </div>
                    {active ? (
                      <span className="shrink-0 rounded-full border border-[var(--bp-teal)] px-2 py-0.5 text-[0.6875rem] font-medium text-[var(--bp-teal)]">
                        Difilter
                      </span>
                    ) : null}
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-[var(--bp-muted)]">Hadir</dt>
                      <dd className="font-medium">
                        {stat.hadir} tamu · {stat.pax} pax
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--bp-muted)]">Ragu</dt>
                      <dd className="font-medium">
                        {stat.ragu} tamu · estimasi {stat.raguPax} pax
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--bp-muted)]">Tidak hadir</dt>
                      <dd className="font-medium">{stat.tidakHadir}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--bp-muted)]">Total respons</dt>
                      <dd className="font-medium">{stat.total}</dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-xs text-[var(--bp-muted)]">
                    Potensi katering: {stat.pax + stat.raguPax} pax ({stat.pax} pasti +{" "}
                    {stat.raguPax} estimasi ragu).
                  </p>
                  <p className="mt-2 text-xs font-medium text-[var(--bp-teal)]">
                    {active ? "Klik untuk menampilkan semua acara" : "Klik untuk memfilter respons acara ini"}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {followUpGuests.length > 0 ? (
        <section
          aria-label="Tamu sudah membuka undangan namun belum RSVP"
          className="bp-panel p-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-xl tracking-[-0.02em]">
                Sudah buka tapi belum RSVP ({followUpGuests.length})
              </h2>
              <p className="mt-0.5 text-xs text-[var(--bp-muted)]">
                Prioritas follow-up menjelang H-3 agar jumlah kursi dan katering akurat.
              </p>
            </div>
            <Link
              href={`/dashboard/${invitationId}/guests?status=opened_no_rsvp`}
              className="bp-button bp-button--ghost"
            >
              Lihat di tab Tamu
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-[var(--bp-line)] text-sm">
            {visibleFollowUp.map((guest) => {
              const waHref = reminderWhatsappUrl(
                guest,
                invitationSlug,
                baseUrl,
                templates,
                couple,
              );
              const reminded = remindedIds.has(guest.id);
              return (
                <li
                  key={guest.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <p className="flex flex-wrap items-center gap-2 font-medium text-[var(--bp-ink)]">
                      <span>{guestDisplayName(guest.title, guest.name)}</span>
                      {reminded ? (
                        <span className="rounded-full border border-[var(--bp-line-strong)] bg-[var(--bp-stub)] px-2 py-0.5 text-[0.6875rem] font-medium text-[var(--bp-muted)]">
                          Baru diingatkan
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-[var(--bp-muted)]">
                      Kuota {guest.seats} kursi · dibuka{" "}
                      {guest.first_opened_at
                        ? formatJakartaDateTime(guest.first_opened_at)
                        : "—"}
                    </p>
                  </div>
                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markReminded(guest.id)}
                      className="bp-button bp-button--ghost"
                    >
                      {reminded ? "Ingatkan lagi" : "Ingatkan via WhatsApp"}
                    </a>
                  ) : (
                    <span className="text-xs text-[var(--bp-muted)]">Tanpa nomor WA</span>
                  )}
                </li>
              );
            })}
          </ul>
          {followUpGuests.length > 15 ? (
            <div className="mt-3">
              {showAllFollowUp ? (
                <Link
                  href={`/dashboard/${invitationId}/rsvp`}
                  className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--bp-teal)] underline underline-offset-4"
                >
                  Tampilkan lebih sedikit
                </Link>
              ) : (
                <Link
                  href={`/dashboard/${invitationId}/rsvp?followup=semua`}
                  className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--bp-teal)] underline underline-offset-4"
                >
                  Tampilkan semua {followUpGuests.length} tamu
                </Link>
              )}
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="bp-panel flex flex-wrap items-end gap-3 p-4">
        <div className="w-full sm:w-auto">
          <label htmlFor="filter-event" className="bp-label block">
            Acara
          </label>
          <select
            id="filter-event"
            value={eventFilter}
            onChange={(event) => changeEvent(event.target.value)}
            className="bp-field mt-1 sm:min-w-44"
          >
            <option value="semua">Semua acara</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title}
              </option>
            ))}
          </select>
        </div>
        <div className="w-full sm:w-auto">
          <label htmlFor="filter-attendance" className="bp-label block">
            Kehadiran
          </label>
          <select
            id="filter-attendance"
            value={attendanceFilter}
            onChange={(event) => changeAttendance(event.target.value)}
            className="bp-field mt-1 sm:min-w-40"
          >
            {ATTENDANCE_FILTERS.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0 flex-1 basis-56">
          <label htmlFor="filter-rsvp-query" className="bp-label block">
            Cari tamu atau pesan
          </label>
          <input
            id="filter-rsvp-query"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nama tamu atau isi pesan"
            className="bp-field mt-1"
          />
        </div>
        {eventFilter !== "semua" || attendanceFilter !== "semua" || query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setEventFilter("semua");
              setAttendanceFilter("semua");
              syncUrl("semua", "semua");
            }}
            className="bp-button bp-button--ghost"
          >
            Reset
          </button>
        ) : null}
      </div>

      {filteredRows.length === 0 ? (
        <p className="bp-panel p-6 text-sm text-[var(--bp-muted)]">
          {rows.length === 0
            ? "Belum ada respons RSVP untuk undangan ini."
            : "Tidak ada respons yang cocok dengan filter ini."}
        </p>
      ) : (
        <div className="bp-panel overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-[var(--bp-stub)] text-left text-xs uppercase tracking-wide text-[var(--bp-muted)]">
              <tr>
                <th scope="col" className="px-3 py-2">Tamu</th>
                <th scope="col" className="px-3 py-2">Acara</th>
                <th scope="col" className="px-3 py-2">Kehadiran</th>
                <th scope="col" className="px-3 py-2">Jumlah</th>
                <th scope="col" className="px-3 py-2">Pesan</th>
                <th scope="col" className="px-3 py-2">Waktu (WIB)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bp-line)]">
              {filteredRows.map((row) => {
                const guest = firstGuest(row.guest);
                const event = eventById.get(row.event_id);
                return (
                  <tr key={row.id} className="align-top">
                    <td className="px-3 py-2">
                      {guest ? guestDisplayName(guest.title, guest.name) : "Tamu dihapus"}
                    </td>
                    <td className="px-3 py-2">{event?.title ?? "—"}</td>
                    <td className="px-3 py-2">
                      {ATTENDANCE_LABELS[row.attendance] ?? row.attendance}
                    </td>
                    <td className="px-3 py-2">{row.pax_count}</td>
                    <td className="max-w-xs px-3 py-2 whitespace-pre-wrap break-words text-[var(--bp-muted)]">
                      {row.message ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-[var(--bp-muted)]">
                      {formatJakartaDateTime(row.updated_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
