import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getClientIp, getIpHashSalt, hashIp } from "@/lib/http/ip";
import { checkRateLimitDistributed } from "@/lib/http/rate-limit";
import { isRsvpClosed } from "@/lib/invitation/deadline";
import { decideRsvpWish } from "@/lib/invitation/rsvp-wish";
import { guestDisplayName } from "@/lib/invitation/guest-name";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const slug = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const responseSchema = z.object({
  eventId: z.string().uuid(),
  attendance: z.enum(["hadir", "tidak_hadir", "ragu"]),
  paxCount: z.number().int().min(0).max(20),
});

const bodySchema = z
  .object({
    invitation: slug,
    guest: slug,
    responses: z.array(responseSchema).min(1).max(20),
    message: z.string().trim().max(500).optional(),
    shareAsWish: z.boolean().optional(),
  })
  .refine(
    (value) => new Set(value.responses.map((response) => response.eventId)).size === value.responses.length,
    { message: "Acara duplikat.", path: ["responses"] },
  );

const RATE_LIMIT_WINDOW_MS = 10 * 60_000;

function fail(code: string, status: number) {
  return NextResponse.json({ ok: false, code }, { status });
}

interface SettingsRelation {
  rsvp_deadline: string | null;
  allow_guest_message: boolean | null;
}

interface EventRelation {
  id: string;
  is_active: boolean;
}

interface GuestEventRow {
  event_id: string;
}

interface InvitationWithEventsRow {
  id: string;
  invitation_settings: SettingsRelation | SettingsRelation[] | null;
  events: EventRelation[] | null;
}

interface GuestWithLinksRow {
  id: string;
  name: string;
  title: string;
  seats: number;
  guest_events: GuestEventRow[] | null;
}

export async function POST(request: NextRequest) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return fail("invalid", 400);
  }

  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) return fail("invalid", 400);

  const { invitation, guest, responses, message, shareAsWish } = parsed.data;

  const salt = getIpHashSalt();
  let ipHash: string | null = null;
  if (!salt) {
    console.error("[rsvp] IP_HASH_SALT belum diisi");
    if (process.env.NODE_ENV === "production") {
      return fail("server", 500);
    }
  } else {
    ipHash = hashIp(getClientIp(request), salt);
    const limit = await checkRateLimitDistributed({
      key: `rsvp:${ipHash}:${guest}`,
      limit: 10,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });
    if (!limit.allowed) return fail("rate_limited", 429);
  }

  try {
    const admin = createAdminClient();

    // Query 1: undangan + settings + acara aktif dalam satu round-trip.
    const { data: invitationData, error: invitationError } = await admin
      .from("invitations")
      .select("id, invitation_settings(rsvp_deadline, allow_guest_message), events(id, is_active)")
      .eq("slug", invitation)
      .eq("status", "active")
      .is("deleted_at", null)
      .maybeSingle();

    if (invitationError) {
      console.error("[rsvp] gagal memuat undangan:", invitationError.message);
      return fail("server", 500);
    }
    const invitationRow = invitationData as unknown as InvitationWithEventsRow | null;
    if (!invitationRow) return fail("not_found", 404);

    const relation = invitationRow.invitation_settings;
    const settings = Array.isArray(relation) ? relation[0] ?? null : relation ?? null;
    if (isRsvpClosed(settings?.rsvp_deadline ?? null)) return fail("deadline", 403);

    const activeEventIds = new Set(
      (invitationRow.events ?? []).filter((event) => event.is_active).map((event) => event.id),
    );
    const eventIds = responses.map((response) => response.eventId);
    if (eventIds.some((eventId) => !activeEventIds.has(eventId))) {
      return fail("event", 400);
    }

    // Query 2: tamu + tautan guest_events dalam satu round-trip.
    const { data: guestData, error: guestError } = await admin
      .from("guests")
      .select("id, name, title, seats, guest_events(event_id)")
      .eq("invitation_id", invitationRow.id)
      .eq("slug", guest)
      .is("deleted_at", null)
      .maybeSingle();

    if (guestError) {
      console.error("[rsvp] gagal memuat tamu:", guestError.message);
      return fail("server", 500);
    }
    const guestRow = guestData as unknown as GuestWithLinksRow | null;
    if (!guestRow) return fail("not_found", 404);

    const guestId = guestRow.id;
    const seatCap = Math.min(Math.max(guestRow.seats, 1), 20);

    // Jangan percaya UI: kalau tamu punya tautan guest_events, setiap acara
    // yang dikirim harus termasuk di dalamnya. Tanpa tautan, semua acara aktif
    // boleh dijawab.
    const linkedEvents = guestRow.guest_events ?? [];
    const linkedIds = new Set(linkedEvents.map((link) => link.event_id));
    if (linkedEvents.length > 0 && eventIds.some((eventId) => !linkedIds.has(eventId))) {
      return fail("event", 400);
    }

    for (const response of responses) {
      if (response.attendance === "tidak_hadir" && response.paxCount !== 0) {
        return fail("invalid", 400);
      }
      if (response.attendance === "hadir" && response.paxCount < 1) {
        return fail("invalid", 400);
      }
      if (response.paxCount > seatCap) return fail("seats", 400);
    }

    const trimmedMessage = message && message.length > 0 ? message : null;
    const wishDecision = decideRsvpWish({
      shareAsWish: shareAsWish === true,
      allowGuestMessage: settings?.allow_guest_message !== false,
      message: trimmedMessage ?? "",
    });
    if (wishDecision.action === "reject") {
      return wishDecision.code === "closed"
        ? fail("closed", 403)
        : fail("url", 400);
    }

    // Satu upsert untuk semua acara: unique (guest_id, event_id) membuat
    // jawaban ulang mengubah baris yang sama, bukan menambah baris baru.
    const { error: upsertError } = await admin.from("rsvp").upsert(
      responses.map((response, index) => ({
        guest_id: guestId,
        event_id: response.eventId,
        attendance: response.attendance,
        pax_count: response.attendance === "tidak_hadir" ? 0 : response.paxCount,
        // Satu pesan untuk seluruh jawaban; simpan sekali agar tidak terduplikasi.
        message: index === 0 ? trimmedMessage : null,
      })),
      { onConflict: "guest_id,event_id" },
    );

    if (upsertError) {
      console.error("[rsvp] gagal menyimpan jawaban:", upsertError.message);
      return fail("server", 500);
    }

    if (wishDecision.action === "create" && trimmedMessage) {
      // Idempoten untuk "Ubah jawaban": jangan buat ucapan duplikat bila tamu
      // mengirim ulang pesan yang sama.
      const { data: existingWish, error: wishLookupError } = await admin
        .from("wishes")
        .select("id")
        .eq("invitation_id", invitationRow.id)
        .eq("guest_id", guestId)
        .eq("message", trimmedMessage)
        .limit(1)
        .maybeSingle();

      if (wishLookupError) {
        console.error("[rsvp] gagal memeriksa ucapan lama:", wishLookupError.message);
        return fail("server", 500);
      }

      if (!existingWish) {
        const { error: wishError } = await admin.from("wishes").insert({
          invitation_id: invitationRow.id,
          guest_id: guestId,
          name: guestDisplayName(guestRow.title, guestRow.name),
          message: trimmedMessage,
          status: "pending",
          ip_hash: ipHash,
        });
        if (wishError) {
          console.error("[rsvp] gagal menyimpan ucapan dari RSVP:", wishError.message);
          return fail("server", 500);
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[rsvp] error tak terduga:", error instanceof Error ? error.message : "unknown");
    return fail("server", 500);
  }
}
