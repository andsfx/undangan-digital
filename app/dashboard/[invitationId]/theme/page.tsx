import { notFound } from "next/navigation";
import { requireMembership } from "@/lib/dashboard/guard";
import {
  designTokensSchema,
  KNOWN_SECTION_KEYS,
  parseSectionOrder,
  sectionVisibilitySchema,
} from "@/lib/invitation/types";
import { isThemeKey, THEME_PRESETS, themePreset, type ThemeColors } from "@/lib/invitation/themes";
import { createServerClient } from "@/lib/supabase/server";
import { ThemeForm } from "./theme-form";

const SECTION_LABELS: Record<string, string> = {
  cover: "Sampul",
  quote: "Kutipan",
  couple: "Mempelai",
  countdown: "Hitung mundur",
  events: "Acara & dress code",
  location: "Lokasi",
  story: "Cerita",
  gallery: "Galeri",
  gift: "Hadiah",
  rsvp: "RSVP & ucapan",
  live_stream: "Live streaming",
  closing: "Penutup",
};

const SETTINGS_FIELDS =
  "theme_key, design_tokens, section_order, section_visibility, dress_code_enabled, dress_code_text, dress_code_colors, live_stream_enabled, live_stream_url, music_enabled, music_track_path, rsvp_deadline, guest_title_default, allow_guest_message";

interface SettingsRow {
  theme_key: string | null;
  design_tokens: unknown;
  section_order: unknown;
  section_visibility: unknown;
  dress_code_enabled: boolean | null;
  dress_code_text: string | null;
  dress_code_colors: string[] | null;
  live_stream_enabled: boolean | null;
  live_stream_url: string | null;
  music_enabled: boolean | null;
  music_track_path: string | null;
  rsvp_deadline: string | null;
  guest_title_default: string | null;
  allow_guest_message: boolean | null;
}

interface InvitationRow {
  id: string;
  slug: string;
  status: string;
  groom_nickname: string;
  bride_nickname: string;
  deleted_at: string | null;
}

export default async function ThemePage({
  params,
}: {
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;
  await requireMembership(invitationId);

  const supabase = await createServerClient();
  const [invitationResult, settingsResult] = await Promise.all([
    supabase
      .from("invitations")
      .select("id, slug, status, groom_nickname, bride_nickname, deleted_at")
      .eq("id", invitationId)
      .maybeSingle(),
    supabase
      .from("invitation_settings")
      .select(SETTINGS_FIELDS)
      .eq("invitation_id", invitationId)
      .maybeSingle(),
  ]);

  const invitation = invitationResult.data as InvitationRow | null;
  if (invitationResult.error || !invitation || invitation.deleted_at !== null) {
    notFound();
  }

  const settings = settingsResult.data as SettingsRow | null;
  const tokens = designTokensSchema.parse(settings?.design_tokens ?? {});
  const themeKey = settings?.theme_key && isThemeKey(settings.theme_key)
    ? settings.theme_key
    : THEME_PRESETS[0].key;

  // Urutan selalu permutasi penuh; sampul dipaku di depan karena dirender shell.
  const parsedOrder = parseSectionOrder(settings?.section_order);
  const ordered = [
    ...parsedOrder,
    ...KNOWN_SECTION_KEYS.filter((key) => !parsedOrder.includes(key)),
  ].filter((key) => (KNOWN_SECTION_KEYS as readonly string[]).includes(key));
  const sectionOrder = [
    "cover",
    ...ordered.filter((key) => key !== "cover"),
  ];

  const visibilityParsed = sectionVisibilitySchema.parse(settings?.section_visibility ?? {});
  const sectionVisibility: Record<string, boolean> = {};
  for (const key of KNOWN_SECTION_KEYS) {
    sectionVisibility[key] = key === "cover" ? true : visibilityParsed[key] !== false;
  }

  const themeColors: ThemeColors = settings
    ? tokens.colors
    : themePreset(THEME_PRESETS[0].key).colors;

  return (
    <ThemeForm
      invitationId={invitationId}
      slug={invitation.slug}
      status={invitation.status}
      couple={`${invitation.groom_nickname} & ${invitation.bride_nickname}`}
      themeKey={themeKey}
      colors={themeColors}
      sections={KNOWN_SECTION_KEYS.map((key) => ({
        key,
        label: SECTION_LABELS[key] ?? key,
      }))}
      sectionOrder={sectionOrder}
      sectionVisibility={sectionVisibility}
      dressCodeEnabled={settings?.dress_code_enabled === true}
      dressCodeText={settings?.dress_code_text ?? null}
      dressCodeColors={settings?.dress_code_colors ?? []}
      liveStreamEnabled={settings?.live_stream_enabled === true}
      liveStreamUrl={settings?.live_stream_url ?? null}
      musicEnabled={settings?.music_enabled === true}
      musicTrackPath={settings?.music_track_path ?? null}
      rsvpDeadline={settings?.rsvp_deadline ?? null}
      guestTitleDefault={settings?.guest_title_default ?? "tanpa_gelar"}
      allowGuestMessage={settings?.allow_guest_message !== false}
      settingsError={settingsResult.error ? "Gagal memuat pengaturan." : null}
    />
  );
}