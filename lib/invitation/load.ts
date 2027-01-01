import { cache } from "react";
import { resolveStoredMapsUrls } from "./resolve-maps-url";
import { isInvitationQrisPath } from "./qris";
import { isInvitationMediaPath, isInvitationMusicPath } from "./media-path";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_SECTION_ORDER,
  designTokensSchema,
  guestDisplayName,
  parseSectionOrder,
  sectionVisibilitySchema,
  type EventData,
  type GiftData,
  type GuestData,
  type GuestInvitationResult,
  type GuestTitle,
  type InvitationPageData,
  type InvitationSettingsData,
  type MediaItem,
  type WishData,
} from "./types";

/**
 * Kegagalan infrastruktur (Supabase tidak terjangkau, kredensial salah, 5xx).
 *
 * Dibedakan dari `null` yang berarti undangan benar-benar tidak ada: `null`
 * menjadi 404, sedangkan error ini sampai ke error boundary. Tanpa pemisahan
 * ini, gangguan database tampil sebagai "undangan tidak ditemukan" dan menutupi
 * penyebab sebenarnya.
 */
export class InvitationUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "InvitationUnavailableError";
  }
}

/**
 * Halaman tamu membaca semua data lewat service role setelah slug divalidasi.
 * Signed URL media berlaku 1 jam (>= 1 jam sesuai spesifikasi). Halaman dirender
 * per request (tanpa ISR), jadi URL selalu segar saat HTML dikirim.
 */
const MEDIA_BUCKET = "invitation-media";
const COVERS_BUCKET = "covers";
/** 6 jam: cukup untuk satu sesi membaca undangan tanpa menandatangani ulang. */
const SIGNED_URL_TTL_SECONDS = 6 * 60 * 60;

interface InvitationRow {
  id: string;
  slug: string;
  groom_nickname: string;
  groom_full_name: string | null;
  groom_parents: string | null;
  bride_nickname: string;
  bride_full_name: string | null;
  bride_parents: string | null;
  quote_text: string | null;
  quote_source: string | null;
  cover_photo_path: string | null;
  published_at: string | null;
}

interface InvitationRelations {
  invitation_settings: SettingsRow | SettingsRow[] | null;
  events: EventRow[] | null;
  gifts: GiftRow[] | null;
  media: MediaRow[] | null;
  wishes: WishRow[] | null;
}

type InvitationWithRelations = InvitationRow & InvitationRelations;

interface SettingsRow {
  theme_key: string;
  design_tokens: unknown;
  section_order: unknown;
  section_visibility: unknown;
  dress_code_enabled: boolean;
  dress_code_text: string | null;
  dress_code_colors: string[] | null;
  live_stream_enabled: boolean;
  live_stream_url: string | null;
  music_enabled: boolean;
  music_track_path: string | null;
  allow_guest_message: boolean;
  rsvp_deadline: string | null;
}

interface EventRow {
  id: string;
  kind: EventData["kind"];
  title: string;
  starts_at: string;
  ends_at: string | null;
  venue_name: string | null;
  address: string | null;
  maps_url: string | null;
  maps_lat: number | string | null;
  maps_lng: number | string | null;
  sort_order: number;
  is_active: boolean;
}

interface GiftRow {
  id: string;
  kind: GiftData["kind"];
  provider: string;
  account_number: string | null;
  account_name: string | null;
  address: string | null;
  qris_path: string | null;
  sort_order: number;
}

interface MediaRow {
  id: string;
  kind: MediaItem["kind"];
  storage_path: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  sort_order: number;
}

interface WishRow {
  id: string;
  name: string;
  message: string;
  status: string;
  created_at: string;
}

interface GuestRow {
  id: string;
  invitation_id: string;
  slug: string;
  name: string;
  title: GuestTitle;
  category: string;
  seats: number;
  guest_events: { event_id: string }[] | null;
  rsvp:
    | {
        event_id: string;
        attendance: "hadir" | "tidak_hadir" | "ragu";
        pax_count: number;
        message: string | null;
      }[]
    | null;
}

/** PostgREST mengembalikan relasi 1:1 sebagai objek, tapi array juga aman. */
function firstOrNull<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

function bySortOrder<T extends { sort_order: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.sort_order - b.sort_order);
}

function toNumber(value: number | string | null): number | null {
  if (value === null || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseSettings(row: SettingsRow | null): InvitationSettingsData {
  if (!row) {
    return {
      themeKey: "editorial-ivory",
      designTokens: designTokensSchema.parse({}),
      sectionOrder: parseSectionOrder(DEFAULT_SECTION_ORDER),
      sectionVisibility: {},
      dressCodeEnabled: false,
      dressCodeText: null,
      dressCodeColors: [],
      liveStreamEnabled: false,
      liveStreamUrl: null,
      musicEnabled: false,
      musicUrl: null,
      allowGuestMessage: true,
      rsvpDeadline: null,
    };
  }

  const tokens = designTokensSchema.safeParse(row.design_tokens);
  if (!tokens.success) {
    console.warn("[invitation] design_tokens tidak valid, memakai default");
  }

  return {
    themeKey: row.theme_key ?? "editorial-ivory",
    designTokens: tokens.success ? tokens.data : designTokensSchema.parse({}),
    sectionOrder: parseSectionOrder(row.section_order),
    sectionVisibility: sectionVisibilitySchema.safeParse(row.section_visibility).data ?? {},
    dressCodeEnabled: row.dress_code_enabled === true,
    dressCodeText: row.dress_code_text,
    dressCodeColors: Array.isArray(row.dress_code_colors) ? row.dress_code_colors : [],
    liveStreamEnabled: row.live_stream_enabled === true,
    liveStreamUrl: row.live_stream_url,
    musicEnabled: row.music_enabled === true,
    musicUrl: null,
    allowGuestMessage: row.allow_guest_message !== false,
    rsvpDeadline: row.rsvp_deadline,
  };
}

function publicUrlForCover(path: string): string {
  const admin = createAdminClient();
  const { data } = admin.storage.from(COVERS_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

async function signPaths(paths: string[], invitationId: string, label: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(paths.filter((path) => isInvitationMediaPath(path, invitationId)))];
  if (unique.length === 0) return map;

  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(MEDIA_BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);

  if (error) {
    console.warn(`[invitation] gagal membuat signed URL ${label}:`, error.message);
    return map;
  }

  for (const item of data ?? []) {
    if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
  }
  return map;
}

export interface LoadInvitationOptions {
  /** Pratinjau dashboard boleh memuat undangan berstatus draft/archived. */
  includeInactive?: boolean;
}

const loadInvitationCached = cache(
  async (slug: string, includeInactive: boolean): Promise<InvitationPageData | null> => {
    const admin = createAdminClient();

    const baseQuery = admin
      .from("invitations")
      .select(
        "id, slug, groom_nickname, groom_full_name, groom_parents, bride_nickname, bride_full_name, bride_parents, quote_text, quote_source, cover_photo_path, published_at, " +
          "invitation_settings(theme_key, design_tokens, section_order, section_visibility, dress_code_enabled, dress_code_text, dress_code_colors, live_stream_enabled, live_stream_url, music_enabled, music_track_path, allow_guest_message, rsvp_deadline), " +
          "events(id, kind, title, starts_at, ends_at, venue_name, address, maps_url, maps_lat, maps_lng, sort_order, is_active), " +
          "gifts(id, kind, provider, account_number, account_name, address, qris_path, sort_order), " +
          "media(id, kind, storage_path, caption, width, height, sort_order), " +
          "wishes(id, name, message, status, created_at)",
      )
      .eq("slug", slug);

    const { data: invitation, error } = await (includeInactive
      ? baseQuery
      : baseQuery.eq("status", "active")
    )
      .is("deleted_at", null)
      .eq("events.is_active", true)
      .eq("wishes.status", "approved")
      .order("sort_order", { referencedTable: "events", ascending: true })
      .order("sort_order", { referencedTable: "gifts", ascending: true })
      .order("sort_order", { referencedTable: "media", ascending: true })
      .order("created_at", { referencedTable: "wishes", ascending: false })
      .maybeSingle();

  if (error) {
    console.error("[invitation] gagal memuat undangan:", error.message);
    throw new InvitationUnavailableError("Gagal memuat undangan dari Supabase", { cause: error });
  }
  if (!invitation) return null;

  const inv = invitation as unknown as InvitationWithRelations;
  const settingsRow = firstOrNull(inv.invitation_settings);
  const settings = parseSettings(settingsRow);

  // Filter/urutan diulang di memori sebagai jaring pengaman bila PostgREST
  // mengabaikan filter embedded; hasilnya tetap sesuai kontrak data.
  const eventRows = bySortOrder((inv.events ?? []).filter((row) => row.is_active === true));
  const giftRows = bySortOrder(inv.gifts ?? []);
  const mediaRows = bySortOrder(
    (inv.media ?? []).filter((row) => isInvitationMediaPath(row.storage_path, inv.id)),
  );
  const wishRows = (inv.wishes ?? [])
    .filter((row) => row.status === "approved")
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, 50);

  const musicPath = settingsRow?.music_track_path ?? null;
  const musicPathToSign = settings.musicEnabled && isInvitationMusicPath(musicPath, inv.id) ? musicPath : null;
  const qrisPaths = giftRows.flatMap((row) =>
    row.qris_path && isInvitationQrisPath(row.qris_path, inv.id) ? [row.qris_path] : [],
  );

  // Storage dan tautan Maps lama dapat dimuat bersamaan. Normalisasi saat baca
  // juga memulihkan preview undangan lama yang belum pernah disimpan ulang.
  const [signedPaths, mapsUrls] = await Promise.all([
    signPaths(
      [
        ...mediaRows.map((row) => row.storage_path),
        ...(musicPathToSign ? [musicPathToSign] : []),
        ...qrisPaths,
      ],
      inv.id,
      "media, musik, dan QRIS",
    ),
    resolveStoredMapsUrls(eventRows.map((row) => row.maps_url)),
  ]);

  const media: MediaItem[] = mediaRows.map((row) => ({
    id: row.id,
    kind: row.kind,
    storagePath: row.storage_path,
    url: signedPaths.get(row.storage_path) ?? null,
    caption: row.caption,
    width: row.width,
    height: row.height,
  }));

  if (musicPathToSign && !signedPaths.has(musicPathToSign)) {
    console.warn("[invitation] trek musik belum tersedia di storage");
  }
  settings.musicUrl = musicPathToSign ? (signedPaths.get(musicPathToSign) ?? null) : null;

  const events: EventData[] = eventRows.map((row, index) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    startsAt: new Date(row.starts_at).toISOString(),
    endsAt: row.ends_at ? new Date(row.ends_at).toISOString() : null,
    venueName: row.venue_name,
    address: row.address,
    mapsUrl: mapsUrls[index],
    mapsLat: toNumber(row.maps_lat),
    mapsLng: toNumber(row.maps_lng),
  }));

  const gifts: GiftData[] = giftRows.map((row) => ({
    id: row.id,
    kind: row.kind,
    provider: row.provider,
    accountNumber: row.account_number,
    accountName: row.account_name,
    address: row.address,
    qrisUrl: row.qris_path ? (signedPaths.get(row.qris_path) ?? null) : null,
    qrisUnavailable: Boolean(row.qris_path && !signedPaths.has(row.qris_path)),
  }));

  const wishes: WishData[] = wishRows.map((row) => ({
    id: row.id,
    name: row.name,
    message: row.message,
    createdAt: new Date(row.created_at).toISOString(),
  }));

    return {
      id: inv.id,
      slug: inv.slug,
      groomNickname: inv.groom_nickname,
      groomFullName: inv.groom_full_name,
      groomParents: inv.groom_parents,
      brideNickname: inv.bride_nickname,
      brideFullName: inv.bride_full_name,
      brideParents: inv.bride_parents,
      quoteText: inv.quote_text,
      quoteSource: inv.quote_source,
      coverUrl: inv.cover_photo_path ? publicUrlForCover(inv.cover_photo_path) : null,
      publishedAt: inv.published_at,
      settings,
      events,
      gifts,
      media,
      wishes,
    };
  },
);

export function loadInvitation(
  slug: string,
  options?: LoadInvitationOptions,
): Promise<InvitationPageData | null> {
  return loadInvitationCached(slug, options?.includeInactive === true);
}

/**
 * Guest slug tidak dikenal BUKAN 404: halaman harus tetap 200 dengan pesan
 * "Undangan ini bersifat privat". Karena itu hasilnya dibedakan dari
 * `loadInvitation` yang null (invitation tidak ada → 404).
 *
 * Tamu + tautan guest_events diambil dalam satu query ter-embed.
 */
const loadGuestInvitationCached = cache(
  async (
    slug: string,
    guestSlug: string,
    includeInactive: boolean,
  ): Promise<GuestInvitationResult | null> => {
    const admin = createAdminClient();
    // Tamu diambil paralel dengan undangan; undangan di-embed lewat slug agar
    // query tamu tidak perlu menunggu invitation.id.
    const [invitation, guestResult] = await Promise.all([
      loadInvitationCached(slug, includeInactive),
      admin
        .from("guests")
        .select("id, invitation_id, slug, name, title, category, seats, guest_events(event_id), rsvp(event_id, attendance, pax_count, message), invitations!inner(slug, deleted_at)")
        .eq("invitations.slug", slug)
        .is("invitations.deleted_at", null)
        .eq("slug", guestSlug)
        .is("deleted_at", null)
        .maybeSingle(),
    ]);
    if (!invitation) return null;

    const { data, error } = guestResult;
    if (error) {
      console.error("[invitation] gagal memuat tamu:", error.message);
      throw new InvitationUnavailableError("Gagal memuat tamu dari Supabase", { cause: error });
    }
    if (!data || data.invitation_id !== invitation.id) return { invitation, guest: null };

    const row = data as GuestRow;
    const guest: GuestData = {
      id: row.id,
      slug: row.slug,
      name: row.name,
      title: row.title,
      displayName: guestDisplayName(row.title, row.name),
      category: row.category,
      seats: row.seats,
      rsvps: (row.rsvp ?? []).map((answer) => ({
        eventId: answer.event_id,
        attendance: answer.attendance,
        paxCount: answer.pax_count,
        message: answer.message,
      })),
    };

    const linkedIds = new Set((row.guest_events ?? []).map((link) => link.event_id));
    // Tanpa baris guest_events, tamu boleh hadir di semua acara aktif.
    const events =
      linkedIds.size > 0
        ? invitation.events.filter((event) => linkedIds.has(event.id))
        : invitation.events;

    return { invitation: { ...invitation, events, guest }, guest };
  },
);

export function loadGuestInvitation(
  slug: string,
  guestSlug: string,
  options?: LoadInvitationOptions,
): Promise<GuestInvitationResult | null> {
  return loadGuestInvitationCached(slug, guestSlug, options?.includeInactive === true);
}
