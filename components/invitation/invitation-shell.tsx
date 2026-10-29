"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CoverGate, type CoverGateProps } from "./cover-gate";

interface InvitationShellProps {
  children: ReactNode;
  cover: Omit<CoverGateProps, "onOpen" | "musicEnabled">;
  musicUrl: string | null;
  musicEnabled: boolean;
  rsvpEnabled: boolean;
  track: { invitation: string; guest?: string };
}

/**
 * Satu-satunya state interaktif di halaman undangan:
 * - musik tidak pernah autoplay; `new Audio()` baru dibuat saat tombol diklik,
 * - tracking POST dikirim sekali saat undangan dibuka,
 * - konten sudah ada di HTML server (noindex) dan hanya tertutup overlay cover.
 */
export function InvitationShell({
  children,
  cover,
  musicUrl,
  musicEnabled,
  rsvpEnabled,
  track,
}: InvitationShellProps) {
  const [opened, setOpened] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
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
      audio.volume = 0.55;
      audioRef.current = audio;
      void audio.play().catch(() => {
        // Autoplay diblokir atau file belum ada — undangan tetap terbuka.
      });
    }

    setOpened(true);

    if (!trackedRef.current) {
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

  return (
    <div className={`inv-shell${opened ? " is-open" : ""}`}>
      {!opened ? (
        <CoverGate {...cover} musicEnabled={musicEnabled} onOpen={handleOpen} />
      ) : null}
      <main className="inv-main" id="undangan" ref={mainRef} inert={!opened}>
        <div className="inv-document-head">
          <span className="inv-label">Undangan pernikahan</span>
          <span className="inv-label">{cover.dateLabel}</span>
        </div>
        {children}
      </main>
      <p className="inv-visually-hidden" role="status" aria-live="polite">
        {opened ? "Undangan dibuka." : ""}
      </p>
      {opened && rsvpEnabled ? (
        <a className="inv-rsvp-jump" href="#rsvp">
          RSVP
        </a>
      ) : null}
    </div>
  );
}
