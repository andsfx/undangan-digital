"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/lib/dashboard/form-state";
import { planInvitationAssetCopies, type AssetCopies, type DuplicationSnapshot } from "@/lib/dashboard/duplication";
import { slugifyGuestName } from "@/lib/dashboard/guest-utils";
import { requireUser } from "@/lib/dashboard/guard";
import { duplicateSlug, validateSlug } from "@/lib/dashboard/slug";
import { formatCoupleParents, formatParents } from "@/lib/invitation/parents";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";
import {
  authorize,
  field,
  fieldErrorsFrom,
  revalidateInvitation,
  toNullable,
} from "./shared";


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
  groom_father_name: text(70),
  groom_mother_name: text(70),
  groom_parents: text(160),
  bride_nickname: z
    .string()
    .trim()
    .min(1, "Nama panggilan mempelai wanita wajib diisi.")
    .max(60, "Maksimal 60 karakter."),
  bride_full_name: text(120),
  bride_father_name: text(70),
  bride_mother_name: text(70),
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

  const hasGroomParentFields =
    formData.has("groom_father_name") || formData.has("groom_mother_name");
  const hasBrideParentFields =
    formData.has("bride_father_name") || formData.has("bride_mother_name");

  const parsed = invitationSchema.safeParse({
    groom_nickname: field(formData, "groom_nickname"),
    groom_full_name: field(formData, "groom_full_name"),
    groom_father_name: field(formData, "groom_father_name"),
    groom_mother_name: field(formData, "groom_mother_name"),
    groom_parents: field(formData, "groom_parents"),
    bride_nickname: field(formData, "bride_nickname"),
    bride_full_name: field(formData, "bride_full_name"),
    bride_father_name: field(formData, "bride_father_name"),
    bride_mother_name: field(formData, "bride_mother_name"),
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
  const groomParents = hasGroomParentFields
    ? formatParents({ father: value.groom_father_name, mother: value.groom_mother_name })
    : formatCoupleParents(value.groom_parents);
  const brideParents = hasBrideParentFields
    ? formatParents({ father: value.bride_father_name, mother: value.bride_mother_name })
    : formatCoupleParents(value.bride_parents);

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
      groom_parents: groomParents,
      bride_nickname: value.bride_nickname,
      bride_full_name: toNullable(value.bride_full_name),
      bride_parents: brideParents,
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
    .select("slug, status, groom_nickname, bride_nickname, published_at, activated_at, deleted_at")
    .eq("id", invitationId)
    .maybeSingle();

  const current = currentData as
    | {
        slug: string;
        status: string;
        groom_nickname: string;
        bride_nickname: string;
        published_at: string | null;
        activated_at: string | null;
        deleted_at: string | null;
      }
    | null;

  if (readError || !current || current.deleted_at !== null) {
    return { ok: false, message: "Undangan tidak ditemukan." };
  }

  if (current.status === "active") {
    return { ok: true, message: "Undangan sudah aktif." };
  }
  if (current.status === "archived") {
    return { ok: false, message: "Pulihkan undangan ke draf sebelum publikasi." };
  }
  if (!current.activated_at) {
    return {
      ok: false,
      message:
        "Undangan masih berstatus Draf Gratis. Minta admin mengaktifkan Paket Lengkap sebelum mempublikasikan.",
    };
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

async function changeArchiveStatus(formData: FormData, restore: boolean): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "owner");
  if (denied) return denied;
  const supabase = await createServerClient();
  const { data: current, error: readError } = await supabase
    .from("invitations").select("slug, status").eq("id", invitationId).is("deleted_at", null).maybeSingle();
  if (readError || !current) return { ok: false, message: "Undangan tidak ditemukan." };
  if (restore && current.status !== "archived") {
    return { ok: false, message: "Undangan ini tidak sedang diarsipkan." };
  }
  const { data: updated, error } = await supabase.from("invitations")
    .update({ status: restore ? "draft" : "archived", published_at: null })
    .eq("id", invitationId).eq("status", current.status).is("deleted_at", null)
    .select("id").maybeSingle();
  if (error || !updated) return { ok: false, message: "Status undangan gagal diubah. Muat ulang lalu coba lagi." };
  revalidateInvitation(invitationId, [current.slug]);
  return { ok: true, message: restore
    ? "Undangan dipulihkan sebagai draf. Publikasikan saat sudah siap."
    : "Undangan diarsipkan. Tautan publik berhenti bisa dibuka." };
}

export async function archiveInvitation(_prevState: ActionState, formData: FormData): Promise<ActionState> {
  return changeArchiveStatus(formData, false);
}

export async function restoreInvitation(_prevState: ActionState, formData: FormData): Promise<ActionState> {
  return changeArchiveStatus(formData, true);
}

export async function duplicateInvitation(_prevState: ActionState, formData: FormData): Promise<ActionState> {
  const invitationId = field(formData, "invitationId").toLowerCase();
  const denied = await authorize(invitationId, "owner");
  if (denied) return denied;
  const user = await requireUser("/dashboard");
  const admin = createAdminClient();
  const { data, error: snapshotError } = await admin.rpc("invitation_duplication_snapshot", {
    p_source: invitationId, p_actor: user.id,
  });
  if (snapshotError || !data) return { ok: false, message: "Undangan tidak ditemukan atau tidak bisa disalin." };
  const snapshot = data as DuplicationSnapshot & { invitation: { slug: string } };
  const targetId = randomUUID();
  let copies: AssetCopies;
  try {
    copies = planInvitationAssetCopies(snapshot, invitationId, targetId);
  } catch {
    return { ok: false, message: "Aset undangan sumber tidak valid. Periksa foto, musik, dan QRIS sebelum menyalin." };
  }

  // Storage tidak ikut transaksi Postgres. Salin dahulu, lalu commit seluruh
  // data sekaligus; bila commit gagal, hanya objek tujuan yang dibersihkan.
  async function cleanup() {
    // RPC yang putus koneksi bisa sudah commit. Jangan hapus aset salinan
    // yang ada, atau saat keberadaannya tidak dapat dipastikan.
    const { data: existing, error: lookupError } = await admin.from("invitations")
      .select("id").eq("id", targetId).maybeSingle();
    if (existing || lookupError) return;
    for (const [bucket, paths] of Object.entries(copies)) {
      const targets = Object.values(paths);
      if (targets.length === 0) continue;
      const { error } = await admin.storage.from(bucket).remove(targets);
      if (error) console.warn("[dashboard] gagal membersihkan aset duplikat:", error.message);
    }
  }
  let completed = false;
  try {
    for (const [bucket, paths] of Object.entries(copies)) {
      for (const [source, target] of Object.entries(paths)) {
        const { error } = await admin.storage.from(bucket).copy(source, target);
        if (error) return { ok: false, message: "Gagal menyalin aset undangan. Undangan baru belum dibuat; coba lagi." };
      }
    }
    for (let attempt = 1; attempt <= 20; attempt += 1) {
      const { error } = await admin.rpc("duplicate_invitation", {
        p_source: invitationId, p_actor: user.id, p_target: targetId,
        p_slug: attempt === 20
          ? `${duplicateSlug(snapshot.invitation.slug, 1).slice(0, 51)}-${randomUUID().slice(0, 8)}`
          : duplicateSlug(snapshot.invitation.slug, attempt), p_snapshot: data, p_assets: copies,
      });
      if (!error) { completed = true; break; }
      if (error.code !== "23505") {
        return { ok: false, message: error.code === "40001"
          ? "Undangan sumber berubah saat disalin. Coba lagi."
          : "Gagal menduplikasi undangan. Tidak ada salinan yang disimpan." };
      }
    }
  } finally {
    if (!completed) await cleanup();
  }
  if (!completed) return { ok: false, message: "Gagal membuat slug salinan unik. Coba lagi." };
  revalidatePath("/dashboard");
  redirect(`/dashboard/${targetId}/edit`);
}

