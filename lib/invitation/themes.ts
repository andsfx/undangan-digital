/**
 * Preset warna tema undangan (kode, bukan tabel). Font tidak diubah di sini:
 * hanya Bodoni Moda + Public Sans yang dibundel `components/invitation/theme.tsx`.
 */
export interface ThemeColors {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
}

export interface ThemePreset {
  key: string;
  label: string;
  colors: ThemeColors;
}

export const THEME_PRESETS = [
  {
    key: "editorial-ivory",
    label: "Paper Teal",
    colors: {
      bg: "#f3ede2",
      surface: "#fffcf6",
      text: "#1d2a2d",
      muted: "#7d827e",
      accent: "#1f5a60",
    },
  },
  {
    key: "forest-sage",
    label: "Deep Teal",
    colors: {
      bg: "#0b2b2b",
      surface: "#103a39",
      text: "#f8f2e7",
      muted: "#b9d3c6",
      accent: "#b9d3c6",
    },
  },
  {
    key: "terracotta-sunset",
    label: "Stub Sand",
    colors: {
      bg: "#efe6d6",
      surface: "#fffdf8",
      text: "#2e1d15",
      muted: "#6f5142",
      accent: "#a8481f",
    },
  },
  {
    key: "midnight-ink",
    label: "Midnight",
    colors: {
      bg: "#101418",
      surface: "#171d23",
      text: "#eef2f5",
      muted: "#a9b8c3",
      accent: "#c9a86a",
    },
  },
] as const satisfies readonly ThemePreset[];

export type ThemeKey = (typeof THEME_PRESETS)[number]["key"];

/**
 * Warna bidang di kiri/kanan kolom undangan pada desktop. Preset yang mengikuti
 * klon boarding-pass memakai nilai terukurnya; preset lain memakai turunan
 * `bg` → `text` 7% lewat `themeShell()` di `lib/invitation/contrast.ts`.
 */
export const THEME_SHELL: Partial<Record<ThemeKey, string>> = {
  "editorial-ivory": "#e6dccb",
};

export function isThemeKey(value: string): value is ThemeKey {
  return THEME_PRESETS.some((preset) => preset.key === value);
}

/** Preset tak dikenal jatuh ke preset pertama; dipakai untuk data lama/rusak. */
export function themePreset(key: string): ThemePreset {
  return THEME_PRESETS.find((preset) => preset.key === key) ?? THEME_PRESETS[0];
}