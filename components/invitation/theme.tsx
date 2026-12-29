import type { CSSProperties, ReactNode } from "react";
import {
  accentFillColor,
  contrastRatio,
  fieldBorderColor,
  readableAccent,
  themeShell,
} from "@/lib/invitation/contrast";
import { resolveThemeColors, samePalette, THEME_PRESETS } from "@/lib/invitation/themes";
import type { DesignTokens } from "@/lib/invitation/types";

function isDarkHex(value: string): boolean {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (!match) return false;
  const number = Number.parseInt(match[1], 16);
  const red = (number >> 16) & 255;
  const green = (number >> 8) & 255;
  const blue = number & 255;
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255 < 0.45;
}

export function buildBoardingThemeVars(
  colors: DesignTokens["colors"],
  themeKey: string,
): Record<string, string> {
  const resolved = resolveThemeColors(themeKey, colors);
  const firstClass = themeKey === "editorial-ivory" && samePalette(resolved, THEME_PRESETS[0].colors);
  const dark = isDarkHex(resolved.bg);
  const accent = firstClass ? "#B8965A" : resolved.accent;
  const accentText = readableAccent(resolved);
  const fill = accentFillColor(resolved);
  const panel = dark ? resolved.bg : resolved.text;
  const darkSurface = (contrastRatio(panel, "#ffffff") ?? 0) >= 7 ? panel : "#0f1e36";
  const darkAccent = (contrastRatio(accent, darkSurface) ?? 0) >= 4.5 ? accent : "#ffffff";

  return {
    "--c-bg": resolved.bg,
    "--c-shell": themeShell(themeKey, resolved),
    "--c-surface": resolved.surface,
    "--c-text": resolved.text,
    "--c-muted": resolved.muted,
    "--c-accent": resolved.accent,
    "--c-accent-text": accentText,
    "--c-accent-fill": fill,
    "--c-field-border": fieldBorderColor(resolved),
    "--bw-bg": resolved.bg,
    "--bw-card": resolved.surface,
    "--bw-card-alt": `color-mix(in srgb, ${resolved.surface} 66%, ${resolved.bg} 34%)`,
    "--bw-ink": resolved.text,
    "--bw-muted": resolved.muted,
    "--bw-accent": accent,
    "--bw-accent-text": accentText,
    "--bw-accent-soft": `color-mix(in srgb, ${accent} 8%, ${resolved.surface})`,
    "--bw-fill": firstClass ? accent : fill,
    "--bw-on-fill": firstClass ? resolved.text : resolved.surface,
    "--bw-border": `color-mix(in srgb, ${resolved.text} 13%, ${resolved.bg})`,
    "--bw-border-strong": `color-mix(in srgb, ${resolved.text} 22%, ${resolved.bg})`,
    "--bw-groove": `color-mix(in srgb, ${resolved.text} 3.2%, transparent)`,
    "--bw-dark-surface": darkSurface,
    "--bw-dark-ink": "#ffffff",
    "--bw-dark-accent": darkAccent,
    "--bw-btn-bg": dark ? fill : resolved.text,
    "--bw-btn-fg": resolved.surface,
    "--bw-scheme": dark ? "dark" : "light",
    "--bw-shadow": dark
      ? "0 14px 36px rgba(0, 0, 0, 0.36), 0 1px 2px rgba(0, 0, 0, 0.25)"
      : "0 10px 30px rgba(15, 30, 54, 0.06), 0 1px 2px rgba(15, 30, 54, 0.04)",
    "--bw-radius": "16px",
    "--bw-max": "980px",
  };
}

export function InvitationTheme({
  tokens,
  themeKey,
  children,
}: {
  tokens: DesignTokens;
  themeKey: string;
  children: ReactNode;
}) {
  const vars = buildBoardingThemeVars(tokens.colors, themeKey);
  const style = {
    ...vars,
    "--f-display": "'Cormorant Garamond', Georgia, serif",
    "--f-body": "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    "--f-script": "var(--font-script)",
    "--font-serif": "'Cormorant Garamond', Georgia, serif",
    "--font-body": "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    "--font-accent": "'JetBrains Mono', monospace",
    "--r-sm": tokens.radius.sm,
    "--r-md": tokens.radius.md,
    "--r-lg": tokens.radius.lg,
    "--s-section": tokens.spacing.section,
    "--s-gap": tokens.spacing.gap,
    "--t-small": tokens.scale.small,
    "--t-body": tokens.scale.body,
    "--t-display": tokens.scale.display,
    colorScheme: "var(--bw-scheme)",
  } as CSSProperties;

  return (
    <div className="inv-root theme-boarding-wedding bw-rimowa-bg" style={style}>
      {children}
    </div>
  );
}
