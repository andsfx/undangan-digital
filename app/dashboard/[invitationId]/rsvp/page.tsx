import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
import {
  ATTENDANCE_FILTERS,
  ATTENDANCE_LABELS,
  formatJakartaDateTime,
  isAttendanceFilter,
} from "@/lib/dashboard/rsvp-utils";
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
  guest: { name: string; title: string } | { name: string; title: string }[] | null;
}

interface EventStat {
  hadir: number;
  pax: number;
  tidakHadir: number;
  ragu: number;
  total: number;
}

function firstGuest(
  value: RsvpRow["guest"],
): { name: string; title: string } | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function normalizeWhatsappNumber(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return null;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

function reminderWhatsappUrl(
  guest: GuestSummaryRow,
  invitationSlug: string,
  baseUrl: string,
): string | null {
  const waNumber = normalizeWhatsappNumber(guest.phone);
  if (!waNumber) return null;
  const name = guestDisplayName(guest.title, guest.name);
  const link = `${baseUrl.replace(/\/+$/, "")}/${invitationSlug}/${guest.slug}`;
  const text = `Halo ${name}, terima kasih sudah membuka undangan pernikahan kami. Mohon kesediaannya mengonfirmasi kehadiran (RSVP) melalui tautan berikut agar kami bisa menyiapkan kursi dengan baik: ${link}`;
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
}

export default async function RsvpDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ invitationId: string }>;
  searchParams: Promise<{ event?: string; attendance?: string }>;
}) {
  const { invitationId } = await params;
  await requireMembership(invitationId);

  const search = await searchParams;
  const eventFilter =
    search.event && search.event !== "semua" ? search.event : "semua";
  const attendanceFilter = isAttendanceFilter(search.attendance)
    ? (search.attendance as string)
    : "semua";

  const supabase = await createServerClient();
  const [invitationResult, eventsResult, guestsResult] = await Promise.all([
    supabase
      .from("invitations")
      .select("id, slug, deleted_at")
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
  ]);

  const invitation = invitationResult.data as
    | { id: string; slug: string; deleted_at: string | null }
    | null;
  if (invitationResult.error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  const events = (eventsResult.data ?? []) as EventInfo[];
  const guests = (guestsResult.data ?? []) as GuestSummaryRow[];
  const eventIds = events.map((event) => event.id);

  let rows: RsvpRow[] = [];
  let rowsError: string | null = null;

  if (eventIds.length > 0) {
    const result = await supabase
      .from("rsvp")
      .select("id, guest_id, event_id, attendance, pax_count, message, updated_at, guest:guests(name, title)")
      .in("event_id", eventIds)
      .order("updated_at", { ascending: false });

    if (result.error) rowsError = result.error.message;
    else rows = (result.data ?? []) as unknown as RsvpRow[];
  }

  const statsByEvent = new Map<string, EventStat>();
  for (const event of events) {
    statsByEvent.set(event.id, { hadir: 0, pax: 0, tidakHadir: 0, ragu: 0, total: 0 });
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

  const baseUrl =
    process.env.NEXT_PUBLIC_BASE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000");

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
          <h1 className="text-2xl font-semibold tracking-tight">RSVP</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Ringkasan konfirmasi kehadiran per acara dan kesiapan katering.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link
            href={`/dashboard/${invitationId}/wishes`}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-neutral-300 px-3 font-medium text-neutral-700 transition hover:bg-neutral-100"
          >
            Moderasi ucapan
          </Link>
          <a
            href={`/dashboard/${invitationId}/rsvp/export`}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-neutral-300 px-3 font-medium text-neutral-700 transition hover:bg-neutral-100"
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
        <section
          aria-label="Corong konversi tamu"
          className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-medium">Corong konversi tamu</h2>
            <span className="text-xs font-medium text-neutral-600">
              Tingkat respons: {responseRate}% ({respondedCount} dari {totalGuests} tamu)
            </span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div className="rounded-xl bg-neutral-50 p-3">
              <dt className="text-xs text-neutral-600">Total tamu</dt>
              <dd className="mt-1 text-lg font-semibold">{totalGuests}</dd>
            </div>
            <div className="rounded-xl bg-neutral-50 p-3">
              <dt className="text-xs text-neutral-600">Sudah dikirim</dt>
              <dd className="mt-1 text-lg font-semibold">{sentGuests}</dd>
            </div>
            <div className="rounded-xl bg-neutral-50 p-3">
              <dt className="text-xs text-neutral-600">Sudah dibuka</dt>
              <dd className="mt-1 text-lg font-semibold">{openedGuests}</dd>
            </div>
            <div className="rounded-xl bg-neutral-50 p-3">
              <dt className="text-xs text-neutral-600">Sudah RSVP</dt>
              <dd className="mt-1 text-lg font-semibold">{respondedCount}</dd>
            </div>
          </dl>
        </section>
      ) : null}

      {events.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-neutral-300 bg-white p-6 text-sm text-neutral-600">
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
              total: 0,
            };
            return (
              <li
                key={event.id}
                className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
              >
                <p className="text-xs uppercase tracking-wide text-neutral-600">
                  {eventKindLabel(
                    event.kind === "akad" || event.kind === "lainnya" ? event.kind : "resepsi",
                  )}
                </p>
                <h2 className="mt-1 font-medium">{event.title}</h2>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-neutral-500">Hadir</dt>
                    <dd className="font-medium">
                      {stat.hadir} tamu · {stat.pax} pax
                    </dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Tidak hadir</dt>
                    <dd className="font-medium">{stat.tidakHadir}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Ragu</dt>
                    <dd className="font-medium">{stat.ragu}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Total respons</dt>
                    <dd className="font-medium">{stat.total}</dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>
      )}

      {followUpGuests.length > 0 ? (
        <section
          aria-label="Tamu sudah membuka undangan namun belum RSVP"
          className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-medium">
                Sudah buka tapi belum RSVP ({followUpGuests.length})
              </h2>
              <p className="mt-0.5 text-xs text-neutral-600">
                Prioritas follow-up menjelang H-3 agar jumlah kursi dan katering akurat.
              </p>
            </div>
          </div>
          <ul className="mt-3 divide-y divide-neutral-100 text-sm">
            {followUpGuests.slice(0, 15).map((guest) => {
              const waHref = reminderWhatsappUrl(guest, invitation.slug, baseUrl);
              return (
                <li
                  key={guest.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <p className="font-medium">
                      {guestDisplayName(guest.title, guest.name)}
                    </p>
                    <p className="text-xs text-neutral-600">
                      Kuota {guest.seats} kursi · dibuka{" "}
                      {guest.first_opened_at ? formatJakartaDateTime(guest.first_opened_at) : "—"}
                    </p>
                  </div>
                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center rounded-lg border border-neutral-300 px-3 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100"
                    >
                      Ingatkan via WhatsApp
                    </a>
                  ) : (
                    <span className="text-xs text-neutral-500">Tanpa nomor WA</span>
                  )}
                </li>
              );
            })}
          </ul>
          {followUpGuests.length > 15 ? (
            <p className="mt-2 text-xs text-neutral-600">
              Menampilkan 15 tamu terbaru dari {followUpGuests.length} tamu yang belum RSVP.
            </p>
          ) : null}
        </section>
      ) : null}

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm"
      >
        <div>
          <label htmlFor="filter-event" className="block text-sm font-medium text-neutral-800">
            Acara
          </label>
          <select
            id="filter-event"
            name="event"
            defaultValue={eventFilter}
            className="mt-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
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
          <label htmlFor="filter-attendance" className="block text-sm font-medium text-neutral-800">
            Kehadiran
          </label>
          <select
            id="filter-attendance"
            name="attendance"
            defaultValue={attendanceFilter}
            className="mt-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
          >
            {ATTENDANCE_FILTERS.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700"
        >
          Terapkan
        </button>
        <Link
          href={`/dashboard/${invitationId}/rsvp`}
          className="text-sm text-neutral-600 underline underline-offset-4"
        >
          Reset
        </Link>
      </form>

      {filteredRows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-neutral-300 bg-white p-6 text-sm text-neutral-600">
          {rows.length === 0
            ? "Belum ada respons RSVP untuk undangan ini."
            : "Tidak ada respons yang cocok dengan filter ini."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th scope="col" className="px-3 py-2">Tamu</th>
                <th scope="col" className="px-3 py-2">Acara</th>
                <th scope="col" className="px-3 py-2">Kehadiran</th>
                <th scope="col" className="px-3 py-2">Jumlah</th>
                <th scope="col" className="px-3 py-2">Pesan</th>
                <th scope="col" className="px-3 py-2">Waktu (WIB)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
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
                    <td className="max-w-xs px-3 py-2 whitespace-pre-wrap break-words text-neutral-700">
                      {row.message ?? "—"}
                    </td>
                    <td className="px-3 py-2 text-neutral-600">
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