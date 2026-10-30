import { LazyMap } from "@/components/invitation/lazy-map";
import { eventKindLabel } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";

export function LocationSection({ data }: { data: InvitationPageData }) {
  if (data.events.length === 0) return null;

  return (
    <section className="inv-section inv-location" id="location">
      <header className="inv-section__head">
        <span className="inv-label">Sebelum berangkat</span>
        <h2 className="inv-section__title">Lokasi</h2>
      </header>

      <div className="inv-location__list">
        {data.events.map((event) => (
          <article className="inv-location__event" key={event.id}>
            <div className="inv-location__head">
              <h3 className="inv-location__venue">{event.venueName ?? event.title}</h3>
              <span className="inv-label">{eventKindLabel(event.kind)}</span>
            </div>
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
