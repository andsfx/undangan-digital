"use server";

import type { ActionState } from "@/lib/dashboard/form-state";
import { parseJakartaDateTimeLocal } from "@/lib/dashboard/datetime";
import { createServerClient } from "@/lib/supabase/server";
import {
  authorize,
  EVENT_KINDS,
  field,
  loadSlug,
  revalidateInvitation,
  toNullable,
  UUID_PATTERN,
} from "./shared";

export async function upsertEvent(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const fieldErrors: Record<string, string> = {};

  const eventIdRaw = field(formData, "event_id").trim();
  if (eventIdRaw && !UUID_PATTERN.test(eventIdRaw)) {
    return { ok: false, message: "Acara tidak valid." };
  }

  const kind = field(formData, "kind");
  if (EVENT_KINDS[kind] !== true) {
    fieldErrors.kind = "Jenis acara tidak valid.";
  }

  const title = field(formData, "title").trim();
  if (!title) fieldErrors.title = "Judul acara wajib diisi.";
  else if (title.length > 120) fieldErrors.title = "Maksimal 120 karakter.";

  const startsAt = parseJakartaDateTimeLocal(field(formData, "starts_at"));
  if (!startsAt) fieldErrors.starts_at = "Waktu mulai tidak valid.";

  const endsRaw = field(formData, "ends_at").trim();
  const endsAt = endsRaw ? parseJakartaDateTimeLocal(endsRaw) : null;
  if (endsRaw && !endsAt) fieldErrors.ends_at = "Waktu selesai tidak valid.";
  if (startsAt && endsAt && endsAt <= startsAt) {
    fieldErrors.ends_at = "Waktu selesai harus setelah waktu mulai.";
  }

  const venueName = field(formData, "venue_name").trim();
  if (venueName.length > 160) fieldErrors.venue_name = "Maksimal 160 karakter.";

  const address = field(formData, "address").trim();
  if (address.length > 300) fieldErrors.address = "Maksimal 300 karakter.";

  const mapsUrl = field(formData, "maps_url").trim();
  if (mapsUrl) {
    try {
      const parsedUrl = new URL(mapsUrl);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        fieldErrors.maps_url = "URL harus diawali http:// atau https://.";
      }
    } catch {
      fieldErrors.maps_url = "URL tidak valid.";
    }
    if (mapsUrl.length > 500) fieldErrors.maps_url = "Maksimal 500 karakter.";
  }

  const latRaw = field(formData, "maps_lat").trim();
  const lngRaw = field(formData, "maps_lng").trim();
  let mapsLat: number | null = null;
  let mapsLng: number | null = null;

  if (latRaw) {
    const parsedLat = Number(latRaw);
    if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
      fieldErrors.maps_lat = "Lintang harus antara -90 dan 90.";
    } else {
      mapsLat = parsedLat;
    }
  }
  if (lngRaw) {
    const parsedLng = Number(lngRaw);
    if (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180) {
      fieldErrors.maps_lng = "Bujur harus antara -180 dan 180.";
    } else {
      mapsLng = parsedLng;
    }
  }
  if (Boolean(latRaw) !== Boolean(lngRaw)) {
    fieldErrors.maps_lng = "Isi lintang dan bujur sekaligus.";
  }

  const sortOrderRaw = field(formData, "sort_order").trim();
  const sortOrder = sortOrderRaw ? Number(sortOrderRaw) : 0;
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) {
    fieldErrors.sort_order = "Urutan harus bilangan bulat 0–9999.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors };
  }

  const payload = {
    kind,
    title,
    starts_at: startsAt,
    ends_at: endsAt,
    venue_name: toNullable(venueName),
    address: toNullable(address),
    maps_url: toNullable(mapsUrl),
    maps_lat: mapsLat,
    maps_lng: mapsLng,
    sort_order: sortOrder,
    is_active: field(formData, "is_active") === "on",
  };

  const supabase = await createServerClient();
  const slug = await loadSlug(supabase, invitationId);

  if (eventIdRaw) {
    const { data: updated, error } = await supabase
      .from("events")
      .update(payload)
      .eq("id", eventIdRaw)
      .eq("invitation_id", invitationId)
      .select("id")
      .maybeSingle();

    if (error) return { ok: false, message: "Gagal menyimpan acara. Coba lagi." };
    if (!updated) return { ok: false, message: "Acara tidak ditemukan." };

    revalidateInvitation(invitationId, [slug]);
    return { ok: true, message: "Acara diperbarui." };
  }

  const { error } = await supabase.from("events").insert({ ...payload, invitation_id: invitationId });
  if (error) return { ok: false, message: "Gagal menambah acara. Coba lagi." };

  revalidateInvitation(invitationId, [slug]);
  return { ok: true, message: "Acara ditambahkan." };
}

export async function deleteEvent(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const eventId = field(formData, "event_id");
  if (!UUID_PATTERN.test(eventId)) {
    return { ok: false, message: "Acara tidak valid." };
  }

  const supabase = await createServerClient();
  const slug = await loadSlug(supabase, invitationId);

  // `invitation_id` ikut difilter: id acara dari undangan lain tidak boleh
  // bisa dihapus hanya bermodal id.
  const { data: deleted, error } = await supabase
    .from("events")
    .delete()
    .eq("id", eventId)
    .eq("invitation_id", invitationId)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menghapus acara. Coba lagi." };
  if (!deleted) return { ok: false, message: "Acara tidak ditemukan." };

  revalidateInvitation(invitationId, [slug]);
  return { ok: true, message: "Acara dihapus." };
}
