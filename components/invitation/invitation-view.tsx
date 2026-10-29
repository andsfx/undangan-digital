import { InvitationShell } from "@/components/invitation/invitation-shell";
import { InvitationSections } from "@/components/invitation/sections";
import { InvitationTheme } from "@/components/invitation/theme";
import { formatCoverDate } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";

export function InvitationView({ data }: { data: InvitationPageData }) {
  const primaryDate = data.events[0]?.startsAt;
  const guestSlug = data.guest?.slug;
  const rsvpEnabled =
    Boolean(data.guest) &&
    data.settings.sectionOrder.includes("rsvp") &&
    data.settings.sectionVisibility.rsvp !== false;

  return (
    <InvitationTheme tokens={data.settings.designTokens}>
      <InvitationShell
        cover={{
          coupleLabel: `${data.groomNickname} & ${data.brideNickname}`,
          dateLabel: primaryDate ? formatCoverDate(primaryDate) : "Undangan Pernikahan",
          guestLabel: data.guest?.displayName ?? "Bapak / Ibu / Saudara",
          coverUrl: data.coverUrl,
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
