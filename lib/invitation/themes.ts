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
    label: "First Class",
    colors: {
      bg: "#f6f5f1",
      surface: "#ffffff",
      text: "#0f1e36",
      muted: "#58657a",
      accent: "#7d5e29",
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

export function samePalette(colors: ThemeColors, preset: ThemeColors) {
  return (Object.keys(preset) as (keyof ThemeColors)[]).every(
    (key) => colors[key].toLowerCase() === preset[key].toLowerCase(),
  );
}

// Dua versi Paper Teal pernah disimpan, termasuk versi data demo sebelum koreksi kontras.
const paperTeal = {
  bg: "#f3ede2", surface: "#fffcf6", text: "#1d2a2d", muted: "#656b66", accent: "#1f5a60",
};
const paperTealDemo = { ...paperTeal, muted: "#7d827e" };

export function resolveThemeColors(key: string, colors: ThemeColors): ThemeColors {
  if (key === "editorial-ivory" && (samePalette(colors, paperTeal) || samePalette(colors, paperTealDemo))) {
    return THEME_PRESETS[0].colors;
  }
  return colors;
}

/**
 * Warna bidang latar belakang undangan pada desktop.
 */
export const THEME_SHELL: Partial<Record<ThemeKey, string>> = {
  "editorial-ivory": "#f6f5f1",
};

export function isThemeKey(value: string): value is ThemeKey {
  return THEME_PRESETS.some((preset) => preset.key === value);
}

/** Preset tak dikenal jatuh ke preset pertama; dipakai untuk data lama/rusak. */
export function themePreset(key: string): ThemePreset {
  return THEME_PRESETS.find((preset) => preset.key === key) ?? THEME_PRESETS[0];
}