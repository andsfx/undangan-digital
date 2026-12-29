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

type StampShape = "rect" | "oval" | "circle" | "octagon";

const STAMP_SHAPES: StampShape[] = ["rect", "oval", "circle", "octagon"];
const STAMP_STAGES = ["PERTEMUAN", "MENJALIN", "LAMARAN", "MENIKAH"];

function VisaStampSvg({
  shape,
  labelTop,
  labelBottom,
}: {
  shape: StampShape;
  labelTop: string;
  labelBottom: string;
}) {
  return (
    <svg
      viewBox="0 0 88 68"
      width="88"
      height="68"
      style={{ display: "block", overflow: "visible" }}
      aria-hidden="true"
    >
      {shape === "oval" ? (
        <>
          <ellipse cx="44" cy="34" rx="38" ry="24" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <ellipse cx="44" cy="34" rx="32" ry="18" fill="none" stroke="currentColor" strokeWidth="0.9" strokeDasharray="3 2" />
        </>
      ) : shape === "circle" ? (
        <>
          <circle cx="44" cy="34" r="28" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="44" cy="34" r="22" fill="none" stroke="currentColor" strokeWidth="0.9" strokeDasharray="3 2" />
        </>
      ) : shape === "octagon" ? (
        <>
          <polygon points="24,8 64,8 82,24 82,44 64,60 24,60 6,44 6,24" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <polygon points="27,13 61,13 76,26 76,42 61,55 27,55 12,42 12,26" fill="none" stroke="currentColor" strokeWidth="0.9" strokeDasharray="3 2" />
        </>
      ) : (
        <>
          <rect x="6" y="10" width="76" height="48" rx="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <rect x="11" y="15" width="66" height="38" rx="3" fill="none" stroke="currentColor" strokeWidth="0.9" strokeDasharray="3 2" />
        </>
      )}
      <text
        x="44"
        y="32"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="JetBrains Mono, monospace"
        fontSize="7.8"
        fontWeight="700"
        letterSpacing="0.5"
      >
        {labelTop}
      </text>
      <text
        x="44"
        y="45"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="JetBrains Mono, monospace"
        fontSize="10"
        fontWeight="700"
      >
        {labelBottom}
      </text>
    </svg>
  );
}

function parseStoryItem(item: MediaItem, index: number, total: number) {
  const raw = item.caption?.trim() ?? "";
  // Format opsional: "2021 · Pertemuan Pertama — Deskripsi kisah..."
  const match = raw.match(/^(\d{4})\s*[·•-]\s*([^—\n]+?)\s*(?:—|--)\s*([\s\S]+)$/);
  const year = match ? match[1] : null;
  const title = match ? match[2].trim() : `Kisah ${index + 1} dari ${total}`;
  const description = match ? match[3].trim() : raw;
  const stage = STAMP_STAGES[index % STAMP_STAGES.length];
  const labelBottom = year ?? String(index + 1).padStart(2, "0");
  const code = `STEMPEL ${String(index + 1).padStart(2, "0")}${year ? ` · ${year}` : ""} · ${stage}`;
  return {
    shape: STAMP_SHAPES[index % STAMP_SHAPES.length],
    stage,
    labelBottom,
    title,
    shortLabel: match ? match[2].trim() : `Stempel ${index + 1}`,
    description,
    code,
  };
}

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
        const activeStamp = activeTab?.querySelector<HTMLElement>(".bw-visa-stamp-wrap");
        const activePanel = section.querySelector<HTMLElement>(
          `#${CSS.escape(`${id}-panel-${activeIndex}`)} .bw-stamp-log`,
        );

        // Hentakan cap tinta paspor pada stempel yang baru dipilih.
        if (activeStamp) {
          const baseRot = activeIndex % 2 === 0 ? -4 : 3;
          gsap
            .timeline({ overwrite: true })
            .fromTo(
              activeStamp,
              { scale: 1.38, rotation: baseRot - 8, opacity: 0.55 },
              { scale: 0.93, rotation: baseRot, opacity: 1, duration: 0.16, ease: "power4.in" },
            )
            .to(activeStamp, {
              scale: 1,
              rotation: baseRot,
              duration: 0.2,
              ease: "back.out(2.2)",
              clearProps: "opacity",
            });
        } else if (activeTab) {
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

  const parsedItems = items.map((item, index) => ({
    item,
    meta: parseStoryItem(item, index, items.length),
  }));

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
          <span className="bw-sec-kicker"><span>Stempel perjalanan kami</span></span>
          {items.length > 1 ? <span className="bw-sec-meta">Ketuk stempel untuk membaca kisah</span> : null}
        </div>

        <div
          className={`bw-stamps-grid${items.length === 1 ? " is-single" : ""}`}
          style={
            items.length > 1 && items.length < 4
              ? { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }
              : undefined
          }
          role="tablist"
          aria-label="Stempel paspor kisah perjalanan kami"
          onKeyDown={navigateTabs}
        >
          {parsedItems.map(({ item, meta }, index) => {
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
                <div
                  className="bw-visa-stamp-wrap"
                  style={{ transform: index % 2 === 0 ? "rotate(-4deg)" : "rotate(3deg)" }}
                >
                  <VisaStampSvg
                    shape={meta.shape}
                    labelTop={meta.stage}
                    labelBottom={meta.labelBottom}
                  />
                </div>
                <span className="bw-sans bw-stamp-btn-label">{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {parsedItems.map(({ item, meta }, index) => (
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
                      alt={meta.description ? "" : `Foto perjalanan kami, bagian ${index + 1}`}
                      width={item.width ?? 900}
                      height={item.height ?? 1125}
                      unoptimized
                    />
                  </div>
                ) : null}
                <div>
                  <div className="bw-stamp-log-head">
                    <span className="bw-mono bw-stamp-code-pill">
                      <span className="bw-stamp-dot" aria-hidden="true" />
                      <span>{meta.code}</span>
                    </span>
                  </div>
                  <h3
                    className="bw-serif"
                    style={{ margin: "0 0 10px", fontSize: "clamp(24px, 3.2cqi, 30px)", fontWeight: 600, lineHeight: 1.15, color: "var(--bw-ink)" }}
                  >
                    {meta.title}
                  </h3>
                  {meta.description ? (
                    <p className="bw-sans" style={{ margin: 0, fontSize: "14px", lineHeight: 1.72, color: "var(--bw-muted)" }}>
                      {meta.description}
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
