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

interface RsvpRow {
  id: string;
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
  const [invitationResult, eventsResult] = await Promise.all([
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
  ]);

  const invitation = invitationResult.data as
    | { id: string; slug: string; deleted_at: string | null }
    | null;
  if (invitationResult.error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  const events = (eventsResult.data ?? []) as EventInfo[];
  const eventIds = events.map((event) => event.id);

  let rows: RsvpRow[] = [];
  let rowsError: string | null = null;

  if (eventIds.length > 0) {
    const result = await supabase
      .from("rsvp")
      .select("id, event_id, attendance, pax_count, message, updated_at, guest:guests(name, title)")
      .in("event_id", eventIds)
      .order("updated_at", { ascending: false });

    if (result.error) rowsError = result.error.message;
    else rows = (result.data ?? []) as unknown as RsvpRow[];
  }

  const statsByEvent = new Map<string, EventStat>();
  for (const event of events) {
    statsByEvent.set(event.id, { hadir: 0, pax: 0, tidakHadir: 0, ragu: 0, total: 0 });
  }
  for (const row of rows) {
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
            Ringkasan konfirmasi kehadiran per acara.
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