const JAKARTA = "Asia/Jakarta";

const dayFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: JAKARTA,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const shortDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: JAKARTA,
  day: "numeric",
  month: "short",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: JAKARTA,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatEventDay(iso: string): string {
  return dayFormatter.format(new Date(iso));
}

export function formatShortDate(iso: string): string {
  return shortDateFormatter.format(new Date(iso));
}

export function formatEventTime(iso: string): string {
  return `${timeFormatter.format(new Date(iso))} WIB`;
}

export function formatTimeRange(startIso: string, endIso: string | null): string {
  if (!endIso) return formatEventTime(startIso);
  return `${formatEventTime(startIso)} – ${formatEventTime(endIso)}`;
}

/** "12 · 12 · 2026" untuk aksen tipografi di cover. */
export function formatCoverDate(iso: string): string {
  const date = new Date(iso);
  const parts = new Intl.DateTimeFormat("id-ID", {
    timeZone: JAKARTA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")} · ${get("month")} · ${get("year")}`;
}

export function eventKindLabel(kind: "akad" | "resepsi" | "lainnya"): string {
  if (kind === "akad") return "Akad Nikah";
  if (kind === "resepsi") return "Resepsi";
  return "Acara";
}
