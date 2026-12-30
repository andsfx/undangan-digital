import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
import type { TeamRole } from "@/lib/dashboard/member-rules";
import { getDashboardBaseUrl } from "@/lib/dashboard/url";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";
import { TeamManager, type TeamMemberRow } from "./team-manager";
import type { PendingInvite } from "./team-invite-list";

interface InvitationRow {
  id: string;
  groom_nickname: string;
  bride_nickname: string;
  deleted_at: string | null;
}

interface MemberRow {
  user_id: string;
  role: string;
  created_at: string;
}

interface InviteRow {
  id: string;
  email: string;
  role: string;
  token: string;
  created_at: string;
  expires_at: string;
}

interface ProfileRow {
  id: string;
  full_name: string | null;
}

export const metadata: Metadata = {
  title: "Tim undangan",
};

function asTeamRole(value: string, fallback: TeamRole): TeamRole {
  return value === "owner" || value === "editor" || value === "viewer" ? value : fallback;
}

/**
 * Halaman ini memuat token undangan dan daftar anggota, jadi guard-nya owner.
 * `requireMembership(..., "owner")` memetakan non-owner ke 404: keberadaan
 * pengaturan akses orang lain tidak boleh bisa ditebak.
 *
 * Nama anggota diambil lewat service role karena RLS `profiles` hanya
 * mengizinkan setiap akun membaca profilnya sendiri. Query berjalan setelah
 * guard, dan hanya menyentuh profil milik anggota undangan yang sudah lolos.
 */
export default async function TeamPage({
  params,
}: {
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;
  const { user } = await requireMembership(invitationId, "owner");

  const supabase = await createServerClient();
  const [invitationResult, membersResult, invitesResult] = await Promise.all([
    supabase
      .from("invitations")
      .select("id, groom_nickname, bride_nickname, deleted_at")
      .eq("id", invitationId)
      .maybeSingle(),
    supabase
      .from("invitation_members")
      .select("user_id, role, created_at")
      .eq("invitation_id", invitationId)
      .order("created_at", { ascending: true }),
    supabase
      .from("invitation_invites")
      .select("id, email, role, token, created_at, expires_at")
      .eq("invitation_id", invitationId)
      .is("accepted_at", null)
      .order("created_at", { ascending: true }),
  ]);

  const invitation = invitationResult.data as InvitationRow | null;
  if (invitationResult.error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  const memberRows = (membersResult.data ?? []) as MemberRow[];
  const profileIds = memberRows.map((row) => row.user_id);

  // Lewat service role: `profiles` tidak membuka profil orang lain ke sesi
  // user biasa. Email diambil dari Auth sebagai identitas ramah bila nama
  // profil kosong; kegagalan ditampilkan, bukan disembunyikan.
  const names = new Map<string, string>();
  const emails = new Map<string, string>();
  let profileError: string | null = null;
  if (profileIds.length > 0) {
    try {
      const admin = createAdminClient();
      const [profilesResult, usersResult] = await Promise.all([
        admin.from("profiles").select("id, full_name").in("id", profileIds),
        Promise.all(profileIds.map((id) => admin.auth.admin.getUserById(id))),
      ]);

      if (profilesResult.error) {
        profileError = "Nama anggota gagal dimuat; email atau peran tetap ditampilkan.";
      } else {
        for (const profile of (profilesResult.data ?? []) as ProfileRow[]) {
          if (profile.full_name) names.set(profile.id, profile.full_name);
        }
      }
      usersResult.forEach((result, index) => {
        const email = result.data.user?.email;
        if (!result.error && email) emails.set(profileIds[index], email);
      });
    } catch {
      profileError =
        "Layanan profil belum dikonfigurasi di lingkungan ini; email atau peran tetap ditampilkan.";
    }
  }

  const members: TeamMemberRow[] = memberRows.map((row) => ({
    userId: row.user_id,
    role: asTeamRole(row.role, "viewer"),
    fullName: names.get(row.user_id) ?? null,
    email: emails.get(row.user_id) ?? null,
    joinedAt: row.created_at,
  }));

  const invites: PendingInvite[] = ((invitesResult.data ?? []) as InviteRow[]).map((row) => ({
    id: row.id,
    email: row.email,
    role: asTeamRole(row.role, "viewer"),
    token: row.token,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }));

  const couple = `${invitation.groom_nickname} & ${invitation.bride_nickname}`;

  return (
    <div className="space-y-6">
      <header className="bp-sec-head">
        <div className="min-w-0">
          <span className="bp-label">Tim · {couple}</span>
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-semibold leading-none tracking-[-0.015em]">
            Akses undangan
          </h1>
        <p className="mt-2 max-w-prose text-sm text-[var(--bp-muted)]">
          Editor bisa mengubah isi undangan. Hanya lihat bisa membaca tamu, RSVP, dan ucapan
          tanpa mengubah apa pun. Hanya pemilik yang bisa mengatur daftar ini.
        </p>
        </div>
      </header>

      {membersResult.error || invitesResult.error ? (
        <p
          role="alert"
          className="rounded-[10px] border border-[var(--bp-danger)] bg-[var(--bp-danger-soft)] px-3 py-2 text-sm text-[var(--bp-danger-strong)]"
        >
          Sebagian data tim gagal dimuat. Coba muat ulang halaman ini.
        </p>
      ) : null}

      <TeamManager
        invitationId={invitationId}
        couple={couple}
        baseUrl={getDashboardBaseUrl()}
        members={members}
        invites={invites}
        currentUserId={user.id}
        profileError={profileError}
      />
    </div>
  );
}
