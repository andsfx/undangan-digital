"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type Touch } from "react";
import { CLEAR_PROPS, gsap, prefersReducedMotion, useGSAP } from "./boarding-motion";

export interface GalleryLightboxItem {
  id: string;
  url: string;
  caption: string | null;
  width: number | null;
  height: number | null;
}

function GalleryImage({
  item,
  preview = false,
  onFailure,
}: {
  item: GalleryLightboxItem;
  preview?: boolean;
  onFailure: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const signed = /^https?:\/\/[^/]+\/storage\/v1\/object\/sign\/invitation-media\//.test(item.url);

  return (
    <>
      {!loaded && <span className="inv-gallery__message">Memuat foto...</span>}
      <Image
        className={preview ? "inv-lightbox__image" : "inv-gallery__image"}
        src={item.url}
        alt={preview ? item.caption ?? "Foto galeri" : ""}
        {...(item.width && item.height
          ? { width: item.width, height: item.height }
          : { fill: true })}
        unoptimized={signed}
        sizes={preview ? "(max-width: 852px) 100vw, 820px" : "(max-width: 480px) 100vw, 320px"}
        loading={preview ? "eager" : "lazy"}
        onLoad={() => setLoaded(true)}
        onErrorCapture={onFailure}
        ref={(image) => {
          // Tangkap kegagalan sebelum hidrasi tanpa memicu permintaan ulang dari onError Next.
          if (image?.complete && !image.naturalWidth) onFailure();
        }}
      />
    </>
  );
}

export function GalleryLightbox({ items }: { items: GalleryLightboxItem[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const touchStart = useRef<Touch | null>(null);
  const backdropPress = useRef(false);
  const slideDirRef = useRef<number>(0);
  const activeItem = activeIndex !== null ? items[activeIndex] : null;
  const open = Boolean(activeItem);

  useLayoutEffect(() => {
    if (open) dialogRef.current?.showModal();
  }, [open]);

  // Entrance dialog saat dibuka.
  useGSAP(
    () => {
      if (!open || prefersReducedMotion() || !dialogRef.current) return;
      const panel = dialogRef.current.querySelector<HTMLElement>(".inv-lightbox__panel");
      if (!panel) return;
      gsap.fromTo(
        panel,
        { scale: 0.96, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.25, ease: "power2.out", clearProps: CLEAR_PROPS },
      );
    },
    { scope: dialogRef, dependencies: [open] },
  );

  // Transisi cross-slide searah saat berpindah foto di dalam lightbox.
  useGSAP(
    () => {
      const dir = slideDirRef.current;
      slideDirRef.current = 0;
      if (!open || dir === 0 || prefersReducedMotion() || !dialogRef.current) return;
      const stage = dialogRef.current.querySelector<HTMLElement>(".inv-lightbox__stage");
      if (!stage) return;
      gsap.fromTo(
        stage,
        { x: dir * 24, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.25, ease: "power2.out", clearProps: CLEAR_PROPS, overwrite: true },
      );
    },
    { scope: dialogRef, dependencies: [activeIndex] },
  );

  function markFailed(url: string) {
    setFailed((current) => current.has(url) ? current : new Set(current).add(url));
  }

  function move(step: number) {
    if (items.length < 2) return;
    slideDirRef.current = step;
    setActiveIndex((index) => index === null ? null : (index + step + items.length) % items.length);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    }
  }

  return (
    <>
      <div className="inv-gallery__grid">
        {items.map((item, index) => (
          <figure className="inv-gallery__item" key={item.id}>
            <button
              type="button"
              className="inv-gallery__trigger"
              onClick={(event) => {
                if (failed.has(item.url)) return;
                triggerRef.current = event.currentTarget;
                slideDirRef.current = 0;
                setActiveIndex(index);
              }}
              aria-haspopup="dialog"
              aria-disabled={failed.has(item.url)}
              aria-label={failed.has(item.url)
                ? `Foto ${index + 1} tidak dapat dimuat`
                : `Perbesar foto ${index + 1}${item.caption ? `: ${item.caption}` : ""}`}
            >
              {failed.has(item.url) ? (
                <span className="inv-gallery__message">Foto tidak dapat dimuat.</span>
              ) : (
                <GalleryImage key={item.url} item={item} onFailure={() => markFailed(item.url)} />
              )}
            </button>
            {item.caption ? (
              <figcaption className="inv-gallery__caption">{item.caption}</figcaption>
            ) : null}
          </figure>
        ))}
      </div>

      {activeItem && activeIndex !== null ? (
        <dialog
          ref={dialogRef}
          className="inv-lightbox"
          aria-label="Pratinjau foto galeri"
          onKeyDown={handleKeyDown}
          onClose={() => {
            setActiveIndex(null);
            triggerRef.current?.focus({ preventScroll: true });
          }}
          onPointerDown={(event) => {
            backdropPress.current = event.target === event.currentTarget;
          }}
          onClick={(event) => {
            if (backdropPress.current && event.target === event.currentTarget) event.currentTarget.close();
          }}
        >
          <div className="inv-lightbox__panel">
            <div className="inv-lightbox__bar">
              <span className="inv-lightbox__count" aria-live="polite" aria-atomic="true">
                Foto {activeIndex + 1} dari {items.length}
              </span>
              <button
                type="button"
                className="inv-lightbox__btn"
                onClick={() => dialogRef.current?.close()}
                aria-label="Tutup galeri"
              >
                Tutup
              </button>
            </div>

            <div
              className="inv-lightbox__stage"
              onTouchStart={(event) => {
                touchStart.current = event.touches.length === 1 ? event.touches[0] : null;
              }}
              onTouchCancel={() => { touchStart.current = null; }}
              onTouchEnd={(event) => {
                const start = touchStart.current;
                const end = event.changedTouches[0];
                touchStart.current = null;
                if (!start || !end || event.touches.length) return;
                const dx = end.clientX - start.clientX;
                if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(end.clientY - start.clientY)) {
                  move(dx > 0 ? -1 : 1);
                }
              }}
            >
              {failed.has(activeItem.url) ? (
                <span role="status" className="inv-gallery__message">Foto tidak dapat dimuat.</span>
              ) : (
                <GalleryImage
                  key={activeItem.url}
                  item={activeItem}
                  preview
                  onFailure={() => markFailed(activeItem.url)}
                />
              )}
            </div>

            <div className="inv-lightbox__foot">
              {activeItem.caption && (
                <p
                  className="inv-lightbox__caption"
                  tabIndex={0}
                >
                  {activeItem.caption}
                </p>
              )}
              {items.length > 1 ? (
                <div className="inv-lightbox__nav">
                  <button
                    type="button"
                    className="inv-lightbox__btn"
                    onClick={() => move(-1)}
                    aria-label="Foto sebelumnya"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    className="inv-lightbox__btn"
                    onClick={() => move(1)}
                    aria-label="Foto berikutnya"
                  >
                    Berikutnya
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
