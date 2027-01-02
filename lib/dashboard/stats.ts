import type { ServerSupabaseClient } from "../supabase/server";
import { readAllRows } from "../supabase/pagination";

export interface InvitationStats {
  nextEvent: string | null;
  guestCount: number;
  rsvpCount: number;
}

/** Do not display partial totals when a later API page fails. */
export async function loadDashboardStats(supabase: ServerSupabaseClient, invitationIds: string[]) {
  const stats = new Map<string, InvitationStats>();
  if (invitationIds.length === 0) return { data: stats, error: null };

  const [events, guests, answers] = await Promise.all([
    readAllRows((afterId, pageSize) => {
      const query = supabase.from("events").select("id, invitation_id, starts_at")
        .in("invitation_id", invitationIds).eq("is_active", true).order("id").limit(pageSize);
      return afterId === null ? query : query.gt("id", afterId);
    }),
    readAllRows((afterId, pageSize) => {
      const query = supabase.from("guests").select("id, invitation_id")
        .in("invitation_id", invitationIds).is("deleted_at", null).order("id").limit(pageSize);
      return afterId === null ? query : query.gt("id", afterId);
    }),
    readAllRows((afterId, pageSize) => {
      const query = supabase.from("rsvp").select("id, guest_id, guest:guests!inner(invitation_id, deleted_at)")
        .in("guest.invitation_id", invitationIds).is("guest.deleted_at", null).order("id").limit(pageSize);
      return afterId === null ? query : query.gt("id", afterId);
    }),
  ]);
  const error = events.error ?? guests.error ?? answers.error;
  if (error) return { data: null, error };

  for (const id of invitationIds) stats.set(id, { nextEvent: null, guestCount: 0, rsvpCount: 0 });
  for (const event of events.data ?? []) {
    const summary = stats.get(event.invitation_id);
    if (summary && (summary.nextEvent === null || Date.parse(event.starts_at) < Date.parse(summary.nextEvent))) {
      summary.nextEvent = event.starts_at;
    }
  }
  for (const guest of guests.data ?? []) {
    const summary = stats.get(guest.invitation_id);
    if (summary) summary.guestCount += 1;
  }

  // A guest may answer for several events; count that guest once.
  const seen = new Set<string>();
  for (const answer of answers.data ?? []) {
    const guest = (Array.isArray(answer.guest) ? answer.guest[0] : answer.guest) as { invitation_id: string; deleted_at: string | null } | null;
    if (!guest || guest.deleted_at !== null) continue;
    const summary = stats.get(guest.invitation_id);
    const identity = `${guest.invitation_id}:${answer.guest_id}`;
    if (summary && !seen.has(identity)) {
      seen.add(identity);
      summary.rsvpCount += 1;
    }
  }
  return { data: stats, error: null };
}
