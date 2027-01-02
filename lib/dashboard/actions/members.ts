"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/dashboard/form-state";
import { isCurrentUserSuperadmin, requireUser } from "@/lib/dashboard/guard";
import {
  changeRoleError,
  isAssignableRole,
  normalizeInviteEmail,
  removeMemberError,
  type TeamMember,
} from "@/lib/dashboard/member-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";
import { authorize, field, UUID_PATTERN } from "./shared";

function teamPath(invitationId: string): string {
  return `/dashboard/${invitationId}/team`;
}

async function loadMembers(invitationId: string): Promise<TeamMember[]> {
  const supabase = await createServerClient();
  const { data } = await supabase
    .from("invitation_members")
    .select("user_id, role")
    .eq("invitation_id", invitationId);
  return ((data ?? []) as TeamMember[]).filter(
    (row) => row.role === "owner" || row.role === "editor" || row.role === "viewer",
  );
}

export async function inviteMember(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "owner");
  if (denied) return denied;

  const email = normalizeInviteEmail(field(formData, "email"));
  const role = field(formData, "role");
  if (!email) {
    return { ok: false, fieldErrors: { email: "Alamat email tidak valid." } };
  }
  if (!isAssignableRole(role)) {
    return { ok: false, fieldErrors: { role: "Pilih peran editor atau hanya lihat." } };
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sesi berakhir. Muat ulang halaman." };

  const { error } = await supabase.from("invitation_invites").insert({
    id: randomUUID(),
    invitation_id: invitationId,
    email,
    role,
    created_by: user.id,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        fieldErrors: {
          email: "Email ini sudah punya undangan aktif. Cabut dulu bila ingin mengubah peran.",
        },
      };
    }
    return { ok: false, message: "Gagal membuat undangan tim. Coba lagi." };
  }

  revalidatePath(teamPath(invitationId));
  return { ok: true, message: `Undangan untuk ${email} dibuat. Bagikan tautannya.` };
}

export async function revokeInvite(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "owner");
  if (denied) return denied;

  const inviteId = field(formData, "inviteId");
  if (!UUID_PATTERN.test(inviteId)) {
    return { ok: false, message: "Undangan tidak valid." };
  }

  const supabase = await createServerClient();
  const { error } = await supabase
    .from("invitation_invites")
    .delete()
    .eq("id", inviteId)
    .eq("invitation_id", invitationId)
    .is("accepted_at", null);

  if (error) return { ok: false, message: "Gagal mencabut undangan. Coba lagi." };

  revalidatePath(teamPath(invitationId));
  return { ok: true, message: "Undangan dicabut." };
}

export async function updateMemberRole(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "owner");
  if (denied) return denied;

  const targetUserId = field(formData, "userId");
  const nextRole = field(formData, "role");
  if (!UUID_PATTERN.test(targetUserId)) {
    return { ok: false, message: "Anggota tidak valid." };
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sesi berakhir. Muat ulang halaman." };

  const members = await loadMembers(invitationId);
  const ruleError = changeRoleError(user.id, targetUserId, nextRole, members, {
    isSuperadmin: await isCurrentUserSuperadmin(),
  });
  if (ruleError) return { ok: false, message: ruleError };

  const { data: updated, error } = await supabase
    .from("invitation_members")
    .update({ role: nextRole })
    .eq("invitation_id", invitationId)
    .eq("user_id", targetUserId)
    .neq("role", "owner")
    .select("user_id")
    .maybeSingle();

  if (error || !updated) return { ok: false, message: "Gagal mengubah peran. Coba lagi." };

  revalidatePath(teamPath(invitationId));
  return { ok: true, message: "Peran diperbarui." };
}

export async function removeMember(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const invitationId = field(formData, "invitationId");
  const denied = await authorize(invitationId, "owner");
  if (denied) return denied;

  const targetUserId = field(formData, "userId");
  if (!UUID_PATTERN.test(targetUserId)) {
    return { ok: false, message: "Anggota tidak valid." };
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sesi berakhir. Muat ulang halaman." };

  const members = await loadMembers(invitationId);
  const ruleError = removeMemberError(user.id, targetUserId, members, {
    isSuperadmin: await isCurrentUserSuperadmin(),
  });
  if (ruleError) return { ok: false, message: ruleError };

  const { data: removed, error } = await supabase
    .from("invitation_members")
    .delete()
    .eq("invitation_id", invitationId)
    .eq("user_id", targetUserId)
    .neq("role", "owner")
    .select("user_id")
    .maybeSingle();

  if (error || !removed) return { ok: false, message: "Gagal menghapus akses. Coba lagi." };

  revalidatePath(teamPath(invitationId));
  return { ok: true, message: "Akses anggota dihapus." };
}

/**
 * Penerimaan undangan memakai service role karena penerima belum menjadi
 * anggota. Verifikasi yang menggantikan RLS: email sesi harus sama dengan email
 * di undangan, lalu klaim dilakukan atomik oleh
 * `accept_invitation_invite()` agar satu token tidak bisa dipakai dua kali.
 */
export async function acceptInvite(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const token = field(formData, "token");
  if (!UUID_PATTERN.test(token)) {
    return { ok: false, message: "Tautan undangan tidak valid." };
  }

  const user = await requireUser(`/dashboard/invite/${token}`);
  if (!user.email) {
    return { ok: false, message: "Akun ini tidak punya email. Hubungi pemilik undangan." };
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("invitation_invites")
    .select("id, invitation_id, email, accepted_at, expires_at")
    .eq("token", token)
    .maybeSingle();

  const invite = data as
    | {
        id: string;
        invitation_id: string;
        email: string;
        accepted_at: string | null;
        expires_at: string;
      }
    | null;

  if (error || !invite) return { ok: false, message: "Undangan tidak ditemukan." };
  if (invite.email !== user.email.toLowerCase()) {
    return { ok: false, message: "Masuk dengan akun yang menerima undangan ini." };
  }
  if (invite.accepted_at !== null) {
    const { data: membership } = await admin.from("invitation_members").select("user_id")
      .eq("invitation_id", invite.invitation_id).eq("user_id", user.id).maybeSingle();
    if (membership) redirect(`/dashboard/${invite.invitation_id}`);
    return { ok: false, message: "Undangan ini sudah dipakai. Minta pemilik membuat undangan baru." };
  }

  const { data: claimedRows, error: claimError } = await admin.rpc("accept_invitation_invite", {
    p_token: token,
    p_user_id: user.id,
    p_email: user.email,
  });

  if (claimError) {
    return { ok: false, message: "Gagal menerima undangan. Coba lagi." };
  }

  const claim = (claimedRows as { invitation_id: string; claimed: boolean }[] | null)?.[0];
  if (!claim?.claimed) {
    return {
      ok: false,
      message: "Undangan ini sudah tidak berlaku. Minta pemilik mengirim ulang.",
    };
  }

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/${claim.invitation_id}`);
  revalidatePath(teamPath(claim.invitation_id));
  redirect(`/dashboard/${claim.invitation_id}`);
}
