"use client";

import Image from "next/image";
import { useState } from "react";
import { coupleInitials, ksuAnim } from "@/lib/invitation/flight";
import { Barcode, boardingCode } from "./barcode";
import { TicketDownload } from "./ticket-download";

export interface CoverGateProps {
  coupleLabel: string;
  dateLabel: string;
  compactDate: string;
  flightNumber: string;
  timeLabel: string;
  guestLabel: string;
  eventLabel: string;
  venueLabel: string | null;
  seats: number | null;
  personal: boolean;
  coverUrl: string | null;
  barcodeValue: string;
  musicEnabled: boolean;
  contained?: boolean;
  onOpen: () => void;
}

export function CoverGate({
  coupleLabel,
  dateLabel,
  compactDate,
  flightNumber,
  timeLabel,
  guestLabel,
  eventLabel,
  venueLabel,
  seats,
  personal,
  coverUrl,
  barcodeValue,
  musicEnabled,
  contained = false,
  onOpen,
}: CoverGateProps) {
  const [tearing, setTearing] = useState(false);
  const [first, second = ""] = coupleLabel.split(/\s*&\s*/);
  const { airline } = coupleInitials(first, second || first);

  function handleTear() {
    if (tearing) return;
    setTearing(true);
    window.setTimeout(() => {
      onOpen();
    }, 280);
  }

  return (
    <header
      id="section-cover"
      className={`bw-cover-overlay bw-rimowa-bg${contained ? " is-contained" : ""}`}
      aria-label={`Undangan pernikahan ${coupleLabel} untuk ${guestLabel}`}
    >
      <h1 className="inv-visually-hidden">
        Undangan pernikahan {coupleLabel} untuk {guestLabel}
      </h1>

      {coverUrl ? (
        <div className="bw-cover-bg-photo" aria-hidden="true">
          <Image src={coverUrl} alt="" fill priority sizes="100vw" />
        </div>
      ) : null}

      <div className={`bw-ticket-wrap${tearing ? " is-torn" : ""}`}>
        <div className="bw-ticket-top">
          <div className="bw-ticket-head-bar">
            <span className="bw-ticket-airline bw-mono">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--bw-accent)" }}>
                <path d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0 0 11.5 2 1.5 1.5 0 0 0 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
              </svg>
              <span>{airline} • FIRST CLASS</span>
            </span>
            <span className="bw-ticket-flightno bw-mono">{flightNumber}</span>
          </div>

          <div className="bw-ticket-body">
            <div className="bw-route-row">
              <div style={{ textAlign: "left" }}>
                <div className="bw-iata bw-mono">SGL</div>
                <div className="bw-iata-sub bw-mono">SINGLE</div>
              </div>
              <div className="bw-route-line" aria-hidden="true">
                <span className="bw-route-dash" />
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M21 12c0 .9-.7 1.6-1.6 1.6h-5.2l-3.7 7.1H8.4l2.1-7.1H5.8l-1.5 2.1H2.8l.9-3.7-.9-3.7h1.5l1.5 2.1h4.7L8.4 3.3h2.1l3.7 7.1h5.2c.9 0 1.6.7 1.6 1.6z" />
                </svg>
                <span className="bw-route-dash" />
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="bw-iata bw-mono">MRD</div>
                <div className="bw-iata-sub bw-mono">MARRIED</div>
              </div>
            </div>

            <div className="bw-ticket-couple-row">
              <div>
                <p className="bw-ticket-kicker bw-mono" {...ksuAnim("fade-down", 80)}>
                  THE WEDDING FLIGHT
                </p>
                <p className="bw-ticket-couple bw-serif" {...ksuAnim("blur-in", 150)}>
                  {first}
                  {second ? (
                    <>
                      <span className="bw-ticket-amp">&amp;</span>
                      {second}
                    </>
                  ) : null}
                </p>
              </div>
              <span className="bw-suite-pill bw-mono" {...ksuAnim("fade-down", 75)}>
                {personal ? "FIRST SUITE" : "VIP PASS"}
              </span>
            </div>

            <div className="bw-passenger-box">
              <div className="bw-passenger-label bw-mono" {...ksuAnim("fade-up", 250)}>
                PASSENGER / KEPADA YTH.
              </div>
              <p className="bw-passenger-name bw-sans" {...ksuAnim("fade-up", 280)}>
                {guestLabel}
              </p>
              <p className="bw-passenger-sub bw-sans" {...ksuAnim("fade-up", 300)}>
                di Tempat
              </p>
            </div>

            <div className="bw-ticket-meta-grid">
              <div style={{ textAlign: "left" }}>
                <div className="bw-ticket-meta-label bw-mono">DATE</div>
                <div className="bw-ticket-meta-val bw-mono" {...ksuAnim("fade-up", 220)}>
                  {compactDate}
                </div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div className="bw-ticket-meta-label bw-mono">GATE</div>
                <div className="bw-ticket-meta-val bw-mono" {...ksuAnim("fade-up", 240)}>
                  {venueLabel ? "A1" : "MAIN"}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="bw-ticket-meta-label bw-mono">{seats ? "SEATS" : "CLASS"}</div>
                <div
                  className="bw-ticket-meta-val bw-ticket-meta-val--accent bw-mono"
                  {...ksuAnim("fade-up", 260)}
                >
                  {seats ? `${seats} PAX` : "01A"}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bw-ticket-perf" aria-hidden="true" />

        <div className="bw-ticket-stub">
          <div className="bw-barcode-row">
            <div className="bw-barcode-wrap">
              <Barcode value={barcodeValue} className="bw-cover-barcode" />
              <div className="bw-barcode-code bw-mono">{boardingCode(barcodeValue)}</div>
            </div>
            <div className="bw-ticket-qr-box" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect width="5" height="5" x="3" y="3" rx="1" />
                <rect width="5" height="5" x="16" y="3" rx="1" />
                <rect width="5" height="5" x="3" y="16" rx="1" />
                <path d="M21 16h-3a2 2 0 0 0-2 2v3" />
                <path d="M21 21v.01" />
                <path d="M12 7v3a2 2 0 0 1-2 2H7" />
                <path d="M12 3h.01" />
                <path d="M12 16v.01" />
                <path d="M16 12h1" />
                <path d="M21 12v.01" />
                <path d="M12 21v-1" />
              </svg>
            </div>
          </div>

          <div className="bw-cover-actions">
            <button
              type="button"
              className="ksu-continuous-pulse-soft bw-btn bw-btn--gold bw-btn--full bw-mono"
              {...ksuAnim("bounce-in", 350, {
                fontSize: "11px",
                letterSpacing: "0.14em",
                textTransform: "uppercase",
              })}
              onClick={handleTear}
              disabled={tearing}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="6" cy="6" r="3" />
                <path d="M8.12 8.12 12 12" />
                <path d="M20 4 8.12 15.88" />
                <circle cx="6" cy="18" r="3" />
                <path d="M14.8 14.8 20 20" />
              </svg>
              <span>SOBEK TIKET &amp; BUKA UNDANGAN</span>
            </button>

            {personal ? (
              <TicketDownload
                fields={{
                  coupleLabel,
                  dateLabel,
                  timeLabel,
                  guestLabel,
                  eventLabel,
                  venueLabel,
                  seats,
                  code: barcodeValue,
                }}
              />
            ) : null}

            <p className="bw-cover-hint bw-sans">
              {musicEnabled
                ? "Musik diputar otomatis setelah undangan dibuka."
                : "Simpan tautan boarding pass ini sampai hari-H."}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
