import type { ComponentType } from "react";
import type { QuickJumpItem } from "./invitation-shell";
import { InvitationSections, type SectionSlot } from "./sections";
import { EventsSection } from "./sections/events";
import { GallerySection } from "./sections/gallery";
import { GiftSection } from "./sections/gift";
import { LiveStreamSection } from "./sections/live-stream";
import { LocationSection } from "./sections/location";
import { QuoteSection } from "./sections/quote";
import { StorySection } from "./sections/story";
import { InvitationTheme } from "./theme";
import { couplePhotos } from "@/lib/invitation/couple-media";
import { rsvpState } from "@/lib/invitation/rsvp-state";
import type { InvitationPageData, SectionKey } from "@/lib/invitation/types";

const STATIC_SECTIONS: Record<Exclude<SectionKey, "cover" | "countdown" | "rsvp" | "couple" | "story" | "closing">,
  ComponentType<{ data: InvitationPageData }>> = {
  quote: QuoteSection,
  events: EventsSection,
  location: LocationSection,
  gallery: GallerySection,
  gift: GiftSection,
  live_stream: LiveStreamSection,
};

const NAV_LABELS: Partial<Record<SectionKey, string>> = {
  couple: "Mempelai", events: "Acara", location: "Lokasi", story: "Kisah",
  gallery: "Galeri", gift: "Hadiah", live_stream: "Siaran",
};
const QUICK_PRIORITY = ["events", "location", "rsvp", "gallery", "gift", "live_stream", "story", "couple"];

export function InvitationView({
  data,
  disableTracking: preview = false,
  initialOpen = false,
  initialSection,
}: {
  data: InvitationPageData;
  disableTracking?: boolean;
  initialOpen?: boolean;
  initialSection?: string;
}) {
  const { guest, settings, events, media } = data;
  const now = new Date();
  const rsvp = rsvpState(data, now);
  const available: Partial<Record<SectionKey, boolean>> = {
    quote: Boolean(data.quoteText),
    countdown: events.length > 0,
    events: events.length > 0,
    location: events.length > 0,
    live_stream: settings.liveStreamEnabled && Boolean(settings.liveStreamUrl),
    gallery: media.some((item) => item.kind === "gallery" && item.url),
    gift: data.gifts.length > 0,
    rsvp: rsvp.visible,
  };
  const slots: SectionSlot[] = [];
  const desktopNav: QuickJumpItem[] = [];
  for (const key of settings.sectionOrder) {
    if (key === "cover" || settings.sectionVisibility[key] === false || available[key] === false) continue;
    if (key === "rsvp" || key === "countdown") {
      slots.push({ key });
    } else if (key === "couple") {
      const { groomNickname, groomFullName, groomParents, brideNickname, brideFullName, brideParents } = data;
      slots.push({
        key,
        couple: {
          data: { groomNickname, groomFullName, groomParents, brideNickname, brideFullName, brideParents },
          photos: couplePhotos(media),
        },
      });
    } else if (key === "story") {
      const items = media.filter((item) => item.kind === "story" && (item.url || item.caption?.trim()));
      if (!items.length) continue;
      slots.push({ key, content: <StorySection items={items} /> });
    } else if (key === "closing") {
      const { groomNickname, brideNickname, groomParents, brideParents } = data;
      slots.push({
        key,
        closing: { groomNickname, brideNickname, groomParents, brideParents, guest },
      });
    } else {
      const Component = STATIC_SECTIONS[key];
      slots.push({ key, content: <Component data={data} /> });
    }
    if (key === "rsvp") {
      if (rsvp.cta || data.wishes.length) {
        desktopNav.push({ id: key, label: guest && events.length ? "RSVP" : "Ucapan" });
      }
    } else {
      const label = NAV_LABELS[key];
      if (label) desktopNav.push({ id: key, label });
    }
  }
  const priority = QUICK_PRIORITY.filter((id) => desktopNav.some((item) => item.id === id)).slice(0, 4);
  const quickNav = desktopNav.filter((item) => priority.includes(item.id));

  return (
    <InvitationTheme tokens={settings.designTokens} themeKey={settings.themeKey}>
      <InvitationSections
        key={`${data.id}:${guest?.id ?? "umum"}`}
        initialNow={now.getTime()}
        preview={preview}
        initialOpen={initialOpen}
        initialSection={initialSection}
        slots={slots}
        desktopNav={desktopNav}
        quickNav={quickNav}
        data={{
          id: data.id,
          slug: data.slug,
          groomNickname: data.groomNickname,
          brideNickname: data.brideNickname,
          coverUrl: data.coverUrl,
          events,
          wishes: rsvp.visible ? data.wishes : [],
          guest: guest && {
            id: guest.id, slug: guest.slug, displayName: guest.displayName, seats: guest.seats,
            rsvps: rsvp.visible ? rsvp.answers : [],
          },
          settings: {
            themeKey: settings.themeKey,
            musicUrl: !preview && settings.musicEnabled ? settings.musicUrl : null,
            sectionOrder: settings.sectionOrder,
            sectionVisibility: settings.sectionVisibility,
            allowGuestMessage: settings.allowGuestMessage,
            rsvpDeadline: settings.rsvpDeadline,
          },
        }}
      />
    </InvitationTheme>
  );
}
