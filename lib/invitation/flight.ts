import type { CSSProperties } from "react";

export type KsuAnim =
  | "fade-up"
  | "fade-down"
  | "fade-left"
  | "fade-right"
  | "zoom-in"
  | "blur-in"
  | "bounce-in";

export function ksuAnim(
  anim: KsuAnim,
  delayMs = 0,
  extraStyle?: CSSProperties,
): { "data-ksu-anim": KsuAnim; style: CSSProperties } {
  return {
    "data-ksu-anim": anim,
    style: {
      "--anim-delay": `${delayMs}ms`,
      ...extraStyle,
    } as CSSProperties,
  };
}

/** Helper murni untuk kode penerbangan, monogram, dan baris MRZ Boarding Wedding. */

export function coupleInitials(groom: string, bride: string): {
  groomInitial: string;
  brideInitial: string;
  airline: string;
} {
  const g = (groom.trim().match(/[A-Za-z]/)?.[0] ?? "G").toUpperCase();
  const b = (bride.trim().match(/[A-Za-z]/)?.[0] ?? "B").toUpperCase();
  return {
    groomInitial: g,
    brideInitial: b,
    airline: `${g}&${b} AIRLINES`,
  };
}

export function flightCode(groom: string, bride: string, startsAt?: string): string {
  const { groomInitial, brideInitial } = coupleInitials(groom, bride);
  if (startsAt) {
    const date = new Date(startsAt);
    if (!Number.isNaN(date.getTime())) {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "2-digit",
      }).formatToParts(date);
      const day = parts.find((p) => p.type === "day")?.value ?? "20";
      const month = parts.find((p) => p.type === "month")?.value ?? "12";
      return `${groomInitial}${brideInitial}-${day}${month}`;
    }
  }
  return `${groomInitial}${brideInitial}-2026`;
}

export function compactDatePill(startsAt?: string): string {
  if (!startsAt) return "WEDDING FLIGHT";
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return "WEDDING FLIGHT";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
    .format(date)
    .replace(/\./g, "")
    .toUpperCase();
}

export function formatMrzLine(name: string, startsAt?: string): string {
  const clean = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z\s]/g, "")
    .trim()
    .toUpperCase();
  const tokens = clean.split(/\s+/).filter(Boolean);
  const surname = tokens.length > 1 ? tokens[tokens.length - 1] : tokens[0] ?? "GUEST";
  const given = tokens.length > 1 ? tokens[0] : "PASSENGER";
  let dateStamp = "2026";
  if (startsAt) {
    const date = new Date(startsAt);
    if (!Number.isNaN(date.getTime())) {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).formatToParts(date);
      const d = parts.find((p) => p.type === "day")?.value ?? "01";
      const m = parts.find((p) => p.type === "month")?.value ?? "01";
      const y = parts.find((p) => p.type === "year")?.value ?? "2026";
      dateStamp = `${d}${m}${y}`;
    }
  }
  const head = `P<IDN${surname}<<${given}`;
  const fill = "<".repeat(Math.max(4, 38 - head.length));
  return `${head}${fill}${dateStamp}`;
}
