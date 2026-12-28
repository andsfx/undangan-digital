import { IcsButton } from "@/components/invitation/ics-button";
import { compactDatePill, flightCode, ksuAnim } from "@/lib/invitation/flight";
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
                  <span {...ksuAnim("fade-down", 170)}>
                    LEG {String(index + 1).padStart(2, "0")} — {eventKindLabel(event.kind)}
                  </span>
                  <span className="bw-stub-gate-badge">GATE A{index + 1}</span>
                </div>

                <div className="bw-stub-body">
                  <h3 className="bw-serif bw-stub-title" {...ksuAnim("fade-up", 180)}>
                    {event.title}
                  </h3>
                  <p className="bw-mono bw-stub-datetime" {...ksuAnim("fade-up", 220)}>
                    {formatEventDay(event.startsAt)} • {formatTimeRange(event.startsAt, event.endsAt)}
                  </p>
                  {event.venueName ? (
                    <p className="bw-sans bw-stub-venue" {...ksuAnim("fade-up", 250)}>
                      {event.venueName}
                    </p>
                  ) : null}
                  {event.address ? (
                    <p className="bw-sans bw-stub-address" {...ksuAnim("fade-up", 270)}>
                      {event.address}
                    </p>
                  ) : null}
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
                      className="ksu-continuous-pulse-soft bw-btn bw-btn--primary bw-btn--sm"
                      href={event.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      {...ksuAnim("bounce-in", 300)}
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

        <div className="bw-card bw-radar-card" {...ksuAnim("zoom-in", 180)}>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 640 165"
            aria-hidden="true"
            className="bw-radar-svg"
          >
            <g stroke="currentColor" strokeOpacity="0.1" strokeWidth="1">
              <line x1="0" y1="35" x2="640" y2="35" />
              <line x1="0" y1="82" x2="640" y2="82" />
              <line x1="0" y1="130" x2="640" y2="130" />
              <line x1="120" y1="0" x2="120" y2="165" />
              <line x1="320" y1="0" x2="320" y2="165" />
              <line x1="520" y1="0" x2="520" y2="165" />
            </g>
            <circle
              cx="515"
              cy="94"
              r="46"
              fill="none"
              stroke="var(--bw-accent)"
              strokeOpacity="0.22"
              strokeDasharray="4 4"
            />
            <circle
              cx="515"
              cy="94"
              r="26"
              fill="none"
              stroke="var(--bw-accent)"
              strokeOpacity="0.34"
            />
            <path
              d="M 118 106 Q 315 16 515 94"
              fill="none"
              stroke="var(--bw-accent)"
              strokeWidth="2"
              strokeDasharray="6 5"
            />
            <g transform="translate(318, 56) rotate(8)">
              <path
                d="M12 0c.5 0 1 .4 1 1s-.5 1-1 1H6.8L3.4 9H1.5l1.9-7H-1.2l-1.3 2H-4l.8-3L-4-2h1.5l1.3 2h4.6L1.5-7h1.9l3.4 7H12z"
                fill="var(--bw-accent)"
              />
            </g>
            <circle
              cx="118"
              cy="106"
              r="6"
              fill="var(--bw-card)"
              stroke="var(--bw-ink)"
              strokeWidth="2.5"
            />
            <text
              x="118"
              y="132"
              textAnchor="middle"
              fill="var(--bw-ink)"
              fontFamily="JetBrains Mono, monospace"
              fontSize="13"
              fontWeight="700"
              letterSpacing="1.2"
            >
              SGL
            </text>
            <text
              x="118"
              y="147"
              textAnchor="middle"
              fill="var(--bw-muted)"
              fontFamily="JetBrains Mono, monospace"
              fontSize="9"
              letterSpacing="1.2"
            >
              ORIGIN
            </text>
            <circle cx="515" cy="94" r="7" fill="var(--bw-accent)" className="bw-radar-pulse" />
            <circle
              cx="515"
              cy="94"
              r="6"
              fill="var(--bw-accent)"
              stroke="var(--bw-card)"
              strokeWidth="2"
            />
            <text
              x="515"
              y="132"
              textAnchor="middle"
              fill="var(--bw-accent-text)"
              fontFamily="JetBrains Mono, monospace"
              fontSize="13"
              fontWeight="700"
              letterSpacing="1.2"
            >
              MRD
            </text>
            <text
              x="515"
              y="147"
              textAnchor="middle"
              fill="var(--bw-muted)"
              fontFamily="JetBrains Mono, monospace"
              fontSize="9"
              letterSpacing="1.2"
            >
              {(primary?.venueName ?? "DESTINATION").toUpperCase().slice(0, 22)}
            </text>
            <text
              x="20"
              y="24"
              fill="var(--bw-accent-text)"
              fontFamily="JetBrains Mono, monospace"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="1.4"
            >
              FLIGHT RADAR // {flightNo}
            </text>
            <text
              x="620"
              y="24"
              textAnchor="end"
              fill="var(--bw-muted)"
              fontFamily="JetBrains Mono, monospace"
              fontSize="9.5"
              letterSpacing="1"
            >
              {primary?.mapsLat !== null && primary?.mapsLng !== null
                ? `${Math.abs(primary.mapsLat).toFixed(4)}°${primary.mapsLat < 0 ? "S" : "N"} • ${Math.abs(primary.mapsLng).toFixed(4)}°${primary.mapsLng < 0 ? "W" : "E"}`
                : "DIRECT TO FOREVER"}
            </text>
          </svg>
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
