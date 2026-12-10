"use server";

import type { ActionState } from "@/lib/dashboard/form-state";
import { createServerClient } from "@/lib/supabase/server";
import {
  authorize,
  field,
  loadSlug,
  parseOptionalInteger,
  revalidateInvitation,
  toNullable,
  UUID_PATTERN,
} from "./shared";

const GIFT_KIND_VALUES: Record<string, true> = { bank: true, ewallet: true, alamat: true };

interface GiftFormValues {
  kind: string;
  provider: string;
  account_number: string | null;
  account_name: string | null;
  address: string | null;
  sort_order: number;
}

function parseGiftForm(formData: FormData): {
  values: GiftFormValues;
  fieldErrors: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  const kind = field(formData, "kind") || "bank";
  if (GIFT_KIND_VALUES[kind] !== true) fieldErrors.kind = "Jenis hadiah tidak valid.";

  const provider = field(formData, "provider").trim();
  if (!provider) fieldErrors.provider = "Nama bank, e-wallet, atau alamat wajib diisi.";
  else if (provider.length > 120) fieldErrors.provider = "Maksimal 120 karakter.";

  const accountNumber = toNullable(field(formData, "account_number"));
  if (accountNumber && accountNumber.length > 120) {
    fieldErrors.account_number = "Maksimal 120 karakter.";
  }

  const accountName = toNullable(field(formData, "account_name"));
  if (accountName && accountName.length > 120) {
    fieldErrors.account_name = "Maksimal 120 karakter.";
  }

  const address = toNullable(field(formData, "address"));
  if (address && address.length > 300) fieldErrors.address = "Maksimal 300 karakter.";

  const sortOrder = parseOptionalInteger(field(formData, "sort_order") || "0", 0, 9999);
  if (sortOrder === undefined || sortOrder === null) {
    fieldErrors.sort_order = "Urutan harus bilangan bulat 0–9999.";
  }

  return {
    values: {
      kind,
      provider,
      account_number: accountNumber,
      account_name: accountName,
      address,
      sort_order: sortOrder ?? 0,
    },
    fieldErrors,
  };
}

export async function upsertGift(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const giftId = field(formData, "gift_id").trim();
  if (giftId && !UUID_PATTERN.test(giftId)) {
    return { ok: false, message: "Hadiah tidak valid." };
  }

  const { values, fieldErrors } = parseGiftForm(formData);
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors };
  }

  const supabase = await createServerClient();

  if (giftId) {
    const { data: updated, error } = await supabase
      .from("gifts")
      .update(values)
      .eq("id", giftId)
      .eq("invitation_id", invitationId)
      .select("id")
      .maybeSingle();

    if (error) return { ok: false, message: "Gagal menyimpan hadiah. Coba lagi." };
    if (!updated) return { ok: false, message: "Hadiah tidak ditemukan." };

    revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
    return { ok: true, message: "Hadiah diperbarui." };
  }

  const { data: inserted, error } = await supabase
    .from("gifts")
    .insert({ invitation_id: invitationId, ...values })
    .select("id")
    .maybeSingle();

  if (error || !inserted) {
    return { ok: false, message: "Gagal menambah hadiah. Coba lagi." };
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Hadiah ditambahkan." };
}

export async function deleteGift(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const giftId = field(formData, "gift_id");
  if (!UUID_PATTERN.test(giftId)) return { ok: false, message: "Hadiah tidak valid." };

  const supabase = await createServerClient();
  const { data: deleted, error } = await supabase
    .from("gifts")
    .delete()
    .eq("id", giftId)
    .eq("invitation_id", invitationId)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menghapus hadiah. Coba lagi." };
  if (!deleted) return { ok: false, message: "Hadiah tidak ditemukan." };

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Hadiah dihapus." };
}
