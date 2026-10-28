const JAKARTA = "Asia/Jakarta";

const jakartaDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: JAKARTA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Tanggal kalender Asia/Jakarta (UTC+7) dalam format `YYYY-MM-DD`. */
export function jakartaDate(now: Date = new Date()): string {
  const parts = jakartaDateFormatter.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * `rsvp_deadline` adalah kolom `date`, jadi berlaku sampai akhir hari itu di
 * Asia/Jakarta. Bandingkan tanggal kalender, bukan jam, agar tidak meleset
 * satu hari karena zona waktu server (UTC).
 */
export function isRsvpClosed(deadline: string | null, now: Date = new Date()): boolean {
  if (!deadline) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return false;
  return jakartaDate(now) > deadline;
}