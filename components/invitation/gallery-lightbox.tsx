"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

export interface GalleryLightboxItem {
  id: string;
  url: string;
  caption: string | null;
  width: number | null;
  height: number | null;
}

export function GalleryLightbox({ items }: { items: GalleryLightboxItem[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const touchStartX = useRef<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const close = useCallback(() => setActiveIndex(null), []);
  const prev = useCallback(() => {
    setActiveIndex((current) =>
      current === null ? null : (current - 1 + items.length) % items.length,
    );
  }, [items.length]);
  const next = useCallback(() => {
    setActiveIndex((current) =>
      current === null ? null : (current + 1) % items.length,
    );
  }, [items.length]);

  useEffect(() => {
    if (activeIndex === null) return;
    closeButtonRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
      else if (event.key === "ArrowLeft") prev();
      else if (event.key === "ArrowRight") next();
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeIndex, close, next, prev]);

  const activeItem = activeIndex !== null ? items[activeIndex] ?? null : null;

  return (
    <>
      <div className="inv-gallery__grid">
        {items.map((item, index) => (
          <figure className="inv-gallery__item" key={item.id}>
            <button
              type="button"
              className="inv-gallery__trigger"
              onClick={() => setActiveIndex(index)}
              aria-label={
                item.caption
                  ? `Perbesar foto: ${item.caption}`
                  : `Perbesar foto galeri ${index + 1}`
              }
            >
              <Image
                className="inv-gallery__image"
                src={item.url}
                alt={item.caption ?? ""}
                width={item.width ?? 900}
                height={item.height ?? 1200}
                sizes="(max-width: 720px) 45vw, 190px"
              />
            </button>
            {item.caption ? (
              <figcaption className="inv-gallery__caption">{item.caption}</figcaption>
            ) : null}
          </figure>
        ))}
      </div>

      {activeItem && activeIndex !== null ? (
        <div
          className="inv-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau foto galeri"
          onClick={close}
          onTouchStart={(event) => {
            touchStartX.current = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            const start = touchStartX.current;
            const end = event.changedTouches[0]?.clientX ?? null;
            touchStartX.current = null;
            if (start === null || end === null) return;
            const delta = end - start;
            if (Math.abs(delta) < 40) return;
            if (delta > 0) prev();
            else next();
          }}
        >
          <div className="inv-lightbox__panel" onClick={(event) => event.stopPropagation()}>
            <div className="inv-lightbox__bar">
              <span className="inv-lightbox__count">
                {activeIndex + 1} / {items.length}
              </span>
              <button
                ref={closeButtonRef}
                type="button"
                className="inv-lightbox__btn"
                onClick={close}
                aria-label="Tutup galeri"
              >
                Tutup
              </button>
            </div>

            <div className="inv-lightbox__stage">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeItem.url}
                alt={activeItem.caption ?? `Foto galeri ${activeIndex + 1}`}
                className="inv-lightbox__image"
              />
            </div>

            <div className="inv-lightbox__foot">
              <p className="inv-lightbox__caption">{activeItem.caption ?? ""}</p>
              {items.length > 1 ? (
                <div className="inv-lightbox__nav">
                  <button
                    type="button"
                    className="inv-lightbox__btn"
                    onClick={prev}
                    aria-label="Foto sebelumnya"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    className="inv-lightbox__btn"
                    onClick={next}
                    aria-label="Foto berikutnya"
                  >
                    Berikutnya
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
