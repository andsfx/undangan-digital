import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getClientIp, getIpHashSalt, hashIp } from "@/lib/http/ip";
import { checkRateLimitDistributed } from "@/lib/http/rate-limit";
import { guestDisplayName } from "@/lib/invitation/types";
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
  guest: slug.optional(),
  name: z.string().trim().min(1).max(80).optional(),
  message: z.string().trim().min(1).max(500),
});

const URL_PATTERN = /(https?:\/\/|www\.|wa\.me\/|t\.me\/)/i;
const RATE_LIMIT_WINDOW_MS = 10 * 60_000;

function fail(code: string, status: number) {
  return NextResponse.json({ ok: false, code }, { status });
}

interface SettingsRelation {
  allow_guest_message: boolean | null;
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

  const { invitation, guest, name, message } = parsed.data;

  // Tautan pada ucapan publik sering dipakai untuk spam.
  if (URL_PATTERN.test(message)) return fail("url", 400);

  const fallbackName = name ?? null;
  if (!guest && !fallbackName) return fail("invalid", 400);

  const salt = getIpHashSalt();
  let ipHash: string | null = null;
  if (!salt) {
    console.error("[wishes] IP_HASH_SALT belum diisi");
    if (process.env.NODE_ENV === "production") {
      return fail("server", 500);
    }
  } else {
    ipHash = hashIp(getClientIp(request), salt);
    const limit = await checkRateLimitDistributed({
      key: `wishes:${ipHash}`,
      limit: 5,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });
    if (!limit.allowed) return fail("rate_limited", 429);
  }

  try {
    const admin = createAdminClient();

    const { data: invitationRow, error: invitationError } = await admin
      .from("invitations")
      .select("id, deleted_at, status, invitation_settings(allow_guest_message)")
      .eq("slug", invitation)
      .eq("status", "active")
      .is("deleted_at", null)
      .maybeSingle();

    if (invitationError) {
      console.error("[wishes] gagal memuat undangan:", invitationError.message);
      return fail("server", 500);
    }
    if (!invitationRow) return fail("not_found", 404);

    const relation: SettingsRelation | SettingsRelation[] | null | undefined =
      invitationRow.invitation_settings;
    const settings = Array.isArray(relation) ? relation[0] ?? null : relation ?? null;
    if (settings?.allow_guest_message === false) return fail("closed", 403);

    let guestId: string | null = null;
    let displayName = fallbackName;

    if (guest) {
      const { data: guestRow, error: guestError } = await admin
        .from("guests")
        .select("id, name, title")
        .eq("invitation_id", invitationRow.id)
        .eq("slug", guest)
        .is("deleted_at", null)
        .maybeSingle();

      if (guestError) {
        console.error("[wishes] gagal memuat tamu:", guestError.message);
        return fail("server", 500);
      }
      if (!guestRow) return fail("not_found", 404);

      guestId = guestRow.id;
      // Nama dari client diabaikan: gelar + nama resmi tamu yang dipakai.
      displayName = guestDisplayName(guestRow.title, guestRow.name);
    }

    if (!displayName) return fail("invalid", 400);

    const { error: insertError } = await admin.from("wishes").insert({
      invitation_id: invitationRow.id,
      guest_id: guestId,
      name: displayName,
      message,
      status: "pending",
      ip_hash: ipHash,
    });

    if (insertError) {
      console.error("[wishes] gagal menyimpan ucapan:", insertError.message);
      return fail("server", 500);
    }

    // Isi ucapan tidak dikembalikan sebelum lolos moderasi.
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[wishes] error tak terduga:", error instanceof Error ? error.message : "unknown");
    return fail("server", 500);
  }
}