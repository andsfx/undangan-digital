"use client";

import Image from "next/image";

export interface CoverGateProps {
  coupleLabel: string;
  dateLabel: string;
  guestLabel: string;
  coverUrl: string | null;
  musicEnabled: boolean;
  onOpen: () => void;
}

export function CoverGate({
  coupleLabel,
  dateLabel,
  guestLabel,
  coverUrl,
  musicEnabled,
  onOpen,
}: CoverGateProps) {
  return (
    <section className="inv-cover" aria-label="Sampul undangan">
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

      <div className="inv-cover__frame">
        <p className="inv-cover__kicker">Undangan pernikahan</p>
        <h1 className="inv-cover__names">{coupleLabel}</h1>
        <p className="inv-cover__date">{dateLabel}</p>

        <div className="inv-cover__guest">
          <p className="inv-cover__guest-label">Kepada</p>
          <p className="inv-cover__guest-name">{guestLabel}</p>
        </div>

        <button type="button" className="inv-button inv-cover__button" onClick={onOpen}>
          Buka Undangan
        </button>
        {musicEnabled ? (
          <p className="inv-cover__hint">Musik akan diputar setelah undangan dibuka.</p>
        ) : null}
      </div>
    </section>
  );
}
