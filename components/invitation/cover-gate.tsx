"use client";

import Image from "next/image";
import { useLayoutEffect, useRef } from "react";
import { Barcode, boardingCode } from "./barcode";
import {
  CLEAR_PROPS,
  MOTION_OK,
  gsap,
  prefersReducedMotion,
  useGSAP,
} from "./boarding-motion";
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
  tearing: boolean;
  onTear: () => void;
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
  tearing,
  onTear,
  onOpen,
}: CoverGateProps) {
  const overlayRef = useRef<HTMLElement>(null);
  const onOpenRef = useRef(onOpen);
  useLayoutEffect(() => {
    onOpenRef.current = onOpen;
  }, [onOpen]);
  const [first, second = ""] = coupleLabel.split(/\s*&\s*/);

  // Entrance awal kartu boarding pass saat cover tampil.
  useGSAP(
    () => {
      const overlay = overlayRef.current;
      if (!overlay) return;

      const mm = gsap.matchMedia(overlay);
      mm.add(MOTION_OK, () => {
        const tl = gsap.timeline({
          defaults: {
            duration: 0.44,
            ease: "power3.out",
            clearProps: CLEAR_PROPS,
          },
        });
        tl.from(".bw-ticket-wrap", { y: 18, opacity: 0, duration: 0.5 }, 0).from(
          ".bw-route-row, .bw-ticket-couple-row, .bw-passenger-box, .bw-ticket-meta-grid",
          { y: 10, opacity: 0, duration: 0.38, stagger: 0.05 },
          0.16,
        );
      });
    },
    { scope: overlayRef },
  );

  // Timeline sobek tiket: perforasi putus → bagian atas naik & stub jatuh → overlay fade.
  useGSAP(
    () => {
      const overlay = overlayRef.current;
      if (!tearing || !overlay) return;

      if (prefersReducedMotion()) {
        onOpenRef.current();
        return;
      }

      const tl = gsap.timeline({
        onComplete: () => {
          onOpenRef.current();
        },
      });

      tl.to(".bw-ticket-perf", {
        scaleX: 0.9,
        autoAlpha: 0,
        duration: 0.18,
        ease: "power2.in",
      })
        .to(
          ".bw-ticket-top",
          {
            y: -22,
            rotation: -1.1,
            opacity: 0.92,
            duration: 0.36,
            ease: "power3.out",
          },
          "<0.04",
        )
        .to(
          ".bw-ticket-stub",
          {
            y: 44,
            rotation: 2.5,
            autoAlpha: 0,
            duration: 0.36,
            ease: "power2.in",
          },
          "<",
        )
        .to(
          overlay,
          {
            autoAlpha: 0,
            duration: 0.32,
            ease: "power2.out",
          },
          "-=0.1",
        );
    },
    { scope: overlayRef, dependencies: [tearing] },
  );

  return (
    <header
      ref={overlayRef}
      id="section-cover"
      aria-busy={tearing}
      className={`bw-cover-overlay bw-rimowa-bg${contained ? " is-contained" : ""}`}
      aria-label={`Undangan pernikahan ${coupleLabel} untuk ${guestLabel}`}
    >
      <h1 className="inv-visually-hidden">
        Undangan pernikahan {coupleLabel} untuk {guestLabel}
      </h1>

      {coverUrl ? (
        <div className="bw-cover-bg-photo" aria-hidden="true">
          <Image src={coverUrl} alt="" fill preload sizes="100vw" />
        </div>
      ) : null}

      <div className={`bw-ticket-wrap${tearing ? " is-torn" : ""}`} inert={tearing}>
        <div className="bw-ticket-top">
          <div className="bw-ticket-head-bar">
            <span className="bw-ticket-airline bw-mono">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--bw-accent)" }}>
                <path d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0 0 11.5 2 1.5 1.5 0 0 0 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
              </svg>
              <span>Kode undangan</span>
            </span>
            <span className="bw-ticket-flightno bw-mono">{flightNumber}</span>
          </div>

          <div className="bw-ticket-body">
            <div className="bw-route-row" aria-hidden="true">
              <div style={{ textAlign: "left" }}>
                <div className="bw-iata bw-mono">{first.charAt(0).toUpperCase()}</div>
                <div className="bw-iata-sub bw-mono">Pria</div>
              </div>
              <div className="bw-route-line" aria-hidden="true">
                <span className="bw-route-dash" />
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M21 12c0 .9-.7 1.6-1.6 1.6h-5.2l-3.7 7.1H8.4l2.1-7.1H5.8l-1.5 2.1H2.8l.9-3.7-.9-3.7h1.5l1.5 2.1h4.7L8.4 3.3h2.1l3.7 7.1h5.2c.9 0 1.6.7 1.6 1.6z" />
                </svg>
                <span className="bw-route-dash" />
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="bw-iata bw-mono">{second.charAt(0).toUpperCase()}</div>
                <div className="bw-iata-sub bw-mono">Wanita</div>
              </div>
            </div>

            <div className="bw-ticket-couple-row">
              <div>
                <p className="bw-ticket-kicker bw-mono">
                  Undangan pernikahan
                </p>
                <p className="bw-ticket-couple bw-serif">
                  {first}
                  {second ? (
                    <>
                      <span className="bw-ticket-amp">&amp;</span>
                      {second}
                    </>
                  ) : null}
                </p>
              </div>
              <span className="bw-suite-pill bw-mono">
                {personal ? "Pribadi" : "Umum"}
              </span>
            </div>

            <div className="bw-passenger-box">
              <div className="bw-passenger-label bw-mono">
                Kepada Yth.
              </div>
              <p className="bw-passenger-name bw-sans">
                {guestLabel}
              </p>
            </div>

            <div className="bw-ticket-meta-grid">
              <div style={{ textAlign: "left" }}>
                <div className="bw-ticket-meta-label bw-mono">Tanggal</div>
                <div className="bw-ticket-meta-val bw-mono">
                  {compactDate}
                </div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div className="bw-ticket-meta-label bw-mono">Waktu</div>
                <div className="bw-ticket-meta-val bw-mono">
                  {timeLabel}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="bw-ticket-meta-label bw-mono">{seats === null ? "Acara" : "Kuota"}</div>
                <div className="bw-ticket-meta-val bw-ticket-meta-val--accent bw-mono">
                  {seats === null ? eventLabel : `${seats} orang`}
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
          </div>

          <div className="bw-cover-actions">
            <button
              type="button"
              className="bw-btn bw-btn--gold bw-btn--full bw-mono"
              style={{ fontSize: "11px", letterSpacing: "0.14em", textTransform: "uppercase" }}
              onClick={onTear}
              disabled={tearing}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="6" cy="6" r="3" />
                <path d="M8.12 8.12 12 12" />
                <path d="M20 4 8.12 15.88" />
                <circle cx="6" cy="18" r="3" />
                <path d="M14.8 14.8 20 20" />
              </svg>
              <span>Sobek tiket &amp; buka undangan</span>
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
                ? "Musik mulai diputar saat Anda membuka undangan."
                : "Simpan tautan undangan ini sampai hari acara."}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
