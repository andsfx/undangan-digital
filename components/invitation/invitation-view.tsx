import { InvitationShell, type QuickJumpItem } from "@/components/invitation/invitation-shell";
import { InvitationSections } from "@/components/invitation/sections";
import { InvitationTheme } from "@/components/invitation/theme";
import { formatCoverDate, formatTimeRange } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";

function buildQuickNav(data: InvitationPageData): QuickJumpItem[] {
  const isVisible = (key: string) =>
    data.settings.sectionOrder.includes(key as (typeof data.settings.sectionOrder)[number]) &&
    data.settings.sectionVisibility[key] !== false;

  const items: QuickJumpItem[] = [];

  if (isVisible("events") && data.events.length > 0) {
    items.push({ id: "events", label: "Acara" });
  }
  if (
    isVisible("location") &&
    data.events.some((event) => event.mapsLat !== null || event.address || event.venueName)
  ) {
    items.push({ id: "location", label: "Lokasi" });
  }
  if (
    isVisible("gallery") &&
    data.media.some((item) => item.kind === "gallery" && Boolean(item.url))
  ) {
    items.push({ id: "gallery", label: "Galeri" });
  }
  if (isVisible("gift") && data.gifts.length > 0) {
    items.push({ id: "gift", label: "Hadiah" });
  }
  if (isVisible("rsvp") && (Boolean(data.guest) || data.settings.allowGuestMessage)) {
    items.push({ id: "rsvp", label: data.guest ? "RSVP" : "Ucapan", accent: true });
  }

  return items;
}

export function InvitationView({
  data,
  disableTracking = false,
}: {
  data: InvitationPageData;
  disableTracking?: boolean;
}) {
  const primaryEvent = data.events[0];
  const primaryDate = primaryEvent?.startsAt;
  const guestSlug = data.guest?.slug;
  const quickNav = buildQuickNav(data);
  const track = disableTracking
    ? null
    : guestSlug
      ? { invitation: data.slug, guest: guestSlug }
      : { invitation: data.slug };

  return (
    <InvitationTheme tokens={data.settings.designTokens} themeKey={data.settings.themeKey}>
      <InvitationShell
        cover={{
          coupleLabel: `${data.groomNickname} & ${data.brideNickname}`,
          dateLabel: primaryDate ? formatCoverDate(primaryDate) : "Undangan Pernikahan",
          timeLabel: primaryEvent
            ? formatTimeRange(primaryEvent.startsAt, primaryEvent.endsAt)
            : "Menyusul",
          guestLabel: data.guest?.displayName ?? "Bapak / Ibu / Saudara",
          eventLabel: primaryEvent?.title ?? "Undangan pernikahan",
          venueLabel: primaryEvent?.venueName ?? null,
          seats: data.guest?.seats ?? null,
          personal: Boolean(data.guest),
          coverUrl: data.coverUrl,
          barcodeValue: `${data.slug}:${guestSlug ?? "umum"}`,
        }}
        musicEnabled={data.settings.musicEnabled}
        musicUrl={data.settings.musicUrl}
        quickNav={quickNav}
        isDemo={data.slug === "demo-undangan"}
        initialThemeKey={data.settings.themeKey}
        track={track}
      >
        <InvitationSections data={data} />
      </InvitationShell>
    </InvitationTheme>
  );
}
