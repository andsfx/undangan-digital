"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/dashboard/form-state";
import { requireUser } from "@/lib/dashboard/guard";
import {
  VENDOR_CATEGORY_VALUES,
  VENDOR_CHANNEL_VALUES,
  VENDOR_PREVIEW_MESSAGE,
  VENDOR_STATUS_VALUES,
  VENDORS_PREVIEW_ONLY,
} from "@/lib/dashboard/vendor-utils";
import { createServerClient } from "@/lib/supabase/server";
import { field, toNullable, UUID_PATTERN } from "./shared";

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
  if (VENDORS_PREVIEW_ONLY) return { ok: false, message: VENDOR_PREVIEW_MESSAGE };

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
    if (!updated) return { ok: false, message: "Vendor tidak ditemukan atau bersifat read-only (katalog bawaan)." };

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
  if (VENDORS_PREVIEW_ONLY) return { ok: false, message: VENDOR_PREVIEW_MESSAGE };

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
  if (!deleted) return { ok: false, message: "Vendor tidak ditemukan atau bersifat read-only (katalog bawaan)." };

  revalidatePath("/dashboard/vendors");
  return { ok: true, message: "Vendor dihapus dari daftar." };
}

export async function addVendorContact(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser("/dashboard/vendors");
  if (VENDORS_PREVIEW_ONLY) return { ok: false, message: VENDOR_PREVIEW_MESSAGE };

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

