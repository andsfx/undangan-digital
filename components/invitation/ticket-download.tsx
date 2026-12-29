"use client";

import { useRef, useState } from "react";
import { barcodeWidths, boardingCode } from "./barcode";
import { ticketFileName, ticketLines, type TicketFields } from "@/lib/invitation/ticket";

/**
 * E-tiket PNG digambar di canvas, bukan lewat `<canvas>` tersembunyi di DOM,
 * karena tiket di layar memakai clamp()/media query yang tidak bisa disalin
 * dengan andal. Palet diambil dari variabel tema aktif supaya hasil unduhan
 * tetap sewarna undangan tamu.
 */

const WIDTH = 720;
const HEIGHT = 1120;
const SCALE = 2;
const PAD = 56;

interface Palette {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
}

function readPalette(element: HTMLElement | null): Palette {
  const fallback: Palette = {
    bg: "#f6f1e7",
    surface: "#fffdf8",
    text: "#1c1a17",
    muted: "#6f6659",
    accent: "#8a6a3f",
  };
  if (!element) return fallback;
  const style = getComputedStyle(element);
  const read = (name: string, fallbackValue: string) =>
    style.getPropertyValue(name).trim() || fallbackValue;
  return {
    bg: read("--c-bg", fallback.bg),
    surface: read("--c-surface", fallback.surface),
    text: read("--c-text", fallback.text),
    muted: read("--c-muted", fallback.muted),
    accent: read("--c-accent-text", fallback.accent),
  };
}

/** Kecilkan font sebelum batas lebar canvas diterapkan pada teks lengkap. */
function fitFont(
  ctx: CanvasRenderingContext2D,
  value: string,
  maxWidth: number,
  size: number,
  weight = "600",
  family = "Georgia, 'Times New Roman', serif",
): number {
  let current = size;
  while (current > 18) {
    ctx.font = `${weight} ${current}px ${family}`;
    if (ctx.measureText(value).width <= maxWidth) break;
    current -= 2;
  }
  ctx.font = `${weight} ${current}px ${family}`;
  return current;
}

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawTicket(canvas: HTMLCanvasElement, fields: TicketFields, palette: Palette): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak tersedia");

  canvas.width = WIDTH * SCALE;
  canvas.height = HEIGHT * SCALE;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Kartu tiket
  const cardX = PAD;
  const cardY = PAD;
  const cardW = WIDTH - PAD * 2;
  const cardH = HEIGHT - PAD * 2;
  panel(ctx, cardX, cardY, cardW, cardH, 22);
  ctx.fillStyle = palette.surface;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = palette.accent;
  ctx.stroke();

  const innerX = cardX + 44;
  const innerW = cardW - 88;

  ctx.fillStyle = palette.muted;
  ctx.font = "500 12px ui-monospace, 'SFMono-Regular', monospace";
  ctx.textAlign = "left";
  ctx.fillText("E-TIKET PERNIKAHAN", innerX, cardY + 52);
  ctx.textAlign = "right";
  ctx.fillText("UNDANGAN PRIBADI", innerX + innerW, cardY + 52);

  ctx.strokeStyle = palette.accent;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.moveTo(innerX, cardY + 72);
  ctx.lineTo(innerX + innerW, cardY + 72);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Nama mempelai
  const [first, second = ""] = fields.coupleLabel.split(/\s*&\s*/);
  ctx.textAlign = "left";
  ctx.fillStyle = palette.text;
  fitFont(ctx, first, innerW, 54);
  ctx.fillText(first, innerX, cardY + 138, innerW);
  if (second) {
    ctx.fillStyle = palette.accent;
    ctx.font = "500 32px Georgia, serif";
    ctx.fillText("&", innerX, cardY + 182);
    ctx.fillStyle = palette.text;
    fitFont(ctx, second, innerW - 40, 54);
    ctx.fillText(second, innerX + 40, cardY + 182, innerW - 40);
  }

  ctx.fillStyle = palette.muted;
  ctx.font = "italic 400 18px Georgia, serif";
  ctx.fillText("tujuan akhir: hari bahagia kami", innerX, cardY + 226);

  // Blok tamu
  ctx.fillStyle = palette.muted;
  ctx.font = "500 11px ui-monospace, 'SFMono-Regular', monospace";
  ctx.fillText("KEPADA", innerX, cardY + 282);
  ctx.fillStyle = palette.text;
  fitFont(ctx, fields.guestLabel, innerW, 30, "600");
  ctx.fillText(fields.guestLabel, innerX, cardY + 316, innerW);

  // Baris rincian dua kolom
  const lines = ticketLines(fields);
  const cellW = innerW / 2;
  lines.forEach((line, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const x = innerX + column * cellW;
    const y = cardY + 382 + row * 84;
    ctx.fillStyle = palette.muted;
    ctx.font = "500 11px ui-monospace, 'SFMono-Regular', monospace";
    ctx.fillText(line.label.toUpperCase(), x, y);
    ctx.fillStyle = palette.text;
    fitFont(ctx, line.value, cellW - 24, 20, "600", "system-ui, -apple-system, sans-serif");
    ctx.fillText(line.value, x, y + 28, cellW - 24);
  });

  // Perforasi
  const perfY = cardY + 650;
  ctx.save();
  ctx.strokeStyle = palette.accent;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(cardX, perfY);
  ctx.lineTo(cardX + cardW, perfY);
  ctx.stroke();
  ctx.restore();

  // Sobekan bawah: barcode + kode
  ctx.fillStyle = palette.muted;
  ctx.font = "500 11px ui-monospace, 'SFMono-Regular', monospace";
  ctx.textAlign = "center";
  ctx.fillText("LEMBAR UNDANGAN", cardX + cardW / 2, perfY + 56);

  const widths = barcodeWidths(fields.code, 44);
  const barTotal = widths.reduce((sum, value) => sum + value + 1, 0);
  let barX = cardX + (cardW - barTotal) / 2;
  const barY = perfY + 88;
  const barH = 88;
  ctx.fillStyle = palette.text;
  for (const width of widths) {
    ctx.fillRect(barX, barY, width, barH);
    barX += width + 1;
  }

  ctx.fillStyle = palette.muted;
  ctx.font = "500 13px ui-monospace, 'SFMono-Regular', monospace";
  ctx.fillText(boardingCode(fields.code), cardX + cardW / 2, barY + barH + 32);

  ctx.font = "400 12px system-ui, -apple-system, sans-serif";
  ctx.fillText("Simpan tiket ini sebagai pengingat jadwal acara.", cardX + cardW / 2, barY + barH + 62);
}

export function TicketDownload({ fields }: { fields: TicketFields }) {
  const holderRef = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");

  async function download() {
    if (state === "saving") return;
    setState("saving");
    try {
      const palette = readPalette(holderRef.current?.closest<HTMLElement>(".inv-shell") ?? null);
      const canvas = document.createElement("canvas");
      drawTicket(canvas, fields, palette);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Canvas kosong");

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = ticketFileName(fields.coupleLabel, fields.guestLabel);
      document.body.append(link);
      link.click();
      link.remove();
      // Beri waktu browser memulai unduhan sebelum URL dicabut.
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  return (
    <span ref={holderRef} className="inv-cover__ticket-save">
      <button
        type="button"
        className="inv-button inv-button--ghost inv-cover__save"
        onClick={() => void download()}
        disabled={state === "saving"}
      >
        {state === "saving" ? "Menyiapkan tiket…" : "Simpan e-tiket"}
      </button>
      {state === "failed" ? (
        <span className="inv-cover__hint inv-cover__hint--error" role="alert">
          Tiket gagal dibuat. Coba lagi sebentar.
        </span>
      ) : null}
    </span>
  );
}
