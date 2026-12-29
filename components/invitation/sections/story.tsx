"use client";

import Image from "next/image";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import {
  CLEAR_PROPS,
  gsap,
  prefersReducedMotion,
  refreshBoardingTriggers,
  useGSAP,
} from "@/components/invitation/boarding-motion";
import type { MediaItem } from "@/lib/invitation/types";

export function StorySection({ items }: { items: MediaItem[] }) {
  const [selected, setSelected] = useState(0);
  const sectionRef = useRef<HTMLElement>(null);
  const prevIndexRef = useRef<number | null>(null);
  const id = useId();

  const activeIndex = Math.min(selected, Math.max(items.length - 1, 0));

  useGSAP(
    () => {
      const previous = prevIndexRef.current;
      prevIndexRef.current = activeIndex;
      if (previous === null || previous === activeIndex) return;

      const section = sectionRef.current;
      if (!section) return;

      if (!prefersReducedMotion()) {
        const direction = activeIndex > previous ? 1 : -1;
        const activeTab = section.querySelector<HTMLElement>(`#${CSS.escape(`${id}-tab-${activeIndex}`)}`);
        const activePanel = section.querySelector<HTMLElement>(
          `#${CSS.escape(`${id}-panel-${activeIndex}`)} .bw-stamp-log`,
        );

        if (activeTab) {
          gsap.fromTo(
            activeTab,
            { scale: 0.94 },
            { scale: 1, duration: 0.24, ease: "back.out(1.6)", clearProps: "transform", overwrite: true },
          );
        }

        if (activePanel) {
          gsap.fromTo(
            activePanel,
            { x: direction * 16, opacity: 0 },
            {
              x: 0,
              opacity: 1,
              duration: 0.32,
              ease: "power2.out",
              clearProps: CLEAR_PROPS,
              overwrite: true,
            },
          );
        }
      }

      refreshBoardingTriggers();
    },
    { scope: sectionRef, dependencies: [activeIndex] },
  );

  if (items.length === 0) return null;

  function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let next: number;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowUp":
        next = (activeIndex + items.length - 1) % items.length;
        break;
      case "ArrowRight":
      case "ArrowDown":
        next = (activeIndex + 1) % items.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = items.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setSelected(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  }

  return (
    <section ref={sectionRef} className="bw-section-wrap" id="story" data-section="story">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker"><span>Perjalanan kami</span></span>
          {items.length > 1 ? <span className="bw-sec-meta">Pilih stempel untuk membaca kisahnya</span> : null}
        </div>

        <div className="bw-stamps-grid" role="tablist" aria-label="Kisah perjalanan kami" onKeyDown={navigateTabs}>
          {items.map((item, index) => {
            const active = index === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`${id}-tab-${index}`}
                aria-controls={`${id}-panel-${index}`}
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                className={`bw-stamp-btn${active ? " is-active" : ""}`}
                onClick={() => setSelected(index)}
              >
                <span className="bw-serif" style={{ fontSize: "19px", fontWeight: 600 }}>
                  Stempel {index + 1}
                </span>
              </button>
            );
          })}
        </div>

        {items.map((item, index) => (
          <div
            key={item.id}
            role="tabpanel"
            id={`${id}-panel-${index}`}
            aria-labelledby={`${id}-tab-${index}`}
            hidden={index !== activeIndex}
            tabIndex={index === activeIndex ? 0 : -1}
          >
            {index === activeIndex ? (
              <article className={`bw-card bw-stamp-log${item.url ? "" : " bw-stamp-log--text-only"}`}>
                {item.url ? (
                  <div className="bw-stamp-photo">
                    <Image
                      src={item.url}
                      alt={item.caption ? "" : `Foto perjalanan kami, bagian ${index + 1}`}
                      width={item.width ?? 900}
                      height={item.height ?? 1125}
                      unoptimized
                    />
                  </div>
                ) : null}
                <div>
                  <h3
                    className="bw-serif"
                    style={{ margin: "0 0 10px", fontSize: "30px", fontWeight: 600, lineHeight: 1.15, color: "var(--bw-ink)" }}
                  >
                    Kisah {index + 1} dari {items.length}
                  </h3>
                  {item.caption ? (
                    <p className="bw-sans" style={{ margin: 0, fontSize: "14px", lineHeight: 1.7, color: "var(--bw-muted)" }}>
                      {item.caption}
                    </p>
                  ) : null}
                </div>
              </article>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
