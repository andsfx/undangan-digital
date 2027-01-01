import { LazyMap } from "@/components/invitation/lazy-map";
import { eventKindLabel } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";
import { resolveEventLocation } from "@/lib/invitation/maps";

export function LocationSection({ data }: { data: InvitationPageData }) {
  if (data.events.length === 0) return null;

  return (
    <section className="bw-section-wrap" id="location" data-section="location">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker"><span>Lokasi acara</span></span>
        </div>

        <div className="bw-location-grid">
          {data.events.map((event) => {
            const location = resolveEventLocation(event);
            return (
              <article className="bw-card bw-location-card" key={event.id}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
                  <h3 className="bw-serif" style={{ margin: 0, fontSize: "24px", fontWeight: 600, color: "var(--bw-ink)" }}>
                    {event.venueName ?? event.title}
                  </h3>
                  <span className="bw-stamp-code-pill bw-mono">{eventKindLabel(event.kind)}</span>
                </div>

                {event.address ? (
                  <p className="bw-sans" style={{ margin: 0, fontSize: "13px", lineHeight: 1.55, color: "var(--bw-muted)" }}>
                    {event.address}
                  </p>
                ) : null}

                <LazyMap event={event} />

                {location.href ? (
                  <div>
                    <a
                      className="bw-btn bw-btn--outline bw-btn--sm"
                      href={location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Buka di Google Maps
                    </a>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
