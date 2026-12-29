"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PREVIEW_REFRESH_EVENT } from "@/lib/dashboard/preview-sync";

type MiniPreviewMode = "contoh" | "umum";

const PHONE_VIEWPORT_WIDTH = 390;
const PHONE_VIEWPORT_HEIGHT = 680;

export function MiniPreview({
  invitationId,
  onHide,
  defaultSkipCover = false,
  focusSection,
}: {
  invitationId: string;
  onHide?: () => void;
  defaultSkipCover?: boolean;
  focusSection?: string;
}) {
  const [mode, setMode] = useState<MiniPreviewMode>("contoh");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [skipCover, setSkipCover] = useState(defaultSkipCover);

  const reload = useCallback(() => {
    setLoading(true);
    setRevision((current) => current + 1);
  }, []);

  useEffect(() => {
    const handleRefresh = () => reload();
    window.addEventListener(PREVIEW_REFRESH_EVENT, handleRefresh);
    return () => window.removeEventListener(PREVIEW_REFRESH_EVENT, handleRefresh);
  }, [reload]);

  useEffect(() => {
    setSkipCover(defaultSkipCover);
  }, [defaultSkipCover]);

  // Pindah tab atau ganti mode selalu memuat ulang isi iframe agar posisi
  // section mengikuti konteks tab aktif.
  useEffect(() => {
    setLoading(true);
  }, [focusSection, skipCover]);

  const params = new URLSearchParams({
    embed: "1",
    mode,
    viewport: "hp",
    v: String(revision),
  });
  if (skipCover) {
    params.set("skipCover", "1");
    if (focusSection) params.set("section", focusSection);
  }
  const embedSrc = `/dashboard/${invitationId}/preview?${params.toString()}`;
  const fullPreviewHref = `/dashboard/${invitationId}/preview?mode=${mode}&viewport=hp${
    skipCover ? "&skipCover=1" : ""
  }${skipCover && focusSection ? `&section=${encodeURIComponent(focusSection)}` : ""}`;

  return (
    <section
      aria-label="Pratinjau mini undangan"
      className="bp-panel overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bp-line)] px-4 py-3">
        <div className="min-w-0">
          <p className="bp-label">Pratinjau mini</p>
          <p className="text-xs text-[var(--bp-muted)]">Tampilan HP 390px</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={reload}
            aria-label="Muat ulang pratinjau mini"
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--bp-line-strong)] px-3 text-xs font-medium text-[var(--bp-ink)] transition hover:border-[var(--bp-ink)] hover:bg-[var(--bp-stub)]"
          >
            Muat ulang
          </button>
          {onHide ? (
            <button
              type="button"
              onClick={onHide}
              aria-label="Sembunyikan pratinjau mini"
              className="inline-flex min-h-11 items-center rounded-full border border-[var(--bp-line-strong)] px-3 text-xs font-medium text-[var(--bp-muted)] transition hover:border-[var(--bp-ink)] hover:text-[var(--bp-ink)]"
            >
              Tutup
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bp-line)] bg-[var(--bp-paper)] px-4 py-2">
        <div role="group" aria-label="Mode pratinjau" className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={mode === "contoh"}
            onClick={() => {
              if (mode === "contoh") return;
              setLoading(true);
              setMode("contoh");
            }}
            className={`inline-flex min-h-11 items-center rounded-full px-3 text-xs font-medium transition ${
              mode === "contoh"
                ? "bg-[var(--bp-teal)] text-[var(--bp-paper)]"
                : "text-[var(--bp-muted)] hover:bg-[var(--bp-stub)] hover:text-[var(--bp-ink)]"
            }`}
          >
            Tamu contoh
          </button>
          <button
            type="button"
            aria-pressed={mode === "umum"}
            onClick={() => {
              if (mode === "umum") return;
              setLoading(true);
              setMode("umum");
            }}
            className={`inline-flex min-h-11 items-center rounded-full px-3 text-xs font-medium transition ${
              mode === "umum"
                ? "bg-[var(--bp-teal)] text-[var(--bp-paper)]"
                : "text-[var(--bp-muted)] hover:bg-[var(--bp-stub)] hover:text-[var(--bp-ink)]"
            }`}
          >
            Umum
          </button>
        </div>

        <Link
          href={fullPreviewHref}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center text-xs font-medium text-[var(--bp-teal)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
        >
          Layar penuh
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bp-line)] bg-[var(--bp-paper)] px-4 py-1.5">
        <div role="group" aria-label="Mulai pratinjau dari" className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={!skipCover}
            onClick={() => {
              if (!skipCover) return;
              setLoading(true);
              setSkipCover(false);
            }}
            className={`inline-flex min-h-10 items-center rounded-full px-2.5 text-xs font-medium transition ${
              !skipCover
                ? "text-[var(--bp-ink)] underline decoration-[var(--bp-teal)] decoration-2 underline-offset-4"
                : "text-[var(--bp-muted)] hover:text-[var(--bp-ink)]"
            }`}
          >
            Sampul
          </button>
          <button
            type="button"
            aria-pressed={skipCover}
            onClick={() => {
              if (skipCover) return;
              setLoading(true);
              setSkipCover(true);
            }}
            className={`inline-flex min-h-10 items-center rounded-full px-2.5 text-xs font-medium transition ${
              skipCover
                ? "text-[var(--bp-ink)] underline decoration-[var(--bp-teal)] decoration-2 underline-offset-4"
                : "text-[var(--bp-muted)] hover:text-[var(--bp-ink)]"
            }`}
          >
            Isi
          </button>
        </div>
        <span className="font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.1em] text-[var(--bp-muted)]">
          {skipCover ? "Langsung isi" : "Mulai sampul"}
        </span>
      </div>

      <div className="flex flex-col items-center bg-[var(--bp-stub)]/45 p-3 sm:p-4">
        {/* Bingkai HP proporsional: 280px di layar sempit (<sm), 312px di sm+ */}
        <div className="rounded-[32px] border border-[var(--bp-line-strong)] bg-[var(--bp-deep)] p-2 shadow-sm">
          <div
            className="mx-auto mb-1.5 h-1.5 w-14 rounded-full bg-white/20"
            aria-hidden="true"
          />
          <div className="relative h-[488px] w-[280px] overflow-hidden rounded-[22px] bg-[var(--bp-paper)] sm:h-[544px] sm:w-[312px]">
            {loading ? (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[var(--bp-paper)]/85 text-xs font-medium text-[var(--bp-muted)]"
              >
                Memuat pratinjau…
              </div>
            ) : null}
            <iframe
              key={`${mode}-${skipCover ? `isi-${focusSection ?? "awal"}` : "sampul"}-${revision}`}
              src={embedSrc}
              title="Pratinjau mini undangan digital"
              width={PHONE_VIEWPORT_WIDTH}
              height={PHONE_VIEWPORT_HEIGHT}
              onLoad={() => setLoading(false)}
              className="block origin-top-left border-0 [transform:scale(0.7179487)] sm:[transform:scale(0.8)]"
              style={{
                width: `${PHONE_VIEWPORT_WIDTH}px`,
                height: `${PHONE_VIEWPORT_HEIGHT}px`,
              }}
            />
          </div>
        </div>
        <p className="mt-2.5 text-center text-[11px] leading-snug text-[var(--bp-muted)]">
          Pratinjau interaktif undangan asli. Otomatis diperbarui setelah perubahan disimpan.
        </p>
      </div>
    </section>
  );
}
