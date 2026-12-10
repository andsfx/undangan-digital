import { Barcode } from "@/components/invitation/barcode";
import { IcsButton } from "@/components/invitation/ics-button";
import {
  calendarUrl,
  eventKindLabel,
  formatEventDay,
  formatTimeRange,
} from "@/lib/invitation/format";
import type { EventData, InvitationPageData } from "@/lib/invitation/types";

function EventGlyph({ kind }: { kind: EventData["kind"] }) {
  if (kind === "resepsi") {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <path d="M9 4v10a3 3 0 0 0 6 0V4M12 4v10M7 20h18M10 20l-2 8M22 20l2 8" />
      </svg>
    );
  }
  if (kind === "lainnya") {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <path d="M16 5v22M5 16h22M8.2 8.2l15.6 15.6M23.8 8.2 8.2 23.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <circle cx="12" cy="19" r="6" />
      <circle cx="21" cy="19" r="6" />
      <path d="M6 8.5 8 6.5M26 8.5 24 6.5M16 4v2.5" />
    </svg>
  );
}

export function EventsSection({ data }: { data: InvitationPageData }) {
  if (data.events.length === 0) return null;

  return (
    <section className="inv-section inv-events" id="events">
      <header className="inv-section__head">
        <span className="inv-label">Itinerary</span>
        <h2 className="inv-section__title">Jadwal keberangkatan</h2>
        <p className="inv-section__lead">Mohon hadir 30 menit sebelum boarding.</p>
      </header>

      <div className="inv-events__list">
        {data.events.map((event, index) => (
          <article className="inv-event" key={event.id}>
            <div className="inv-event__body">
              <div className="inv-event__meta">
                <span className="inv-label">
                  Penerbangan {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <h3 className="inv-event__title">{event.title}</h3>
              <p className="inv-event__date">{formatEventDay(event.startsAt)}</p>
              <p className="inv-event__time">
                {formatTimeRange(event.startsAt, event.endsAt)}
              </p>
              {event.venueName || event.address ? (
                <div className="inv-event__place">
                  {event.venueName ? (
                    <p className="inv-event__venue">{event.venueName}</p>
                  ) : null}
                  {event.address ? (
                    <p className="inv-event__address">{event.address}</p>
                  ) : null}
                </div>
              ) : null}
              <div className="inv-event__actions">
                {event.mapsUrl ? (
                  <a
                    className="inv-button"
                    href={event.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Lihat peta
                  </a>
                ) : null}
                <a
                  className="inv-button inv-button--ghost"
                  href={calendarUrl(event)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Google Cal
                </a>
                <IcsButton event={event} />
              </div>
            </div>

            <div className="inv-event__stub">
              <span className="inv-event__glyph">
                <EventGlyph kind={event.kind} />
              </span>
              <span className="inv-label">Gerbang</span>
              <strong className="inv-event__gate">
                {event.venueName ?? eventKindLabel(event.kind)}
              </strong>
              <span className="inv-label">Kursi</span>
              <strong>{data.guest ? `${data.guest.seats} orang` : "Umum"}</strong>
              <Barcode
                value={`event:${event.id}`}
                count={18}
                className="inv-event__barcode"
              />
            </div>
          </article>
        ))}
      </div>

      {data.settings.dressCodeEnabled ? (
        <div className="inv-dresscode">
          <h3 className="inv-label inv-dresscode__title">Dress code</h3>
          {data.settings.dressCodeText ? (
            <p className="inv-dresscode__text">{data.settings.dressCodeText}</p>
          ) : null}
          {data.settings.dressCodeColors.length > 0 ? (
            <ul className="inv-dresscode__colors">
              {data.settings.dressCodeColors.map((color) => (
                <li key={color} className="inv-dresscode__swatch" style={{ backgroundColor: color }}>
                  <span className="inv-visually-hidden">{color}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
