"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/dashboard/form-state";
import { isCurrentUserSuperadmin, requireUser } from "@/lib/dashboard/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { field, revalidateInvitation, UUID_PATTERN } from "./shared";

const INVITATION_ACTIONS = [
  "activate",
  "draft",
  "archive",
  "restore",
  "delete",
  "undelete",
  "activate_package",
  "deactivate_package",
] as const;
type InvitationAction = (typeof INVITATION_ACTIONS)[number];

async function requireSuperadminForAction(): Promise<ActionState | null> {
  await requireUser("/dashboard/admin");
  if (!(await isCurrentUserSuperadmin())) {
    return { ok: false, message: "Akses ditolak. Hanya superadmin yang boleh melakukan aksi ini." };
  }
  return null;
}

function isInvitationAction(value: string): value is InvitationAction {
  return (INVITATION_ACTIONS as readonly string[]).includes(value);
}

interface AdminInvitationRow {
  id: string;
  slug: string;
  status: string;
  published_at: string | null;
  activated_at: string | null;
  deleted_at: string | null;
}

export async function adminSetInvitationStatus(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const denied = await requireSuperadminForAction();
  if (denied) return denied;

  const invitationId = field(formData, "invitationId").toLowerCase();
  const action = field(formData, "action");
  if (!UUID_PATTERN.test(invitationId)) {
    return { ok: false, message: "Undangan tidak valid." };
  }
  if (!isInvitationAction(action)) {
    return { ok: false, message: "Aksi tidak dikenal." };
  }

  const admin = createAdminClient();
  const { data: raw, error: readError } = await admin
    .from("invitations")
    .select("id, slug, status, published_at, activated_at, deleted_at")
    .eq("id", invitationId)
    .maybeSingle();
  const current = raw as AdminInvitationRow | null;
  if (readError || !current) {
    return { ok: false, message: "Undangan tidak ditemukan." };
  }

  let update: Record<string, unknown>;
  let message: string;

  switch (action) {
    case "activate": {
      if (current.deleted_at !== null) {
        return { ok: false, message: "Pulihkan undangan dari daftar hapus sebelum mengaktifkan." };
      }
      if (current.status === "active") {
        return { ok: true, message: "Undangan sudah aktif." };
      }
      if (current.status === "archived") {
        return { ok: false, message: "Pulihkan undangan ke draf sebelum diaktifkan." };
      }
      if (current.activated_at === null) {
        return { ok: false, message: "Aktifkan Paket Lengkap terlebih dahulu sebelum mempublikasikan undangan." };
      }
      const { data: activeEvent, error: eventError } = await admin
        .from("events")
        .select("id")
        .eq("invitation_id", invitationId)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();
      if (eventError || !activeEvent) {
        return { ok: false, message: "Aktifkan minimal satu acara sebelum publikasi." };
      }
      update = {
        status: "active",
        ...(current.published_at ? {} : { published_at: new Date().toISOString() }),
      };
      message = "Undangan dipublikasikan.";
      break;
    }
    case "draft": {
      if (current.status === "archived") {
        return { ok: false, message: "Pulihkan undangan ke draf lewat aksi pulihkan." };
      }
      update = { status: "draft", published_at: null };
      message = "Undangan dikembalikan ke draf.";
      break;
    }
    case "archive": {
      if (current.status === "archived") {
        return { ok: true, message: "Undangan sudah diarsipkan." };
      }
      update = { status: "archived", published_at: null };
      message = "Undangan diarsipkan.";
      break;
    }
    case "restore": {
      if (current.status !== "archived") {
        return { ok: false, message: "Undangan ini tidak sedang diarsipkan." };
      }
      update = { status: "draft", published_at: null };
      message = "Undangan dipulihkan sebagai draf.";
      break;
    }
    case "activate_package": {
      if (current.deleted_at !== null) {
        return { ok: false, message: "Pulihkan undangan dari daftar hapus sebelum mengaktifkan Paket Lengkap." };
      }
      if (current.activated_at !== null) {
        return { ok: true, message: "Paket Lengkap sudah aktif." };
      }
      update = { activated_at: new Date().toISOString() };
      message = "Paket Lengkap diaktifkan. Pemilik kini bisa mempublikasikan undangan.";
      break;
    }
    case "deactivate_package": {
      if (current.deleted_at !== null) {
        return { ok: false, message: "Pulihkan undangan dari daftar hapus sebelum mengubah Paket Lengkap." };
      }
      if (current.activated_at === null) {
        return { ok: true, message: "Paket Lengkap belum aktif." };
      }
      if (current.status === "active") {
        return { ok: false, message: "Kembalikan undangan ke draf sebelum mencabut Paket Lengkap." };
      }
      update = { activated_at: null };
      message = "Paket Lengkap dinonaktifkan. Undangan kembali berstatus Draf Gratis.";
      break;
    }
    case "delete": {
      if (current.deleted_at !== null) {
        return { ok: true, message: "Undangan sudah ada di daftar hapus." };
      }
      update = { deleted_at: new Date().toISOString() };
      message = "Undangan dihapus (bisa dipulihkan).";
      break;
    }
    case "undelete": {
      if (current.deleted_at === null) {
        return { ok: true, message: "Undangan tidak dalam daftar hapus." };
      }
      update = { deleted_at: null };
      message = "Undangan dipulihkan dari daftar hapus.";
      break;
    }
  }

  const { error } = await admin.from("invitations").update(update).eq("id", invitationId);
  if (error) {
    return { ok: false, message: "Status undangan gagal diubah. Coba lagi." };
  }

  revalidatePath("/dashboard/admin");
  revalidateInvitation(invitationId, [current.slug]);
  return { ok: true, message };
}

export async function adminSetSuperadmin(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await requireUser("/dashboard/admin");
  if (!(await isCurrentUserSuperadmin())) {
    return { ok: false, message: "Akses ditolak. Hanya superadmin yang boleh melakukan aksi ini." };
  }

  const userId = field(formData, "userId").toLowerCase();
  const make = field(formData, "make") === "true";
  if (!UUID_PATTERN.test(userId)) {
    return { ok: false, message: "Pengguna tidak valid." };
  }
  if (userId === actor.id) {
    return { ok: false, message: "Anda tidak bisa mengubah peran superadmin akun sendiri." };
  }

  const admin = createAdminClient();
  const { data: target, error: targetError } = await admin
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (targetError || !target) {
    return { ok: false, message: "Pengguna tidak ditemukan." };
  }

  const { error } = make
    ? await admin.from("platform_admins").upsert({ user_id: userId })
    : await admin.from("platform_admins").delete().eq("user_id", userId);
  if (error) {
    return { ok: false, message: "Peran superadmin gagal diubah. Coba lagi." };
  }

  revalidatePath("/dashboard/admin");
  return {
    ok: true,
    message: make ? "Pengguna kini superadmin." : "Peran superadmin dicabut.",
  };
}
