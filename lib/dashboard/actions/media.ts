"use server";

import { randomUUID } from "node:crypto";
import type { ActionState } from "@/lib/dashboard/form-state";
import { detectImageFormat } from "@/lib/http/file-signature";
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

// ---------------------------------------------------------------- media galeri & hadiah

const MEDIA_BUCKET = "invitation-media";
const MAX_MEDIA_BYTES = 4 * 1024 * 1024;

const MEDIA_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Jenis media yang boleh diunggah dari panel Galeri: galeri, mempelai, dan cerita. */
const UPLOAD_MEDIA_KINDS: Record<string, true> = { gallery: true, couple: true, story: true };

/**
 * Kind yang boleh dipilih saat mengubah baris: hanya yang benar-benar
 * dirender halaman publik. Sampul memakai `invitations.cover_photo_path`
 * (bukan `media`).
 */
const EDITABLE_MEDIA_KINDS: Record<string, true> = {
  gallery: true,
  couple: true,
  story: true,
};



interface MediaFormValues {
  kind: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  sort_order: number;
}

function parseMediaForm(
  formData: FormData,
  kindOptions: Record<string, true>,
): { values: MediaFormValues; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};

  const kind = field(formData, "kind") || "gallery";
  if (kindOptions[kind] !== true) fieldErrors.kind = "Jenis media tidak didukung.";

  const caption = toNullable(field(formData, "caption"));
  if (caption && caption.length > 200) fieldErrors.caption = "Maksimal 200 karakter.";

  const width = parseOptionalInteger(field(formData, "width"), 1, 10_000);
  if (width === undefined) fieldErrors.width = "Lebar harus bilangan bulat 1–10000.";

  const height = parseOptionalInteger(field(formData, "height"), 1, 10_000);
  if (height === undefined) fieldErrors.height = "Tinggi harus bilangan bulat 1–10000.";

  const sortOrder = parseOptionalInteger(field(formData, "sort_order") || "0", 0, 9999);
  if (sortOrder === undefined || sortOrder === null) {
    fieldErrors.sort_order = "Urutan harus bilangan bulat 0–9999.";
  }

  return {
    values: {
      kind,
      caption,
      width: width ?? null,
      height: height ?? null,
      sort_order: sortOrder ?? 0,
    },
    fieldErrors,
  };
}

export async function uploadMedia(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId").toLowerCase();
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Pilih foto terlebih dahulu." };
  }
  if (file.size > MAX_MEDIA_BYTES) {
    return { ok: false, message: "Ukuran foto maksimal 4 MB." };
  }
  if (!MEDIA_MIME_EXT[file.type]) {
    return { ok: false, message: "Foto harus JPG, PNG, atau WebP." };
  }
  const buffer = await file.arrayBuffer();
  const detected = detectImageFormat(buffer);
  if (!detected) {
    return { ok: false, message: "Isi file tidak valid; unggah JPG, PNG, atau WebP asli." };
  }

  const { values, fieldErrors } = parseMediaForm(formData, UPLOAD_MEDIA_KINDS);
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors };
  }

  const supabase = await createServerClient();
  const path = `${invitationId}/${values.kind}/${randomUUID()}.${detected.ext}`;
  const { error: uploadError } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, buffer, {
      contentType: detected.mime,
      upsert: false,
    });

  if (uploadError) {
    return { ok: false, message: "Gagal mengunggah foto. Coba lagi." };
  }

  const { data: inserted, error } = await supabase
    .from("media")
    .insert({
      invitation_id: invitationId,
      kind: values.kind,
      storage_path: path,
      caption: values.caption,
      width: values.width,
      height: values.height,
      sort_order: values.sort_order,
    })
    .select("id")
    .maybeSingle();

  if (error || !inserted) {
    await supabase.storage.from(MEDIA_BUCKET).remove([path]);
    return { ok: false, message: "Gagal menyimpan foto. Coba lagi." };
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Foto ditambahkan ke galeri." };
}

export async function updateMedia(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const mediaId = field(formData, "media_id");
  if (!UUID_PATTERN.test(mediaId)) return { ok: false, message: "Media tidak valid." };

  const { values, fieldErrors } = parseMediaForm(formData, EDITABLE_MEDIA_KINDS);
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors };
  }

  const supabase = await createServerClient();
  const { data: updated, error } = await supabase
    .from("media")
    .update({
      kind: values.kind,
      caption: values.caption,
      sort_order: values.sort_order,
    })
    .eq("id", mediaId)
    .eq("invitation_id", invitationId)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menyimpan media. Coba lagi." };
  if (!updated) return { ok: false, message: "Media tidak ditemukan." };

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Media diperbarui." };
}

export async function moveMedia(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const mediaId = field(formData, "media_id");
  const direction = field(formData, "direction");
  if (!UUID_PATTERN.test(mediaId) || (direction !== "up" && direction !== "down")) {
    return { ok: false, message: "Media tidak valid." };
  }

  const supabase = await createServerClient();
  const { data: currentData, error: currentError } = await supabase
    .from("media")
    .select("kind")
    .eq("id", mediaId)
    .eq("invitation_id", invitationId)
    .maybeSingle();

  if (currentError) return { ok: false, message: "Gagal memuat media." };
  const current = currentData as { kind: string } | null;
  if (!current) return { ok: false, message: "Media tidak ditemukan." };

  const { data, error } = await supabase
    .from("media")
    .select("id, sort_order")
    .eq("invitation_id", invitationId)
    .eq("kind", current.kind)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  if (error) return { ok: false, message: "Gagal memuat urutan media." };

  const rows = (data ?? []) as { id: string; sort_order: number }[];
  const index = rows.findIndex((row) => row.id === mediaId);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= rows.length) {
    return { ok: false, message: "Media sudah berada di urutan paling awal atau akhir." };
  }

  const reordered = [...rows];
  [reordered[index], reordered[target]] = [reordered[target], reordered[index]];

  const { error: updateError } = await Promise.all(
    reordered.map((row, position) =>
      supabase
        .from("media")
        .update({ sort_order: position * 10 })
        .eq("id", row.id)
        .eq("invitation_id", invitationId),
    ),
  ).then((results) => ({
    error: results.find((result) => result.error)?.error ?? null,
  }));

  if (updateError) return { ok: false, message: "Gagal menyimpan urutan media." };

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Urutan media disimpan." };
}

export async function deleteMedia(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const mediaId = field(formData, "media_id");
  if (!UUID_PATTERN.test(mediaId)) return { ok: false, message: "Media tidak valid." };

  const supabase = await createServerClient();
  const { data: deleted, error } = await supabase
    .from("media")
    .delete()
    .eq("id", mediaId)
    .eq("invitation_id", invitationId)
    .select("id, storage_path")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menghapus media. Coba lagi." };
  if (!deleted) return { ok: false, message: "Media tidak ditemukan." };

  // Baris sudah hilang; objek storage dibersihkan best-effort.
  const path = (deleted as { storage_path: string | null }).storage_path;
  if (path) {
    const { error: removeError } = await supabase.storage.from(MEDIA_BUCKET).remove([path]);
    if (removeError) {
      console.warn("[dashboard] gagal menghapus objek media:", removeError.message);
    }
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Media dihapus." };
}

