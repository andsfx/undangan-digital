/**
 * Aturan akses tim yang murni (tanpa Supabase) supaya bisa diuji dan dipakai
 * bersama oleh server action dan UI.
 *
 * Server action tetap memanggil `authorize(..., "owner")` dan RLS tetap
 * menolak di database; aturan di sini mengulang syarat yang sama agar pesan
 * kesalahannya jelas sebelum query apa pun berjalan.
 */
export type TeamRole = "owner" | "editor" | "viewer";

export interface TeamMember {
  user_id: string;
  role: TeamRole;
}

export const INVITABLE_ROLES = [
  { value: "editor", label: "Editor: bisa mengubah isi undangan" },
  { value: "viewer", label: "Hanya lihat: tanpa akses ubah" },
] as const;

export function isAssignableRole(value: string): value is "editor" | "viewer" {
  return value === "editor" || value === "viewer";
}

/** Email undangan: trim + huruf kecil, tolak bentuk yang jelas salah. */
export function normalizeInviteEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (email.length < 5 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@.]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

/** null = boleh diubah; string = pesan untuk pengguna. */
export function changeRoleError(
  actorId: string,
  targetUserId: string,
  nextRole: string,
  members: TeamMember[],
  access: { isSuperadmin?: boolean } = {},
): string | null {
  if (!isAssignableRole(nextRole)) return "Peran tidak dikenal.";
  const actor = members.find((member) => member.user_id === actorId);
  if (actor?.role !== "owner" && !access.isSuperadmin) return "Hanya pemilik undangan yang bisa mengubah peran.";
  const target = members.find((member) => member.user_id === targetUserId);
  if (!target) return "Anggota tidak ditemukan.";
  if (target.user_id === actorId) return "Anda tidak bisa mengubah akses Anda sendiri.";
  if (target.role === "owner") return "Peran pemilik tidak bisa diubah dari halaman ini.";
  if (target.role === nextRole) return "Peran anggota ini sudah sama.";
  return null;
}

/** null = boleh dihapus; string = pesan untuk pengguna. */
export function removeMemberError(
  actorId: string,
  targetUserId: string,
  members: TeamMember[],
  access: { isSuperadmin?: boolean } = {},
): string | null {
  const actor = members.find((member) => member.user_id === actorId);
  if (actor?.role !== "owner" && !access.isSuperadmin) return "Hanya pemilik undangan yang bisa menghapus akses.";
  const target = members.find((member) => member.user_id === targetUserId);
  if (!target) return "Anggota tidak ditemukan.";
  if (target.user_id === actorId) return "Anda tidak bisa menghapus akses Anda sendiri.";
  if (target.role === "owner") return "Akses pemilik tidak bisa dihapus dari halaman ini.";
  return null;
}

/** Undangan yang sudah diterima atau lewat tenggat tidak bisa dipakai lagi. */
export function inviteIsOpen(
  invite: { accepted_at: string | null; expires_at: string },
  now: Date = new Date(),
): boolean {
  if (invite.accepted_at !== null) return false;
  return new Date(invite.expires_at).getTime() > now.getTime();
}
