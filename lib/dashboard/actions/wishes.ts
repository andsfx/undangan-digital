"use server";

import type { ActionState } from "@/lib/dashboard/form-state";
import { WISH_STATUS_VALUES } from "@/lib/dashboard/rsvp-utils";
import { createServerClient } from "@/lib/supabase/server";
import {
  authorize,
  field,
  loadSlug,
  revalidateInvitation,
  UUID_PATTERN,
} from "./shared";

// ---------------------------------------------------------------- moderasi ucapan

export async function moderateWish(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const wishId = field(formData, "wish_id");
  if (!UUID_PATTERN.test(wishId)) return { ok: false, message: "Ucapan tidak valid." };

  const status = field(formData, "status");
  if (WISH_STATUS_VALUES[status] !== true) {
    return { ok: false, message: "Status ucapan tidak valid." };
  }

  const supabase = await createServerClient();
  const { data: updated, error } = await supabase
    .from("wishes")
    .update({ status })
    .eq("id", wishId)
    .eq("invitation_id", invitationId)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal memperbarui ucapan. Coba lagi." };
  if (!updated) return { ok: false, message: "Ucapan tidak ditemukan." };

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Status ucapan diperbarui." };
}

export async function bulkModerateWishes(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const status = field(formData, "status");
  if (status !== "approved" && status !== "hidden") {
    return { ok: false, message: "Status ucapan tidak valid." };
  }

  const ids = Array.from(
    new Set(
      formData
        .getAll("wish_ids")
        .filter((value): value is string => typeof value === "string")
        .filter((value) => UUID_PATTERN.test(value)),
    ),
  ).slice(0, 500);

  if (ids.length === 0) return { ok: false, message: "Pilih minimal satu ucapan." };

  const supabase = await createServerClient();
  const { data: updated, error } = await supabase
    .from("wishes")
    .update({ status })
    .in("id", ids)
    .eq("invitation_id", invitationId)
    .select("id");

  if (error) return { ok: false, message: "Gagal memperbarui ucapan. Coba lagi." };

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return {
    ok: true,
    message: `${(updated ?? []).length} ucapan diperbarui.`,
  };
}

