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
    month: "long",
    year: "numeric",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")}`;
}

export function eventKindLabel(kind: "akad" | "resepsi" | "lainnya"): string {
  if (kind === "akad") return "Akad Nikah";
  if (kind === "resepsi") return "Resepsi";
  return "Acara";
}

function calendarStamp(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    "T",
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
    "Z",
  ].join("");
}

/** Tautan "Simpan" ala tiket: Google Calendar dari data acara yang sebenarnya. */
export function calendarUrl(event: {
  title: string;
  startsAt: string;
  endsAt: string | null;
  venueName: string | null;
  address: string | null;
}): string {
  const start = calendarStamp(event.startsAt);
  const end = calendarStamp(
    event.endsAt ?? new Date(Date.parse(event.startsAt) + 2 * 60 * 60 * 1000).toISOString(),
  );
  const location = [event.venueName, event.address].filter(Boolean).join(", ");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${start}/${end}`,
  });
  if (location) params.set("location", location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/**
 * Menghasilkan isi file iCalendar (.ics) RFC 5545 agar pengguna Apple Calendar,
 * Outlook, dan kalender bawaan ponsel dapat menyimpan jadwal dalam satu ketukan.
 */
export function buildIcsContent(event: {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  venueName: string | null;
  address: string | null;
}): string {
  const start = calendarStamp(event.startsAt);
  const end = calendarStamp(
    event.endsAt ?? new Date(Date.parse(event.startsAt) + 2 * 60 * 60 * 1000).toISOString(),
  );
  const now = calendarStamp(new Date().toISOString());
  const location = [event.venueName, event.address].filter(Boolean).join(", ");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Undangan Digital//Event//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.id}@undangan-digital`,
    `DTSTAMP:${now}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
  ];
  if (location) {
    lines.push(`LOCATION:${escapeIcsText(location)}`);
  }
  lines.push("END:VEVENT", "END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}
