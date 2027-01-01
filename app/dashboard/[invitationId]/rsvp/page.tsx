import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
import {
  activeRsvpRows,
  isAttendanceFilter,
} from "@/lib/dashboard/rsvp-utils";
import { getDashboardBaseUrl } from "@/lib/dashboard/url";
import {
  parseWhatsappTemplates,
} from "@/lib/dashboard/whatsapp";
import { createServerClient } from "@/lib/supabase/server";
import { readAllRows } from "@/lib/supabase/pagination";
import {
  RsvpClient,
  type RsvpEventInfo,
  type RsvpEventStat,
  type RsvpGuestSummaryRow,
  type RsvpTableRow,
} from "./rsvp-client";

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
    readAllRows((afterId, pageSize) => {
      const query = supabase.from("events")
        .select("id, kind, title, starts_at, sort_order")
        .eq("invitation_id", invitationId)
        .order("id", { ascending: true })
        .limit(pageSize);
      return afterId === null ? query : query.gt("id", afterId);
    }),
    readAllRows((afterId, pageSize) => {
      const query = supabase.from("guests")
        .select("id, name, title, slug, phone, seats, delivery, first_opened_at")
        .eq("invitation_id", invitationId)
        .is("deleted_at", null)
        .order("id", { ascending: true })
        .limit(pageSize);
      return afterId === null ? query : query.gt("id", afterId);
    }),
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

  const events = ((eventsResult.data ?? []) as (RsvpEventInfo & { sort_order: number })[])
    .sort((a, b) => a.sort_order - b.sort_order || Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.id.localeCompare(b.id));
  const guests = ((guestsResult.data ?? []) as RsvpGuestSummaryRow[]).sort((a, b) => {
    if (a.first_opened_at === null && b.first_opened_at !== null) return -1;
    if (b.first_opened_at === null && a.first_opened_at !== null) return 1;
    return Date.parse(b.first_opened_at ?? "") - Date.parse(a.first_opened_at ?? "") || a.id.localeCompare(b.id);
  });
  const eventIds = events.map((event) => event.id);
  const couple = `${invitation.groom_nickname} & ${invitation.bride_nickname}`;
  const templates = parseWhatsappTemplates(
    (settingsResult.data as { whatsapp_templates: unknown } | null)?.whatsapp_templates,
  );

  let rows: RsvpTableRow[] = [];
  let rowsError: string | null = guestsResult.error?.message ?? eventsResult.error?.message ?? null;

  if (eventIds.length > 0) {
    const result = await readAllRows((afterId, pageSize) => {
      const query = supabase.from("rsvp")
        .select(
          "id, guest_id, event_id, attendance, pax_count, message, updated_at, guest:guests!inner(name, title, deleted_at)",
        )
        .in("event_id", eventIds)
        .is("guest.deleted_at", null)
        .order("id", { ascending: true })
        .limit(pageSize);
      return afterId === null ? query : query.gt("id", afterId);
    });

    if (!result.error) {
      rows = activeRsvpRows((result.data ?? []) as unknown as RsvpTableRow[]);
    } else {
      // PostgREST bisa menolak filter embedded; muat ulang tanpa filter lalu
      // saring di memori agar daftar RSVP tetap akurat.
      const fallback = await readAllRows((afterId, pageSize) => {
        const query = supabase.from("rsvp")
          .select(
            "id, guest_id, event_id, attendance, pax_count, message, updated_at, guest:guests(name, title, deleted_at)",
          )
          .in("event_id", eventIds)
          .order("id", { ascending: true })
          .limit(pageSize);
        return afterId === null ? query : query.gt("id", afterId);
      });
      if (fallback.error) rowsError = result.error.message;
      else rows = activeRsvpRows((fallback.data ?? []) as unknown as RsvpTableRow[]);
    }
  }

  rows.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || a.id.localeCompare(b.id));
  const statsByEvent: Record<string, RsvpEventStat> = {};
  for (const event of events) {
    statsByEvent[event.id] = {
      hadir: 0,
      pax: 0,
      tidakHadir: 0,
      ragu: 0,
      raguPax: 0,
      total: 0,
    };
  }
  const respondedGuestIds = new Set<string>();
  for (const row of rows) {
    respondedGuestIds.add(row.guest_id);
    const stat = statsByEvent[row.event_id];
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

  return (
    <div className="space-y-6">
      <header className="bp-sec-head">
        <div className="min-w-0">
          <p className="bp-label">Manifest RSVP</p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-[-0.015em]">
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
      </header>

      <RsvpClient
        invitationId={invitationId}
        invitationSlug={invitation.slug}
        events={events}
        rows={rows}
        statsByEvent={statsByEvent}
        totalGuests={totalGuests}
        sentGuests={sentGuests}
        openedGuests={openedGuests}
        respondedCount={respondedCount}
        responseRate={responseRate}
        followUpGuests={followUpGuests}
        visibleFollowUp={visibleFollowUp}
        showAllFollowUp={showAllFollowUp}
        initialEventFilter={eventFilter}
        initialAttendanceFilter={attendanceFilter}
        baseUrl={baseUrl}
        templates={templates}
        couple={couple}
        rowsError={rowsError}
      />
    </div>
  );
}
