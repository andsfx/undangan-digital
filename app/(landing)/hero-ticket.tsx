"use client";

import Link from "next/link";
import { useRef, useState, type CSSProperties } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
  accentFillColor,
  fieldBorderColor,
  readableAccent,
} from "@/lib/invitation/contrast";
import { THEME_PRESETS, type ThemePreset } from "@/lib/invitation/themes";

gsap.registerPlugin(useGSAP);

function ticketStyle(preset: ThemePreset): CSSProperties {
  const { colors } = preset;
  return {
    "--lt-bg": colors.bg,
    "--lt-surface": colors.surface,
    "--lt-text": colors.text,
    "--lt-muted": colors.muted,
    "--lt-accent": readableAccent(colors),
    "--lt-fill": accentFillColor(colors),
    "--lt-on-fill": colors.surface,
    "--lt-border": fieldBorderColor(colors),
  } as CSSProperties;
}

/**
 * Specimen tiket di Hero. Warna diambil dari `THEME_PRESETS` yang sama dengan
 * undangan asli, memakai `readableAccent()` dan `accentFillColor()` agar teks
 * serta tombol tiap preset tetap lolos WCAG AA.
 */
export function HeroTicket() {
  const [themeKey, setThemeKey] = useState<string>(THEME_PRESETS[0].key);
  const ticketRef = useRef<HTMLElement>(null);
  const previousTheme = useRef(themeKey);
  const activePreset =
    THEME_PRESETS.find((preset) => preset.key === themeKey) ?? THEME_PRESETS[0];

  useGSAP(
    () => {
      if (previousTheme.current === themeKey) return;
      previousTheme.current = themeKey;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          ticketRef.current,
          { y: 5, autoAlpha: 0.88 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.34,
            ease: "power2.out",
            overwrite: "auto",
          },
        );
      });
    },
    { dependencies: [themeKey], scope: ticketRef, revertOnUpdate: true },
  );

  return (
    <div className="lp-specimen" data-theme={activePreset.key}>
      <div className="lp-theme-switcher" role="group" aria-label="Pilih tema contoh tiket">
        {THEME_PRESETS.map((preset) => {
          const isActive = preset.key === activePreset.key;
          return (
            <button
              key={preset.key}
              type="button"
              className={`lp-theme-pill${isActive ? " is-active" : ""}`}
              aria-pressed={isActive}
              onClick={() => setThemeKey(preset.key)}
            >
              <span
                className="lp-theme-swatch"
                style={{
                  backgroundColor: preset.colors.bg,
                  borderColor: preset.colors.accent,
                }}
                aria-hidden="true"
              >
                <span style={{ backgroundColor: preset.colors.accent }} />
              </span>
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      <article
        ref={ticketRef}
        className="lp-ticket"
        style={ticketStyle(activePreset)}
        aria-label="Contoh tiket undangan Rangga dan Ayu"
      >
        <div className="lp-ticket-head">
          <span>Boarding pass</span>
          <span>Undangan pribadi</span>
        </div>

        <div className="lp-route">
          <div>
            <span className="bp-label">Mempelai pria</span>
            <p>Rangga</p>
          </div>
          <div className="lp-route-mid" aria-hidden="true">
            <span>&amp;</span>
          </div>
          <div>
            <span className="bp-label">Mempelai wanita</span>
            <p>Ayu</p>
          </div>
        </div>

        <div className="lp-passenger">
          <span className="bp-label">Tamu undangan</span>
          <strong>Bapak Budi Santoso</strong>
        </div>

        <div className="lp-fields">
          <div>
            <span className="bp-label">Tanggal</span>
            <strong>29 Januari 2027</strong>
          </div>
          <div>
            <span className="bp-label">Lokasi</span>
            <strong>Balai Kartini</strong>
          </div>
          <div>
            <span className="bp-label">Acara</span>
            <strong>Akad &amp; Resepsi</strong>
          </div>
          <div>
            <span className="bp-label">Kursi</span>
            <strong>2 orang</strong>
          </div>
        </div>

        <div className="lp-stub">
          <span className="bp-label">Undangan pernikahan</span>
          <Link href="/demo-undangan/budi-santoso" className="bp-button">
            Buka undangan
          </Link>
          <p className="lp-stub-note">Data ilustrasi · demo Rangga &amp; Ayu</p>
        </div>
      </article>
    </div>
  );
}
