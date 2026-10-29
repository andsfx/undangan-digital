"use client";

import Image from "next/image";

export interface CoverGateProps {
  coupleLabel: string;
  dateLabel: string;
  guestLabel: string;
  eventLabel: string;
  venueLabel: string | null;
  seats: number | null;
  personal: boolean;
  coverUrl: string | null;
  musicEnabled: boolean;
  onOpen: () => void;
}

export function CoverGate({
  coupleLabel,
  dateLabel,
  guestLabel,
  eventLabel,
  venueLabel,
  seats,
  personal,
  coverUrl,
  musicEnabled,
  onOpen,
}: CoverGateProps) {
  const [first, second = ""] = coupleLabel.split(/\s*&\s*/);

  return (
    <section
      className="inv-cover"
      aria-label={`Undangan pernikahan ${coupleLabel} untuk ${guestLabel}`}
    >
      <h1 className="inv-visually-hidden">
        Undangan pernikahan {coupleLabel} untuk {guestLabel}
      </h1>

      {coverUrl ? (
        <Image
          className="inv-cover__image"
          src={coverUrl}
          alt=""
          fill
          priority
          sizes="100vw"
        />
      ) : (
        <div className="inv-cover__wash" aria-hidden="true" />
      )}

      <p className="inv-cover__watermark" aria-hidden="true">
        {dateLabel}
      </p>

      <article className="inv-cover__ticket">
        <div className="inv-ticket-head">
          <span>Boarding pass</span>
          <span>{personal ? "Undangan pribadi" : "Undangan umum"}</span>
        </div>

        <div className="inv-cover__route">
          <div>
            <span className="inv-label">Mempelai</span>
            <p className="inv-cover__names">{first}</p>
          </div>
          <div className="inv-cover__route-mid" aria-hidden="true">
            <span>&amp;</span>
          </div>
          <div>
            <span className="inv-label">Mempelai</span>
            <p className="inv-cover__names">{second}</p>
          </div>
        </div>

        <div className="inv-cover__guest">
          <span className="inv-label">Kepada</span>
          <p className="inv-cover__guest-name">{guestLabel}</p>
        </div>

        <div className="inv-cover__fields">
          <div>
            <span className="inv-label">Tanggal</span>
            <strong>{dateLabel}</strong>
          </div>
          <div>
            <span className="inv-label">Gerbang</span>
            <strong>{venueLabel || "Lokasi menyusul"}</strong>
          </div>
          <div>
            <span className="inv-label">Acara</span>
            <strong>{eventLabel}</strong>
          </div>
          <div>
            <span className="inv-label">{seats ? "Kursi" : "Undangan"}</span>
            <strong>{seats ? `${seats} orang` : "Umum"}</strong>
          </div>
        </div>

        <div className="inv-cover__stub">
          <span className="inv-label">Undangan pernikahan</span>
          <button type="button" className="inv-button inv-cover__button" onClick={onOpen}>
            Buka Undangan
          </button>
          {musicEnabled ? (
            <p className="inv-cover__hint">Musik diputar setelah undangan dibuka.</p>
          ) : (
            <p className="inv-cover__hint">Simpan tautan ini sampai hari-H.</p>
          )}
        </div>
      </article>
    </section>
  );
}
