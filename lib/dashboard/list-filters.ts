/**
 * Helper murni untuk filter daftar dashboard yang dijalankan di klien:
 * tab Tamu, tabel RSVP, dan tabel Panel Admin. Tidak mengimpor modul
 * server-only agar bisa dipakai komponen client dan unit test.
 */
import {
  GUEST_FILTERS,
  matchesGuestFilter,
  type GuestFilterSubject,
  type GuestFilterValue,
} from "@/lib/dashboard/guest-utils";
import { guestDisplayName } from "@/lib/invitation/guest-name";

/** Jumlah tamu untuk setiap nilai `GuestFilterValue` (termasuk `semua`). */
export function countGuestsByFilter(
  guests: GuestFilterSubject[],
): Record<GuestFilterValue, number> {
  const counts = {} as Record<GuestFilterValue, number>;
  for (const filter of GUEST_FILTERS) {
    counts[filter.value] = 0;
  }
  for (const guest of guests) {
    for (const filter of GUEST_FILTERS) {
      if (matchesGuestFilter(guest, filter.value)) counts[filter.value] += 1;
    }
  }
  return counts;
}

export interface RsvpFilterGuest {
  name: string;
  title: string;
}

export interface RsvpFilterRow {
  event_id: string;
  attendance: string;
  message: string | null;
  guest: RsvpFilterGuest | RsvpFilterGuest[] | null;
}

export interface RsvpFilterOptions {
  eventId?: string;
  attendance?: string;
  query?: string;
}

function firstRsvpGuest(
  value: RsvpFilterRow["guest"],
): RsvpFilterGuest | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/** Saring baris RSVP berdasarkan acara, kehadiran, dan cari nama/pesan. */
export function filterRsvpRows<T extends RsvpFilterRow>(
  rows: T[],
  { eventId = "semua", attendance = "semua", query = "" }: RsvpFilterOptions,
): T[] {
  const needle = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (eventId && eventId !== "semua" && row.event_id !== eventId) return false;
    if (attendance && attendance !== "semua" && row.attendance !== attendance) {
      return false;
    }
    if (!needle) return true;
    const guest = firstRsvpGuest(row.guest);
    const guestName = guest ? guestDisplayName(guest.title, guest.name) : "";
    return [guestName, row.message ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });
}

export type AdminInvitationStatusFilter =
  | "semua"
  | "aktif"
  | "draf"
  | "arsip"
  | "dihapus";

export type AdminPackageFilter = "semua" | "lengkap" | "gratis";

export interface AdminInvitationFilterRow {
  groom_nickname: string;
  bride_nickname: string;
  slug: string;
  ownerEmail: string | null;
  ownerName: string | null;
  status: string;
  activated_at: string | null;
  deleted_at: string | null;
}

export interface AdminInvitationFilterOptions {
  query?: string;
  status?: AdminInvitationStatusFilter;
  pkg?: AdminPackageFilter;
}

function matchesInvitationStatus(
  row: AdminInvitationFilterRow,
  status: AdminInvitationStatusFilter,
): boolean {
  if (status === "semua") return true;
  if (status === "dihapus") return row.deleted_at !== null;
  if (row.deleted_at !== null) return false;
  if (status === "aktif") return row.status === "active";
  if (status === "draf") return row.status === "draft";
  return row.status === "archived";
}

/** Saring daftar undangan di Panel Admin: cari, status, dan paket. */
export function filterAdminInvitations<T extends AdminInvitationFilterRow>(
  rows: T[],
  { query = "", status = "semua", pkg = "semua" }: AdminInvitationFilterOptions,
): T[] {
  const needle = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (!matchesInvitationStatus(row, status)) return false;
    if (pkg === "lengkap" && row.activated_at === null) return false;
    if (pkg === "gratis" && row.activated_at !== null) return false;
    if (!needle) return true;
    return [
      row.groom_nickname,
      row.bride_nickname,
      `${row.groom_nickname} & ${row.bride_nickname}`,
      row.slug,
      row.ownerEmail ?? "",
      row.ownerName ?? "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });
}

export type AdminUserRoleFilter = "semua" | "superadmin" | "pengguna";

export interface AdminUserFilterRow {
  email: string | null;
  fullName: string | null;
  superadmin: boolean;
}

export interface AdminUserFilterOptions {
  query?: string;
  role?: AdminUserRoleFilter;
}

/** Saring daftar pengguna di Panel Admin: cari email/nama dan peran. */
export function filterAdminUsers<T extends AdminUserFilterRow>(
  rows: T[],
  { query = "", role = "semua" }: AdminUserFilterOptions,
): T[] {
  const needle = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (role === "superadmin" && !row.superadmin) return false;
    if (role === "pengguna" && row.superadmin) return false;
    if (!needle) return true;
    return [row.email ?? "", row.fullName ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });
}
