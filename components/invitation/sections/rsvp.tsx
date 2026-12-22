import { formatShortDate } from "@/lib/invitation/format";
import { isRsvpClosed } from "@/lib/invitation/deadline";
import type { InvitationPageData } from "@/lib/invitation/types";
import { RsvpForm } from "../rsvp-form";
import { WishesForm } from "../wishes-form";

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
    <section className="inv-section inv-rsvp" id="rsvp">
      <header className="inv-section__head">
        <span className="inv-label">Konfirmasi</span>
        <h2 className="inv-section__title">
          {guest ? "Konfirmasi kehadiran" : "Ucapan & doa"}
        </h2>
        <p className="inv-section__lead">
          {guest
            ? "Mohon konfirmasi kehadiran Anda sebelum acara agar kami dapat menyiapkan tempat terbaik untuk Anda."
            : "Titipkan pesan dan doa terbaik untuk hari bahagia kami."}
        </p>
      </header>

      {guest ? (
        <div className="inv-rsvp__block inv-rsvp__rsvp-block">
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
        </div>
      ) : null}

      <div className="inv-rsvp__block inv-rsvp__wishes-block">
        <h3 className="inv-rsvp__heading">Ucapan &amp; doa</h3>

        {data.wishes.length === 0 ? (
          <p className="inv-rsvp__empty">Belum ada ucapan yang ditampilkan.</p>
        ) : (
          <ul className="inv-wishes">
            {data.wishes.map((wish) => (
              <li className="inv-wish" key={wish.id}>
                <p className="inv-wish__name">{wish.name}</p>
                <p className="inv-wish__message">{wish.message}</p>
                <time className="inv-wish__date" dateTime={wish.createdAt}>
                  {formatShortDate(wish.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        )}

        {data.settings.allowGuestMessage ? (
          <div className="inv-rsvp__wish-form">
            <WishesForm
              invitation={data.slug}
              guest={guest?.slug}
              guestName={guest?.displayName}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
