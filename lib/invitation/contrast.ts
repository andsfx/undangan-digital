import { THEME_SHELL, type ThemeColors, type ThemeKey } from "./themes";

export const MIN_TEXT_CONTRAST = 4.5;
const MIN_FIELD_BORDER_CONTRAST = 3;

type ColorKey = keyof ThemeColors;

interface ContrastPair {
  foreground: ColorKey;
  background: ColorKey;
  field: ColorKey;
  label: string;
}

export interface ThemeContrastIssue {
  field: ColorKey;
  message: string;
  ratio: number;
}

const PAIRS: ContrastPair[] = [
  { foreground: "text", background: "bg", field: "text", label: "Teks pada latar" },
  { foreground: "text", background: "surface", field: "text", label: "Teks pada kartu" },
  { foreground: "muted", background: "bg", field: "muted", label: "Teks sekunder pada latar" },
  { foreground: "muted", background: "surface", field: "muted", label: "Teks sekunder pada kartu" },
  { foreground: "accent", background: "bg", field: "accent", label: "Aksen pada latar" },
  { foreground: "accent", background: "surface", field: "accent", label: "Aksen pada kartu" },
  { foreground: "surface", background: "accent", field: "accent", label: "Teks tombol pada aksen" },
];

const HEX_PATTERN = /^#[0-9a-f]{6}$/i;

function parseHex(value: string): [number, number, number] | null {
  if (!HEX_PATTERN.test(value)) return null;
  const number = Number.parseInt(value.slice(1), 16);
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
}

function relativeLuminance([red, green, blue]: [number, number, number]): number {
  const channel = (value: number) => {
    const normalized = value / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

export function contrastRatio(foreground: string, background: string): number | null {
  const foregroundRgb = parseHex(foreground);
  const backgroundRgb = parseHex(background);
  if (!foregroundRgb || !backgroundRgb) return null;
  const foregroundLuminance = relativeLuminance(foregroundRgb);
  const backgroundLuminance = relativeLuminance(backgroundRgb);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

function mixHex(from: string, to: string, weight: number): string {
  const fromRgb = parseHex(from);
  const toRgb = parseHex(to);
  if (!fromRgb || !toRgb) return from;
  const amount = Math.min(1, Math.max(0, weight));
  const channels = fromRgb.map((channel, index) =>
    Math.round(channel * (1 - amount) + toRgb[index] * amount),
  );
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Ground behind the invitation column on desktop. Preset klon boarding-pass
 * menyimpan warna gutter terukurnya; preset lain menurunkan `bg` ke `text`.
 */
export function themeShell(themeKey: string, colors: ThemeColors): string {
  return THEME_SHELL[themeKey as ThemeKey] ?? mixHex(colors.bg, colors.text, 0.07);
}

/**
 * Seberapa jauh accent-fill digelapkan untuk bidang gelap (papan keberangkatan
 * dan sampul tanpa foto). Nilai ini dipakai dua kali: `color-mix(… #000 29.5%)`
 * di `app/(public)/invitation.css` (`.inv-board__panel`, `.inv-cover`,
 * `.inv-cover__wash`) dan `accentGround()` di sini. Ubah keduanya bersamaan.
 */
export const ACCENT_GROUND_DARKEN = 0.295;

/** Padanan JS dari `color-mix(in srgb, var(--c-accent-fill), #000 29.5%)`. */
export function accentGround(colors: ThemeColors): string {
  return mixHex(accentFillColor(colors), "#000000", ACCENT_GROUND_DARKEN);
}

/** Accent dengan alpha, mis. garis rambut 12% atau perforasi putus-putus 50%. */
export function accentAlpha(colors: ThemeColors, alpha: number): string {
  const rgb = parseHex(colors.accent);
  if (!rgb) return colors.accent;
  const rounded = Math.round(Math.min(1, Math.max(0, alpha)) * 1000) / 1000;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${rounded})`;
}

/**
 * Accent used as small text must meet 4.5:1 on both grounds. Legacy rows can
 * still hold a failing accent; fall back to the body ink at render time so
 * existing invitations stay readable without mutating their stored theme.
 */
export function readableAccent(colors: ThemeColors): string {
  const onPage = contrastRatio(colors.accent, colors.bg);
  const onCard = contrastRatio(colors.accent, colors.surface);
  const passes =
    onPage !== null &&
    onPage >= MIN_TEXT_CONTRAST &&
    onCard !== null &&
    onCard >= MIN_TEXT_CONTRAST;
  return passes ? colors.accent : colors.text;
}

/**
 * The surface-coloured label on a filled accent control needs 4.5:1 too.
 * Darken/lighten legacy accents toward the body ink until the button reads.
 */
export function accentFillColor(colors: ThemeColors): string {
  const passes = (candidate: string) => {
    const ratio = contrastRatio(colors.surface, candidate);
    return ratio !== null && ratio >= MIN_TEXT_CONTRAST;
  };
  if (passes(colors.accent)) return colors.accent;
  if (!passes(colors.text)) return colors.text;

  let low = 0;
  let high = 1;
  for (let step = 0; step < 20; step += 1) {
    const middle = (low + high) / 2;
    if (passes(mixHex(colors.accent, colors.text, middle))) high = middle;
    else low = middle;
  }
  return mixHex(colors.accent, colors.text, high);
}

export function themeContrastIssues(colors: ThemeColors): ThemeContrastIssue[] {
  return PAIRS.flatMap((pair) => {
    const ratio = contrastRatio(colors[pair.foreground], colors[pair.background]);
    if (ratio === null || ratio >= MIN_TEXT_CONTRAST) return [];
    return [
      {
        field: pair.field,
        message: `${pair.label} ${ratio.toFixed(2)}:1; minimal ${MIN_TEXT_CONTRAST}:1.`,
        ratio,
      },
    ];
  });
}

/**
 * Smallest text/background mix that keeps the field boundary at 3:1 against
 * both the field fill and the page. Keeps the default themes subtle and makes
 * custom palettes discoverable without a hardcoded border token.
 */
export function fieldBorderColor(colors: ThemeColors): string {
  const fieldGround = mixHex(colors.surface, colors.bg, 0.36);
  const passes = (candidate: string) => {
    const onField = contrastRatio(candidate, fieldGround);
    const onPage = contrastRatio(candidate, colors.bg);
    const onCard = contrastRatio(candidate, colors.surface);
    return (
      onField !== null &&
      onField >= MIN_FIELD_BORDER_CONTRAST &&
      onPage !== null &&
      onPage >= MIN_FIELD_BORDER_CONTRAST &&
      onCard !== null &&
      onCard >= MIN_FIELD_BORDER_CONTRAST
    );
  };

  if (!passes(colors.text)) return colors.text;

  let low = 0;
  let high = 1;
  for (let step = 0; step < 20; step += 1) {
    const middle = (low + high) / 2;
    if (passes(mixHex(colors.bg, colors.text, middle))) high = middle;
    else low = middle;
  }
  return mixHex(colors.bg, colors.text, high);
}
