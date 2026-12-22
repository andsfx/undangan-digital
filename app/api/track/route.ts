import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { OPENABLE_DELIVERY_STATUSES } from "@/lib/dashboard/delivery-utils";
import { getClientIp, getIpHashSalt, hashIp } from "@/lib/http/ip";
import { checkRateLimitDistributed } from "@/lib/http/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  invitation: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  guest: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
});

/**
 * Rate limit: satu kunjungan per 60 detik per ip_hash + invitation + guest.
 */
const RATE_LIMIT_WINDOW_MS = 60_000;

function rateLimitKey(ipHash: string, invitation: string, guest: string | undefined): string {
  return `track:${ipHash}:${invitation}:${guest ?? ""}`;
}

export async function POST(request: NextRequest) {
  // Semua jalur balik `{ ok: true }` — jangan bocorkan slug mana yang valid.
  const ok = NextResponse.json({ ok: true });

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const salt = getIpHashSalt();
  if (!salt) {
    console.error("[track] IP_HASH_SALT belum diisi, kunjungan tidak dicatat");
    return ok;
  }

  const { invitation, guest } = parsed.data;
  const ipHash = hashIp(getClientIp(request), salt);

  const limit = await checkRateLimitDistributed({
    key: rateLimitKey(ipHash, invitation, guest),
    limit: 1,
    windowMs: RATE_LIMIT_WINDOW_MS,
  });
  if (!limit.allowed) return ok;

  try {
    const admin = createAdminClient();

    const { data: invitationRow, error: invitationError } = await admin
      .from("invitations")
      .select("id")
      .eq("slug", invitation)
      .eq("status", "active")
      .is("deleted_at", null)
      .maybeSingle();

    if (invitationError) {
      console.error("[track] gagal memvalidasi undangan:", invitationError.message);
      return ok;
    }
    if (!invitationRow) return ok;

    let guestId: string | null = null;
    if (guest) {
      const { data: guestRow, error: guestError } = await admin
        .from("guests")
        .select("id")
        .eq("invitation_id", invitationRow.id)
        .eq("slug", guest)
        .is("deleted_at", null)
        .maybeSingle();

      if (guestError) {
        console.error("[track] gagal memvalidasi tamu:", guestError.message);
        return ok;
      }
      guestId = guestRow?.id ?? null;
    }

    const uaHash = createHash("sha256")
      .update(request.headers.get("user-agent") ?? "")
      .digest("hex");

    // IP mentah tidak pernah disimpan; tabel hanya punya ua_hash.
    const { error: insertError } = await admin.from("invitation_views").insert({
      invitation_id: invitationRow.id,
      guest_id: guestId,
      ua_hash: uaHash,
    });

    if (insertError) {
      console.error("[track] gagal mencatat kunjungan:", insertError.message);
      return ok;
    }

    if (guestId) {
      const nowIso = new Date().toISOString();

      // first_opened_at dan sent_at hanya diisi sekali; `sent_at` ikut diisi
      // bila tamu langsung membuka tautan sebelum pasangan menandai terkirim.
      const { error: openError } = await admin
        .from("guests")
        .update({
          first_opened_at: nowIso,
          sent_at: nowIso,
          delivery: "dibuka",
        })
        .eq("id", guestId)
        .is("first_opened_at", null)
        .in("delivery", [...OPENABLE_DELIVERY_STATUSES]);

      if (openError) {
        console.error("[track] gagal mengisi first_opened_at:", openError.message);
      }

      // Bila first_opened_at sudah terisi tetapi delivery masih belum_dikirim
      // (mis. data lama), tetap naikkan ke dibuka. sent_at diisi hanya jika null.
      const { error: deliveryError } = await admin
        .from("guests")
        .update({ delivery: "dibuka", sent_at: nowIso })
        .eq("id", guestId)
        .in("delivery", [...OPENABLE_DELIVERY_STATUSES])
        .is("sent_at", null);

      if (deliveryError) {
        console.error("[track] gagal memperbarui status kirim:", deliveryError.message);
      }

      const { error: deliveryFixError } = await admin
        .from("guests")
        .update({ delivery: "dibuka" })
        .eq("id", guestId)
        .in("delivery", [...OPENABLE_DELIVERY_STATUSES]);

      if (deliveryFixError) {
        console.error("[track] gagal menaikkan status kirim:", deliveryFixError.message);
      }
    }
  } catch (error) {
    console.error("[track] error tak terduga:", error instanceof Error ? error.message : "unknown");
  }

  return ok;
}
