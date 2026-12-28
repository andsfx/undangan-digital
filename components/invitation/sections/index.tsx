import type { ComponentType } from "react";
import type { InvitationPageData, SectionKey } from "@/lib/invitation/types";
import { ClosingSection } from "./closing";
import { CoupleSection } from "./couple";
import { EventsSection } from "./events";
import { GallerySection } from "./gallery";
import { GiftSection } from "./gift";
import { HeroDeparture } from "./hero-departure";
import { LiveStreamSection } from "./live-stream";
import { LocationSection } from "./location";
import { QuoteSection } from "./quote";
import { RsvpSection } from "./rsvp";
import { StorySection } from "./story";

type SectionComponent = ComponentType<{ data: InvitationPageData }>;

/** `cover` dirender oleh InvitationShell; `countdown` tergabung di HeroDeparture (01 / DEPARTURE BOARD). */
const SECTION_COMPONENTS: Partial<Record<SectionKey, SectionComponent>> = {
  quote: QuoteSection,
  couple: CoupleSection,
  events: EventsSection,
  location: LocationSection,
  story: StorySection,
  gallery: GallerySection,
  gift: GiftSection,
  rsvp: RsvpSection,
  live_stream: LiveStreamSection,
  closing: ClosingSection,
};

export function InvitationSections({ data }: { data: InvitationPageData }) {
  // Server Component, dirender per request (route dinamis): pilih acara terdekat.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const targetEvent =
    data.events.find((event) => Date.parse(event.startsAt) > now) ?? data.events[0] ?? null;
  const showCountdown =
    data.settings.sectionOrder.includes("countdown") &&
    data.settings.sectionVisibility["countdown"] !== false;

  return (
    <>
      <HeroDeparture data={data} targetEvent={targetEvent} showCountdown={showCountdown} />
      {data.settings.sectionOrder.map((key) => {
        if (key === "cover" || key === "countdown") return null;
        if (data.settings.sectionVisibility[key] === false) return null;

        const Component = SECTION_COMPONENTS[key];
        if (!Component) {
          console.warn(`[invitation] section "${key}" tidak punya komponen, dilewati`);
          return null;
        }

        return <Component key={key} data={data} />;
      })}
    </>
  );
}
