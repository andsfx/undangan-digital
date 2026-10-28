/**
 * Konversi waktu acara. Input `datetime-local` dianggap waktu Asia/Jakarta
 * (UTC+7, tanpa DST) lalu disimpan sebagai UTC.
 */
const JAKARTA_OFFSET = "+07:00";
const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

const jakartaParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function formatJakartaLocal(date: Date): string {
  const parts = jakartaParts.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/**
 * `"2026-12-12T09:00"` (WIB) → `"2026-12-12T02:00:00.000Z"`.
 * Null bila format salah atau tanggal tidak ada (mis. 30 Februari).
 */
export function parseJakartaDateTimeLocal(value: string): string | null {
  const trimmed = value.trim();
  const match = LOCAL_PATTERN.exec(trimmed);
  if (!match) return null;

  const date = new Date(
    `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:00${JAKARTA_OFFSET}`,
  );
  if (Number.isNaN(date.getTime())) return null;

  // Date di JS menggeser tanggal mustahil (30 Feb → 2 Mar); round-trip menolaknya.
  if (formatJakartaLocal(date) !== trimmed) return null;

  return date.toISOString();
}

/** UTC ISO → nilai untuk `<input type="datetime-local">` dalam WIB. */
export function toJakartaDateTimeLocal(iso: string): string {
  return formatJakartaLocal(new Date(iso));
}