"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parse as parseCsv } from "csv-parse/sync";
import { z } from "zod";
import type {
  ActionState,
  GuestImportRowError,
  GuestImportState,
} from "@/lib/dashboard/form-state";
import { parseJakartaDateTimeLocal, toJakartaDateTimeLocal } from "@/lib/dashboard/datetime";
import { getMembership, hasMinimumRole, requireUser } from "@/lib/dashboard/guard";
import {
  GUEST_CATEGORY_VALUES,
  GUEST_TITLE_VALUES,
  slugifyGuestName,
} from "@/lib/dashboard/guest-utils";
import { WISH_STATUS_VALUES } from "@/lib/dashboard/rsvp-utils";
import { validateSlug } from "@/lib/dashboard/slug";
import {
  VENDOR_CATEGORY_VALUES,
  VENDOR_CHANNEL_VALUES,
  VENDOR_STATUS_VALUES,
} from "@/lib/dashboard/vendor-utils";
import { themeContrastIssues } from "@/lib/invitation/contrast";
import { isThemeKey, type ThemeColors } from "@/lib/invitation/themes";
import { designTokensSchema, KNOWN_SECTION_KEYS } from "@/lib/invitation/types";
import { createServerClient, type ServerSupabaseClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EVENT_KINDS: Record<string, true> = { akad: true, resepsi: true, lainnya: true };

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function toNullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}

/** Guard action: null bila boleh lanjut, state error bila tidak. */
async function authorize(
  invitationId: string,
  minRole: "editor" | "owner",
): Promise<ActionState | null> {
  if (!UUID_PATTERN.test(invitationId)) {
    return { ok: false, message: "Undangan tidak valid." };
  }
  const membership = await getMembership(invitationId);
  if (!membership) {
    return { ok: false, message: "Anda tidak punya akses ke undangan ini." };
  }
  if (!hasMinimumRole(membership.role, minRole)) {
    return { ok: false, message: "Anda tidak punya izin untuk perubahan ini." };
  }
  return null;
}

async function loadSlug(supabase: ServerSupabaseClient, invitationId: string): Promise<string | null> {
  const { data } = await supabase
    .from("invitations")
    .select("slug")
    .eq("id", invitationId)
    .maybeSingle();
  return (data as { slug: string } | null)?.slug ?? null;
}

function revalidateInvitation(invitationId: string, slugs: (string | null)[]): void {
  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/${invitationId}`);
  revalidatePath(`/dashboard/${invitationId}/edit`);
  revalidatePath(`/dashboard/${invitationId}/events`);
  revalidatePath(`/dashboard/${invitationId}/guests`);
  revalidatePath(`/dashboard/${invitationId}/theme`);
  revalidatePath(`/dashboard/${invitationId}/rsvp`);
  revalidatePath(`/dashboard/${invitationId}/wishes`);
  revalidatePath(`/dashboard/${invitationId}/media`);
  revalidatePath(`/dashboard/${invitationId}/gifts`);
  for (const slug of slugs) {
    if (slug) revalidatePath(`/${slug}`);
  }
}

/**
 * Membuat undangan baru untuk user yang login. Trigger
 * `handle_new_invitation` membuat membership owner + invitation_settings.
 */
export async function createInvitation(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser("/dashboard");

  const groom = field(formData, "groom_nickname").trim();
  const bride = field(formData, "bride_nickname").trim();
  const slugInput = field(formData, "slug").trim().toLowerCase();

  const fieldErrors: Record<string, string> = {};
  if (!groom) fieldErrors.groom_nickname = "Nama panggilan mempelai pria wajib diisi.";
  else if (groom.length > 60) fieldErrors.groom_nickname = "Maksimal 60 karakter.";
  if (!bride) fieldErrors.bride_nickname = "Nama panggilan mempelai wanita wajib diisi.";
  else if (bride.length > 60) fieldErrors.bride_nickname = "Maksimal 60 karakter.";
  if (slugInput) {
    const slugError = validateSlug(slugInput);
    if (slugError) fieldErrors.slug = slugError;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors };
  }

  const supabase = await createServerClient();
  const generated = slugifyGuestName(`${groom}-${bride}`);
  let baseSlug = slugInput || (generated === "tamu" ? "undangan" : generated);

  // Slug otomatis juga harus lolos daftar terlarang: "Reset" + "Password"
  // menghasilkan `reset-password` yang menabrak route auth.
  if (!slugInput && validateSlug(baseSlug)) {
    baseSlug = `undangan-${randomUUID().slice(0, 6)}`;
  }

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate =
      attempt === 0 ? baseSlug : `${baseSlug.slice(0, 57)}-${attempt + 1}`;

    // Id dibuat di sini, bukan lewat `.select()`: RETURNING tunduk pada policy
    // SELECT (`is_member`), sedangkan membership owner baru dibuat trigger
    // AFTER INSERT. Tanpa RETURNING, insert lolos dan id sudah kita tahu.
    const invitationId = randomUUID();
    const { error } = await supabase.from("invitations").insert({
      id: invitationId,
      owner_id: user.id,
      slug: candidate,
      groom_nickname: groom,
      bride_nickname: bride,
      status: "draft",
    });

    if (!error) {
      revalidatePath("/dashboard");
      redirect(`/dashboard/${invitationId}/edit`);
    }

    if (error.code !== "23505") {
      return { ok: false, message: "Gagal membuat undangan. Coba lagi." };
    }
    if (slugInput) {
      return { ok: false, fieldErrors: { slug: "Slug sudah dipakai." } };
    }
  }

  return { ok: false, message: "Gagal membuat slug unik. Coba lagi." };
}

const text = (max: number) => z.string().trim().max(max, `Maksimal ${max} karakter.`);

const invitationSchema = z.object({
  groom_nickname: z
    .string()
    .trim()
    .min(1, "Nama panggilan mempelai pria wajib diisi.")
    .max(60, "Maksimal 60 karakter."),
  groom_full_name: text(120),
  groom_parents: text(160),
  bride_nickname: z
    .string()
    .trim()
    .min(1, "Nama panggilan mempelai wanita wajib diisi.")
    .max(60, "Maksimal 60 karakter."),
  bride_full_name: text(120),
  bride_parents: text(160),
  quote_text: text(500),
  quote_source: text(120),
  slug: z.string().trim().min(1, "Slug wajib diisi."),
});

export async function updateInvitation(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const supabase = await createServerClient();
  const { data: currentData, error: readError } = await supabase
    .from("invitations")
    .select("id, slug, status, deleted_at")
    .eq("id", invitationId)
    .maybeSingle();

  const current = currentData as
    | { id: string; slug: string; status: string; deleted_at: string | null }
    | null;

  if (readError || !current || current.deleted_at !== null) {
    return { ok: false, message: "Undangan tidak ditemukan." };
  }

  const parsed = invitationSchema.safeParse({
    groom_nickname: field(formData, "groom_nickname"),
    groom_full_name: field(formData, "groom_full_name"),
    groom_parents: field(formData, "groom_parents"),
    bride_nickname: field(formData, "bride_nickname"),
    bride_full_name: field(formData, "bride_full_name"),
    bride_parents: field(formData, "bride_parents"),
    quote_text: field(formData, "quote_text"),
    quote_source: field(formData, "quote_source"),
    slug: field(formData, "slug"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Periksa kembali isian yang ditandai.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const value = parsed.data;

  if (value.slug !== current.slug) {
    if (current.status !== "draft") {
      return {
        ok: false,
        fieldErrors: { slug: "Slug hanya bisa diubah selama undangan masih draf." },
      };
    }
    const slugError = validateSlug(value.slug);
    if (slugError) return { ok: false, fieldErrors: { slug: slugError } };
  }

  // Kolom di luar daftar ini (owner_id, status, deleted_at, published_at)
  // tidak pernah diterima dari form.
  const { data: updated, error } = await supabase
    .from("invitations")
    .update({
      groom_nickname: value.groom_nickname,
      groom_full_name: toNullable(value.groom_full_name),
      groom_parents: toNullable(value.groom_parents),
      bride_nickname: value.bride_nickname,
      bride_full_name: toNullable(value.bride_full_name),
      bride_parents: toNullable(value.bride_parents),
      quote_text: toNullable(value.quote_text),
      quote_source: toNullable(value.quote_source),
      slug: value.slug,
    })
    .eq("id", invitationId)
    .select("slug")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, fieldErrors: { slug: "Slug sudah dipakai." } };
    }
    return { ok: false, message: "Gagal menyimpan perubahan. Coba lagi." };
  }
  if (!updated) {
    return { ok: false, message: "Undangan tidak ditemukan." };
  }

  revalidateInvitation(invitationId, [current.slug, value.slug]);
  return { ok: true, message: "Perubahan disimpan." };
}

export async function publishInvitation(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "owner");
  if (denied) return denied;

  const supabase = await createServerClient();
  const { data: currentData, error: readError } = await supabase
    .from("invitations")
    .select("slug, status, groom_nickname, bride_nickname, published_at, deleted_at")
    .eq("id", invitationId)
    .maybeSingle();

  const current = currentData as
    | {
        slug: string;
        status: string;
        groom_nickname: string;
        bride_nickname: string;
        published_at: string | null;
        deleted_at: string | null;
      }
    | null;

  if (readError || !current || current.deleted_at !== null) {
    return { ok: false, message: "Undangan tidak ditemukan." };
  }

  if (current.status === "active") {
    return { ok: true, message: "Undangan sudah aktif." };
  }

  const fieldErrors: Record<string, string> = {};

  const slugError = validateSlug(current.slug);
  if (slugError) fieldErrors.slug = slugError;
  if (!current.groom_nickname.trim()) fieldErrors.groom_nickname = "Nama panggilan mempelai pria kosong.";
  if (!current.bride_nickname.trim()) fieldErrors.bride_nickname = "Nama panggilan mempelai wanita kosong.";

  const { data: activeEvent, error: eventError } = await supabase
    .from("events")
    .select("id")
    .eq("invitation_id", invitationId)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (eventError || !activeEvent) {
    fieldErrors.events = "Aktifkan minimal satu acara sebelum publikasi.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Undangan belum bisa dipublikasikan.", fieldErrors };
  }

  const { error } = await supabase
    .from("invitations")
    .update({
      status: "active",
      ...(current.published_at ? {} : { published_at: new Date().toISOString() }),
    })
    .eq("id", invitationId);

  if (error) {
    return { ok: false, message: "Gagal mempublikasikan undangan. Coba lagi." };
  }

  revalidateInvitation(invitationId, [current.slug]);
  return { ok: true, message: "Undangan dipublikasikan." };
}

export async function unpublishInvitation(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "owner");
  if (denied) return denied;

  const supabase = await createServerClient();
  const { data: currentData, error: readError } = await supabase
    .from("invitations")
    .select("slug, status, deleted_at")
    .eq("id", invitationId)
    .maybeSingle();

  const current = currentData as
    | { slug: string; status: string; deleted_at: string | null }
    | null;

  if (readError || !current || current.deleted_at !== null) {
    return { ok: false, message: "Undangan tidak ditemukan." };
  }
  if (current.status !== "active") {
    return { ok: false, message: "Undangan ini tidak sedang aktif." };
  }

  const { error } = await supabase
    .from("invitations")
    .update({ status: "draft", published_at: null })
    .eq("id", invitationId);

  if (error) return { ok: false, message: "Gagal mengembalikan undangan ke draf. Coba lagi." };

  revalidateInvitation(invitationId, [current.slug]);
  return {
    ok: true,
    message: "Undangan kembali ke draf. Tautan lama tidak lagi bisa dibuka sampai dipublikasikan lagi.",
  };
}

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
// ---------------------------------------------------------------- tamu

const CSV_HEADER = ["nama", "gelar", "telepon", "kategori", "kursi", "acara"];
const MAX_CSV_BYTES = 256 * 1024;
const MAX_CSV_ROWS = 500;

interface GuestFormValues {
  name: string;
  title: string;
  phone: string | null;
  category: string;
  seats: number;
  eventIds: string[];
}

function parseGuestForm(formData: FormData): {
  values: GuestFormValues;
  fieldErrors: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  const name = field(formData, "name").trim();
  if (!name) fieldErrors.name = "Nama tamu wajib diisi.";
  else if (name.length > 120) fieldErrors.name = "Maksimal 120 karakter.";

  const title = field(formData, "title") || "tanpa_gelar";
  if (GUEST_TITLE_VALUES[title] !== true) fieldErrors.title = "Gelar tidak valid.";

  const phone = toNullable(field(formData, "phone"));
  if (phone && phone.length > 40) fieldErrors.phone = "Maksimal 40 karakter.";

  const category = field(formData, "category") || "lainnya";
  if (GUEST_CATEGORY_VALUES[category] !== true) fieldErrors.category = "Kategori tidak valid.";

  const seatsRaw = field(formData, "seats").trim() || "1";
  const seats = Number(seatsRaw);
  if (!Number.isInteger(seats) || seats < 1 || seats > 20) {
    fieldErrors.seats = "Kursi harus bilangan bulat 1–20.";
  }

  const eventIds = formData
    .getAll("event_ids")
    .filter((value): value is string => typeof value === "string");

  if (eventIds.some((eventId) => !UUID_PATTERN.test(eventId))) {
    fieldErrors.event_ids = "Acara tidak valid.";
  }

  return {
    values: { name, title, phone, category, seats, eventIds: [...new Set(eventIds)] },
    fieldErrors,
  };
}

/** Pastikan semua id acara benar-benar milik undangan ini. */
async function resolveEventIds(
  supabase: ServerSupabaseClient,
  invitationId: string,
  eventIds: string[],
): Promise<string[] | null> {
  if (eventIds.length === 0) return [];

  const { data, error } = await supabase
    .from("events")
    .select("id")
    .eq("invitation_id", invitationId)
    .in("id", eventIds);

  if (error) return null;

  const found = new Set(((data ?? []) as { id: string }[]).map((row) => row.id));
  if (found.size !== eventIds.length) return null;

  return eventIds;
}

/** Termasuk tamu soft-deleted: unique(invitation_id, slug) berlaku global. */
async function loadGuestSlugs(
  supabase: ServerSupabaseClient,
  invitationId: string,
): Promise<Set<string>> {
  const { data } = await supabase
    .from("guests")
    .select("slug")
    .eq("invitation_id", invitationId);

  return new Set(((data ?? []) as { slug: string }[]).map((row) => row.slug));
}

function startGuestSlug(base: string, taken: Set<string>): string | null {
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    if (!taken.has(candidate)) return candidate;
  }
  return null;
}

export async function createGuest(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const { values, fieldErrors } = parseGuestForm(formData);
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors };
  }

  const supabase = await createServerClient();
  const eventIds = await resolveEventIds(supabase, invitationId, values.eventIds);
  if (!eventIds) return { ok: false, fieldErrors: { event_ids: "Acara tidak valid." } };

  const slug = startGuestSlug(slugifyGuestName(values.name), await loadGuestSlugs(supabase, invitationId));
  if (!slug) {
    return {
      ok: false,
      fieldErrors: { name: "Sudah ada 20 variasi slug untuk nama ini. Ubah nama tamu." },
    };
  }

  const { data: insertedData, error } = await supabase
    .from("guests")
    .insert({
      invitation_id: invitationId,
      name: values.name,
      title: values.title,
      phone: values.phone,
      category: values.category,
      seats: values.seats,
      slug,
    })
    .select("id, slug")
    .maybeSingle();

  const guest = insertedData as { id: string; slug: string } | null;

  if (error) {
    if (error.code === "23505") {
      return { ok: false, fieldErrors: { name: "Slug tamu bentrok. Coba lagi." } };
    }
    return { ok: false, message: "Gagal menambah tamu. Coba lagi." };
  }
  if (!guest) return { ok: false, message: "Gagal menambah tamu. Coba lagi." };

  if (eventIds.length > 0) {
    const { error: linkError } = await supabase
      .from("guest_events")
      .insert(eventIds.map((eventId) => ({ guest_id: guest.id, event_id: eventId })));

    if (linkError) {
      // Batalkan tamu yang baru dibuat supaya tidak ada data setengah jadi.
      await supabase.from("guests").delete().eq("id", guest.id).eq("invitation_id", invitationId);
      return { ok: false, message: "Gagal menyimpan acara tamu. Coba lagi." };
    }
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: `Tamu ditambahkan (/${guest.slug}).` };
}

export async function updateGuest(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const guestId = field(formData, "guest_id");
  if (!UUID_PATTERN.test(guestId)) return { ok: false, message: "Tamu tidak valid." };

  const { values, fieldErrors } = parseGuestForm(formData);
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors };
  }

  const supabase = await createServerClient();
  const eventIds = await resolveEventIds(supabase, invitationId, values.eventIds);
  if (!eventIds) return { ok: false, fieldErrors: { event_ids: "Acara tidak valid." } };

  const { data: existingData, error: readError } = await supabase
    .from("guests")
    .select("id, slug")
    .eq("id", guestId)
    .eq("invitation_id", invitationId)
    .is("deleted_at", null)
    .maybeSingle();

  const existing = existingData as { id: string; slug: string } | null;
  if (readError || !existing) return { ok: false, message: "Tamu tidak ditemukan." };

  // Slug sengaja tidak diubah: tautan yang sudah tersebar harus tetap hidup.
  const { data: updated, error } = await supabase
    .from("guests")
    .update({
      name: values.name,
      title: values.title,
      phone: values.phone,
      category: values.category,
      seats: values.seats,
    })
    .eq("id", guestId)
    .eq("invitation_id", invitationId)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menyimpan tamu. Coba lagi." };
  if (!updated) return { ok: false, message: "Tamu tidak ditemukan." };

  const { data: linkData, error: linkReadError } = await supabase
    .from("guest_events")
    .select("event_id")
    .eq("guest_id", guestId);

  if (linkReadError) {
    revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
    return { ok: true, message: "Data tamu tersimpan, tetapi tautan acara gagal dibaca." };
  }

  const current = new Set(
    ((linkData ?? []) as { event_id: string }[]).map((row) => row.event_id),
  );
  const selected = new Set(eventIds);
  const toAdd = eventIds.filter((eventId) => !current.has(eventId));
  const toRemove = [...current].filter((eventId) => !selected.has(eventId));

  // Tambah dulu, baru hapus: tamu tidak pernah kehilangan acara yang dipertahankan.
  if (toAdd.length > 0) {
    const { error: addError } = await supabase
      .from("guest_events")
      .insert(toAdd.map((eventId) => ({ guest_id: guestId, event_id: eventId })));

    if (addError) {
      revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
      return { ok: true, message: "Data tamu tersimpan, tetapi acara baru gagal ditautkan." };
    }
  }

  if (toRemove.length > 0) {
    const { error: removeError } = await supabase
      .from("guest_events")
      .delete()
      .eq("guest_id", guestId)
      .in("event_id", toRemove);

    if (removeError) {
      revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
      return { ok: true, message: "Data tamu tersimpan, tetapi acara lama gagal dilepas." };
    }
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Data tamu diperbarui." };
}

export async function deleteGuest(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const guestId = field(formData, "guest_id");
  if (!UUID_PATTERN.test(guestId)) return { ok: false, message: "Tamu tidak valid." };

  const supabase = await createServerClient();

  // Soft delete: RSVP, ucapan, dan statistik kunjungan tetap tersimpan.
  const { data: deleted, error } = await supabase
    .from("guests")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", guestId)
    .eq("invitation_id", invitationId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menghapus tamu. Coba lagi." };
  if (!deleted) return { ok: false, message: "Tamu tidak ditemukan." };

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Tamu dihapus." };
}

export async function markSent(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const guestId = field(formData, "guest_id");
  if (!UUID_PATTERN.test(guestId)) return { ok: false, message: "Tamu tidak valid." };

  const supabase = await createServerClient();
  const { data: currentData, error: readError } = await supabase
    .from("guests")
    .select("sent_at")
    .eq("id", guestId)
    .eq("invitation_id", invitationId)
    .is("deleted_at", null)
    .maybeSingle();

  const current = currentData as { sent_at: string | null } | null;
  if (readError || !current) return { ok: false, message: "Tamu tidak ditemukan." };

  // Idempoten: `sent_at` pertama dipertahankan saat tombol diklik lagi.
  const sentAt = current.sent_at ?? new Date().toISOString();
  const { data: updated, error } = await supabase
    .from("guests")
    .update({ delivery: "terkirim", sent_at: sentAt })
    .eq("id", guestId)
    .eq("invitation_id", invitationId)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menandai terkirim. Coba lagi." };
  if (!updated) return { ok: false, message: "Tamu tidak ditemukan." };

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Tamu ditandai terkirim." };
}

export async function bulkMarkSent(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const ids = Array.from(
    new Set(
      formData
        .getAll("guest_ids")
        .filter((value): value is string => typeof value === "string")
        .filter((value) => UUID_PATTERN.test(value)),
    ),
  ).slice(0, 500);

  if (ids.length === 0) return { ok: false, message: "Pilih minimal satu tamu." };

  const supabase = await createServerClient();
  const { data: updated, error } = await supabase
    .from("guests")
    .update({ delivery: "terkirim" })
    .in("id", ids)
    .eq("invitation_id", invitationId)
    .is("deleted_at", null)
    .select("id");

  if (error) return { ok: false, message: "Gagal menandai tamu. Coba lagi." };

  const sentAt = new Date().toISOString();
  const { error: sentAtError } = await supabase
    .from("guests")
    .update({ sent_at: sentAt })
    .in("id", ids)
    .eq("invitation_id", invitationId)
    .is("sent_at", null);

  if (sentAtError) {
    return { ok: false, message: "Tamu ditandai terkirim, tetapi waktu kirim gagal dicatat." };
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  const count = (updated ?? []).length;
  return { ok: true, message: `${count} tamu ditandai terkirim.` };
}

export async function importGuestsCsv(
  _prevState: GuestImportState,
  formData: FormData,
): Promise<GuestImportState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const file = formData.get("file");
  let content = field(formData, "csv");

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_CSV_BYTES) {
      return { ok: false, message: "Ukuran file melebihi 256 KB." };
    }
    content = await file.text();
  }

  content = content.trim();
  if (!content) {
    return { ok: false, message: "Pilih file CSV atau tempel teks CSV." };
  }
  if (new TextEncoder().encode(content).length > MAX_CSV_BYTES) {
    return { ok: false, message: "Isi CSV melebihi 256 KB." };
  }

  let rows: string[][];
  try {
    rows = parseCsv(content, {
      bom: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    }) as string[][];
  } catch {
    return { ok: false, message: "CSV tidak bisa dibaca. Periksa tanda kutip dan pemisahnya." };
  }

  if (rows.length === 0) return { ok: false, message: "CSV tidak berisi baris data." };

  const header = rows[0].map((cell) => String(cell ?? "").trim().toLowerCase());
  if (
    header.length !== CSV_HEADER.length ||
    CSV_HEADER.some((expected, index) => header[index] !== expected)
  ) {
    return { ok: false, message: "Header wajib: nama,gelar,telepon,kategori,kursi,acara." };
  }

  const dataRows = rows.slice(1);
  if (dataRows.length === 0) return { ok: false, message: "CSV tidak berisi baris data." };
  if (dataRows.length > MAX_CSV_ROWS) {
    return { ok: false, message: `Maksimal ${MAX_CSV_ROWS} baris per import.` };
  }

  const supabase = await createServerClient();
  const { data: eventData, error: eventError } = await supabase
    .from("events")
    .select("id, kind, is_active")
    .eq("invitation_id", invitationId);

  if (eventError) return { ok: false, message: "Gagal membaca acara undangan." };

  const events = (eventData ?? []) as { id: string; kind: string; is_active: boolean }[];
  const activeEventIds = events.filter((event) => event.is_active).map((event) => event.id);
  const taken = await loadGuestSlugs(supabase, invitationId);

  const rowErrors: GuestImportRowError[] = [];
  const entries: {
    name: string;
    title: string;
    phone: string | null;
    category: string;
    seats: number;
    eventIds: string[];
    slug: string;
  }[] = [];

  dataRows.forEach((row, index) => {
    // Baris 1 adalah header, jadi baris data pertama = baris 2.
    const line = index + 2;
    const messages: string[] = [];

    if (row.length !== CSV_HEADER.length) {
      messages.push(`jumlah kolom harus ${CSV_HEADER.length}`);
    }

    const cells = CSV_HEADER.map((_, cellIndex) => String(row[cellIndex] ?? "").trim());
    const [name, titleRaw, phoneRaw, categoryRaw, seatsRaw, eventsRaw] = cells;

    if (!name) messages.push("nama wajib diisi");
    else if (name.length > 120) messages.push("nama maksimal 120 karakter");

    const title = titleRaw.toLowerCase() || "tanpa_gelar";
    if (GUEST_TITLE_VALUES[title] !== true) {
      messages.push(`gelar tidak dikenal: ${titleRaw}`);
    }

    const category = categoryRaw.toLowerCase() || "lainnya";
    if (GUEST_CATEGORY_VALUES[category] !== true) {
      messages.push(`kategori tidak dikenal: ${categoryRaw}`);
    }

    const seats = seatsRaw === "" ? 1 : Number(seatsRaw);
    if (!Number.isInteger(seats) || seats < 1 || seats > 20) {
      messages.push("kursi harus bilangan bulat 1–20");
    }

    if (phoneRaw.length > 40) messages.push("telepon maksimal 40 karakter");

    let eventIds: string[] = [];
    if (!eventsRaw) {
      eventIds = activeEventIds;
    } else {
      const kinds = [
        ...new Set(
          eventsRaw
            .split(";")
            .map((kind) => kind.trim().toLowerCase())
            .filter(Boolean),
        ),
      ];
      const unknownKind = kinds.find((kind) => EVENT_KINDS[kind] !== true);
      if (unknownKind) {
        messages.push(`jenis acara tidak dikenal: ${unknownKind}`);
      } else {
        for (const kind of kinds) {
          const ids = events.filter((event) => event.kind === kind).map((event) => event.id);
          if (ids.length === 0) messages.push(`acara ${kind} belum dibuat`);
          else eventIds.push(...ids);
        }
        eventIds = [...new Set(eventIds)];
      }
    }

    const slug = slugifyGuestName(name);
    if (messages.length === 0) {
      if (taken.has(slug)) messages.push(`slug "${slug}" sudah dipakai`);
      else taken.add(slug);
    }

    if (messages.length > 0) {
      rowErrors.push({ line, message: messages.join("; ") });
      return;
    }

    entries.push({
      name,
      title,
      phone: phoneRaw || null,
      category,
      seats,
      eventIds,
      slug,
    });
  });

  if (rowErrors.length > 0) {
    return {
      ok: false,
      message: `${rowErrors.length} baris bermasalah; tidak ada data yang ditulis.`,
      rowErrors: rowErrors.slice(0, 10),
    };
  }

  const { data: insertedData, error: insertError } = await supabase
    .from("guests")
    .insert(
      entries.map((entry) => ({
        invitation_id: invitationId,
        name: entry.name,
        title: entry.title,
        phone: entry.phone,
        category: entry.category,
        seats: entry.seats,
        slug: entry.slug,
      })),
    )
    .select("id, slug");

  if (insertError) {
    if (insertError.code === "23505") {
      return { ok: false, message: "Slug tamu bentrok dengan data terbaru. Coba lagi." };
    }
    return { ok: false, message: "Gagal menulis tamu. Tidak ada data yang disimpan." };
  }

  const inserted = (insertedData ?? []) as { id: string; slug: string }[];

  if (inserted.length !== entries.length) {
    if (inserted.length > 0) {
      await supabase.from("guests").delete().in("id", inserted.map((guest) => guest.id));
    }
    return { ok: false, message: "Import gagal; tidak ada data yang disimpan." };
  }

  const eventIdsBySlug = new Map(entries.map((entry) => [entry.slug, entry.eventIds]));
  const links = inserted.flatMap((guest) =>
    (eventIdsBySlug.get(guest.slug) ?? []).map((eventId) => ({
      guest_id: guest.id,
      event_id: eventId,
    })),
  );

  if (links.length > 0) {
    const { error: linkError } = await supabase.from("guest_events").insert(links);
    if (linkError) {
      await supabase.from("guests").delete().in("id", inserted.map((guest) => guest.id));
      return { ok: false, message: "Gagal menyimpan tautan acara; import dibatalkan." };
    }
  }

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return {
    ok: true,
    message: `${inserted.length} tamu diimpor.`,
    importedCount: inserted.length,
  };
}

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

export async function uploadMusic(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Pilih file audio terlebih dahulu." };
  }
  if (file.size > MAX_MUSIC_BYTES) {
    return { ok: false, message: "Ukuran musik maksimal 4 MB." };
  }
  if (!file.type.startsWith("audio/")) {
    return { ok: false, message: "File harus berjenis audio (audio/*)." };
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

  const path = `${invitationId}/music/${randomUUID()}-${sanitizeFileName(file.name)}`;
  const { error: uploadError } = await supabase.storage
    .from(MUSIC_BUCKET)
    .upload(path, await file.arrayBuffer(), {
      contentType: file.type,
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

  if (settings.music_track_path) {
    const { error: removeError } = await supabase.storage
      .from(MUSIC_BUCKET)
      .remove([settings.music_track_path]);
    if (removeError) {
      console.warn("[dashboard] gagal menghapus objek musik:", removeError.message);
    }
  }

  const { error } = await supabase
    .from("invitation_settings")
    .update({ music_track_path: null })
    .eq("invitation_id", invitationId);

  if (error) return { ok: false, message: "Gagal menghapus musik. Coba lagi." };

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Musik dihapus." };
}

export async function uploadCover(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Pilih foto sampul terlebih dahulu." };
  }
  if (file.size > MAX_COVER_BYTES) {
    return { ok: false, message: "Ukuran foto maksimal 4 MB." };
  }
  const extension = COVER_MIME_EXT[file.type];
  if (!extension) {
    return { ok: false, message: "Foto harus JPG, PNG, atau WebP." };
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

  const path = `${invitationId}/cover-${randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from(COVERS_BUCKET)
    .upload(path, await file.arrayBuffer(), {
      contentType: file.type,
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
  return { ok: true, message: "Foto sampul diperbarui." };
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

  if (current.cover_photo_path) {
    const { error: removeError } = await supabase.storage
      .from(COVERS_BUCKET)
      .remove([current.cover_photo_path]);
    if (removeError) {
      console.warn("[dashboard] gagal menghapus objek foto sampul:", removeError.message);
    }
  }

  const { error } = await supabase
    .from("invitations")
    .update({ cover_photo_path: null })
    .eq("id", invitationId);

  if (error) return { ok: false, message: "Gagal menghapus foto. Coba lagi." };

  revalidateInvitation(invitationId, [await loadSlug(supabase, invitationId)]);
  return { ok: true, message: "Foto sampul dihapus." };
}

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

// ---------------------------------------------------------------- vendor

interface VendorFormValues {
  name: string;
  category: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  rating: number | null;
  review_count: number;
  description: string | null;
  price_note: string | null;
  status: string;
  source_url: string | null;
}

function parseVendorForm(formData: FormData): {
  values: VendorFormValues;
  fieldErrors: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  const name = field(formData, "name").trim();
  if (!name) fieldErrors.name = "Nama vendor wajib diisi.";
  else if (name.length > 200) fieldErrors.name = "Maksimal 200 karakter.";

  const category = field(formData, "category");
  if (VENDOR_CATEGORY_VALUES[category] !== true) {
    fieldErrors.category = "Kategori tidak valid.";
  }

  const status = field(formData, "status") || "baru";
  if (VENDOR_STATUS_VALUES[status] !== true) {
    fieldErrors.status = "Status tidak valid.";
  }

  const city = toNullable(field(formData, "city"));
  if (city && city.length > 100) fieldErrors.city = "Maksimal 100 karakter.";

  const address = toNullable(field(formData, "address"));
  if (address && address.length > 300) fieldErrors.address = "Maksimal 300 karakter.";

  const phone = toNullable(field(formData, "phone"));
  if (phone && phone.length > 50) fieldErrors.phone = "Maksimal 50 karakter.";

  const email = toNullable(field(formData, "email"));
  if (email) {
    if (email.length > 200) fieldErrors.email = "Maksimal 200 karakter.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fieldErrors.email = "Email tidak valid.";
  }

  const instagram = toNullable(field(formData, "instagram"));
  if (instagram && instagram.length > 100) fieldErrors.instagram = "Maksimal 100 karakter.";

  const ratingRaw = field(formData, "rating").trim();
  let rating: number | null = null;
  if (ratingRaw) {
    if (!/^[0-5](?:\.\d)?$/.test(ratingRaw)) {
      fieldErrors.rating = "Rating 0–5 dengan maksimal satu desimal.";
    } else {
      rating = Number(ratingRaw);
    }
  }

  const reviewCountRaw = field(formData, "review_count").trim() || "0";
  const reviewCount = Number(reviewCountRaw);
  if (!Number.isInteger(reviewCount) || reviewCount < 0 || reviewCount > 1_000_000) {
    fieldErrors.review_count = "Jumlah ulasan harus bilangan bulat ≥ 0.";
  }

  const description = toNullable(field(formData, "description"));
  if (description && description.length > 1000) fieldErrors.description = "Maksimal 1000 karakter.";

  const priceNote = toNullable(field(formData, "price_note"));
  if (priceNote && priceNote.length > 200) fieldErrors.price_note = "Maksimal 200 karakter.";

  const sourceUrl = toNullable(field(formData, "source_url"));
  if (sourceUrl) {
    if (sourceUrl.length > 500) {
      fieldErrors.source_url = "Maksimal 500 karakter.";
    } else {
      try {
        const parsedUrl = new URL(sourceUrl);
        if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
          fieldErrors.source_url = "URL harus diawali http:// atau https://.";
        }
      } catch {
        fieldErrors.source_url = "URL tidak valid.";
      }
    }
  }

  return {
    values: {
      name,
      category,
      city,
      address,
      phone,
      email,
      instagram,
      rating,
      review_count: reviewCount,
      description,
      price_note: priceNote,
      status,
      source_url: sourceUrl,
    },
    fieldErrors,
  };
}

export async function upsertVendor(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser("/dashboard/vendors");

  const vendorId = field(formData, "vendor_id").trim();
  if (vendorId && !UUID_PATTERN.test(vendorId)) {
    return { ok: false, message: "Vendor tidak valid." };
  }

  const { values, fieldErrors } = parseVendorForm(formData);
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors };
  }

  const supabase = await createServerClient();

  if (vendorId) {
    const { data: updated, error } = await supabase
      .from("vendors")
      .update(values)
      .eq("id", vendorId)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        return { ok: false, fieldErrors: { source_url: "URL sumber sudah dipakai." } };
      }
      return { ok: false, message: "Gagal menyimpan vendor. Coba lagi." };
    }
    if (!updated) return { ok: false, message: "Vendor tidak ditemukan." };

    revalidatePath("/dashboard/vendors");
    return { ok: true, message: "Vendor diperbarui." };
  }

  const { data: inserted, error } = await supabase
    .from("vendors")
    .insert({ ...values, source: "manual", created_by: user.id })
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, fieldErrors: { source_url: "URL sumber sudah dipakai." } };
    }
    return { ok: false, message: "Gagal menambah vendor. Coba lagi." };
  }
  if (!inserted) return { ok: false, message: "Gagal menambah vendor. Coba lagi." };

  revalidatePath("/dashboard/vendors");
  return { ok: true, message: "Vendor ditambahkan." };
}

export async function deleteVendor(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireUser("/dashboard/vendors");

  const vendorId = field(formData, "vendor_id");
  if (!UUID_PATTERN.test(vendorId)) return { ok: false, message: "Vendor tidak valid." };

  const supabase = await createServerClient();
  const { data: deleted, error } = await supabase
    .from("vendors")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", vendorId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, message: "Gagal menghapus vendor. Coba lagi." };
  if (!deleted) return { ok: false, message: "Vendor tidak ditemukan." };

  revalidatePath("/dashboard/vendors");
  return { ok: true, message: "Vendor dihapus dari daftar." };
}

export async function addVendorContact(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser("/dashboard/vendors");

  const vendorId = field(formData, "vendor_id");
  if (!UUID_PATTERN.test(vendorId)) return { ok: false, message: "Vendor tidak valid." };

  const channel = field(formData, "channel");
  if (VENDOR_CHANNEL_VALUES[channel] !== true) {
    return { ok: false, message: "Kanal kontak tidak valid." };
  }

  const note = toNullable(field(formData, "note"));
  if (note && note.length > 300) {
    return { ok: false, fieldErrors: { note: "Maksimal 300 karakter." } };
  }

  const outcome = toNullable(field(formData, "outcome"));
  if (outcome && outcome.length > 200) {
    return { ok: false, fieldErrors: { outcome: "Maksimal 200 karakter." } };
  }

  const supabase = await createServerClient();
  const { data: vendor, error: vendorError } = await supabase
    .from("vendors")
    .select("id")
    .eq("id", vendorId)
    .is("deleted_at", null)
    .maybeSingle();

  if (vendorError || !vendor) return { ok: false, message: "Vendor tidak ditemukan." };

  const { error } = await supabase.from("vendor_contacts").insert({
    vendor_id: vendorId,
    channel,
    note,
    outcome,
    created_by: user.id,
  });

  if (error) return { ok: false, message: "Gagal menyimpan kontak. Coba lagi." };

  revalidatePath("/dashboard/vendors");
  return { ok: true, message: "Kontak dicatat." };
}

// ---------------------------------------------------------------- media galeri & hadiah

const MEDIA_BUCKET = "invitation-media";
const MAX_MEDIA_BYTES = 4 * 1024 * 1024;

const MEDIA_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Unggahan dibatasi galeri dulu; kind lain (couple/story/cover) belum punya UI. */
const UPLOAD_MEDIA_KINDS: Record<string, true> = { gallery: true };

/**
 * Kind yang boleh dipilih saat mengubah baris: hanya yang benar-benar
 * dirender halaman publik. Sampul memakai `invitations.cover_photo_path`
 * (bukan `media`), dan `couple` belum dikonsumsi section mana pun.
 */
const EDITABLE_MEDIA_KINDS: Record<string, true> = {
  gallery: true,
  story: true,
};

const GIFT_KIND_VALUES: Record<string, true> = { bank: true, ewallet: true, alamat: true };

/**
 * Bilangan bulat opsional dalam rentang. `undefined` menandai nilai tidak valid
 * supaya pemanggil bisa mengisi `fieldErrors`.
 */
function parseOptionalInteger(
  raw: string,
  min: number,
  max: number,
): number | null | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < min || value > max) return undefined;
  return value;
}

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
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "editor");
  if (denied) return denied;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Pilih foto terlebih dahulu." };
  }
  if (file.size > MAX_MEDIA_BYTES) {
    return { ok: false, message: "Ukuran foto maksimal 4 MB." };
  }
  const extension = MEDIA_MIME_EXT[file.type];
  if (!extension) {
    return { ok: false, message: "Foto harus JPG, PNG, atau WebP." };
  }

  const { values, fieldErrors } = parseMediaForm(formData, UPLOAD_MEDIA_KINDS);
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Periksa kembali isian yang ditandai.", fieldErrors };
  }

  const supabase = await createServerClient();
  const path = `${invitationId}/${values.kind}/${randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, await file.arrayBuffer(), {
      contentType: file.type,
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
  const { data, error } = await supabase
    .from("media")
    .select("id, sort_order")
    .eq("invitation_id", invitationId)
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
