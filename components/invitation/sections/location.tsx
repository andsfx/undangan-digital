import { LazyMap } from "@/components/invitation/lazy-map";
import { eventKindLabel } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";

export function LocationSection({ data }: { data: InvitationPageData }) {
  const event = data.events[0];
  if (!event) return null;

  return (
    <section className="inv-section inv-location" id="location">
      <p className="inv-eyebrow">Lokasi</p>
      <h2 className="inv-location__title">{event.venueName ?? event.title}</h2>
      <p className="inv-location__kind">{eventKindLabel(event.kind)}</p>
      {event.address ? <p className="inv-location__address">{event.address}</p> : null}
      <LazyMap event={event} />
      {event.mapsUrl ? (
        <a className="inv-button inv-button--ghost" href={event.mapsUrl} target="_blank" rel="noopener noreferrer">
          Buka di Google Maps
        </a>
      ) : null}
    </section>
  );
}
