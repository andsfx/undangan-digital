import { LazyMap } from "@/components/invitation/lazy-map";
import { eventKindLabel } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";

export function LocationSection({ data }: { data: InvitationPageData }) {
  if (data.events.length === 0) return null;

  return (
    <section className="inv-section inv-location" id="location">
      <h2 className="inv-section__title">Lokasi</h2>
      <div className="inv-location__list">
        {data.events.map((event) => (
          <article className="inv-location__event" key={event.id}>
            <h3 className="inv-location__venue">{event.venueName ?? event.title}</h3>
            <p className="inv-location__kind">{eventKindLabel(event.kind)}</p>
            {event.address ? <p className="inv-location__address">{event.address}</p> : null}
            <LazyMap event={event} />
            {event.mapsUrl ? (
              <a
                className="inv-button inv-button--ghost"
                href={event.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Buka di Google Maps
              </a>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
