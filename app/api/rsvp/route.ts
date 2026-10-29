import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getClientIp, getIpHashSalt, hashIp } from "@/lib/http/ip";
import { checkRateLimit } from "@/lib/http/rate-limit";
import { isRsvpClosed } from "@/lib/invitation/deadline";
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
}

interface GuestEventRow {
  event_id: string;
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

  const { invitation, guest, responses, message } = parsed.data;

  try {
    const admin = createAdminClient();

    const { data: invitationRow, error: invitationError } = await admin
      .from("invitations")
      .select("id, deleted_at, status, invitation_settings(rsvp_deadline)")
      .eq("slug", invitation)
      .eq("status", "active")
      .is("deleted_at", null)
      .maybeSingle();

    if (invitationError) {
      console.error("[rsvp] gagal memuat undangan:", invitationError.message);
      return fail("server", 500);
    }
    if (!invitationRow) return fail("not_found", 404);

    const relation: SettingsRelation | SettingsRelation[] | null | undefined =
      invitationRow.invitation_settings;
    const settings = Array.isArray(relation) ? relation[0] ?? null : relation ?? null;
    if (isRsvpClosed(settings?.rsvp_deadline ?? null)) return fail("deadline", 403);

    const { data: guestRow, error: guestError } = await admin
      .from("guests")
      .select("id, seats")
      .eq("invitation_id", invitationRow.id)
      .eq("slug", guest)
      .is("deleted_at", null)
      .maybeSingle();

    if (guestError) {
      console.error("[rsvp] gagal memuat tamu:", guestError.message);
      return fail("server", 500);
    }
    if (!guestRow) return fail("not_found", 404);

    const guestId: string = guestRow.id;
    const seatCap = Math.min(Math.max(guestRow.seats, 1), 20);
    const eventIds = responses.map((response) => response.eventId);

    const { data: eventRows, error: eventError } = await admin
      .from("events")
      .select("id")
      .eq("invitation_id", invitationRow.id)
      .eq("is_active", true)
      .in("id", eventIds);

    if (eventError) {
      console.error("[rsvp] gagal memuat acara:", eventError.message);
      return fail("server", 500);
    }
    if ((eventRows ?? []).length !== eventIds.length) return fail("event", 400);

    // Jangan percaya UI: kalau tamu punya tautan guest_events, setiap acara
    // yang dikirim harus termasuk di dalamnya. Tanpa tautan, semua acara aktif
    // boleh dijawab.
    const { data: links, error: linkError } = await admin
      .from("guest_events")
      .select("event_id")
      .eq("guest_id", guestId);

    if (linkError) {
      console.error("[rsvp] gagal memuat tautan acara tamu:", linkError.message);
      return fail("server", 500);
    }

    const linkedEvents: GuestEventRow[] = links ?? [];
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

    const salt = getIpHashSalt();
    if (!salt) {
      console.error("[rsvp] IP_HASH_SALT belum diisi, rate limit dilewati");
    } else {
      const ipHash = hashIp(getClientIp(request), salt);
      const limit = checkRateLimit({
        key: `rsvp:${ipHash}:${guest}`,
        limit: 10,
        windowMs: RATE_LIMIT_WINDOW_MS,
      });
      if (!limit.allowed) return fail("rate_limited", 429);
    }

    const trimmedMessage = message && message.length > 0 ? message : null;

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

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[rsvp] error tak terduga:", error instanceof Error ? error.message : "unknown");
    return fail("server", 500);
  }
}
