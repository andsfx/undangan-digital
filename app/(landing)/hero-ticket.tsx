"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import {
  accentFillColor,
  fieldBorderColor,
  readableAccent,
} from "@/lib/invitation/contrast";
import { THEME_PRESETS, type ThemePreset } from "@/lib/invitation/themes";

function isDarkHex(value: string): boolean {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (!match) return false;
  const number = Number.parseInt(match[1], 16);
  const red = (number >> 16) & 255;
  const green = (number >> 8) & 255;
  const blue = number & 255;
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255 < 0.45;
}

function ticketStyle(preset: ThemePreset): CSSProperties {
  const { colors } = preset;
  const firstClass = preset.key === "editorial-ivory";
  const dark = isDarkHex(colors.bg);
  return {
    "--lt-bg": colors.bg,
    "--lt-surface": colors.surface,
    "--lt-text": colors.text,
    "--lt-muted": colors.muted,
    "--lt-accent": readableAccent(colors),
    /* First Class memakai tinta preset seperti `.bw-btn` di undangan; preset
       lain memakai aksen yang lolos AA. */
    "--lt-fill": firstClass ? colors.text : accentFillColor(colors),
    "--lt-on-fill": colors.surface,
    "--lt-border": fieldBorderColor(colors),
    /* Strip kepala boarding: tinta preset di atas kertas terang, bidang gelap
       preset di atas tiket gelap — sama dengan `.bw-ticket-head-bar`.
       First Class memakai navy terangkat agar strip tidak menyatu dengan
       latar halaman #0f1e36. */
    "--lt-head-bg": firstClass ? "#172b4a" : dark ? colors.bg : colors.text,
    "--lt-head-fg": dark ? colors.text : colors.surface,
    "--lt-head-accent": firstClass ? "#b8965a" : readableAccent(colors),
  } as CSSProperties;
}

/**
 * Specimen tiket di Hero. Warna diambil dari `THEME_PRESETS` yang sama dengan
 * undangan asli, memakai `readableAccent()` dan `accentFillColor()` agar teks
 * serta tombol tiap preset tetap lolos WCAG AA.
 */
export function HeroTicket() {
  const [themeKey, setThemeKey] = useState<string>(THEME_PRESETS[0].key);
  const activePreset =
    THEME_PRESETS.find((preset) => preset.key === themeKey) ?? THEME_PRESETS[0];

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
