import type { CSSProperties, ReactNode } from "react";
import type { DesignTokens } from "@/lib/invitation/types";

/**
 * Daftar font terbatas: hanya dua keluarga yang benar-benar diunduh lewat
 * `next/font` (Cormorant Garamond + Inter). Nama lain yang tersimpan di token
 * dipetakan ke salah satu dari keduanya supaya halaman tidak pernah meminta
 * font yang tidak ada di bundle.
 */
const DISPLAY_FONT_VARS: Record<string, string> = {
  "Cormorant Garamond": "var(--font-cormorant)",
  "EB Garamond": "var(--font-cormorant)",
  "Playfair Display": "var(--font-cormorant)",
  "DM Serif Display": "var(--font-cormorant)",
  Marcellus: "var(--font-cormorant)",
  Lora: "var(--font-cormorant)",
};

const BODY_FONT_VARS: Record<string, string> = {
  Inter: "var(--font-inter)",
  Manrope: "var(--font-inter)",
  "Source Sans 3": "var(--font-inter)",
  "Work Sans": "var(--font-inter)",
};

const DISPLAY_FALLBACK = 'Georgia, "Times New Roman", serif';
const BODY_FALLBACK = "system-ui, -apple-system, \"Segoe UI\", sans-serif";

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
  children,
}: {
  tokens: DesignTokens;
  children: ReactNode;
}) {
  const style = {
    "--c-bg": tokens.colors.bg,
    "--c-surface": tokens.colors.surface,
    "--c-text": tokens.colors.text,
    "--c-muted": tokens.colors.muted,
    "--c-accent": tokens.colors.accent,
    "--f-display": resolveFont(tokens.fonts.display, DISPLAY_FONT_VARS, DISPLAY_FALLBACK),
    "--f-body": resolveFont(tokens.fonts.body, BODY_FONT_VARS, BODY_FALLBACK),
    "--r-sm": tokens.radius.sm,
    "--r-md": tokens.radius.md,
    "--r-lg": tokens.radius.lg,
    "--s-section": tokens.spacing.section,
    "--s-gap": tokens.spacing.gap,
    "--t-small": tokens.scale.small,
    "--t-body": tokens.scale.body,
    "--t-display": tokens.scale.display,
    colorScheme: "light",
  } as CSSProperties;

  return (
    <div className="inv-root" style={style}>
      {children}
    </div>
  );
}
