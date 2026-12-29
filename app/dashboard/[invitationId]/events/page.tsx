import { requireMembership } from "@/lib/dashboard/guard";
import { createServerClient } from "@/lib/supabase/server";
import type { EventRecord } from "./events-manager";
import { EventsManager } from "./events-manager";

const EVENT_FIELDS =
  "id, kind, title, starts_at, ends_at, venue_name, address, maps_url, maps_lat, maps_lng, sort_order, is_active";

export default async function EventsPage({
  params,
}: {
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;
  const { role } = await requireMembership(invitationId);

  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("events")
    .select(EVENT_FIELDS)
    .eq("invitation_id", invitationId)
    .order("sort_order", { ascending: true })
    .order("starts_at", { ascending: true });

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="rounded-[10px] border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]">
          Gagal memuat acara. Coba muat ulang halaman.
        </p>
      ) : null}
      <EventsManager
        invitationId={invitationId}
        events={(data ?? []) as EventRecord[]}
        canEdit={role !== "viewer"}
      />
    </div>
  );
}