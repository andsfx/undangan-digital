import { IcsButton } from "@/components/invitation/ics-button";
import { compactDatePill, flightCode } from "@/lib/invitation/flight";
import {
  calendarUrl,
  eventKindLabel,
  formatEventDay,
  formatEventTime,
  formatTimeRange,
} from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";

export function EventsSection({ data }: { data: InvitationPageData }) {
  if (data.events.length === 0) return null;
  const primary = data.events[0];
  const flightNo = flightCode(data.groomNickname, data.brideNickname, primary?.startsAt);

  return (
    <section className="bw-section-wrap" id="events" data-section="events">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker">
            <strong>04</strong>/<span>FLIGHT ITINERARY &amp; GATE</span>
          </span>
          <span className="bw-sec-meta">{compactDatePill(primary?.startsAt)}</span>
        </div>

        <div className={`bw-events-grid${data.events.length === 1 ? " bw-events-grid--single" : ""}`}>
          {data.events.map((event, index) => (
            <article className="bw-stub-card" key={event.id}>
              <div className="bw-stub-upper">
                <div className="bw-stub-top">
                  <span>
                    LEG {String(index + 1).padStart(2, "0")} — {eventKindLabel(event.kind)}
                  </span>
                  <span className="bw-stub-gate-badge">GATE A{index + 1}</span>
                </div>

                <div className="bw-stub-body">
                  <h3 className="bw-serif bw-stub-title">{event.title}</h3>
                  <p className="bw-mono bw-stub-datetime">
                    {formatEventDay(event.startsAt)} • {formatTimeRange(event.startsAt, event.endsAt)}
                  </p>
                  {event.venueName ? <p className="bw-sans bw-stub-venue">{event.venueName}</p> : null}
                  {event.address ? <p className="bw-sans bw-stub-address">{event.address}</p> : null}
                </div>
              </div>

              <div className="bw-stub-perf" aria-hidden="true" />

              <div className="bw-stub-lower">
                <span className="bw-mono" style={{ fontSize: "10px", letterSpacing: "0.12em", color: "var(--bw-muted)" }}>
                  BOARDING: {formatEventTime(event.startsAt)}
                </span>
                <div className="bw-stub-actions">
                  {event.mapsUrl ? (
                    <a
                      className="bw-btn bw-btn--primary bw-btn--sm"
                      href={event.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Buka Peta ↗
                    </a>
                  ) : null}
                  <a
                    className="bw-btn bw-btn--outline bw-btn--sm"
                    href={calendarUrl(event)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Google Cal
                  </a>
                  <IcsButton event={event} />
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="bw-card bw-radar-card">
          <div className="bw-radar-head bw-mono">
            <span>FLIGHT RADAR // {flightNo}</span>
            <span>DIRECT TO FOREVER</span>
          </div>

          <div className="bw-radar-route">
            <div className="bw-radar-node">
              <div className="bw-radar-dot" aria-hidden="true" />
              <div className="bw-mono" style={{ fontSize: "14px", fontWeight: 700, color: "var(--bw-ink)" }}>
                SGL
              </div>
              <div className="bw-mono" style={{ fontSize: "9px", letterSpacing: "0.14em", color: "var(--bw-muted)" }}>
                ORIGIN
              </div>
            </div>

            <div className="bw-radar-arc">
              <span className="bw-radar-plane" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M21 12c0 .9-.7 1.6-1.6 1.6h-5.2l-3.7 7.1H8.4l2.1-7.1H5.8l-1.5 2.1H2.8l.9-3.7-.9-3.7h1.5l1.5 2.1h4.7L8.4 3.3h2.1l3.7 7.1h5.2c.9 0 1.6.7 1.6 1.6z" />
                </svg>
              </span>
            </div>

            <div className="bw-radar-node">
              <div className="bw-radar-dot bw-radar-dot--dest" aria-hidden="true" />
              <div className="bw-mono" style={{ fontSize: "14px", fontWeight: 700, color: "var(--bw-ink)" }}>
                MRD
              </div>
              <div className="bw-mono" style={{ fontSize: "9px", letterSpacing: "0.14em", color: "var(--bw-muted)" }}>
                {(primary?.venueName ?? "DESTINATION").toUpperCase().slice(0, 22)}
              </div>
            </div>
          </div>
        </div>

        {data.settings.dressCodeEnabled ? (
          <div className="bw-card bw-dress-card">
            <div className="bw-mono" style={{ fontSize: "9.5px", fontWeight: 700, letterSpacing: "0.15em", color: "var(--bw-accent-text)", textTransform: "uppercase", marginBottom: "6px" }}>
              CABIN ATTIRE &amp; DRESS CODE
            </div>
            <h3 className="bw-serif" style={{ margin: "0 0 8px", fontSize: "26px", fontWeight: 600, color: "var(--bw-ink)" }}>
              Panduan Busana Tamu
            </h3>
            {data.settings.dressCodeText ? (
              <p className="bw-sans" style={{ margin: 0, fontSize: "13px", lineHeight: 1.6, color: "var(--bw-muted)" }}>
                {data.settings.dressCodeText}
              </p>
            ) : null}
            {data.settings.dressCodeColors.length > 0 ? (
              <div className="bw-swatch-grid">
                {data.settings.dressCodeColors.map((color) => (
                  <div className="bw-swatch-btn" key={color}>
                    <span
                      className="bw-swatch-chip"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span className="bw-mono" style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase" }}>
                      {color}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
