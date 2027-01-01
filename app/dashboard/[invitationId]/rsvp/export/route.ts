import { csvCell, csvDocument } from "@/lib/dashboard/csv";
import { requireMembership } from "@/lib/dashboard/guard";
import { ATTENDANCE_LABELS, activeRsvpRows, formatJakartaDateTime } from "@/lib/dashboard/rsvp-utils";
import { guestDisplayName } from "@/lib/invitation/guest-name";
import { createServerClient } from "@/lib/supabase/server";
import { readAllRows } from "@/lib/supabase/pagination";

interface RsvpRow {
  id: string;
  attendance: string;
  pax_count: number;
  message: string | null;
  updated_at: string;
  event_id: string;
  guest:
    | { name: string; title: string; deleted_at: string | null }
    | { name: string; title: string; deleted_at: string | null }[]
    | null;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ invitationId: string }> },
) {
  const { invitationId } = await params;
  await requireMembership(invitationId);

  const supabase = await createServerClient();
  const { data: invitationData } = await supabase
    .from("invitations")
    .select("id, slug")
    .eq("id", invitationId)
    .is("deleted_at", null)
    .maybeSingle();

  const invitation = invitationData as { id: string; slug: string } | null;
  if (!invitation) {
    return new Response("Undangan tidak ditemukan.", { status: 404 });
  }

  const { data: eventData, error: eventError } = await readAllRows((afterId, pageSize) => {
    const query = supabase.from("events")
      .select("id, title")
      .eq("invitation_id", invitationId)
      .order("id", { ascending: true })
      .limit(pageSize);
    return afterId === null ? query : query.gt("id", afterId);
  });
  if (eventError) {
    return new Response("Gagal membaca acara.", { status: 500 });
  }

  const events = (eventData ?? []) as { id: string; title: string }[];
  const eventTitles = new Map(events.map((event) => [event.id, event.title]));
  const eventIds = events.map((event) => event.id);

  let rows: RsvpRow[] = [];
  if (eventIds.length > 0) {
    const { data, error } = await readAllRows((afterId, pageSize) => {
      const query = supabase.from("rsvp")
        .select("id, attendance, pax_count, message, updated_at, event_id, guest:guests!inner(name, title, deleted_at)")
        .in("event_id", eventIds)
        .is("guest.deleted_at", null)
        .order("id", { ascending: true })
        .limit(pageSize);
      return afterId === null ? query : query.gt("id", afterId);
    });

    if (!error) {
      rows = activeRsvpRows((data ?? []) as unknown as RsvpRow[]);
    } else {
      // PostgREST bisa menolak filter embedded; muat ulang tanpa filter lalu
      // saring di memori agar ekspor tetap akurat, bukan gagal total.
      const fallback = await readAllRows((afterId, pageSize) => {
        const query = supabase.from("rsvp")
          .select("id, attendance, pax_count, message, updated_at, event_id, guest:guests(name, title, deleted_at)")
          .in("event_id", eventIds)
          .order("id", { ascending: true })
          .limit(pageSize);
        return afterId === null ? query : query.gt("id", afterId);
      });
      if (fallback.error) {
        return new Response("Gagal membaca RSVP.", { status: 500 });
      }
      rows = activeRsvpRows((fallback.data ?? []) as unknown as RsvpRow[]);
    }
  }

  rows.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || a.id.localeCompare(b.id));
  const lines = ["tamu,acara,kehadiran,jumlah,pesan,waktu"];
  for (const row of rows) {
    const guestValue = Array.isArray(row.guest) ? (row.guest[0] ?? null) : row.guest;
    const guestName = guestValue
      ? guestDisplayName(guestValue.title, guestValue.name)
      : "Tamu dihapus";
    lines.push(
      [
        csvCell(guestName),
        csvCell(eventTitles.get(row.event_id) ?? "—"),
        csvCell(ATTENDANCE_LABELS[row.attendance] ?? row.attendance),
        csvCell(String(row.pax_count)),
        csvCell(row.message ?? ""),
        csvCell(formatJakartaDateTime(row.updated_at)),
      ].join(","),
    );
  }

  return new Response(csvDocument(lines), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rsvp-${invitation.slug}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
