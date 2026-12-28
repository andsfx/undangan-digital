import { z } from "zod";
import type { GuestTitle } from "./guest-name";

/**
 * Token desain disimpan di `invitation_settings.design_tokens` (jsonb).
 * Semua field punya default dan `.catch()` supaya JSON rusak/kolom hilang tidak
 * pernah membuat halaman undangan crash — nilainya jatuh ke default.
 */
export const defaultDesignTokens = {
  colors: {
    bg: "#f6f5f1",
    surface: "#ffffff",
    text: "#0f1e36",
    muted: "#58657a",
    accent: "#7d5e29",
  },
  fonts: {
    display: "Cormorant Garamond",
    body: "Plus Jakarta Sans",
  },
  scale: {
    small: "0.875rem",
    body: "1rem",
    display: "clamp(2.75rem, 9vw, 4.75rem)",
  },
  radius: {
    sm: "6px",
    md: "14px",
    lg: "26px",
  },
  spacing: {
    section: "5.5rem",
    gap: "1.25rem",
  },
};

const colorTokensSchema = z
  .object({
    bg: z.string().default(defaultDesignTokens.colors.bg),
    surface: z.string().default(defaultDesignTokens.colors.surface),
    text: z.string().default(defaultDesignTokens.colors.text),
    muted: z.string().default(defaultDesignTokens.colors.muted),
    accent: z.string().default(defaultDesignTokens.colors.accent),
  })
  .catch(defaultDesignTokens.colors);

const fontTokensSchema = z
  .object({
    display: z.string().default(defaultDesignTokens.fonts.display),
    body: z.string().default(defaultDesignTokens.fonts.body),
  })
  .catch(defaultDesignTokens.fonts);

const scaleTokensSchema = z
  .object({
    small: z.string().default(defaultDesignTokens.scale.small),
    body: z.string().default(defaultDesignTokens.scale.body),
    display: z.string().default(defaultDesignTokens.scale.display),
  })
  .catch(defaultDesignTokens.scale);

const radiusTokensSchema = z
  .object({
    sm: z.string().default(defaultDesignTokens.radius.sm),
    md: z.string().default(defaultDesignTokens.radius.md),
    lg: z.string().default(defaultDesignTokens.radius.lg),
  })
  .catch(defaultDesignTokens.radius);

const spacingTokensSchema = z
  .object({
    section: z.string().default(defaultDesignTokens.spacing.section),
    gap: z.string().default(defaultDesignTokens.spacing.gap),
  })
  .catch(defaultDesignTokens.spacing);

export const designTokensSchema = z
  .object({
    colors: colorTokensSchema.default(defaultDesignTokens.colors),
    fonts: fontTokensSchema.default(defaultDesignTokens.fonts),
    scale: scaleTokensSchema.default(defaultDesignTokens.scale),
    radius: radiusTokensSchema.default(defaultDesignTokens.radius),
    spacing: spacingTokensSchema.default(defaultDesignTokens.spacing),
  })
  .catch(defaultDesignTokens);

export type DesignTokens = z.infer<typeof designTokensSchema>;

export const DEFAULT_SECTION_ORDER = [
  "cover",
  "quote",
  "couple",
  "countdown",
  "events",
  "location",
  "story",
  "gallery",
  "gift",
  "rsvp",
  "closing",
] as const;

export const KNOWN_SECTION_KEYS = [
  "cover",
  "quote",
  "couple",
  "countdown",
  "events",
  "location",
  "story",
  "gallery",
  "gift",
  "rsvp",
  "live_stream",
  "closing",
] as const;

export type SectionKey = (typeof KNOWN_SECTION_KEYS)[number];

function isSectionKey(value: string): value is SectionKey {
  return (KNOWN_SECTION_KEYS as readonly string[]).includes(value);
}

export function parseSectionOrder(raw: unknown): SectionKey[] {
  const parsed = z
    .array(z.string().min(1))
    .catch([...DEFAULT_SECTION_ORDER])
    .safeParse(raw);

  const order = parsed.success ? parsed.data : [...DEFAULT_SECTION_ORDER];
  const seen = new Set<string>();
  const result: SectionKey[] = [];

  for (const key of order) {
    if (seen.has(key)) continue;
    seen.add(key);
    if (isSectionKey(key)) {
      result.push(key);
    } else {
      console.warn(`[invitation] section_order berisi kunci tak dikenal: "${key}" (dilewati)`);
    }
  }

  return result.length > 0 ? result : [...DEFAULT_SECTION_ORDER];
}

export const sectionVisibilitySchema = z
  .record(z.string(), z.boolean())
  .catch({})
  .default({});

export type SectionVisibility = z.infer<typeof sectionVisibilitySchema>;

// ---------------------------------------------------------------- data halaman

// Definisi ada di guest-name.ts (tanpa zod) dan di-re-export agar import lama
// tetap bekerja.
export { GUEST_TITLE_LABEL, guestDisplayName } from "./guest-name";
export type { GuestTitle } from "./guest-name";

export interface RsvpAnswer {
  eventId: string;
  attendance: "hadir" | "tidak_hadir" | "ragu";
  paxCount: number;
  message: string | null;
}

export interface GuestData {
  id: string;
  slug: string;
  name: string;
  title: GuestTitle;
  displayName: string;
  category: string;
  seats: number;
  rsvps: RsvpAnswer[];
}

export interface EventData {
  id: string;
  kind: "akad" | "resepsi" | "lainnya";
  title: string;
  startsAt: string;
  endsAt: string | null;
  venueName: string | null;
  address: string | null;
  mapsUrl: string | null;
  mapsLat: number | null;
  mapsLng: number | null;
}

export interface GiftData {
  id: string;
  kind: "bank" | "ewallet" | "alamat";
  provider: string;
  accountNumber: string | null;
  accountName: string | null;
  address: string | null;
  /** Signed URL gambar QRIS; null bila tidak diunggah atau objek belum ada. */
  qrisUrl: string | null;
  qrisUnavailable: boolean;
}

export interface MediaItem {
  id: string;
  kind: "cover" | "gallery" | "couple" | "story";
  storagePath: string;
  /** Signed URL (bucket privat) atau null kalau objek belum ada di storage. */
  url: string | null;
  caption: string | null;
  width: number | null;
  height: number | null;
}

export interface WishData {
  id: string;
  name: string;
  message: string;
  createdAt: string;
}

export interface InvitationSettingsData {
  themeKey: string;
  designTokens: DesignTokens;
  sectionOrder: SectionKey[];
  sectionVisibility: SectionVisibility;
  dressCodeEnabled: boolean;
  dressCodeText: string | null;
  dressCodeColors: string[];
  liveStreamEnabled: boolean;
  liveStreamUrl: string | null;
  musicEnabled: boolean;
  /** Signed URL trek musik; null bila musik nonaktif atau objek belum ada. */
  musicUrl: string | null;
  allowGuestMessage: boolean;
  rsvpDeadline: string | null;
}

export interface InvitationPageData {
  id: string;
  slug: string;
  groomNickname: string;
  groomFullName: string | null;
  groomParents: string | null;
  brideNickname: string;
  brideFullName: string | null;
  brideParents: string | null;
  quoteText: string | null;
  quoteSource: string | null;
  coverUrl: string | null;
  publishedAt: string | null;
  settings: InvitationSettingsData;
  events: EventData[];
  gifts: GiftData[];
  media: MediaItem[];
  wishes: WishData[];
  guest?: GuestData;
}

export type GuestInvitationResult =
  | { invitation: InvitationPageData; guest: GuestData }
  | { invitation: InvitationPageData; guest: null };
