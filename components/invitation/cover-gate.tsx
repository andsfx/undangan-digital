"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { Barcode, boardingCode } from "./barcode";
import {
  CLEAR_PROPS,
  Draggable,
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

const TEAR_THRESHOLD = 0.72;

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
  const railRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLButtonElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const perfLineRef = useRef<HTMLSpanElement>(null);
  const stubRef = useRef<HTMLDivElement>(null);
  const tornTriggeredRef = useRef(false);
  const dragDistanceRef = useRef(0);
  const onTearRef = useRef(onTear);
  const onOpenRef = useRef(onOpen);

  useLayoutEffect(() => {
    onTearRef.current = onTear;
    onOpenRef.current = onOpen;
  }, [onTear, onOpen]);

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

  // Interaksi geser fisik untuk menyobek tiket dengan GSAP Draggable.
  const { contextSafe } = useGSAP(
    () => {
      const rail = railRef.current;
      const thumb = thumbRef.current;
      if (!rail || !thumb) return;

      const maxTravel = () => {
        const style = getComputedStyle(rail);
        const pad =
          (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
        return Math.max(1, rail.clientWidth - pad - thumb.offsetWidth);
      };

      const applyProgress = (progress: number) => {
        const p = gsap.utils.clamp(0, 1, progress);
        if (fillRef.current) {
          gsap.set(fillRef.current, { scaleX: p, transformOrigin: "left center" });
        }
        if (labelRef.current) {
          gsap.set(labelRef.current, { opacity: Math.max(0, 1 - p * 1.65) });
        }
        if (perfLineRef.current) {
          gsap.set(perfLineRef.current, {
            scaleX: Math.max(0, 1 - p),
            transformOrigin: "right center",
          });
        }
        if (!prefersReducedMotion()) {
          if (topRef.current) {
            gsap.set(topRef.current, { y: -8 * p, rotation: -0.9 * p });
          }
          if (stubRef.current) {
            gsap.set(stubRef.current, { y: 12 * p, rotation: 1.8 * p });
          }
        }
      };

      const snapBack = () => {
        window.requestAnimationFrame(() => {
          dragDistanceRef.current = 0;
        });
        gsap.to(thumb, { x: 0, duration: 0.34, ease: "back.out(1.4)", overwrite: "auto" });
        if (fillRef.current) {
          gsap.to(fillRef.current, {
            scaleX: 0,
            duration: 0.3,
            ease: "power2.out",
            overwrite: "auto",
          });
        }
        if (labelRef.current) {
          gsap.to(labelRef.current, {
            opacity: 1,
            duration: 0.28,
            ease: "power2.out",
            overwrite: "auto",
          });
        }
        if (perfLineRef.current) {
          gsap.to(perfLineRef.current, {
            scaleX: 1,
            duration: 0.3,
            ease: "power2.out",
            overwrite: "auto",
          });
        }
        if (topRef.current) {
          gsap.to(topRef.current, {
            y: 0,
            rotation: 0,
            duration: 0.34,
            ease: "power2.out",
            overwrite: "auto",
          });
        }
        if (stubRef.current) {
          gsap.to(stubRef.current, {
            y: 0,
            rotation: 0,
            duration: 0.34,
            ease: "power2.out",
            overwrite: "auto",
          });
        }
      };

      const [draggable] = Draggable.create(thumb, {
        type: "x",
        bounds: rail,
        lockAxis: true,
        allowNativeTouchScrolling: true,
        minimumMovement: 3,
        onPress() {
          dragDistanceRef.current = 0;
        },
        onDrag() {
          if (tornTriggeredRef.current) return;
          dragDistanceRef.current = Math.max(dragDistanceRef.current, Math.abs(this.x));
          const progress = this.x / maxTravel();
          applyProgress(progress);
        },
        onRelease() {
          if (tornTriggeredRef.current) return;
          const limit = maxTravel();
          const progress = this.x / limit;
          if (progress >= TEAR_THRESHOLD) {
            tornTriggeredRef.current = true;
            this.disable();
            if (typeof navigator !== "undefined" && "vibrate" in navigator) {
              try {
                navigator.vibrate(12);
              } catch {
                // Abaikan bila peramban menolak vibrate.
              }
            }
            gsap.to(thumb, { x: limit, duration: 0.16, ease: "power2.out" });
            applyProgress(1);
            onTearRef.current();
          } else if (dragDistanceRef.current >= 4) {
            snapBack();
          }
        },
      });

      return () => {
        draggable?.kill();
      };
    },
    { scope: overlayRef },
  );

  // Fallback tap/klik atau keyboard: luncurkan slider lalu sobek tiket.
  function triggerByTap() {
    if (tornTriggeredRef.current || tearing) return;
    if (dragDistanceRef.current >= 4) {
      dragDistanceRef.current = 0;
      return;
    }

    tornTriggeredRef.current = true;

    if (prefersReducedMotion()) {
      onTearRef.current();
      return;
    }

    // Panggil onTear sinkron di dalam gestur pengguna agar pemutaran musik tetap diizinkan iOS/Android.
    onTearRef.current();

    contextSafe(() => {
      const rail = railRef.current;
      const thumb = thumbRef.current;
      if (!rail || !thumb) return;
      const style = getComputedStyle(rail);
      const pad =
        (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const limit = Math.max(1, rail.clientWidth - pad - thumb.offsetWidth);
      gsap.to(thumb, { x: limit, duration: 0.28, ease: "power2.inOut", overwrite: "auto" });
      if (fillRef.current) {
        gsap.to(fillRef.current, {
          scaleX: 1,
          transformOrigin: "left center",
          duration: 0.28,
          ease: "power2.inOut",
          overwrite: "auto",
        });
      }
      if (labelRef.current) {
        gsap.to(labelRef.current, { opacity: 0, duration: 0.18, overwrite: "auto" });
      }
      if (perfLineRef.current) {
        gsap.to(perfLineRef.current, {
          scaleX: 0,
          transformOrigin: "right center",
          duration: 0.26,
          ease: "power2.inOut",
          overwrite: "auto",
        });
      }
    })();
  }

  function handleThumbKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      triggerByTap();
    }
  }

  // Timeline penuntasan sobek tiket dari posisi terakhir (baik hasil geser maupun tap).
  useGSAP(
    () => {
      const overlay = overlayRef.current;
      if (!tearing || !overlay) return;

      if (prefersReducedMotion()) {
        onOpenRef.current();
        return;
      }

      const fromDrag = dragDistanceRef.current >= 4;
      const startDelay = fromDrag ? 0.06 : 0.24;

      const tl = gsap.timeline({
        delay: startDelay,
        onComplete: () => {
          onOpenRef.current();
        },
      });

      tl.to(".bw-ticket-perf", {
        scaleX: 0.9,
        autoAlpha: 0,
        duration: 0.16,
        ease: "power2.in",
      })
        .to(
          ".bw-ticket-top",
          {
            y: -24,
            rotation: -1.3,
            opacity: 0.92,
            duration: 0.34,
            ease: "power3.out",
          },
          "<0.03",
        )
        .to(
          ".bw-ticket-stub",
          {
            y: 48,
            rotation: 2.8,
            autoAlpha: 0,
            duration: 0.34,
            ease: "power2.in",
          },
          "<",
        )
        .to(
          overlay,
          {
            autoAlpha: 0,
            duration: 0.3,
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
        <div ref={topRef} className="bw-ticket-top">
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

        <div className="bw-ticket-perf" aria-hidden="true">
          <span ref={perfLineRef} className="bw-ticket-perf-line" />
        </div>

        <div ref={stubRef} className="bw-ticket-stub">
          <div className="bw-barcode-row">
            <div className="bw-barcode-wrap">
              <Barcode value={barcodeValue} className="bw-cover-barcode" />
              <div className="bw-barcode-code bw-mono">{boardingCode(barcodeValue)}</div>
            </div>
          </div>

          <div className="bw-cover-actions">
            <div
              ref={railRef}
              className={`bw-tear-rail${tearing ? " is-tearing" : ""}`}
              onClick={(event) => {
                if (event.target === railRef.current) triggerByTap();
              }}
            >
              <div ref={fillRef} className="bw-tear-fill" aria-hidden="true" />
              <span ref={labelRef} className="bw-tear-label bw-mono" aria-hidden="true">
                <span>Geser untuk sobek tiket</span>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </span>
              <button
                ref={thumbRef}
                type="button"
                className="bw-tear-thumb"
                aria-label="Geser atau tekan untuk sobek tiket & buka undangan"
                onClick={triggerByTap}
                onKeyDown={handleThumbKeyDown}
                disabled={tearing}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="6" cy="6" r="3" />
                  <path d="M8.12 8.12 12 12" />
                  <path d="M20 4 8.12 15.88" />
                  <circle cx="6" cy="18" r="3" />
                  <path d="M14.8 14.8 20 20" />
                </svg>
              </button>
            </div>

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
                ? "Geser gunting atau ketuk untuk membuka · musik mulai diputar."
                : "Geser gunting atau ketuk untuk membuka undangan."}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
