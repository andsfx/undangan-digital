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
      <p className="inv-eyebrow">Ucapan &amp; doa</p>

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

      <div className="inv-rsvp__forms">
        {data.settings.allowGuestMessage ? (
          <div className="inv-rsvp__block">
            <h3 className="inv-rsvp__heading">Kirim ucapan</h3>
            <WishesForm
              invitation={data.slug}
              guest={guest?.slug}
              guestName={guest?.displayName}
            />
          </div>
        ) : null}

        {guest ? (
          <div className="inv-rsvp__block">
            <h3 className="inv-rsvp__heading">Konfirmasi kehadiran</h3>

            {closed ? (
              <p className="inv-rsvp__note" role="status">
                RSVP ditutup.
              </p>
            ) : (
              <>
                {hasDeadline && deadline ? (
                  <p className="inv-rsvp__note">
                    Konfirmasi kehadiran paling lambat {formatShortDate(deadline)}.
                  </p>
                ) : null}

                {data.events.map((event) => (
                  <RsvpForm
                    key={event.id}
                    invitation={data.slug}
                    guest={guest.slug}
                    event={event}
                    seats={guest.seats}
                  />
                ))}
              </>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}