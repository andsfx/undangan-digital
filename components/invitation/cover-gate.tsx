"use client";

import Image from "next/image";
import { Barcode, boardingCode } from "./barcode";
import { TicketDownload } from "./ticket-download";

export interface CoverGateProps {
  coupleLabel: string;
  dateLabel: string;
  timeLabel: string;
  guestLabel: string;
  eventLabel: string;
  venueLabel: string | null;
  seats: number | null;
  personal: boolean;
  coverUrl: string | null;
  barcodeValue: string;
  musicEnabled: boolean;
  onOpen: () => void;
}

/**
 * Sampul mengikuti tata bahasa boarding pass: satu tiket kertas di atas foto,
 * rute dua nama, perforasi, stub sobek, dan barcode deterministik.
 */
export function CoverGate({
  coupleLabel,
  dateLabel,
  timeLabel,
  guestLabel,
  eventLabel,
  venueLabel,
  seats,
  personal,
  coverUrl,
  barcodeValue,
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
          sizes="(max-width: 720px) 100vw, 430px"
        />
      ) : (
        <div className="inv-cover__wash" aria-hidden="true" />
      )}
      <div className="inv-cover__scrim" aria-hidden="true" />

      <article className="inv-cover__ticket">
        <div className="inv-cover__top">
          <div className="inv-ticket-head">
            <span>Boarding pass</span>
            <span>{personal ? "Undangan pribadi" : "Undangan umum"}</span>
          </div>

          <div className="inv-cover__route">
            <div className="inv-cover__place inv-cover__place--from">
              <span className="inv-label">Mempelai</span>
            </div>
            <div className="inv-cover__place inv-cover__place--to">
              <span className="inv-label">Mempelai</span>
            </div>
            <p className="inv-cover__name inv-cover__name--from">{first}</p>
            <p className="inv-cover__name inv-cover__name--to">{second}</p>
            <div className="inv-cover__path" aria-hidden="true">
              <span>&amp;</span>
            </div>
          </div>

          <p className="inv-script inv-cover__script">tujuan akhir: hari bahagia kami</p>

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
              <span className="inv-label">Waktu</span>
              <strong>{timeLabel}</strong>
            </div>
            <div>
              <span className="inv-label">Gerbang</span>
              <strong>{venueLabel ?? "Menyusul"}</strong>
            </div>
            <div>
              <span className="inv-label">{seats ? "Kursi" : "Acara"}</span>
              <strong>{seats ? `${seats} orang` : eventLabel}</strong>
            </div>
          </div>
        </div>

        <div className="inv-cover__stub">
          <span className="inv-label">Lembar undangan</span>
          <Barcode value={barcodeValue} className="inv-cover__barcode" />
          <span className="inv-cover__code">{boardingCode(barcodeValue)}</span>
          <button type="button" className="inv-button inv-cover__button" onClick={onOpen}>
            Buka Undangan
          </button>
          {personal ? (
            <TicketDownload fields={{
              coupleLabel, dateLabel, timeLabel, guestLabel, eventLabel,
              venueLabel, seats, code: barcodeValue,
            }} />
          ) : null}
          <p className="inv-cover__hint">
            {musicEnabled
              ? "Musik diputar setelah undangan dibuka."
              : "Simpan tautan ini sampai hari-H."}
          </p>
        </div>
      </article>
    </section>
  );
}
