import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
import {
  ATTENDANCE_FILTERS,
  ATTENDANCE_LABELS,
  activeRsvpRows,
  formatJakartaDateTime,
  isAttendanceFilter,
} from "@/lib/dashboard/rsvp-utils";
import { normalizeWhatsAppPhone } from "@/lib/dashboard/guest-utils";
import { getDashboardBaseUrl } from "@/lib/dashboard/url";
import {
  parseWhatsappTemplates,
  renderTemplate,
  type WhatsappTemplates,
} from "@/lib/dashboard/whatsapp";
import { eventKindLabel } from "@/lib/invitation/format";
import { guestDisplayName } from "@/lib/invitation/guest-name";
import { createServerClient } from "@/lib/supabase/server";

interface EventInfo {
  id: string;
  kind: string;
  title: string;
  starts_at: string;
}

interface GuestSummaryRow {
  id: string;
  name: string;
  title: string;
  slug: string;
  phone: string | null;
  seats: number;
  delivery: string;
  first_opened_at: string | null;
}

interface RsvpRow {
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

interface EventStat {
  hadir: number;
  pax: number;
  tidakHadir: number;
  ragu: number;
  raguPax: number;
  total: number;
}

interface FollowUpSectionProps {
  guests: GuestSummaryRow[];
  invitationSlug: string;
  baseUrl: string;
  templates: WhatsappTemplates;
  couple: string;
}

function firstGuest(value: RsvpRow["guest"]): { name: string; title: string } | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function reminderWhatsappUrl(
  guest: GuestSummaryRow,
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

function FollowUpList({
  guests,
  invitationSlug,
  baseUrl,
  templates,
  couple,
}: FollowUpSectionProps) {
  return (
    <ul className="mt-3 divide-y divide-[var(--bp-line)] text-sm">
      {guests.map((guest) => {
        const waHref = reminderWhatsappUrl(
          guest,
          invitationSlug,
          baseUrl,
          templates,
          couple,
        );
        return (
          <li
            key={guest.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2.5"
          >
            <div>
              <p className="font-medium text-[var(--bp-ink)]">
                {guestDisplayName(guest.title, guest.name)}
              </p>
              <p className="text-xs text-[var(--bp-muted)]">
                Kuota {guest.seats} kursi · dibuka{" "}
                {guest.first_opened_at ? formatJakartaDateTime(guest.first_opened_at) : "—"}
              </p>
            </div>
            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="bp-button bp-button--ghost"
              >
                Ingatkan via WhatsApp
              </a>
            ) : (
              <span className="text-xs text-[var(--bp-muted)]">Tanpa nomor WA</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default async function RsvpDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ invitationId: string }>;
  searchParams: Promise<{ event?: string; attendance?: string; followup?: string }>;
}) {
  const { invitationId } = await params;
  await requireMembership(invitationId);

  const search = await searchParams;
  const eventFilter =
    search.event && search.event !== "semua" ? search.event : "semua";
  const attendanceFilter = isAttendanceFilter(search.attendance)
    ? (search.attendance as string)
    : "semua";
  const showAllFollowUp = search.followup === "semua";

  const supabase = await createServerClient();
  const [invitationResult, eventsResult, guestsResult, settingsResult] = await Promise.all([
    supabase
      .from("invitations")
      .select("id, slug, groom_nickname, bride_nickname, deleted_at")
      .eq("id", invitationId)
      .maybeSingle(),
    supabase
      .from("events")
      .select("id, kind, title, starts_at")
      .eq("invitation_id", invitationId)
      .order("sort_order", { ascending: true })
      .order("starts_at", { ascending: true }),
    supabase
      .from("guests")
      .select("id, name, title, slug, phone, seats, delivery, first_opened_at")
      .eq("invitation_id", invitationId)
      .is("deleted_at", null)
      .order("first_opened_at", { ascending: false }),
    supabase
      .from("invitation_settings")
      .select("whatsapp_templates")
      .eq("invitation_id", invitationId)
      .maybeSingle(),
  ]);

  const invitation = invitationResult.data as
    | {
        id: string;
        slug: string;
        groom_nickname: string;
        bride_nickname: string;
        deleted_at: string | null;
      }
    | null;
  if (invitationResult.error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  const events = (eventsResult.data ?? []) as EventInfo[];
  const guests = (guestsResult.data ?? []) as GuestSummaryRow[];
  const eventIds = events.map((event) => event.id);
  const couple = `${invitation.groom_nickname} & ${invitation.bride_nickname}`;
  const templates = parseWhatsappTemplates(
    (settingsResult.data as { whatsapp_templates: unknown } | null)?.whatsapp_templates,
  );

  let rows: RsvpRow[] = [];
  let rowsError: string | null = null;

  if (eventIds.length > 0) {
    const result = await supabase
      .from("rsvp")
      .select(
        "id, guest_id, event_id, attendance, pax_count, message, updated_at, guest:guests!inner(name, title, deleted_at)",
      )
      .in("event_id", eventIds)
      .is("guest.deleted_at", null)
      .order("updated_at", { ascending: false });

    if (!result.error) {
      rows = activeRsvpRows((result.data ?? []) as unknown as RsvpRow[]);
    } else {
      // PostgREST bisa menolak filter embedded; muat ulang tanpa filter lalu
      // saring di memori agar daftar RSVP tetap akurat.
      const fallback = await supabase
        .from("rsvp")
        .select(
          "id, guest_id, event_id, attendance, pax_count, message, updated_at, guest:guests(name, title, deleted_at)",
        )
        .in("event_id", eventIds)
        .order("updated_at", { ascending: false });
      if (fallback.error) rowsError = result.error.message;
      else rows = activeRsvpRows((fallback.data ?? []) as unknown as RsvpRow[]);
    }
  }

  const statsByEvent = new Map<string, EventStat>();
  for (const event of events) {
    statsByEvent.set(event.id, {
      hadir: 0,
      pax: 0,
      tidakHadir: 0,
      ragu: 0,
      raguPax: 0,
      total: 0,
    });
  }
  const respondedGuestIds = new Set<string>();
  for (const row of rows) {
    respondedGuestIds.add(row.guest_id);
    const stat = statsByEvent.get(row.event_id);
    if (!stat) continue;
    stat.total += 1;
    if (row.attendance === "hadir") {
      stat.hadir += 1;
      stat.pax += row.pax_count;
    } else if (row.attendance === "tidak_hadir") {
      stat.tidakHadir += 1;
    } else if (row.attendance === "ragu") {
      stat.ragu += 1;
      stat.raguPax += row.pax_count;
    }
  }

  // Corong konversi: Total Tamu → Terkirim/Dibuka → Dibuka → Sudah RSVP
  const totalGuests = guests.length;
  const sentGuests = guests.filter(
    (guest) => guest.delivery === "terkirim" || guest.delivery === "dibuka",
  ).length;
  const openedGuests = guests.filter((guest) => guest.first_opened_at !== null).length;
  const respondedCount = respondedGuestIds.size;
  const responseRate =
    totalGuests > 0 ? Math.round((respondedCount / totalGuests) * 100) : 0;

  // Daftar prioritas follow-up: tamu yang sudah membuka undangan namun belum RSVP
  const followUpGuests = guests.filter(
    (guest) => guest.first_opened_at !== null && !respondedGuestIds.has(guest.id),
  );
  const visibleFollowUp = showAllFollowUp ? followUpGuests : followUpGuests.slice(0, 15);

  const baseUrl = getDashboardBaseUrl();

  const eventById = new Map(events.map((event) => [event.id, event]));
  const filteredRows = rows.filter((row) => {
    if (eventFilter !== "semua" && row.event_id !== eventFilter) return false;
    if (attendanceFilter !== "semua" && row.attendance !== attendanceFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-[-0.03em]">
            RSVP
          </h1>
          <p className="mt-1 max-w-prose text-sm text-[var(--bp-muted)]">
            Ringkasan konfirmasi kehadiran per acara dan kesiapan katering.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link
            href={`/dashboard/${invitationId}/wishes`}
            className="bp-button bp-button--ghost"
          >
            Moderasi ucapan
          </Link>
          <a
            href={`/dashboard/${invitationId}/rsvp/export`}
            className="bp-button bp-button--ghost"
          >
            Export CSV
          </a>
        </div>
      </div>

      {rowsError ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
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
            const stat = statsByEvent.get(event.id) ?? {
              hadir: 0,
              pax: 0,
              tidakHadir: 0,
              ragu: 0,
              raguPax: 0,
              total: 0,
            };
            return (
              <li key={event.id} className="bp-panel p-5">
                <p className="bp-label">
                  {eventKindLabel(
                    event.kind === "akad" || event.kind === "lainnya" ? event.kind : "resepsi",
                  )}
                </p>
                <h2 className="mt-1 font-medium">{event.title}</h2>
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
          <FollowUpList
            guests={visibleFollowUp}
            invitationSlug={invitation.slug}
            baseUrl={baseUrl}
            templates={templates}
            couple={couple}
          />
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

      <form
        method="get"
        className="bp-panel flex flex-wrap items-end gap-3 p-4"
      >
        <div>
          <label htmlFor="filter-event" className="bp-label block">
            Acara
          </label>
          <select
            id="filter-event"
            name="event"
            defaultValue={eventFilter}
            className="bp-field mt-1"
          >
            <option value="semua">Semua acara</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-attendance" className="bp-label block">
            Kehadiran
          </label>
          <select
            id="filter-attendance"
            name="attendance"
            defaultValue={attendanceFilter}
            className="bp-field mt-1"
          >
            {ATTENDANCE_FILTERS.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="bp-button">
          Terapkan
        </button>
        <Link
          href={`/dashboard/${invitationId}/rsvp`}
          className="bp-button bp-button--ghost"
        >
          Reset
        </Link>
      </form>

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
