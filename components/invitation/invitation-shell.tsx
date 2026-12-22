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

/** Fade audio tetap halus saat dijeda atau dilanjutkan di tengah transisi. */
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
  isDemo?: boolean;
  initialThemeKey?: string;
  /** `null` mematikan tracking (dipakai pratinjau dashboard). */
  track: { invitation: string; guest?: string } | null;
}

/**
 * State interaktif utama di halaman undangan:
 * - musik tidak pernah autoplay; `new Audio()` baru dibuat saat tombol diklik,
 * - tracking POST dikirim sekali saat undangan dibuka,
 * - konten sudah ada di HTML server (noindex) dan hanya tertutup overlay cover,
 * - quick-jump bar memudahkan tamu melompat ke acara, lokasi, galeri, hadiah, dan RSVP.
 */
export function InvitationShell({
  children,
  cover,
  musicUrl,
  musicEnabled,
  quickNav,
  isDemo = false,
  initialThemeKey = "editorial-ivory",
  track,
}: InvitationShellProps) {
  const [opened, setOpened] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cancelFadeRef = useRef<(() => void) | null>(null);
  const trackedRef = useRef(false);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (opened) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [opened]);

  useEffect(() => {
    return () => {
      cancelFadeRef.current?.();
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  // Setelah cover dilepas, pindahkan fokus ke judul di dalam konten supaya
  // pengguna keyboard/screen reader tidak kehilangan posisi.
  useEffect(() => {
    if (!opened) return;
    const heading = mainRef.current?.querySelector<HTMLElement>("h1");
    heading?.focus();
  }, [opened]);

  const handleOpen = useCallback(() => {
    if (musicEnabled && musicUrl && !audioRef.current) {
      const audio = new Audio();
      audio.preload = "none";
      audio.src = musicUrl;
      audio.loop = true;
      // Mulai dari senyap lalu naik perlahan: musik tidak mengagetkan tamu.
      audio.volume = 0;
      audio.addEventListener("play", () => setPlaying(true));
      audio.addEventListener("pause", () => setPlaying(false));
      audioRef.current = audio;
      void audio.play().then(() => {
        if (audioRef.current === audio && !audio.paused) {
          cancelFadeRef.current = fadeIn(audio);
        }
      }).catch(() => {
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
      void audio.play().then(() => {
        if (audioRef.current === audio && !audio.paused) {
          cancelFadeRef.current?.();
          cancelFadeRef.current = fadeIn(audio);
        }
      }).catch(() => setPlaying(false));
    } else {
      cancelFadeRef.current?.();
      audio.pause();
    }
  }, []);

  return (
    <div className={`inv-shell${opened ? " is-open" : ""}`}>
      {isDemo ? <DemoThemeBar initialThemeKey={initialThemeKey} /> : null}
      {!opened ? (
        <CoverGate {...cover} musicEnabled={musicEnabled} onOpen={handleOpen} />
      ) : null}
      <main className="inv-main" id="undangan" ref={mainRef} inert={!opened}>
        <div className="inv-document-head">
          <span className="inv-label">Boarding pass</span>
          <span className="inv-label">{cover.dateLabel}</span>
        </div>
        {children}
      </main>
      <p className="inv-visually-hidden" role="status" aria-live="polite">
        {opened ? "Undangan dibuka." : ""}
      </p>
      {opened && musicEnabled && musicUrl ? (
        <button
          type="button"
          className={`inv-music${playing ? " is-playing" : ""}`}
          onClick={toggleMusic}
          aria-pressed={playing}
          aria-label={playing ? "Jeda musik" : "Putar musik"}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              d="M9 18V6l10-2v12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="6.5" cy="18" r="2.5" fill="currentColor" />
            <circle cx="16.5" cy="16" r="2.5" fill="currentColor" />
          </svg>
        </button>
      ) : null}
      {opened && quickNav.length > 0 ? (
        <nav className="inv-quick-nav" aria-label="Navigasi cepat undangan">
          {quickNav.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={`inv-quick-nav__link${item.accent ? " is-accent" : ""}`}
            >
              {item.label}
            </a>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
