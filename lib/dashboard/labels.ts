export const INVITATION_STATUS_LABELS: Record<string, string> = {
  draft: "Draf",
  active: "Aktif",
  archived: "Arsip",
};

export const MEMBER_ROLE_LABELS: Record<string, string> = {
  owner: "Pemilik",
  editor: "Editor",
  viewer: "Hanya lihat",
};

export const ATTENDANCE_LABELS: Record<string, string> = {
  hadir: "Hadir",
  tidak_hadir: "Tidak hadir",
  ragu: "Ragu",
};

export function invitationStatusLabel(status: string): string {
  return INVITATION_STATUS_LABELS[status] ?? status;
}

export function memberRoleLabel(role: string): string {
  return MEMBER_ROLE_LABELS[role] ?? role;
}

export function attendanceLabel(attendance: string): string {
  return ATTENDANCE_LABELS[attendance] ?? attendance;
}
