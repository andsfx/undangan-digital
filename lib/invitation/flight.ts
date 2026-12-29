const dateCode = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta", day: "2-digit", month: "2-digit",
});
const datePill = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric",
});

export function flightCode(groom: string, bride: string, startsAt?: string): string {
  const initials = [groom, bride].map((name) => name.match(/\p{L}/u)?.[0] ?? "").join("").toUpperCase();
  const code = initials || "UND";
  const timestamp = startsAt ? Date.parse(startsAt) : NaN;
  return Number.isFinite(timestamp)
    ? `${code}-${dateCode.format(timestamp).replace("/", "")}`
    : code;
}

export function compactDatePill(startsAt?: string): string {
  const timestamp = startsAt ? Date.parse(startsAt) : NaN;
  return Number.isFinite(timestamp)
    ? datePill.format(timestamp).replace(/\./g, "").toUpperCase()
    : "Menyusul";
}
