/** Label & helper RSVP/ucapan yang dipakai server action dan komponen client. */

export const ATTENDANCE_LABELS: Record<string, string> = {
  hadir: "Hadir",
  tidak_hadir: "Tidak hadir",
  ragu: "Ragu",
};

export const ATTENDANCE_FILTERS = [
  { value: "semua", label: "Semua kehadiran" },
  { value: "hadir", label: "Hadir" },
  { value: "tidak_hadir", label: "Tidak hadir" },
  { value: "ragu", label: "Ragu" },
];

export const WISH_STATUS_LABELS: Record<string, string> = {
  pending: "Menunggu moderasi",
  approved: "Disetujui",
  hidden: "Disembunyikan",
};

export const WISH_STATUS_VALUES: Record<string, true> = {
  pending: true,
  approved: true,
  hidden: true,
};

export const WISH_FILTERS = [
  { value: "semua", label: "Semua" },
  { value: "pending", label: "Menunggu" },
  { value: "approved", label: "Disetujui" },
  { value: "hidden", label: "Disembunyikan" },
];

export function isAttendanceFilter(value: string | undefined): boolean {
  return ATTENDANCE_FILTERS.some((filter) => filter.value === value);
}

export function isWishFilter(value: string | undefined): boolean {
  return WISH_FILTERS.some((filter) => filter.value === value);
}

const jakartaDateTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** `2026-12-12T02:00:00Z` → `2026-12-12 09.00 WIB`. */
export function formatJakartaDateTime(iso: string): string {
  const parts = jakartaDateTime.formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}.${get("minute")} WIB`;
}