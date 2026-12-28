"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CoverGate, type CoverGateProps } from "./cover-gate";
import { DemoThemeBar } from "./demo-theme-bar";

export interface QuickJumpItem {
  id: string;
  label: string;
  accent?: boolean;
}

const MUSIC_TARGET_VOLUME = 0.55;
const MUSIC_FADE_MS = 1500;

function fadeIn(audio: HTMLAudioElement): () => void {
  const initialVolume = audio.volume;
  const started = performance.now();
  let frame = 0;
  const step = (now: number) => {
    if (audio.paused) return;
    const progress = Math.min((now - started) / MUSIC_FADE_MS, 1);
    audio.volume = initialVolume + (MUSIC_TARGET_VOLUME - initialVolume) * progress;
    if (progress < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

interface InvitationShellProps {
  children: ReactNode;
  cover: Omit<CoverGateProps, "onOpen" | "musicEnabled">;
  musicUrl: string | null;
  musicEnabled: boolean;
  quickNav: QuickJumpItem[];
  desktopNav: QuickJumpItem[];
  isDemo?: boolean;
  initialThemeKey?: string;
  /** Saat true (pratinjau dashboard), sampul dan kontrol tetap di dalam wadah pratinjau. */
  contained?: boolean;
  /** `null` mematikan tracking (dipakai pratinjau dashboard). */
  track: { invitation: string; guest?: string } | null;
}

export function InvitationShell({
  children,
  cover,
  musicUrl,
  musicEnabled,
  quickNav,
  desktopNav,
  isDemo = false,
  initialThemeKey = "editorial-ivory",
  contained = false,
  track,
}: InvitationShellProps) {
  const [opened, setOpened] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [autoScrolling, setAutoScrolling] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cancelFadeRef = useRef<(() => void) | null>(null);
  const trackedRef = useRef(false);
  const mainRef = useRef<HTMLElement | null>(null);
  const autoRafRef = useRef<number>(0);

  useEffect(() => {
    if (opened || contained) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [opened, contained]);

  useEffect(() => {
    return () => {
      cancelFadeRef.current?.();
      cancelAnimationFrame(autoRafRef.current);
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!opened) return;
    const heading = mainRef.current?.querySelector<HTMLElement>("h1");
    heading?.focus({ preventScroll: true });
  }, [opened]);

  // Scroll-reveal choreography (matches reference data-ksu-anim observer)
  useEffect(() => {
    if (!opened) return;
    const root = mainRef.current;
    if (!root) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-ksu-anim]"));
    if (targets.length === 0) return;

    if (typeof IntersectionObserver === "undefined") {
      for (const el of targets) el.classList.add("ksu-motion-in");
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("ksu-motion-in");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -30px 0px" },
    );

    for (const el of targets) {
      if (!el.classList.contains("ksu-motion-in")) {
        observer.observe(el);
      }
    }

    return () => observer.disconnect();
  }, [opened]);

  // Scroll spy for sticky navbar & mobile quick nav
  useEffect(() => {
    if (!opened) return;
    const trackedIds = desktopNav.map((item) => item.id);

    function onScroll() {
      const y = window.scrollY + 130;
      let current = "";
      for (const id of trackedIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (y >= el.offsetTop && y < el.offsetTop + el.offsetHeight) {
          current = id;
        }
      }
      setActiveSection(current);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [opened, desktopNav]);

  // Auto-scroll loop
  useEffect(() => {
    if (!autoScrolling) {
      cancelAnimationFrame(autoRafRef.current);
      return;
    }

    const stop = () => setAutoScrolling(false);
    const step = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (window.scrollY >= maxScroll - 2) {
        setAutoScrolling(false);
        return;
      }
      window.scrollBy(0, 1.15);
      autoRafRef.current = requestAnimationFrame(step);
    };
    autoRafRef.current = requestAnimationFrame(step);
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    return () => {
      cancelAnimationFrame(autoRafRef.current);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
    };
  }, [autoScrolling]);

  const handleOpen = useCallback(() => {
    if (musicEnabled && musicUrl && !audioRef.current) {
      const audio = new Audio();
      audio.preload = "none";
      audio.src = musicUrl;
      audio.loop = true;
      audio.volume = 0;
      audio.addEventListener("play", () => setPlaying(true));
      audio.addEventListener("pause", () => setPlaying(false));
      audioRef.current = audio;
      void audio
        .play()
        .then(() => {
          if (audioRef.current === audio && !audio.paused) {
            cancelFadeRef.current = fadeIn(audio);
          }
        })
        .catch(() => {
          // Autoplay diblokir atau file belum ada — undangan tetap terbuka.
        });
    }

    setOpened(true);

    if (track && !trackedRef.current) {
      trackedRef.current = true;
      void fetch("/api/track", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(track),
        keepalive: true,
      }).catch(() => {
        // Kunjungan gagal dicatat tidak boleh menghalangi tamu membaca undangan.
      });
    }
  }, [musicEnabled, musicUrl, track]);

  const toggleMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio
        .play()
        .then(() => {
          if (audioRef.current === audio && !audio.paused) {
            cancelFadeRef.current?.();
            cancelFadeRef.current = fadeIn(audio);
          }
        })
        .catch(() => setPlaying(false));
    } else {
      cancelFadeRef.current?.();
      audio.pause();
    }
  }, []);

  const jumpTo = useCallback((id: string) => {
    setAutoScrolling(false);
    const target = document.getElementById(id);
    if (!target) return;
    const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 84);
    window.scrollTo({ top, behavior: "smooth" });
  }, []);

  const scrollTop = useCallback(() => {
    setAutoScrolling(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <div className={`inv-shell${opened ? " is-open" : ""}${contained ? " is-contained" : ""}`}>
      {isDemo ? <DemoThemeBar initialThemeKey={initialThemeKey} /> : null}
      {!opened ? (
        <CoverGate {...cover} musicEnabled={musicEnabled} contained={contained} onOpen={handleOpen} />
      ) : null}

      <nav className="bw-nav" aria-label="Navigasi Boarding Wedding">
        <div className="bw-nav-inner">
          <button type="button" className="bw-brand" onClick={scrollTop}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--bw-accent)" }}>
              <path d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0 0 11.5 2 1.5 1.5 0 0 0 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
            </svg>
            <span>{cover.flightNumber}</span>
          </button>

          <div className="bw-nav-links">
            {desktopNav.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`bw-nav-pill${activeSection === item.id ? " is-active" : ""}`}
                onClick={() => jumpTo(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="bw-nav-right">
            <span className="bw-date-pill">{cover.compactDate}</span>
            <button
              type="button"
              className="bw-cover-btn"
              title="Buka kembali Boarding Pass"
              onClick={() => {
                setAutoScrolling(false);
                setOpened(false);
              }}
            >
              Cover
            </button>
          </div>
        </div>
      </nav>

      <main className="inv-main" id="undangan" ref={mainRef} inert={!opened}>
        {children}
      </main>

      <p className="inv-visually-hidden" role="status" aria-live="polite">
        {opened ? "Undangan dibuka." : ""}
      </p>

      {opened && !contained && quickNav.length > 0 ? (
        <nav className="bw-quick-nav" aria-label="Navigasi cepat undangan">
          {quickNav.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={(event) => {
                event.preventDefault();
                jumpTo(item.id);
              }}
              className={`bw-quick-nav__item${
                activeSection === item.id || (!activeSection && item.accent) ? " is-active" : ""
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>
      ) : null}

      {opened && !contained ? (
        <div className={`bw-controls-stack${mobileToolsOpen ? " is-open" : ""}`}>
          <div className="bw-controls-list">
            {musicEnabled && musicUrl ? (
              <button
                type="button"
                className={`bw-ctrl-btn inv-music${playing ? " is-playing is-spinning" : ""}`}
                onClick={toggleMusic}
                aria-pressed={playing}
                aria-label={playing ? "Jeda musik" : "Putar musik"}
                title={playing ? "Jeda Musik" : "Putar Musik"}
              >
                {playing ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 18V5l12-2v13" />
                    <circle cx="6" cy="18" r="3" />
                    <circle cx="18" cy="16" r="3" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z" />
                    <line x1="22" x2="16" y1="9" y2="15" />
                    <line x1="16" x2="22" y1="9" y2="15" />
                  </svg>
                )}
              </button>
            ) : null}

            <button
              type="button"
              className={`bw-ctrl-btn${autoScrolling ? " is-pulsing" : ""}`}
              onClick={() => setAutoScrolling((current) => !current)}
              aria-pressed={autoScrolling}
              aria-label={autoScrolling ? "Jeda Auto Scroll" : "Mulai Auto Scroll Layar"}
              title={autoScrolling ? "Jeda Auto Scroll" : "Mulai Auto Scroll Layar"}
            >
              {autoScrolling ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="14" y="3" width="5" height="18" rx="1" />
                  <rect x="5" y="3" width="5" height="18" rx="1" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              className="bw-ctrl-btn bw-ctrl-btn--dark"
              onClick={scrollTop}
              aria-label="Kembali ke Paling Atas"
              title="Kembali ke Paling Atas"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m5 12 7-7 7 7" />
                <path d="M12 19V5" />
              </svg>
            </button>
          </div>

          <button
            type="button"
            className={`bw-ctrl-btn bw-ctrl-btn--toggle${mobileToolsOpen ? " bw-ctrl-btn--dark" : ""}`}
            onClick={() => setMobileToolsOpen((current) => !current)}
            aria-expanded={mobileToolsOpen}
            aria-label={mobileToolsOpen ? "Tutup Kontrol" : "Buka Kontrol"}
            title={mobileToolsOpen ? "Tutup Kontrol" : "Buka Kontrol"}
          >
            {mobileToolsOpen ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M10 5H3" />
                <path d="M12 19H3" />
                <path d="M14 3v4" />
                <path d="M16 17v4" />
                <path d="M21 12h-9" />
                <path d="M21 19h-5" />
                <path d="M21 5h-7" />
                <path d="M8 10v4" />
                <path d="M8 12H3" />
              </svg>
            )}
          </button>
        </div>
      ) : null}
    </div>
  );
}
