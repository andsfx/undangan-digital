import type { CSSProperties, ReactNode } from "react";
import {
  accentFillColor,
  fieldBorderColor,
  readableAccent,
  themeShell,
} from "@/lib/invitation/contrast";
import type { DesignTokens } from "@/lib/invitation/types";

/**
 * Font undangan memakai dua keluarga yang dibundel di root layout:
 * Bodoni Moda untuk display dan Public Sans untuk body. Nama font yang
 * tersimpan di token lama dipetakan ke keduanya supaya tidak ada request
 * font yang tidak ada di bundle.
 */
const DISPLAY_FONT_VARS: Record<string, string> = {
  "Cormorant Garamond": "var(--font-display)",
  "EB Garamond": "var(--font-display)",
  "Playfair Display": "var(--font-display)",
  "DM Serif Display": "var(--font-display)",
  Marcellus: "var(--font-display)",
  Lora: "var(--font-display)",
  "Bodoni Moda": "var(--font-display)",
};

const BODY_FONT_VARS: Record<string, string> = {
  Inter: "var(--font-ui)",
  Manrope: "var(--font-ui)",
  "Source Sans 3": "var(--font-ui)",
  "Work Sans": "var(--font-ui)",
  "Public Sans": "var(--font-ui)",
};

const DISPLAY_FALLBACK = 'Georgia, "Times New Roman", serif';
const BODY_FALLBACK = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function isDarkHex(value: string): boolean {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (!match) return false;
  const number = Number.parseInt(match[1], 16);
  const red = (number >> 16) & 255;
  const green = (number >> 8) & 255;
  const blue = number & 255;
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255 < 0.45;
}

function resolveFont(name: string, registry: Record<string, string>, fallback: string): string {
  const variable = registry[name];
  if (!variable) {
    console.warn(`[invitation] font "${name}" tidak tersedia di bundle, memakai default`);
    return fallback;
  }
  return `${variable}, ${fallback}`;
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
  const style = {
    "--c-bg": tokens.colors.bg,
    "--c-shell": themeShell(themeKey, tokens.colors),
    "--c-surface": tokens.colors.surface,
    "--c-text": tokens.colors.text,
    "--c-muted": tokens.colors.muted,
    "--c-accent": tokens.colors.accent,
    "--c-accent-text": readableAccent(tokens.colors),
    "--c-accent-fill": accentFillColor(tokens.colors),
    "--c-field-border": fieldBorderColor(tokens.colors),
    "--f-display": resolveFont(tokens.fonts.display, DISPLAY_FONT_VARS, DISPLAY_FALLBACK),
    "--f-body": resolveFont(tokens.fonts.body, BODY_FONT_VARS, BODY_FALLBACK),
    "--f-script": "var(--font-script)",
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
    <div className="inv-root" style={style}>
      {children}
    </div>
  );
}
