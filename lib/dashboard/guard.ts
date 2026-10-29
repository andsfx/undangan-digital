/**
 * Guard dashboard.
 *
 * Semua query memakai klien ber-JWT user, jadi RLS (`is_member`, `can_edit`,
 * `is_owner`) tetap menjadi lapisan terakhir. Guard ini hanya memastikan
 * kegagalan akses tidak pernah sampai ke UI.
 *
 * Aturan penting: setiap segmen (layout DAN page) memanggil guard sendiri.
 * Layout tidak di-render ulang pada semua navigasi klien, jadi layout tidak
 * boleh menjadi satu-satunya penjaga.
 */
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";

export type MemberRole = "viewer" | "editor" | "owner";

/** owner > editor > viewer */
const ROLE_RANK: Record<MemberRole, number> = { viewer: 1, editor: 2, owner: 3 };

const INVITATION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Membership {
  user: { id: string; email?: string | null };
  role: MemberRole;
  invitationId: string;
}

/** Satu `getUser()` per request, dipakai bersama layout dan page. */
const getCachedUser = cache(async () => {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/** Tidak ada sesi → login, lalu kembali ke `nextPath`. */
export async function requireUser(nextPath = "/dashboard") {
  const user = await getCachedUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return user;
}

/**
 * Bukan anggota (atau role di bawah `minRole`) → 404. Sengaja bukan 403:
 * keberadaan undangan orang lain tidak boleh bisa ditebak.
 */
export async function requireMembership(
  invitationId: string,
  minRole: MemberRole = "viewer",
): Promise<Membership> {
  const membership = await loadMembership(invitationId);
  if (ROLE_RANK[membership.role] < ROLE_RANK[minRole]) {
    notFound();
  }
  return membership;
}

/**
 * Guard untuk mutasi (Server Action). Berbeda dari `requireMembership` yang
 * memetakan ke 404, di sini pelanggaran dilempar sebagai Error agar action
 * bisa membalas pesan tanpa mengubah status halaman.
 */
export async function requireRole(
  invitationId: string,
  minRole: Exclude<MemberRole, "viewer"> = "editor",
): Promise<Membership> {
  const membership = await loadMembership(invitationId);
  if (ROLE_RANK[membership.role] < ROLE_RANK[minRole]) {
    throw new Error("Anda tidak punya izin untuk mengubah undangan ini.");
  }
  return membership;
}

/** Urutan role: owner > editor > viewer. */
export function hasMinimumRole(role: MemberRole, minRole: MemberRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minRole];
}

/**
 * Versi non-throwing untuk Server Action: null berarti bukan anggota.
 * Sesi yang hilang tetap diarahkan ke login (redirect), karena action tidak
 * bisa merender 404.
 */
export async function getMembership(invitationId: string): Promise<Membership | null> {
  if (!INVITATION_ID_PATTERN.test(invitationId)) return null;

  const user = await requireUser(`/dashboard/${invitationId}`);
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from("invitation_members")
    .select("role")
    .eq("invitation_id", invitationId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) return null;

  const role = data?.role;
  if (role !== "viewer" && role !== "editor" && role !== "owner") return null;

  return { user, role, invitationId };
}

// Layout dan page sama-sama memanggil guard; tanpa cache ini setiap navigasi
// melakukan query membership yang sama dua kali. React mencache per request.
const getCachedMembership = cache(getMembership);

async function loadMembership(invitationId: string): Promise<Membership> {
  const membership = await getCachedMembership(invitationId);
  if (!membership) notFound();
  return membership;
}
