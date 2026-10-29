import { formatEventDay, formatTimeRange } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";

export function EventsSection({ data }: { data: InvitationPageData }) {
  if (data.events.length === 0) return null;

  return (
    <section className="inv-section inv-events" id="events">
      <h2 className="inv-section__title">Rangkaian acara</h2>
      <div className="inv-events__list">
        {data.events.map((event) => (
          <article className="inv-event" key={event.id}>
            <h3 className="inv-event__title">{event.title}</h3>
            <p className="inv-event__date">{formatEventDay(event.startsAt)}</p>
            <p className="inv-event__time">{formatTimeRange(event.startsAt, event.endsAt)}</p>
            {event.venueName ? <p className="inv-event__venue">{event.venueName}</p> : null}
            {event.address ? <p className="inv-event__address">{event.address}</p> : null}
            {event.mapsUrl ? (
              <a
                className="inv-link"
                href={event.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Lihat lokasi
              </a>
            ) : null}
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
