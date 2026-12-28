import type { CSSProperties, ReactNode } from "react";
import {
  accentFillColor,
  fieldBorderColor,
  readableAccent,
  themeShell,
} from "@/lib/invitation/contrast";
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
  const isLegacyDefault =
    themeKey === "editorial-ivory" &&
    colors.bg.toLowerCase() === "#f3ede2" &&
    colors.accent.toLowerCase() === "#1f5a60";

  const isFirstClass =
    isLegacyDefault ||
    (themeKey === "editorial-ivory" &&
      colors.bg.toLowerCase() === "#f6f5f1" &&
      colors.text.toLowerCase() === "#0f1e36");

  const resolved: DesignTokens["colors"] = isLegacyDefault
    ? {
        bg: "#f6f5f1",
        surface: "#ffffff",
        text: "#0f1e36",
        muted: "#58657a",
        accent: "#7d5e29",
      }
    : colors;

  const dark = isDarkHex(resolved.bg);
  const bwAccent = isFirstClass ? "#B8965A" : resolved.accent;
  const bwAccentText = isFirstClass
    ? "color-mix(in srgb, #B8965A 78%, #2C1D04 22%)"
    : readableAccent(resolved);
  const bwDarkSurface = isFirstClass
    ? "#0F1E36"
    : dark
      ? `color-mix(in srgb, ${resolved.surface} 82%, #000000 18%)`
      : resolved.text;
  const bwDarkInk = dark ? resolved.text : resolved.surface;

  return {
    "--c-bg": resolved.bg,
    "--c-shell": themeShell(themeKey, resolved),
    "--c-surface": resolved.surface,
    "--c-text": resolved.text,
    "--c-muted": resolved.muted,
    "--c-accent": resolved.accent,
    "--c-accent-text": readableAccent(resolved),
    "--c-accent-fill": accentFillColor(resolved),
    "--c-field-border": fieldBorderColor(resolved),
    "--bw-bg": resolved.bg,
    "--bw-card": resolved.surface,
    "--bw-card-alt": `color-mix(in srgb, ${resolved.surface} 66%, ${resolved.bg} 34%)`,
    "--bw-ink": resolved.text,
    "--bw-muted": resolved.muted,
    "--bw-accent": bwAccent,
    "--bw-accent-text": bwAccentText,
    "--bw-accent-soft": `color-mix(in srgb, ${bwAccent} 12%, transparent)`,
    "--bw-border": `color-mix(in srgb, ${resolved.text} 13%, ${resolved.bg})`,
    "--bw-border-strong": `color-mix(in srgb, ${resolved.text} 22%, ${resolved.bg})`,
    "--bw-groove": `color-mix(in srgb, ${resolved.text} 3.2%, transparent)`,
    "--bw-dark-surface": bwDarkSurface,
    "--bw-dark-ink": bwDarkInk,
    "--bw-btn-bg": dark ? accentFillColor(resolved) : resolved.text,
    "--bw-btn-fg": dark ? resolved.surface : resolved.bg,
    "--bw-nav-glass": `color-mix(in srgb, ${resolved.bg} 88%, transparent)`,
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
    colorScheme: isDarkHex(tokens.colors.bg) ? "dark" : "light",
  } as CSSProperties;

  return (
    <div className="inv-root theme-boarding-wedding bw-rimowa-bg" style={style}>
      {children}
    </div>
  );
}
