import { Countdown } from "@/components/invitation/countdown";
import { calendarUrl, formatEventDay } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";

export function CountdownSection({ data }: { data: InvitationPageData }) {
  // Server Component, dirender per request (route dinamis): waktu baca saat
  // render memang disengaja untuk memilih acara terdekat.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const upcoming = data.events.find((event) => Date.parse(event.startsAt) > now);
  const target = upcoming ?? data.events[0];
  if (!target) return null;

  return (
    <section className="inv-board" id="countdown">
      <div className="inv-board__panel">
        <span className="inv-label inv-board__label">Papan keberangkatan</span>
        <h2 className="inv-board__title">Menuju hari bahagia</h2>
        <hr className="inv-board__rule" />

        <Countdown targetIso={target.startsAt} />

        <hr className="inv-board__rule" />

        <div className="inv-board__facts">
          <div>
            <span className="inv-label">Tujuan</span>
            <strong>{target.venueName ?? "Hari bahagia"}</strong>
          </div>
          <div>
            <span className="inv-label">Status</span>
            <strong>Tepat waktu</strong>
          </div>
        </div>

        <p className="inv-board__date">{formatEventDay(target.startsAt)}</p>

        <a
          className="inv-board__cta"
          href={calendarUrl(target)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Simpan ke kalender
        </a>

        <p className="inv-script inv-board__note">sampai jumpa di gerbang keberangkatan</p>
      </div>
    </section>
  );
}
