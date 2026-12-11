/**
 * Batas hari WIB untuk statistik kunjungan dashboard.
 *
 * Hari dihitung pada zona Asia/Jakarta (UTC+7 tetap, tanpa DST). Jangan pakai
 * jam server: Vercel berjalan di UTC, sedangkan pengantin membaca tanggal WIB.
 */
export const VIEW_WINDOW_DAYS = 7;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Kunci hari WIB dari timestamp ISO. */
export function wibDateKey(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Instan 00:00 WIB untuk kunci hari `YYYY-MM-DD`. */
export function wibDayStart(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00+07:00`);
}

/** Kunci hari terakhir (terlama → terbaru), berakhir pada hari `now`. */
export function lastWibDays(days: number = VIEW_WINDOW_DAYS, now: Date = new Date()): string[] {
  const end = wibDayStart(wibDateKey(now));
  const keys: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    keys.push(wibDateKey(new Date(end.getTime() - offset * DAY_MS)));
  }
  return keys;
}

const DAY_LABEL = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "Asia/Jakarta",
});

/** "Sel, 8 Des" untuk label sumbu bar. */
export function viewDayLabel(dateKey: string): string {
  return DAY_LABEL.format(wibDayStart(dateKey));
}
