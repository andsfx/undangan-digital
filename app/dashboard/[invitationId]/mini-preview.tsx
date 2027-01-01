"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PREVIEW_REFRESH_EVENT } from "@/lib/dashboard/preview-sync";

type MiniPreviewMode = "contoh" | "umum";

const PHONE_VIEWPORT_WIDTH = 390;
const PHONE_VIEWPORT_HEIGHT = 680;

function MiniPreviewPhone({ src }: { src: string }) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [ready, setReady] = useState(false);
  const loading = !ready || viewportWidth === 0;

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setViewportWidth(entry.contentRect.width);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className="w-full min-w-0 max-w-[330px] rounded-[32px] border border-[var(--bp-deep-2)] bg-[var(--bp-deep)] p-2 shadow-[var(--bp-card-shadow)]">
        <div
          className="mx-auto mb-1.5 h-1.5 w-14 rounded-full bg-white/20"
          aria-hidden="true"
        />
        <div
          ref={viewportRef}
          role="group"
          aria-label="Layar pratinjau interaktif"
          aria-busy={loading}
          className="relative w-full overflow-hidden rounded-[22px] bg-[var(--bp-paper)]"
          style={{ aspectRatio: `${PHONE_VIEWPORT_WIDTH} / ${PHONE_VIEWPORT_HEIGHT}` }}
        >
          {loading ? (
            <div
              aria-hidden="true"
              className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--bp-paper)] px-4 text-center text-xs font-medium text-[var(--bp-muted)]"
            >
              Memuat pratinjau…
            </div>
          ) : null}
          <iframe
            src={src}
            title="Pratinjau mini undangan digital"
            width={PHONE_VIEWPORT_WIDTH}
            height={PHONE_VIEWPORT_HEIGHT}
            inert={loading}
            tabIndex={loading ? -1 : 0}
            aria-hidden={loading}
            onLoad={() => setReady(true)}
            className="absolute inset-0 block max-w-none origin-top-left border-0"
            style={{
              width: `${PHONE_VIEWPORT_WIDTH}px`,
              height: `${PHONE_VIEWPORT_HEIGHT}px`,
              transform: `scale(${viewportWidth / PHONE_VIEWPORT_WIDTH})`,
              visibility: loading ? "hidden" : "visible",
              pointerEvents: loading ? "none" : "auto",
            }}
          />
        </div>
      </div>
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {loading ? "Memuat pratinjau mini undangan." : "Pratinjau mini siap digunakan."}
      </p>
    </>
  );
}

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
  const [skipCover, setSkipCover] = useState(defaultSkipCover);

  const reload = useCallback(() => {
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
    <section aria-label="Pratinjau mini undangan" className="bp-ticket-card min-w-0 overflow-hidden">
      <div className="bp-ticket-head-bar">
        <div className="min-w-0">
          <p className="bp-label bp-label--light">Pratinjau mini</p>
          <p className="text-xs text-[var(--bp-light)]">Tampilan HP 390px</p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={reload}
            aria-label="Muat ulang pratinjau mini"
            className="bp-button bp-button--ghost-light bp-button--sm"
          >
            Muat ulang
          </button>
          {onHide ? (
            <button
              type="button"
              onClick={onHide}
              aria-label="Sembunyikan pratinjau mini"
              className="bp-button bp-button--ghost-light bp-button--sm"
            >
              Tutup
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bp-line)] px-4 py-2.5">
        <div role="group" aria-label="Mode pratinjau" className="bp-seg">
          <button
            type="button"
            aria-pressed={mode === "contoh"}
            onClick={() => {
              if (mode === "contoh") return;
              setMode("contoh");
            }}
            className="bp-seg-btn"
          >
            Tamu contoh
          </button>
          <button
            type="button"
            aria-pressed={mode === "umum"}
            onClick={() => {
              if (mode === "umum") return;
              setMode("umum");
            }}
            className="bp-seg-btn"
          >
            Umum
          </button>
        </div>

        <Link
          href={fullPreviewHref}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center text-xs font-medium text-[var(--bp-gold-text)] underline underline-offset-4 hover:text-[var(--bp-ink)]"
        >
          Layar penuh
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bp-line)] px-4 py-2">
        <div role="group" aria-label="Mulai pratinjau dari" className="bp-seg">
          <button
            type="button"
            aria-pressed={!skipCover}
            onClick={() => {
              if (!skipCover) return;
              setSkipCover(false);
            }}
            className="bp-seg-btn"
          >
            Cover
          </button>
          <button
            type="button"
            aria-pressed={skipCover}
            onClick={() => {
              if (skipCover) return;
              setSkipCover(true);
            }}
            className="bp-seg-btn"
          >
            Isi
          </button>
        </div>
        <span className="font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.1em] text-[var(--bp-muted)]">
          {skipCover ? "Langsung isi" : "Mulai cover"}
        </span>
      </div>

      <div className="flex flex-col items-center bg-[var(--bp-stub)]/45 p-3 sm:p-4">
        <MiniPreviewPhone key={embedSrc} src={embedSrc} />
        <p className="mt-2.5 text-center text-[11px] leading-snug text-[var(--bp-muted)]">
          Pratinjau interaktif undangan asli. Otomatis diperbarui setelah perubahan disimpan.
        </p>
      </div>
    </section>
  );
}
