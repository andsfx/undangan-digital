import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
import { isGuestFilter, type GuestFilterValue } from "@/lib/dashboard/guest-utils";
import { parseWhatsappTemplates } from "@/lib/dashboard/whatsapp";
import { createServerClient } from "@/lib/supabase/server";
import type { EventOption } from "./guest-fields";
import type { GuestRecord } from "./guests-manager";
import { GuestsManager } from "./guests-manager";

interface InvitationRow {
  id: string;
  slug: string;
  groom_nickname: string;
  bride_nickname: string;
  deleted_at: string | null;
}

interface RawGuest {
  id: string;
  name: string;
  title: string;
  slug: string;
  phone: string | null;
  category: string;
  seats: number;
  delivery: string;
  sent_at: string | null;
  first_opened_at: string | null;
  guest_events: { event_id: string }[] | null;
  rsvp: { id: string }[] | null;
}

const GUEST_FIELDS =
  "id, name, title, slug, phone, category, seats, delivery, sent_at, first_opened_at, guest_events(event_id), rsvp(id)";

export default async function GuestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ invitationId: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { invitationId } = await params;
  const { role } = await requireMembership(invitationId);

  const search = await searchParams;
  const filter: GuestFilterValue = isGuestFilter(search.status) ? search.status : "semua";

  const supabase = await createServerClient();
  const [invitationResult, eventsResult, guestsResult, settingsResult] = await Promise.all([
    supabase
      .from("invitations")
      .select("id, slug, groom_nickname, bride_nickname, deleted_at")
      .eq("id", invitationId)
      .maybeSingle(),
    supabase
      .from("events")
      .select("id, kind, title, is_active")
      .eq("invitation_id", invitationId)
      .order("sort_order", { ascending: true })
      .order("starts_at", { ascending: true }),
    supabase
      .from("guests")
      .select(GUEST_FIELDS)
      .eq("invitation_id", invitationId)
      .is("deleted_at", null)
      .order("created_at", { ascending: true }),
    supabase
      .from("invitation_settings")
      .select("guest_title_default, whatsapp_templates")
      .eq("invitation_id", invitationId)
      .maybeSingle(),
  ]);

  const invitation = invitationResult.data as InvitationRow | null;
  if (invitationResult.error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  const events = ((eventsResult.data ?? []) as (EventOption & { is_active: boolean })[]).map(
    (event) => ({ id: event.id, kind: event.kind, title: event.title }),
  );

  const allGuests: GuestRecord[] = ((guestsResult.data ?? []) as RawGuest[]).map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    title: row.title,
    phone: row.phone,
    category: row.category,
    seats: row.seats,
    delivery: row.delivery,
    sent_at: row.sent_at,
    first_opened_at: row.first_opened_at,
    eventIds: (row.guest_events ?? []).map((link) => link.event_id),
    hasRsvp: (row.rsvp ?? []).length > 0,
  }));

  // Data tamu satu undangan kecil; filter di sini menghindari query kedua.
  const guests = allGuests.filter((guest) => {
    if (filter === "belum_dikirim") return guest.delivery === "belum_dikirim";
    if (filter === "terkirim") return guest.delivery === "terkirim";
    if (filter === "dibuka") return guest.first_opened_at !== null;
    if (filter === "belum_rsvp") return !guest.hasRsvp;
    return true;
  });

  const settings = settingsResult.data as { guest_title_default: string | null; whatsapp_templates: unknown } | null;

  return (
    <div className="space-y-4">
      {guestsResult.error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          Gagal memuat daftar tamu. Coba muat ulang halaman.
        </p>
      ) : null}
      <GuestsManager
        invitationId={invitationId}
        invitationSlug={invitation.slug}
        couple={`${invitation.groom_nickname} & ${invitation.bride_nickname}`}
        baseUrl={process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000"}
        defaultTitle={settings?.guest_title_default ?? "tanpa_gelar"}
        canEdit={role !== "viewer"}
        templates={parseWhatsappTemplates(settings?.whatsapp_templates)}
        templatesUnavailable={Boolean(settingsResult.error || !settings)}
        events={events}
        guests={guests}
        filter={filter}
      />
    </div>
  );
}