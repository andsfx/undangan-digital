/**
 * Preset warna tema undangan (kode, bukan tabel). Font tidak diubah di sini:
 * hanya Cormorant Garamond + Inter yang dibundel `components/invitation/theme.tsx`.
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
    label: "Editorial Ivory",
    colors: {
      bg: "#f6f1e8",
      surface: "#fffdf9",
      text: "#241c14",
      muted: "#7a6c5c",
      accent: "#9a6b3f",
    },
  },
  {
    key: "forest-sage",
    label: "Forest Sage",
    colors: {
      bg: "#eef2ea",
      surface: "#fbfdf8",
      text: "#1f2a22",
      muted: "#5b6b5e",
      accent: "#3f6b4f",
    },
  },
  {
    key: "terracotta-sunset",
    label: "Terracotta Sunset",
    colors: {
      bg: "#fbf0e6",
      surface: "#fffaf4",
      text: "#2e1d15",
      muted: "#6f5142",
      accent: "#a8481f",
    },
  },
  {
    key: "midnight-ink",
    label: "Midnight Ink",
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

export function isThemeKey(value: string): value is ThemeKey {
  return THEME_PRESETS.some((preset) => preset.key === value);
}

/** Preset tak dikenal jatuh ke preset pertama; dipakai untuk data lama/rusak. */
export function themePreset(key: string): ThemePreset {
  return THEME_PRESETS.find((preset) => preset.key === key) ?? THEME_PRESETS[0];
}