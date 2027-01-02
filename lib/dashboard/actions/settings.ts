"use server";

import { randomUUID } from "node:crypto";
import type { ActionState } from "@/lib/dashboard/form-state";
import { parseJakartaDateTimeLocal, toJakartaDateTimeLocal } from "@/lib/dashboard/datetime";
import { GUEST_TITLE_VALUES } from "@/lib/dashboard/guest-utils";
import { isWhatsappPresetKey, WHATSAPP_MAX_LENGTH, WHATSAPP_PRESETS, type WhatsappPresetKey } from "@/lib/dashboard/whatsapp";
import { revalidatePath } from "next/cache";
import { detectAudioFormat, detectImageFormat } from "@/lib/http/file-signature";
import { themeContrastIssues } from "@/lib/invitation/contrast";
import { isThemeKey, type ThemeColors } from "@/lib/invitation/themes";
import { designTokensSchema, KNOWN_SECTION_KEYS } from "@/lib/invitation/types";
import { createServerClient } from "@/lib/supabase/server";
import {
  authorize,
  field,
  loadSlug,
  revalidateInvitation,
  toNullable,
} from "./shared";

// ---------------------------------------------------------------- pengaturan & tema

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const MUSIC_BUCKET = "invitation-media";
const MAX_MUSIC_BYTES = 4 * 1024 * 1024;

const COVERS_BUCKET = "covers";
const MAX_COVER_BYTES = 4 * 1024 * 1024;
const COVER_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Nama file storage: buang path, diakritik, dan karakter aneh. */
function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "audio";
  const cleaned = base
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return (cleaned || "audio").slice(0, 100);
}

export async function updateSettings(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const fieldErrors: Record<string, string> = {};

  const themeKey = field(formData, "theme_key");
  if (!isThemeKey(themeKey)) fieldErrors.theme_key = "Tema tidak dikenal.";

  const colorInputs: Record<string, string> = {
    bg: "color_bg",
    surface: "color_surface",
    text: "color_text",
    muted: "color_muted",
    accent: "color_accent",
  };
  const colors = {} as ThemeColors;
  let colorsValid = true;
  for (const [token, inputName] of Object.entries(colorInputs)) {
    const value = field(formData, inputName).trim();
    if (!HEX_COLOR.test(value)) {
      fieldErrors[inputName] = "Format warna harus #rrggbb.";
      colorsValid = false;
    } else {
      colors[token as keyof ThemeColors] = value.toLowerCase();
    }
  }

  if (colorsValid) {
    for (const issue of themeContrastIssues(colors)) {
      const inputName = colorInputs[issue.field];
      const existing = fieldErrors[inputName];
      fieldErrors[inputName] = existing ? `${existing} ${issue.message}` : issue.message;
    }
  }

  const sectionOrder = formData
    .getAll("section_order")
    .filter((value): value is string => typeof value === "string");
  const uniqueSections = new Set(sectionOrder);
  const orderIsValid =
    sectionOrder.length === KNOWN_SECTION_KEYS.length &&
    uniqueSections.size === KNOWN_SECTION_KEYS.length &&
    sectionOrder.every((key) => (KNOWN_SECTION_KEYS as readonly string[]).includes(key));
  if (!orderIsValid) fieldErrors.section_order = "Urutan section tidak valid.";

  const sectionVisibility: Record<string, boolean> = {};
  for (const key of KNOWN_SECTION_KEYS) {
    sectionVisibility[key] = key === "cover" ? true : field(formData, `visible_${key}`) === "on";
  }

  const dressCodeEnabled = field(formData, "dress_code_enabled") === "on";
  const dressCodeText = field(formData, "dress_code_text").trim();
  if (dressCodeText.length > 300) fieldErrors.dress_code_text = "Maksimal 300 karakter.";

  const dressCodeColors = formData
    .getAll("dress_color")
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean);
  if (dressCodeColors.length > 6) {
    fieldErrors.dress_code_colors = "Maksimal 6 warna.";
  } else if (dressCodeColors.some((color) => !HEX_COLOR.test(color))) {
    fieldErrors.dress_code_colors = "Format warna harus #rrggbb.";
  }

  const liveStreamEnabled = field(formData, "live_stream_enabled") === "on";
  const liveStreamUrl = field(formData, "live_stream_url").trim();
  if (liveStreamUrl) {
    if (liveStreamUrl.length > 500) {
      fieldErrors.live_stream_url = "Maksimal 500 karakter.";
    } else {
      try {
        const parsedUrl = new URL(liveStreamUrl);
        if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
          fieldErrors.live_stream_url = "URL harus diawali http:// atau https://.";
        }
      } catch {
        fieldErrors.live_stream_url = "URL tidak valid.";
      }
    }
  } else if (liveStreamEnabled) {
    fieldErrors.live_stream_url = "URL wajib diisi bila live streaming diaktifkan.";
  }

  const deadlineRaw = field(formData, "rsvp_deadline").trim();
  let rsvpDeadline: string | null = null;
  if (deadlineRaw) {
    const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(deadlineRaw)
      ? parseJakartaDateTimeLocal(`${deadlineRaw}T00:00`)
      : null;
    if (!parsedDate || toJakartaDateTimeLocal(parsedDate).slice(0, 10) !== deadlineRaw) {
      fieldErrors.rsvp_deadline = "Tanggal tidak valid (YYYY-MM-DD).";
    } else {
      rsvpDeadline = deadlineRaw;
    }
  }

  const guestTitleDefault = field(formData, "guest_title_default");
  if (GUEST_TITLE_VALUES[guestTitleDefault] !== true) {
    fieldErrors.guest_title_default = "Gelar default tidak valid.";
  }

  const musicEnabled = field(formData, "music_enabled") === "on";
  const allowGuestMessage = field(formData, "allow_guest_message") === "on";

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors };
  }

  const supabase = await createServerClient();
  const { data: currentData, error: readError } = await supabase
    .from("invitation_settings")
    .select("design_tokens")
    .eq("invitation_id", invitationId)
    .maybeSingle();

  if (readError || !currentData) {
    return { ok: false, message: "Pengaturan undangan tidak ditemukan." };
  }

  // Pertahankan fonts/scale/radius/spacing; hanya colors yang diganti.
  const tokens = designTokensSchema.parse(
    (currentData as { design_tokens: unknown }).design_tokens,
  );
  const mergedTokens = {
    ...tokens,
    colors: {
      bg: colors.bg,
      surface: colors.surface,
      text: colors.text,
      muted: colors.muted,
      accent: colors.accent,
    },
  };

  const { data: updated, error } = await supabase
    .from("invitation_settings")
    .update({
      theme_key: themeKey,
      design_tokens: mergedTokens,
      section_order: sectionOrder,
      section_visibility: sectionVisibility,
      dress_code_enabled: dressCodeEnabled,
      dress_code_text: toNullable(dressCodeText),
      dress_code_colors: dressCodeColors,
      live_stream_enabled: liveStreamEnabled,
      live_stream_url: toNullable(liveStreamUrl),
      music_enabled: musicEnabled,
      rsvp_deadline: rsvpDeadline,
      guest_title_default: guestTitleDefault,
      allow_guest_message: allowGuestMessage,
    })
    .eq("invitation_id", invitationId)
    .select("invitation_id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menyimpan pengaturan. Coba lagi." };
  if (!updated) return { ok: false, message: "Pengaturan undangan tidak ditemukan." };

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Pengaturan disimpan." };
}

export async function updateWhatsappTemplates(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const preset = field(formData, "preset");
  const fieldErrors: Record<string, string> = {};
  if (!isWhatsappPresetKey(preset)) fieldErrors.preset = "Pilih template bawaan.";
  const bodies = {} as Record<WhatsappPresetKey, string>;
  for (const option of WHATSAPP_PRESETS) {
    const body = field(formData, `body_${option.key}`).trim();
    if (!body || body.length > WHATSAPP_MAX_LENGTH) {
      fieldErrors[`body_${option.key}`] = `Isi pesan sepanjang 1 sampai ${WHATSAPP_MAX_LENGTH} karakter.`;
    }
    bodies[option.key] = body;
  }
  const reminder = field(formData, "reminder").trim();
  if (!reminder || reminder.length > WHATSAPP_MAX_LENGTH) {
    fieldErrors.reminder = `Isi pesan sepanjang 1 sampai ${WHATSAPP_MAX_LENGTH} karakter.`;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Periksa kembali pesan yang ditandai.", fieldErrors };
  }

  const supabase = await createServerClient();
  const { data, error } = await supabase.from("invitation_settings")
    .update({ whatsapp_templates: { preset, bodies, reminder } })
    .eq("invitation_id", invitationId)
    .select("invitation_id")
    .maybeSingle();
  if (error || !data) return { ok: false, message: "Template gagal disimpan. Coba lagi." };
  revalidatePath(`/dashboard/${invitationId}/guests`);
  return { ok: true, message: "Template tersimpan untuk semua perangkat dan anggota tim." };
}

export async function uploadMusic(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId").toLowerCase();
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Pilih file audio terlebih dahulu." };
  }
  if (file.size > MAX_MUSIC_BYTES) {
    return { ok: false, message: "Ukuran musik maksimal 4 MB." };
  }
  const buffer = await file.arrayBuffer();
  const detected = detectAudioFormat(buffer);
  if (!detected) {
    return { ok: false, message: "File audio harus berformat MP3, M4A, OGG, WAV, atau WebM yang valid." };
  }

  const supabase = await createServerClient();
  const { data: settingsData, error: readError } = await supabase
    .from("invitation_settings")
    .select("music_track_path")
    .eq("invitation_id", invitationId)
    .maybeSingle();

  const settings = settingsData as { music_track_path: string | null } | null;
  if (readError || !settings) {
    return { ok: false, message: "Pengaturan undangan tidak ditemukan." };
  }

  const baseName = sanitizeFileName(file.name).replace(/\.[a-z0-9]+$/i, "");
  const path = `${invitationId}/music/${randomUUID()}-${baseName}.${detected.ext}`;
  const { error: uploadError } = await supabase.storage
    .from(MUSIC_BUCKET)
    .upload(path, buffer, {
      contentType: detected.mime,
      upsert: false,
    });

  if (uploadError) {
    return { ok: false, message: "Gagal mengunggah musik. Coba lagi." };
  }

  const { data: updated, error } = await supabase
    .from("invitation_settings")
    .update({ music_track_path: path })
    .eq("invitation_id", invitationId)
    .select("invitation_id")
    .maybeSingle();

  if (error || !updated) {
    await supabase.storage.from(MUSIC_BUCKET).remove([path]);
    return { ok: false, message: "Gagal menyimpan path musik. Coba lagi." };
  }

  // Objek lama dibersihkan best-effort; kegagalan di sini tidak membatalkan upload.
  if (settings.music_track_path && settings.music_track_path !== path) {
    const { error: removeError } = await supabase.storage
      .from(MUSIC_BUCKET)
      .remove([settings.music_track_path]);
    if (removeError) {
      console.warn("[dashboard] gagal menghapus musik lama:", removeError.message);
    }
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return {
    ok: true,
    message: "Musik diunggah. Aktifkan toggle musik untuk memutarnya di undangan.",
  };
}

export async function removeMusic(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const supabase = await createServerClient();
  const { data: settingsData, error: readError } = await supabase
    .from("invitation_settings")
    .select("music_track_path")
    .eq("invitation_id", invitationId)
    .maybeSingle();

  const settings = settingsData as { music_track_path: string | null } | null;
  if (readError || !settings) {
    return { ok: false, message: "Pengaturan undangan tidak ditemukan." };
  }

  const path = settings.music_track_path;
  if (!path) return { ok: true, message: "Musik dihapus." };

  // Kolom dikosongkan lebih dulu dengan path lama sebagai syarat, sehingga
  // unggahan yang berjalan bersamaan tidak ikut kehilangan path barunya.
  const { data: updated, error } = await supabase
    .from("invitation_settings")
    .update({ music_track_path: null })
    .eq("invitation_id", invitationId)
    .eq("music_track_path", path)
    .select("invitation_id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menghapus musik. Coba lagi." };
  if (!updated) {
    return { ok: false, message: "Musik baru saja berubah. Muat ulang lalu coba lagi." };
  }

  // Baris sudah tersimpan; objek storage dibersihkan best-effort.
  const { error: removeError } = await supabase.storage.from(MUSIC_BUCKET).remove([path]);
  if (removeError) {
    console.warn("[dashboard] gagal menghapus objek musik:", removeError.message);
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Musik dihapus." };
}

export async function uploadCover(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId").toLowerCase();
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Pilih foto cover terlebih dahulu." };
  }
  if (file.size > MAX_COVER_BYTES) {
    return { ok: false, message: "Ukuran foto maksimal 4 MB." };
  }
  if (!COVER_MIME_EXT[file.type]) {
    return { ok: false, message: "Foto harus JPG, PNG, atau WebP." };
  }
  const buffer = await file.arrayBuffer();
  const detected = detectImageFormat(buffer);
  if (!detected) {
    return { ok: false, message: "Isi file tidak valid; unggah JPG, PNG, atau WebP asli." };
  }

  const supabase = await createServerClient();
  const { data: currentData, error: readError } = await supabase
    .from("invitations")
    .select("cover_photo_path")
    .eq("id", invitationId)
    .maybeSingle();

  const current = currentData as { cover_photo_path: string | null } | null;
  if (readError || !current) {
    return { ok: false, message: "Undangan tidak ditemukan." };
  }

  const path = `${invitationId}/cover-${randomUUID()}.${detected.ext}`;
  const { error: uploadError } = await supabase.storage
    .from(COVERS_BUCKET)
    .upload(path, buffer, {
      contentType: detected.mime,
      upsert: false,
    });

  if (uploadError) {
    return { ok: false, message: "Gagal mengunggah foto. Coba lagi." };
  }

  const { data: updated, error } = await supabase
    .from("invitations")
    .update({ cover_photo_path: path })
    .eq("id", invitationId)
    .select("id")
    .maybeSingle();

  if (error || !updated) {
    await supabase.storage.from(COVERS_BUCKET).remove([path]);
    return { ok: false, message: "Gagal menyimpan foto. Coba lagi." };
  }

  if (current.cover_photo_path && current.cover_photo_path !== path) {
    const { error: removeError } = await supabase.storage
      .from(COVERS_BUCKET)
      .remove([current.cover_photo_path]);
    if (removeError) {
      console.warn("[dashboard] gagal menghapus foto sampul lama:", removeError.message);
    }
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Foto cover diperbarui." };
}

export async function removeCover(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const supabase = await createServerClient();
  const { data: currentData, error: readError } = await supabase
    .from("invitations")
    .select("cover_photo_path")
    .eq("id", invitationId)
    .maybeSingle();

  const current = currentData as { cover_photo_path: string | null } | null;
  if (readError || !current) {
    return { ok: false, message: "Undangan tidak ditemukan." };
  }

  const path = current.cover_photo_path;
  if (!path) return { ok: true, message: "Foto cover dihapus." };

  // Kolom dikosongkan lebih dulu dengan path lama sebagai syarat, sehingga
  // unggahan yang berjalan bersamaan tidak ikut kehilangan path barunya.
  const { data: updated, error } = await supabase
    .from("invitations")
    .update({ cover_photo_path: null })
    .eq("id", invitationId)
    .eq("cover_photo_path", path)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menghapus foto. Coba lagi." };
  if (!updated) {
    return { ok: false, message: "Foto cover baru saja berubah. Muat ulang lalu coba lagi." };
  }

  // Baris sudah tersimpan; objek storage dibersihkan best-effort.
  const { error: removeError } = await supabase.storage.from(COVERS_BUCKET).remove([path]);
  if (removeError) {
    console.warn("[dashboard] gagal menghapus objek foto sampul:", removeError.message);
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Foto cover dihapus." };
}

