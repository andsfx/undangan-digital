"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CLEAR_PROPS,
  REDUCED_MOTION,
  gsap,
  prefersReducedMotion,
  scrollBoardingTo,
  useBoardingScrollMotion,
  useGSAP,
} from "./boarding-motion";
import { CoverGate, type CoverGateProps } from "./cover-gate";
import { DemoThemeBar } from "./demo-theme-bar";

export interface QuickJumpItem {
  id: string;
  label: string;
}

const MUSIC_TARGET_VOLUME = 0.55;
const MUSIC_FADE_MS = 1500;
const SCROLL_PX_PER_SECOND = 69;

function fadeIn(audio: HTMLAudioElement): () => void {
  const initialVolume = audio.volume;
  const started = performance.now();
  let frame = 0;
  const step = (now: number) => {
    if (audio.paused) return;
    const progress = Math.min(Math.max(now - started, 0) / MUSIC_FADE_MS, 1);
    audio.volume = initialVolume + (MUSIC_TARGET_VOLUME - initialVolume) * progress;
    if (progress < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

function createPlayer(url: string, onFailure: () => void, onPause: () => void) {
  const audio = new Audio();
  audio.loop = true;
  audio.volume = 0;
  audio.onerror = onFailure;
  audio.onpause = () => {
    if (audio.paused) onPause();
  };
  audio.src = url;
  return audio;
}

function useInvitationMusic(url: string | null, showRetry: () => void) {
  const [status, setStatus] = useState<"paused" | "playing" | "failed">("paused");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cancelFade = useRef<(() => void) | null>(null);

  const release = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audioRef.current = null;
    cancelFade.current?.();
    audio.onpause = audio.onerror = null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }, []);

  useLayoutEffect(() => release, [release, url]);

  function stop() {
    release();
    setStatus("paused");
  }

  function play() {
    if (!url) return;
    const audio = audioRef.current ?? createPlayer(url, failed, () => setStatus("paused"));
    function failed() {
      if (audioRef.current !== audio) return;
      release();
      setStatus("failed");
      showRetry();
    }
    audioRef.current = audio;
    setStatus("playing");
    void audio.play().then(
      () => {
        if (audioRef.current === audio && !audio.paused && audio.volume < MUSIC_TARGET_VOLUME) {
          cancelFade.current?.();
          cancelFade.current = fadeIn(audio);
        }
      },
      (error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        failed();
      },
    );
  }

  function toggle() {
    const audio = audioRef.current;
    if (!audio || audio.paused) {
      play();
      return;
    }
    cancelFade.current?.();
    audio.pause();
    setStatus("paused");
  }

  return { status, play, stop, toggle };
}

function focusTarget(target: HTMLElement) {
  if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
  target.focus({ preventScroll: true });
}

interface InvitationShellProps {
  children: ReactNode;
  cover: Omit<CoverGateProps, "tearing" | "onTear" | "onOpen" | "musicEnabled">;
  musicUrl: string | null;
  musicEnabled: boolean;
  quickNav: QuickJumpItem[];
  desktopNav: QuickJumpItem[];
  isDemo?: boolean;
  initialThemeKey?: string;
  /** Saat true (pratinjau dashboard), sampul dan kontrol tetap di dalam wadah pratinjau. */
  contained?: boolean;
  /** Pratinjau kontekstual: mulai tanpa sampul. */
  initialOpen?: boolean;
  /** Id section yang langsung dituju setelah undangan terbuka. */
  initialSection?: string;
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
  initialOpen = false,
  initialSection,
  track,
}: InvitationShellProps) {
  const [phase, setPhase] = useState<"covered" | "opening" | "open">(
    initialOpen ? "open" : "covered",
  );
  const opened = phase === "open";
  const covered = phase === "covered";
  const [autoScrolling, setAutoScrolling] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("");
  const trackedRef = useRef(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const quickRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const controlsListRef = useRef<HTMLDivElement>(null);
  const musicIconRef = useRef<SVGSVGElement>(null);
  const autoButtonRef = useRef<HTMLButtonElement>(null);
  const controlsId = useId();
  const returningToCover = useRef(false);
  const initialSectionHandled = useRef(false);
  const music = useInvitationMusic(musicEnabled ? musicUrl : null, () => setMobileToolsOpen(true));
  const playing = music.status === "playing";
  const musicFailed = music.status === "failed";
  const musicAction = musicFailed ? "Coba putar musik lagi" : playing ? "Jeda musik" : "Putar musik";
  const autoAction = autoScrolling ? "Hentikan gulir otomatis" : "Mulai gulir otomatis";
  const toolsAction = mobileToolsOpen ? "Tutup kontrol" : "Buka kontrol";

  const scroller = useCallback(() => contained ? shellRef.current! : document.documentElement, [contained]);
  const viewportTop = useCallback(() => {
    const shell = shellRef.current!;
    return contained ? shell.getBoundingClientRect().top + shell.clientTop : 0;
  }, [contained]);
  function stickyHeight() {
    return (navRef.current?.getBoundingClientRect().height ?? 0) +
      (quickRef.current?.getBoundingClientRect().height ?? 0);
  }

  const linkedIds = useMemo(
    () => Array.from(new Set([...desktopNav, ...quickNav].map((item) => item.id))),
    [desktopNav, quickNav],
  );

  useBoardingScrollMotion({
    shellRef,
    mainRef,
    navRef,
    quickRef,
    opened,
    contained,
    linkedIds,
    onActiveSection: setActiveSection,
  });

  // Entrance drawer kontrol di mobile saat dibuka (desktop tetap fixed tampil normal).
  useGSAP(
    () => {
      if (!mobileToolsOpen || prefersReducedMotion()) return;
      const list = controlsListRef.current;
      const toggle = toggleRef.current;
      if (!list || !toggle || getComputedStyle(toggle).display === "none") return;

      const buttons = gsap.utils.toArray<HTMLElement>(".bw-ctrl-btn", list);
      gsap.fromTo(
        list,
        { autoAlpha: 0, y: -8 },
        { autoAlpha: 1, y: 0, duration: 0.22, ease: "power2.out", clearProps: CLEAR_PROPS },
      );
      if (buttons.length) {
        gsap.from(buttons, {
          scale: 0.9,
          opacity: 0,
          duration: 0.22,
          stagger: 0.04,
          ease: "power2.out",
          clearProps: CLEAR_PROPS,
        });
      }
    },
    { scope: shellRef, dependencies: [mobileToolsOpen] },
  );

  // Rotasi ikon musik dikontrol GSAP dan otomatis pause saat tab tersembunyi atau drawer mobile tertutup.
  useGSAP(
    () => {
      const icon = musicIconRef.current;
      if (!playing || !opened || !icon || prefersReducedMotion()) return;

      const toggle = toggleRef.current;
      const isDrawerHidden = () =>
        Boolean(toggle && getComputedStyle(toggle).display !== "none" && !mobileToolsOpen);

      const spin = gsap.to(icon, {
        rotation: 360,
        duration: 7,
        ease: "none",
        repeat: -1,
        transformOrigin: "center center",
        paused: document.hidden || isDrawerHidden(),
      });

      const syncVisibility = () => {
        if (document.hidden || isDrawerHidden()) spin.pause();
        else spin.play();
      };
      document.addEventListener("visibilitychange", syncVisibility);
      return () => {
        document.removeEventListener("visibilitychange", syncVisibility);
      };
    },
    { scope: shellRef, dependencies: [playing, opened, mobileToolsOpen] },
  );

  useLayoutEffect(() => {
    if (opened || contained) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [opened, contained]);

  useLayoutEffect(() => {
    const shell = shellRef.current!;
    const root = scroller();
    root.scrollTo({ top: 0, behavior: "instant" });
    if (covered) {
      if (contained && !returningToCover.current) return;
      const overlay = shell.querySelector<HTMLElement>("#section-cover")!;
      const button = overlay.querySelector("button")!;
      button.focus({ preventScroll: true });
      const overflow = button.getBoundingClientRect().bottom - overlay.getBoundingClientRect().bottom;
      if (overflow > 0) overlay.scrollTop += overflow + 12;
    } else if (opened) {
      const main = mainRef.current!;
      const heading = main.querySelector<HTMLElement>("#hero h1");
      focusTarget(heading ?? main);
    }
  }, [covered, opened, contained, scroller]);

  // Pratinjau kontekstual: lompat ke section yang diminta setelah undangan terbuka.
  // Dua frame menunggu gambar/font selesai mengubah layout sebelum diukur.
  useEffect(() => {
    if (!initialSection || !opened || initialSectionHandled.current) return;
    const main = mainRef.current;
    if (!main) return;
    let firstFrame = 0;
    let secondFrame = 0;
    firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        if (initialSectionHandled.current) return;
        const target = main.querySelector<HTMLElement>(`#${CSS.escape(initialSection)}`);
        if (!target) return;
        initialSectionHandled.current = true;
        const root = scroller();
        const top =
          initialSection === "hero"
            ? 0
            : target.getBoundingClientRect().top +
              root.scrollTop -
              viewportTop() -
              stickyHeight();
        root.scrollTo({ top: Math.max(0, top), behavior: "instant" });
        focusTarget(target);
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [initialSection, opened, scroller, viewportTop]);

  useEffect(() => {
    if (!autoScrolling) return;
    const root = scroller();
    const source = contained ? root : document;
    const reduced = matchMedia(REDUCED_MOTION);
    let frame = 0;
    let previous = performance.now();
    let expected = root.scrollTop;
    let position = expected;

    function stop() {
      cancelAnimationFrame(frame);
      setAutoScrolling(false);
    }
    function onInput(event: Event) {
      if (event.target instanceof Node && autoButtonRef.current?.contains(event.target)) {
        if (!(event instanceof KeyboardEvent) || event.key === " " || event.key === "Enter") return;
      }
      stop();
    }
    function step(now: number) {
      const limit = root.scrollHeight - root.clientHeight;
      if (document.hidden || reduced.matches || root.scrollTop !== expected || position >= limit) {
        stop();
        return;
      }
      // Simpan pecahan piksel karena peramban bisa membulatkan nilai scrollTop.
      position += Math.max(0, now - previous) * SCROLL_PX_PER_SECOND / 1000;
      previous = now;
      root.scrollTop = position;
      expected = root.scrollTop;
      frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    const events = ["pointerdown", "touchstart", "keydown", "click", "focusin"];
    for (const name of events) source.addEventListener(name, onInput, { capture: true, passive: true });
    source.addEventListener("wheel", stop, { capture: true, passive: true });
    document.addEventListener("visibilitychange", stop);
    reduced.addEventListener("change", stop);
    return () => {
      cancelAnimationFrame(frame);
      for (const name of events) source.removeEventListener(name, onInput, true);
      source.removeEventListener("wheel", stop, true);
      document.removeEventListener("visibilitychange", stop);
      reduced.removeEventListener("change", stop);
    };
  }, [autoScrolling, contained, scroller]);

  function handleTear() {
    if (!covered) return;
    music.play();
    setPhase("opening");
  }

  const handleOpen = useCallback(() => {
    setPhase("open");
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
  }, [track]);

  function showCover() {
    returningToCover.current = true;
    music.stop();
    setMobileToolsOpen(false);
    setAutoScrolling(false);
    setActiveSection("");
    setPhase("covered");
  }

  function jumpTo(id: string) {
    const main = mainRef.current!;
    const target = main.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (!target) return;
    setMobileToolsOpen(false);
    setAutoScrolling(false);
    const root = scroller();
    const top = id === "hero"
      ? 0
      : target.getBoundingClientRect().top + root.scrollTop - viewportTop() - stickyHeight();
    focusTarget(id === "hero" ? target.querySelector("h1") ?? target : target);
    scrollBoardingTo({
      contained,
      shell: shellRef.current,
      y: Math.max(0, top),
    });
  }

  return (
    <div ref={shellRef} className={`inv-shell${covered ? "" : ` is-${phase}`}${contained ? " is-contained" : ""}`}>
      {isDemo ? <div inert={!opened}><DemoThemeBar initialThemeKey={initialThemeKey} /></div> : null}
      {!opened ? (
        <CoverGate
          {...cover}
          musicEnabled={Boolean(musicEnabled && musicUrl)}
          contained={contained}
          tearing={phase === "opening"}
          onTear={handleTear}
          onOpen={handleOpen}
        />
      ) : null}

      <nav className="bw-nav" ref={navRef} inert={!opened} aria-label="Navigasi undangan">
        <div className="bw-nav-inner">
          <button
            type="button"
            className="bw-brand"
            onClick={() => jumpTo("hero")}
            aria-label={`Kembali ke awal, kode undangan ${cover.flightNumber}`}
          >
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
                aria-current={activeSection === item.id ? "location" : undefined}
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
              title="Kembali ke sampul"
              onClick={showCover}
            >
              Sampul
            </button>
          </div>

          <div
            className={`bw-controls-stack${mobileToolsOpen ? " is-open" : ""}`}
            onBlur={(event) => {
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
                setMobileToolsOpen(false);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && mobileToolsOpen) {
                setMobileToolsOpen(false);
                toggleRef.current?.focus();
              }
            }}
          >
            <button
              ref={toggleRef}
              type="button"
              className={`bw-ctrl-btn bw-ctrl-btn--toggle${mobileToolsOpen ? " bw-ctrl-btn--dark" : ""}`}
              onClick={() => setMobileToolsOpen((current) => !current)}
              aria-controls={controlsId}
              aria-expanded={mobileToolsOpen}
              aria-label={toolsAction}
              title={toolsAction}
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
            <div ref={controlsListRef} className="bw-controls-list" id={controlsId}>
              {musicFailed ? <span className="bw-music-error">Musik gagal diputar.</span> : null}
              {musicEnabled && musicUrl ? (
                <button
                  type="button"
                  className={`bw-ctrl-btn inv-music${playing ? " is-playing" : ""}`}
                  onClick={music.toggle}
                  aria-label={musicAction}
                  title={musicAction}
                >
                  {playing ? (
                    <svg ref={musicIconRef} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
                ref={autoButtonRef}
                className="bw-ctrl-btn bw-auto-scroll"
                onClick={() => setAutoScrolling((current) => !current)}
                aria-label={autoAction}
                title={autoAction}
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
                onClick={() => jumpTo("hero")}
                aria-label="Kembali ke atas"
                title="Kembali ke atas"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 12 7-7 7 7" />
                  <path d="M12 19V5" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </nav>

      {quickNav.length > 0 ? (
        <nav className="bw-quick-nav" ref={quickRef} inert={!opened} aria-label="Navigasi cepat undangan">
          {quickNav.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={(event) => {
                event.preventDefault();
                jumpTo(item.id);
              }}
              aria-current={activeSection === item.id ? "location" : undefined}
              className={`bw-quick-nav__item${activeSection === item.id ? " is-active" : ""}`}
            >
              {item.label}
            </a>
          ))}
        </nav>
      ) : null}

      <main
        className="inv-main"
        id="undangan"
        ref={mainRef}
        inert={!opened}
        onClick={(event) => {
          if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
          if (event.target instanceof Element && event.target.closest('a[href="#rsvp"]')) {
            event.preventDefault();
            jumpTo("rsvp");
          }
        }}
      >
        {children}
      </main>

      <p className="inv-visually-hidden" role="status">
        {opened && (musicFailed ? "Musik gagal diputar. Coba lagi lewat kontrol musik." : "Undangan dibuka.")}
      </p>
    </div>
  );
}
