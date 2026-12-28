import { isRsvpClosed } from "@/lib/invitation/deadline";
import { ksuAnim } from "@/lib/invitation/flight";
import { formatShortDate } from "@/lib/invitation/format";
import type { InvitationPageData } from "@/lib/invitation/types";
import { RsvpForm } from "../rsvp-form";
import { WishesForm } from "../wishes-form";

function seatLabel(index: number): string {
  const row = String(Math.floor(index / 4) + 1).padStart(2, "0");
  const col = "ABCD"[index % 4];
  return `SEAT ${row}${col}`;
}

/**
 * Daftar ucapan approved tetap server-rendered. Form RSVP hanya muncul di
 * halaman tamu (rsvp.guest_id NOT NULL); form ucapan juga muncul di halaman
 * non-guest dengan nama manual.
 */
export function RsvpSection({ data }: { data: InvitationPageData }) {
  const guest = data.guest;
  const deadline = data.settings.rsvpDeadline;
  const hasDeadline = Boolean(deadline && /^\d{4}-\d{2}-\d{2}$/.test(deadline));
  const closed = isRsvpClosed(deadline);

  return (
    <section className="bw-section-wrap" id="rsvp" data-section="rsvp">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker">
            <strong>08</strong>/<span>ONLINE CHECK-IN &amp; CABIN LOGBOOK</span>
          </span>
          <span className="bw-sec-meta" style={{ color: "#10b981", fontWeight: 700 }}>
            • LIVE BOARDING
          </span>
        </div>

        <div className="bw-kpi-row">
          <div className="bw-card bw-kpi-card">
            <div>
              <div className="bw-mono bw-kpi-label">
                {guest ? "SEAT ALLOCATION" : "FLIGHT EVENTS"}
              </div>
              <div className="bw-kpi-val">
                {guest ? guest.seats : data.events.length}{" "}
                <span className="bw-kpi-unit">{guest ? "PAX" : "SESI"}</span>
              </div>
            </div>
            <span className="bw-mono bw-kpi-badge">
              {guest ? "ON BOARD" : "OPEN"}
            </span>
          </div>

          <div className="bw-card bw-kpi-card">
            <div>
              <div className="bw-mono bw-kpi-label">CABIN LOGBOOK</div>
              <div className="bw-kpi-val">
                {data.wishes.length}{" "}
                <span className="bw-kpi-unit">ucapan masuk</span>
              </div>
            </div>
            <span className="bw-mono bw-kpi-badge">LIVE</span>
          </div>
        </div>

        <div className="bw-rsvp-grid">
          <div className="bw-card bw-rsvp-panel" {...ksuAnim("fade-up", 120)}>
            <h2 className="bw-serif bw-rsvp-title" {...ksuAnim("fade-down", 100)}>
              {guest ? "Online Check-In" : "Kirim Ucapan & Doa"}
            </h2>
            <p className="bw-sans bw-rsvp-lead" {...ksuAnim("fade-up", 160)}>
              {guest
                ? "Konfirmasikan kehadiran Anda untuk memastikan kursi prioritas dan tinggalkan doa restu di Cabin Logbook."
                : "Titipkan pesan dan doa terbaik untuk perjalanan baru kami di Cabin Logbook."}
            </p>

            {guest ? (
              <div>
                {closed ? (
                  <p className="inv-rsvp__note" role="status">
                    {guest.rsvps.length > 0
                      ? "RSVP sudah ditutup. Jawaban yang sudah tersimpan tetap bisa Anda lihat."
                      : "RSVP sudah ditutup."}
                  </p>
                ) : hasDeadline && deadline ? (
                  <p className="inv-rsvp__note">
                    Konfirmasi paling lambat {formatShortDate(deadline)}.
                  </p>
                ) : null}

                {closed && guest.rsvps.length === 0 ? null : data.events.length > 0 ? (
                  <RsvpForm
                    invitation={data.slug}
                    guest={guest.slug}
                    events={data.events}
                    seats={guest.seats}
                    initialResponses={guest.rsvps}
                    closed={closed}
                    allowGuestMessage={data.settings.allowGuestMessage}
                  />
                ) : (
                  <p className="inv-rsvp__empty">Belum ada acara yang bisa dikonfirmasi.</p>
                )}

                {data.settings.allowGuestMessage ? (
                  <>
                    <hr className="bw-wish-divider" />
                    <h3 className="bw-serif" style={{ margin: "0 0 10px", fontSize: "21px", fontWeight: 600, color: "var(--bw-ink)" }}>
                      Tulis Ucapan Terpisah
                    </h3>
                    <WishesForm
                      invitation={data.slug}
                      guest={guest.slug}
                      guestName={guest.displayName}
                    />
                  </>
                ) : null}
              </div>
            ) : data.settings.allowGuestMessage ? (
              <WishesForm invitation={data.slug} />
            ) : (
              <p className="inv-rsvp__empty">Formulir ucapan sedang ditutup.</p>
            )}
          </div>

          <div className="bw-card bw-rsvp-panel" {...ksuAnim("fade-up", 180)}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", marginBottom: "14px" }}>
              <h3 className="bw-serif" style={{ margin: 0, fontSize: "24px", fontWeight: 600, color: "var(--bw-ink)" }}>
                Cabin Logbook
              </h3>
              <span className="bw-mono" style={{ fontSize: "10px", letterSpacing: "0.14em", color: "var(--bw-muted)" }}>
                GUEST WISHES
              </span>
            </div>

            {data.wishes.length === 0 ? (
              <p className="inv-rsvp__empty">Belum ada ucapan yang ditampilkan.</p>
            ) : (
              <ul className="bw-logbook-feed">
                {data.wishes.map((wish, index) => (
                  <li className="bw-wish-item" key={wish.id}>
                    <div className="bw-wish-head bw-mono">
                      <span className="bw-wish-seat">{seatLabel(index)}</span>
                      <time className="bw-wish-date" dateTime={wish.createdAt}>
                        {formatShortDate(wish.createdAt)}
                      </time>
                    </div>
                    <p className="bw-sans bw-wish-name">{wish.name}</p>
                    <p className="bw-sans bw-wish-msg">{wish.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
