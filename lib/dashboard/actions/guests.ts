"use server";

import { parse as parseCsv } from "csv-parse/sync";
import type {
  ActionState,
  GuestImportRowError,
  GuestImportState,
} from "@/lib/dashboard/form-state";
import {
  GUEST_CATEGORY_VALUES,
  GUEST_TITLE_VALUES,
  slugifyGuestName,
} from "@/lib/dashboard/guest-utils";
import { createServerClient, type ServerSupabaseClient } from "@/lib/supabase/server";
import { normalizeWhatsappPhone, WHATSAPP_PHONE_ERROR } from "@/lib/whatsapp/phone";
import {
  authorize,
  EVENT_KINDS,
  field,
  loadSlug,
  revalidateInvitation,
  toNullable,
  UUID_PATTERN,
} from "./shared";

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

  const phoneRaw = toNullable(field(formData, "phone"));
  const phone = phoneRaw ? normalizeWhatsappPhone(phoneRaw) : null;
  if (phoneRaw && !phone) fieldErrors.phone = WHATSAPP_PHONE_ERROR;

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
  // Detail, assignment akhir, dan RSVP yang dicabut disimpan dalam satu
  // transaksi yang mengunci tamu bersama save_rsvp. Slug tetap dipertahankan.
  const { data: result, error } = await supabase.rpc("update_guest", {
    p_invitation: invitationId,
    p_guest: guestId,
    p_name: values.name,
    p_title: values.title,
    p_phone: values.phone,
    p_category: values.category,
    p_seats: values.seats,
    p_event_ids: values.eventIds,
  });

  if (error) return { ok: false, message: "Gagal menyimpan tamu. Coba lagi." };
  if (result === "event") return { ok: false, fieldErrors: { event_ids: "Acara tidak valid." } };
  if (result === "not_found") return { ok: false, message: "Tamu tidak ditemukan." };
  if (result !== "ok") return { ok: false, message: "Gagal menyimpan tamu. Coba lagi." };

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
  // Trigger DB mempertahankan sent_at pertama dan status dibuka berdasarkan
  // baris yang terkunci, termasuk jika tracking berjalan bersamaan.
  const { data: updated, error } = await supabase
    .from("guests")
    .update({ delivery: "terkirim", sent_at: new Date().toISOString() })
    .eq("id", guestId)
    .eq("invitation_id", invitationId)
    .is("deleted_at", null)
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
    .update({ delivery: "terkirim", sent_at: new Date().toISOString() })
    .in("id", ids)
    .eq("invitation_id", invitationId)
    .eq("delivery", "belum_dikirim")
    .is("deleted_at", null)
    .select("id");

  if (error) return { ok: false, message: "Gagal menandai tamu. Coba lagi." };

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

    const phone = phoneRaw ? normalizeWhatsappPhone(phoneRaw) : null;
    if (phoneRaw && !phone) messages.push(WHATSAPP_PHONE_ERROR);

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
      phone,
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

