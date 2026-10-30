import { InvitationShell } from "@/components/invitation/invitation-shell";
import { InvitationSections } from "@/components/invitation/sections";
import { InvitationTheme } from "@/components/invitation/theme";
import { formatCoverDate, formatTimeRange } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";

export function InvitationView({ data }: { data: InvitationPageData }) {
  const primaryEvent = data.events[0];
  const primaryDate = primaryEvent?.startsAt;
  const guestSlug = data.guest?.slug;
  const rsvpEnabled =
    Boolean(data.guest) &&
    data.settings.sectionOrder.includes("rsvp") &&
    data.settings.sectionVisibility.rsvp !== false;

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
        rsvpEnabled={rsvpEnabled}
        track={guestSlug ? { invitation: data.slug, guest: guestSlug } : { invitation: data.slug }}
      >
        <InvitationSections data={data} />
      </InvitationShell>
    </InvitationTheme>
  );
}
