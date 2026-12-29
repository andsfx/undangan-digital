import { ksuAnim } from "@/lib/invitation/flight";
import { formatShortDate } from "@/lib/invitation/format";
import type { RsvpPage, RsvpState } from "@/lib/invitation/rsvp-state";
import type { RsvpAnswer } from "@/lib/invitation/types";
import { RsvpForm } from "../rsvp-form";
import { WishesForm } from "../wishes-form";

interface RsvpSectionProps {
  data: RsvpPage;
  preview: boolean;
  state: RsvpState;
  onSaved: (answers: RsvpAnswer[]) => void;
}

export function RsvpSection({ data, preview, state, onSaved }: RsvpSectionProps) {
  const { visible, closed, answers } = state;
  if (!visible) return null;

  const { guest, events, wishes } = data;
  const { allowGuestMessage, rsvpDeadline } = data.settings;
  const personal = guest && events.length > 0;
  const deadline = rsvpDeadline && /^\d{4}-\d{2}-\d{2}$/.test(rsvpDeadline) && Number.isFinite(Date.parse(rsvpDeadline))
    ? formatShortDate(rsvpDeadline)
    : null;

  return (
    <section className="bw-section-wrap" id="rsvp" data-section="rsvp">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker">
            <span>{personal ? "Kehadiran dan ucapan" : "Ucapan dan doa"}</span>
          </span>
        </div>

        <div className="bw-kpi-row">
          <div className="bw-card bw-kpi-card">
            <div>
              <div className="bw-mono bw-kpi-label">
                {personal ? "Kuota undangan" : "Rangkaian acara"}
              </div>
              <div className="bw-kpi-val">
                {personal ? guest.seats : events.length}{" "}
                <span className="bw-kpi-unit">{personal ? "orang" : "acara"}</span>
              </div>
            </div>
          </div>
          <div className="bw-card bw-kpi-card">
            <div>
              <div className="bw-mono bw-kpi-label">Ucapan yang ditampilkan</div>
              <div className="bw-kpi-val">
                {wishes.length} <span className="bw-kpi-unit">ucapan</span>
              </div>
            </div>
          </div>
        </div>

        <div className="bw-rsvp-grid">
          <div className="bw-card bw-rsvp-panel" {...ksuAnim("fade-up", 120)}>
            <h2 className="bw-serif bw-rsvp-title" {...ksuAnim("fade-down", 100)}>
              {personal ? "Konfirmasi kehadiran" : allowGuestMessage ? "Kirim ucapan" : "Ucapan dan doa"}
            </h2>
            {preview && (personal || allowGuestMessage) ? (
              <p className="inv-rsvp__note">Pratinjau saja. Jawaban dan ucapan tidak bisa dikirim.</p>
            ) : null}

            {personal ? (
              <>
                {closed ? (
                  <p className="inv-rsvp__note" role="status">
                    Konfirmasi kehadiran sudah ditutup. Hubungi mempelai jika perlu mengubah jawaban.
                  </p>
                ) : (
                  <p className="bw-sans bw-rsvp-lead">
                    Pilih kehadiran Anda untuk setiap acara{deadline ? ` paling lambat ${deadline} pukul 23.59 WIB` : ""}.
                  </p>
                )}
                <RsvpForm
                  key={guest.id}
                  invitation={data.slug}
                  guest={guest.slug}
                  events={events}
                  seats={guest.seats}
                  initialResponses={answers}
                  closed={closed}
                  preview={preview}
                  allowGuestMessage={allowGuestMessage}
                  onSaved={onSaved}
                />
              </>
            ) : guest ? (
              <p className="bw-sans bw-rsvp-lead">Belum ada acara yang bisa dikonfirmasi.</p>
            ) : null}

            {allowGuestMessage ? (
              <>
                {personal ? (
                  <>
                    <hr className="bw-wish-divider" />
                    <h3 className="bw-serif bw-rsvp-title">Kirim ucapan</h3>
                  </>
                ) : null}
                <p className="bw-sans bw-rsvp-lead">
                  Ucapan Anda akan tampil setelah kami setujui.
                </p>
                <WishesForm
                  key={guest?.id ?? data.id}
                  invitation={data.slug}
                  guest={guest?.slug}
                  guestName={guest?.displayName}
                  preview={preview}
                />
              </>
            ) : !personal ? (
              <p className="inv-rsvp__empty">Pengiriman ucapan sudah ditutup.</p>
            ) : null}
          </div>

          <div className="bw-card bw-rsvp-panel" {...ksuAnim("fade-up", 180)}>
            <h2 className="bw-serif bw-rsvp-title">Ucapan para tamu</h2>
            {wishes.length === 0 ? (
              <p className="inv-rsvp__empty">Belum ada ucapan yang ditampilkan.</p>
            ) : (
              <ul className="bw-logbook-feed" tabIndex={0} aria-label="Ucapan para tamu">
                {wishes.map((wish) => (
                  <li className="bw-wish-item" key={wish.id}>
                    <div className="bw-wish-head">
                      <p className="bw-sans bw-wish-name">{wish.name}</p>
                      <time className="bw-mono bw-wish-date" dateTime={wish.createdAt}>
                        {formatShortDate(wish.createdAt)}
                      </time>
                    </div>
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
