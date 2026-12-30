import Link from "next/link";
import type { CSSProperties } from "react";
import {
  fieldBorderColor,
  readableAccent,
} from "@/lib/invitation/contrast";
import { THEME_PRESETS, type ThemePreset } from "@/lib/invitation/themes";

function ticketStyle(preset: ThemePreset): CSSProperties {
  const { colors } = preset;
  return {
    "--lt-bg": colors.bg,
    "--lt-surface": colors.surface,
    "--lt-text": colors.text,
    "--lt-muted": colors.muted,
    "--lt-accent": readableAccent(colors),
    "--lt-fill": colors.text,
    "--lt-on-fill": colors.surface,
    "--lt-border": fieldBorderColor(colors),
    /* Strip kepala boarding memakai navy terangkat agar kontras terhadap
       latar halaman #0f1e36. */
    "--lt-head-bg": "#172b4a",
    "--lt-head-fg": colors.surface,
    "--lt-head-accent": "#b8965a",
  } as CSSProperties;
}

/**
 * Specimen tiket di Hero memakai tema First Class dari `THEME_PRESETS`
 * agar konsisten dengan undangan publik.
 */
export function HeroTicket() {
  const preset = THEME_PRESETS[0];

  return (
    <div className="lp-specimen" data-theme={preset.key}>
      <article
        className="lp-ticket"
        style={ticketStyle(preset)}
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
