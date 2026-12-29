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
const TEETH_COUNT = 26;
const TEETH_WIDTH = 468;
const TOOTH_STEP = TEETH_WIDTH / TEETH_COUNT;

// Tepi bergerigi sobekan kertas + garis kontur hanya pada sisi bergeriginya (viewBox 468x9).
const TOP_TEETH_ZIGZAG = Array.from({ length: TEETH_COUNT }, (_, i) => {
  const xMid = i * TOOTH_STEP + TOOTH_STEP / 2;
  const xEnd = (i + 1) * TOOTH_STEP;
  return `L${xMid.toFixed(1)},8 L${xEnd.toFixed(1)},1.2`;
}).join(" ");

const TOP_TEETH_FILL = `M0,0 L${TEETH_WIDTH},0 L${TEETH_WIDTH},1.2 L0,1.2 Z M0,1.2 ${TOP_TEETH_ZIGZAG} L${TEETH_WIDTH},0 L0,0 Z`;
const TOP_TEETH_STROKE = `M0,1.2 ${TOP_TEETH_ZIGZAG}`;

const STUB_TEETH_ZIGZAG = Array.from({ length: TEETH_COUNT }, (_, i) => {
  const xMid = i * TOOTH_STEP + TOOTH_STEP / 2;
  const xEnd = (i + 1) * TOOTH_STEP;
  return `L${xMid.toFixed(1)},1 L${xEnd.toFixed(1)},7.8`;
}).join(" ");

const STUB_TEETH_FILL = `M0,9 L${TEETH_WIDTH},9 L${TEETH_WIDTH},7.8 L0,7.8 Z M0,7.8 ${STUB_TEETH_ZIGZAG} L${TEETH_WIDTH},9 L0,9 Z`;
const STUB_TEETH_STROKE = `M0,7.8 ${STUB_TEETH_ZIGZAG}`;

function vibrateSafe(ms: number) {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  try {
    navigator.vibrate(ms);
  } catch {
    // Abaikan bila peramban menolak vibrate.
  }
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
  const perfRef = useRef<HTMLDivElement>(null);
  const perfLineRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const thumbRef = useRef<HTMLButtonElement>(null);
  const scissorsRef = useRef<SVGSVGElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const stubRef = useRef<HTMLDivElement>(null);
  const topTeethRef = useRef<SVGSVGElement>(null);
  const stubTeethRef = useRef<SVGSVGElement>(null);

  const tornTriggeredRef = useRef(false);
  const dragDistanceRef = useRef(0);
  const lastNotchRef = useRef(0);
  const nudgeTweenRef = useRef<gsap.core.Tween | null>(null);
  const onTearRef = useRef(onTear);
  const onOpenRef = useRef(onOpen);

  useLayoutEffect(() => {
    onTearRef.current = onTear;
    onOpenRef.current = onOpen;
  }, [onTear, onOpen]);

  const [first, second = ""] = coupleLabel.split(/\s*&\s*/);

  // Entrance awal kartu boarding pass + isyarat geser halus sekali pada gunting.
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

        // Nudge halus sekali pada gunting agar pengguna langsung menangkap arah geser.
        if (thumbRef.current) {
          nudgeTweenRef.current = gsap.to(thumbRef.current, {
            x: 7,
            duration: 0.45,
            delay: 0.85,
            repeat: 1,
            yoyo: true,
            ease: "sine.inOut",
          });
        }
      });
    },
    { scope: overlayRef },
  );

  // Terapkan progres sobekan kertas (0..1) tanpa mendistorsi garis putus-putus maupun coakan.
  function applyTearProgress(progress: number) {
    const p = gsap.utils.clamp(0, 1, progress);
    const tornPct = (p * 100).toFixed(2);
    const intactPct = ((1 - p) * 100).toFixed(2);

    // Garis putus-putus terpotong bersih dari kiri ke kanan mengikuti posisi gunting.
    if (perfLineRef.current) {
      perfLineRef.current.style.clipPath = `inset(0 0 0 ${tornPct}%)`;
    }
    if (labelRef.current) {
      gsap.set(labelRef.current, { opacity: Math.max(0, 1 - p * 2.4) });
    }
    if (scissorsRef.current) {
      gsap.set(scissorsRef.current, {
        rotation: Math.sin(p * Math.PI * 12) * 8,
        transformOrigin: "center center",
      });
    }

    // Gigi kertas bergerigi HANYA muncul di bagian kiri yang sudah tersobek.
    const teethOpacity = p > 0.015 ? 1 : 0;
    const teethClip = `inset(0 ${intactPct}% 0 0)`;
    if (topTeethRef.current) {
      topTeethRef.current.style.opacity = String(teethOpacity);
      topTeethRef.current.style.clipPath = teethClip;
    }
    if (stubTeethRef.current) {
      stubTeethRef.current.style.opacity = String(teethOpacity);
      stubTeethRef.current.style.clipPath = teethClip;
    }

    if (!prefersReducedMotion()) {
      // Engsel di sudut kanan bawah bagian atas: sisi kiri terangkat tipis, kanan tetap rapat.
      if (topRef.current) {
        gsap.set(topRef.current, {
          transformOrigin: "100% 100%",
          y: -3.5 * p,
          rotation: 2.3 * p,
        });
      }
      // Engsel di sudut kanan atas potongan stub: sisi kanan tetap menempel, kiri menganga jatuh membentuk celah V.
      if (stubRef.current) {
        gsap.set(stubRef.current, {
          transformOrigin: "100% 0%",
          x: -3 * p,
          y: 3 * p,
          rotation: -9.5 * p,
        });
      }
    }
  }

  function maxTravel(): number {
    const perf = perfRef.current;
    const thumb = thumbRef.current;
    if (!perf || !thumb) return 1;
    const style = getComputedStyle(perf);
    const pad = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    return Math.max(1, perf.clientWidth - pad - thumb.offsetWidth);
  }

  // Interaksi geser fisik langsung di garis perforasi 0px dengan GSAP Draggable.
  const { contextSafe } = useGSAP(
    () => {
      const perf = perfRef.current;
      const thumb = thumbRef.current;
      if (!perf || !thumb) return;

      const snapBack = () => {
        lastNotchRef.current = 0;
        window.requestAnimationFrame(() => {
          dragDistanceRef.current = 0;
        });

        const startP = gsap.utils.clamp(0, 1, (gsap.getProperty(thumb, "x") as number) / maxTravel());
        const proxy = { p: startP };
        gsap.to(thumb, { x: 0, duration: 0.36, ease: "back.out(1.3)", overwrite: "auto" });
        gsap.to(proxy, {
          p: 0,
          duration: 0.34,
          ease: "power2.out",
          overwrite: "auto",
          onUpdate: () => applyTearProgress(proxy.p),
        });
      };

      const [draggable] = Draggable.create(thumb, {
        type: "x",
        bounds: perf,
        lockAxis: true,
        allowNativeTouchScrolling: true,
        minimumMovement: 3,
        onPress() {
          nudgeTweenRef.current?.kill();
          dragDistanceRef.current = 0;
          lastNotchRef.current = 0;
        },
        onDrag() {
          if (tornTriggeredRef.current) return;
          dragDistanceRef.current = Math.max(dragDistanceRef.current, Math.abs(this.x));
          const progress = gsap.utils.clamp(0, 1, this.x / maxTravel());
          applyTearProgress(progress);

          const notch = Math.floor(progress * 8);
          if (notch > lastNotchRef.current) {
            lastNotchRef.current = notch;
            vibrateSafe(5);
          }
        },
        onRelease() {
          if (tornTriggeredRef.current) return;
          const limit = maxTravel();
          const progress = this.x / limit;
          if (progress >= TEAR_THRESHOLD) {
            tornTriggeredRef.current = true;
            this.disable();
            vibrateSafe(16);

            const proxy = { p: gsap.utils.clamp(0, 1, progress) };
            gsap.to(thumb, { x: limit, duration: 0.14, ease: "power2.out", overwrite: "auto" });
            gsap.to(proxy, {
              p: 1,
              duration: 0.14,
              ease: "power2.out",
              overwrite: "auto",
              onUpdate: () => applyTearProgress(proxy.p),
            });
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

  // Fallback tap/klik atau keyboard: jalankan sobekan kertas V dari kiri ke kanan secara otomatis.
  function triggerByTap() {
    if (tornTriggeredRef.current || tearing) return;
    if (dragDistanceRef.current >= 4) {
      dragDistanceRef.current = 0;
      return;
    }

    nudgeTweenRef.current?.kill();
    tornTriggeredRef.current = true;

    if (prefersReducedMotion()) {
      onTearRef.current();
      return;
    }

    // Panggil onTear sinkron di dalam gestur pengguna agar pemutaran musik tetap diizinkan iOS/Android.
    onTearRef.current();

    contextSafe(() => {
      const thumb = thumbRef.current;
      const limit = maxTravel();
      const proxy = { p: 0 };
      gsap.to(proxy, {
        p: 1,
        duration: 0.42,
        ease: "power2.inOut",
        overwrite: "auto",
        onUpdate: () => {
          applyTearProgress(proxy.p);
          if (thumb) gsap.set(thumb, { x: proxy.p * limit });
        },
      });
    })();
  }

  function handleThumbKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      triggerByTap();
    }
  }

  // Timeline lepasnya potongan kertas setelah sobekan menembus ujung kanan.
  useGSAP(
    () => {
      const overlay = overlayRef.current;
      if (!tearing || !overlay) return;

      if (prefersReducedMotion()) {
        onOpenRef.current();
        return;
      }

      const fromDrag = dragDistanceRef.current >= 4;
      const startDelay = fromDrag ? 0.12 : 0.4;

      const tl = gsap.timeline({
        delay: startDelay,
        onComplete: () => {
          onOpenRef.current();
        },
      });

      tl.to(".bw-tear-thumb", {
        autoAlpha: 0,
        scale: 0.85,
        duration: 0.16,
        ease: "power2.in",
      })
        .to(
          ".bw-ticket-top",
          {
            y: -30,
            rotation: 3,
            opacity: 0.92,
            duration: 0.36,
            ease: "power3.out",
          },
          "<",
        )
        .to(
          ".bw-ticket-stub",
          {
            x: -24,
            y: 112,
            rotation: -18,
            autoAlpha: 0,
            duration: 0.4,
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
          "-=0.14",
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
          <div className="bw-ticket-top-card">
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

          <svg
            ref={topTeethRef}
            className="bw-tear-teeth bw-tear-teeth--top"
            viewBox={`0 0 ${TEETH_WIDTH} 9`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d={TOP_TEETH_FILL} fill="var(--bw-card, #ffffff)" />
            <path
              d={TOP_TEETH_STROKE}
              fill="none"
              stroke="var(--bw-border-strong)"
              strokeWidth="1.2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <div
          ref={perfRef}
          className="bw-ticket-perf"
          onClick={(event) => {
            if (event.target === perfRef.current) triggerByTap();
          }}
        >
          <span ref={perfLineRef} className="bw-ticket-perf-line" aria-hidden="true" />
          <span ref={labelRef} className="bw-tear-seam-label bw-mono" aria-hidden="true">
            <span>Geser untuk sobek tiket</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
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
            <svg
              ref={scissorsRef}
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="6" cy="6" r="3" />
              <path d="M8.12 8.12 12 12" />
              <path d="M20 4 8.12 15.88" />
              <circle cx="6" cy="18" r="3" />
              <path d="M14.8 14.8 20 20" />
            </svg>
          </button>
        </div>

        <div ref={stubRef} className="bw-ticket-stub">
          <svg
            ref={stubTeethRef}
            className="bw-tear-teeth bw-tear-teeth--stub"
            viewBox={`0 0 ${TEETH_WIDTH} 9`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d={STUB_TEETH_FILL} fill="var(--bw-card, #ffffff)" />
            <path
              d={STUB_TEETH_STROKE}
              fill="none"
              stroke="var(--bw-border-strong)"
              strokeWidth="1.2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          <div className="bw-ticket-stub-card">
            <div className="bw-barcode-row">
              <div className="bw-barcode-wrap">
                <Barcode value={barcodeValue} className="bw-cover-barcode" />
                <div className="bw-barcode-code bw-mono">{boardingCode(barcodeValue)}</div>
              </div>
            </div>

            <div className="bw-cover-actions">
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
                  ? "Geser gunting di garis putus-putus atau ketuk untuk membuka · musik mulai diputar."
                  : "Geser gunting di garis putus-putus atau ketuk untuk membuka undangan."}
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
