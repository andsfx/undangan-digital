import { IcsButton } from "@/components/invitation/ics-button";
import {
  calendarUrl,
  eventKindLabel,
  formatEventDay,
  formatTimeRange,
} from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";
import { resolveEventLocation } from "@/lib/invitation/maps";

export function EventsSection({ data }: { data: InvitationPageData }) {
  if (data.events.length === 0) return null;
  const radarMaskId = `bw-radar-mask-${data.id}`;

  return (
    <section className="bw-section-wrap" id="events" data-section="events">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker"><span>Jadwal pernikahan</span></span>
          <span className="bw-sec-meta">{data.events.length} acara</span>
        </div>

        <div className={`bw-events-grid${data.events.length === 1 ? " bw-events-grid--single" : ""}`}>
          {data.events.map((event, index) => {
            const location = resolveEventLocation(event);
            const coordinates = location.coordinates;
            return (
              <article className="bw-stub-card" key={event.id}>
                <div className="bw-stub-upper">
                  <div className="bw-stub-top">
                    <span>{eventKindLabel(event.kind)}</span>
                    {data.events.length > 1 ? <span>{index + 1} dari {data.events.length}</span> : null}
                  </div>

                  <div className="bw-stub-body">
                    <h3 className="bw-serif bw-stub-title">
                      {event.title}
                    </h3>
                    <p className="bw-mono bw-stub-datetime">
                      {formatEventDay(event.startsAt)} • {formatTimeRange(event.startsAt, event.endsAt)}
                    </p>
                    {event.venueName ? (
                      <p className="bw-sans bw-stub-venue">
                        {event.venueName}
                      </p>
                    ) : null}
                    {event.address ? (
                      <p className="bw-sans bw-stub-address">
                        {event.address}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="bw-stub-perf" aria-hidden="true" />

                <div className="bw-stub-lower">
                  {coordinates ? (
                    <span className="bw-mono" style={{ fontSize: "11px", color: "var(--bw-muted)" }}>
                      {Math.abs(coordinates.lat).toFixed(4)}° {coordinates.lat < 0 ? "LS" : "LU"}, {Math.abs(coordinates.lng).toFixed(4)}° {coordinates.lng < 0 ? "BB" : "BT"}
                    </span>
                  ) : null}
                  <div className="bw-stub-actions">
                    {location.href ? (
                      <a
                        className="bw-btn bw-btn--primary bw-btn--sm"
                        href={location.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Buka peta
                      </a>
                    ) : null}
                    <a
                      className="bw-btn bw-btn--outline bw-btn--sm"
                      href={calendarUrl(event)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Google Calendar
                    </a>
                    <IcsButton event={event} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <div className="bw-card bw-radar-card">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 640 165"
            aria-hidden="true"
            className="bw-radar-svg"
          >
            <defs>
              <mask id={radarMaskId}>
                <path
                  className="bw-radar-mask-path"
                  d="M 118 106 Q 315 16 515 94"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="6"
                />
              </mask>
            </defs>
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
              className="bw-radar-route"
              d="M 118 106 Q 315 16 515 94"
              fill="none"
              stroke="var(--bw-accent)"
              strokeWidth="2"
              strokeDasharray="6 5"
              mask={`url(#${radarMaskId})`}
            />
            <g className="bw-radar-plane" transform="translate(318, 56) rotate(8)">
              <path
                d="M12 0c.5 0 1 .4 1 1s-.5 1-1 1H6.8L3.4 9H1.5l1.9-7H-1.2l-1.3 2H-4l.8-3L-4-2h1.5l1.3 2h4.6L1.5-7h1.9l3.4 7H12z"
                fill="var(--bw-accent)"
              />
            </g>
            <circle
              className="bw-radar-origin"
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
              fontFamily="var(--font-code)"
              fontSize="13"
              fontWeight="700"
              letterSpacing="1.2"
            >
              UNDANGAN
            </text>
            <circle cx="515" cy="94" r="7" fill="var(--bw-accent)" className="bw-radar-pulse" />
            <circle
              className="bw-radar-dest"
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
              fontFamily="var(--font-code)"
              fontSize="13"
              fontWeight="700"
              letterSpacing="1.2"
            >
              HARI PERNIKAHAN
            </text>
          </svg>
        </div>

        {data.settings.dressCodeEnabled && (data.settings.dressCodeText || data.settings.dressCodeColors.length > 0) ? (
          <div className="bw-card bw-dress-card">
            <h3 className="bw-serif" style={{ margin: "0 0 8px", fontSize: "26px", fontWeight: 600, color: "var(--bw-ink)" }}>
              Panduan busana tamu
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
