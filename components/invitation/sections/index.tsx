import type { ComponentType } from "react";
import type { InvitationPageData, SectionKey } from "@/lib/invitation/types";
import { ClosingSection } from "./closing";
import { CoupleSection } from "./couple";
import { CountdownSection } from "./countdown";
import { EventsSection } from "./events";
import { GallerySection } from "./gallery";
import { GiftSection } from "./gift";
import { LiveStreamSection } from "./live-stream";
import { LocationSection } from "./location";
import { QuoteSection } from "./quote";
import { RsvpSection } from "./rsvp";
import { StorySection } from "./story";

type SectionComponent = ComponentType<{ data: InvitationPageData }>;

/** `cover` tidak ada di sini: sampul dirender oleh InvitationShell. */
const SECTION_COMPONENTS: Partial<Record<SectionKey, SectionComponent>> = {
  quote: QuoteSection,
  couple: CoupleSection,
  countdown: CountdownSection,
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
  return (
    <>
      <h1 className="inv-visually-hidden" tabIndex={-1}>
        Undangan pernikahan {data.groomNickname} &amp; {data.brideNickname}
      </h1>
      {data.settings.sectionOrder.map((key) => {
        if (key === "cover") return null;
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
