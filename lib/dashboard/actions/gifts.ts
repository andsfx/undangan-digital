"use server";

import { randomUUID } from "node:crypto";
import type { ActionState } from "@/lib/dashboard/form-state";
import { detectImageFormat } from "@/lib/http/file-signature";
import { isInvitationQrisPath, qrisFileError } from "@/lib/invitation/qris";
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

/**
 * Bucket yang sama dengan media galeri. QRIS disimpan di folder
 * `{invitation_id}/qris` supaya policy storage per undangan tetap berlaku.
 */
const MEDIA_BUCKET = "invitation-media";

interface GiftFormValues {
  kind: string;
  provider: string;
  account_number: string | null;
  account_name: string | null;
  address: string | null;
  sort_order: number;
}

/**
 * Baris hasil `.select("id, qris_path")`. Klien tidak memakai tipe database
 * hasil generate, jadi bentuk baris dinyatakan eksplisit di sini sekali dan
 * dipakai kedua action QRIS.
 */
interface GiftQrisRow {
  id: string;
  qris_path: string | null;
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
    .select("id, qris_path")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menghapus hadiah. Coba lagi." };
  const deletedRow = deleted as GiftQrisRow | null;
  if (!deletedRow) return { ok: false, message: "Hadiah tidak ditemukan." };

  // Baris sudah hilang; objek QRIS dibersihkan best-effort supaya tidak
  // tertinggal sebagai sampah di storage.
  if (isInvitationQrisPath(deletedRow.qris_path, invitationId)) {
    const { error: removeError } = await supabase.storage
      .from(MEDIA_BUCKET)
      .remove([deletedRow.qris_path]);
    if (removeError) {
      console.warn("[dashboard] gagal menghapus objek QRIS:", removeError.message);
    }
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Hadiah dihapus." };
}

/**
 * Mengunggah gambar QRIS untuk satu hadiah. Satu gambar per baris hadiah:
 * unggahan baru menimpa path lama di kolom, objek lama dibersihkan
 * best-effort setelah kolom tersimpan.
 */
export async function uploadGiftQris(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const giftId = field(formData, "gift_id");
  if (!UUID_PATTERN.test(giftId)) return { ok: false, message: "Hadiah tidak valid." };

  const file = formData.get("qris_file");
  if (!(file instanceof File)) {
    return { ok: false, message: "Pilih gambar QRIS terlebih dahulu." };
  }
  const fileError = qrisFileError(file);
  if (fileError) return { ok: false, message: fileError };

  const buffer = await file.arrayBuffer();
  const detected = detectImageFormat(buffer);
  if (!detected || detected.mime !== file.type) {
    return { ok: false, message: "Isi file tidak sesuai format gambar; unggah JPG, PNG, atau WebP asli." };
  }

  const supabase = await createServerClient();
  const { data: currentData, error: readError } = await supabase
    .from("gifts")
    .select("id, qris_path")
    .eq("id", giftId)
    .eq("invitation_id", invitationId)
    .maybeSingle();

  if (readError) return { ok: false, message: "Gagal membaca hadiah. Coba lagi." };
  const currentRow = currentData as GiftQrisRow | null;
  if (!currentRow) return { ok: false, message: "Hadiah tidak ditemukan." };

  const previousPath = currentRow.qris_path;
  const path = `${invitationId.toLowerCase()}/qris/${randomUUID()}.${detected.ext}`;

  const { error: uploadError } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, buffer, { contentType: detected.mime, upsert: false });

  if (uploadError) return { ok: false, message: "Gagal mengunggah gambar QRIS. Coba lagi." };

  let update = supabase
    .from("gifts")
    .update({ qris_path: path })
    .eq("id", giftId)
    .eq("invitation_id", invitationId);
  update = previousPath === null
    ? update.is("qris_path", null)
    : update.eq("qris_path", previousPath);
  const { data: updated, error: updateError } = await update.select("id").maybeSingle();

  if (updateError || !updated) {
    const { error: cleanupError } = await supabase.storage.from(MEDIA_BUCKET).remove([path]);
    if (cleanupError) console.warn("[dashboard] gagal membersihkan unggahan QRIS:", cleanupError.message);
    return {
      ok: false,
      message: updateError
        ? "Gagal menyimpan gambar QRIS. Coba lagi."
        : "Hadiah atau gambar QRIS baru saja berubah. Muat ulang lalu coba lagi.",
    };
  }

  if (isInvitationQrisPath(previousPath, invitationId)) {
    const { error: removeError } = await supabase.storage
      .from(MEDIA_BUCKET)
      .remove([previousPath]);
    if (removeError) {
      console.warn("[dashboard] gagal menghapus QRIS lama:", removeError.message);
    }
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Gambar QRIS disimpan." };
}

export async function removeGiftQris(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const giftId = field(formData, "gift_id");
  if (!UUID_PATTERN.test(giftId)) return { ok: false, message: "Hadiah tidak valid." };

  const supabase = await createServerClient();

  // Path dibaca sebelum kolom dikosongkan: UPDATE ... returning hanya
  // mengembalikan nilai baru, jadi `qris_path` di sana selalu null.
  const { data: currentData, error: readError } = await supabase
    .from("gifts")
    .select("id, qris_path")
    .eq("id", giftId)
    .eq("invitation_id", invitationId)
    .maybeSingle();

  if (readError) return { ok: false, message: "Gagal membaca hadiah. Coba lagi." };
  const currentRow = currentData as GiftQrisRow | null;
  if (!currentRow) return { ok: false, message: "Hadiah tidak ditemukan." };

  const path = currentRow.qris_path;
  if (!path) return { ok: true, message: "Hadiah ini belum punya gambar QRIS." };

  // Kondisi path ikut dicocokkan supaya unggahan yang berjalan bersamaan tidak
  // terhapus: bila path sudah berganti, update ini tidak mengenai baris mana pun.
  const { data: updated, error } = await supabase
    .from("gifts")
    .update({ qris_path: null })
    .eq("id", giftId)
    .eq("invitation_id", invitationId)
    .eq("qris_path", path)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menghapus gambar QRIS. Coba lagi." };
  if (!updated) {
    return { ok: false, message: "Gambar QRIS baru saja berubah. Muat ulang lalu coba lagi." };
  }
  if (isInvitationQrisPath(path, invitationId)) {
    const { error: removeError } = await supabase.storage.from(MEDIA_BUCKET).remove([path]);
    if (removeError) console.warn("[dashboard] gagal menghapus objek QRIS:", removeError.message);
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Gambar QRIS dihapus." };
}
