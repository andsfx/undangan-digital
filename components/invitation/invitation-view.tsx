import { InvitationShell, type QuickJumpItem } from "@/components/invitation/invitation-shell";
import { InvitationSections } from "@/components/invitation/sections";
import { InvitationTheme } from "@/components/invitation/theme";
import { compactDatePill, flightCode } from "@/lib/invitation/flight";
import { formatCoverDate, formatTimeRange } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";

function buildNavItems(data: InvitationPageData): {
  desktopNav: QuickJumpItem[];
  quickNav: QuickJumpItem[];
} {
  const isVisible = (key: string) =>
    data.settings.sectionOrder.includes(key as (typeof data.settings.sectionOrder)[number]) &&
    data.settings.sectionVisibility[key] !== false;

  const desktopNav: QuickJumpItem[] = [];
  if (isVisible("couple")) desktopNav.push({ id: "couple", label: "Manifest" });
  if (isVisible("events") && data.events.length > 0) {
    desktopNav.push({ id: "events", label: "Itinerary" });
  }
  if (isVisible("story") && data.media.some((item) => item.kind === "story" && Boolean(item.url))) {
    desktopNav.push({ id: "story", label: "Stamps" });
  }
  if (
    isVisible("gallery") &&
    data.media.some((item) => item.kind === "gallery" && Boolean(item.url))
  ) {
    desktopNav.push({ id: "gallery", label: "Galeri" });
  }
  if (isVisible("gift") && data.gifts.length > 0) {
    desktopNav.push({ id: "gift", label: "Gift" });
  }
  if (isVisible("rsvp") && (Boolean(data.guest) || data.settings.allowGuestMessage)) {
    desktopNav.push({ id: "rsvp", label: "Check-In", accent: true });
  }

  const quickNav = desktopNav.filter((item) =>
    ["events", "story", "gallery", "gift", "rsvp"].includes(item.id),
  );
  if (quickNav.length === 0 && isVisible("location") && data.events.length > 0) {
    quickNav.push({ id: "location", label: "Lokasi" });
  }

  return { desktopNav, quickNav: quickNav.slice(0, 4) };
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
  const { desktopNav, quickNav } = buildNavItems(data);
  const flightNumber = flightCode(data.groomNickname, data.brideNickname, primaryDate);
  const compactDate = compactDatePill(primaryDate);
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
          compactDate,
          flightNumber,
          timeLabel: primaryEvent
            ? formatTimeRange(primaryEvent.startsAt, primaryEvent.endsAt)
            : "Menyusul",
          guestLabel: data.guest?.displayName ?? "Tamu Kehormatan",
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
        desktopNav={desktopNav}
        isDemo={data.slug === "demo-undangan"}
        initialThemeKey={data.settings.themeKey}
        contained={disableTracking}
        track={track}
      >
        <InvitationSections data={data} />
      </InvitationShell>
    </InvitationTheme>
  );
}
