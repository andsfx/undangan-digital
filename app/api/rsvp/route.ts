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

const bodySchema = z.object({
  invitation: slug,
  guest: slug,
  eventId: z.string().uuid(),
  attendance: z.enum(["hadir", "tidak_hadir", "ragu"]),
  paxCount: z.number().int().min(0).max(20),
  message: z.string().trim().max(500).optional(),
});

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

  const { invitation, guest, eventId, attendance, paxCount, message } = parsed.data;

  // `tidak_hadir` selalu 0 orang; `hadir` minimal 1 orang.
  if (attendance === "hadir" && paxCount < 1) return fail("invalid", 400);
  const finalPax = attendance === "tidak_hadir" ? 0 : paxCount;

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
      .select("id")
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

    const { data: eventRow, error: eventError } = await admin
      .from("events")
      .select("id")
      .eq("id", eventId)
      .eq("invitation_id", invitationRow.id)
      .eq("is_active", true)
      .maybeSingle();

    if (eventError) {
      console.error("[rsvp] gagal memuat acara:", eventError.message);
      return fail("server", 500);
    }
    // Acara tak dikenal / tidak aktif / milik undangan lain.
    if (!eventRow) return fail("event", 400);

    // Jangan percaya UI: kalau tamu punya tautan guest_events, acara harus
    // termasuk di dalamnya. Tanpa baris guest_events, semua acara aktif boleh.
    const { data: links, error: linkError } = await admin
      .from("guest_events")
      .select("event_id")
      .eq("guest_id", guestId);

    if (linkError) {
      console.error("[rsvp] gagal memuat tautan acara tamu:", linkError.message);
      return fail("server", 500);
    }

    const linkedEvents: GuestEventRow[] = links ?? [];
    if (linkedEvents.length > 0 && !linkedEvents.some((link) => link.event_id === eventId)) {
      return fail("event", 400);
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

    // Upsert pada unique (guest_id, event_id): jawaban ulang mengubah baris
    // yang sama, bukan menambah baris baru.
    const { error: upsertError } = await admin.from("rsvp").upsert(
      {
        guest_id: guestId,
        event_id: eventId,
        attendance,
        pax_count: finalPax,
        message: message && message.length > 0 ? message : null,
      },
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