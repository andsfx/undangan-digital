"use client";

import Image from "next/image";
import { useState } from "react";
import { ksuAnim } from "@/lib/invitation/flight";
import type { InvitationPageData } from "@/lib/invitation/types";

const STAMP_CODES = ["CHECK-IN", "CRUISING", "APPROACH", "CLEARED"];

export function StorySection({ data }: { data: InvitationPageData }) {
  const items = data.media.filter((item) => item.kind === "story" && item.url);
  const [activeIndex, setActiveIndex] = useState(0);

  if (items.length === 0) return null;
  const current = items[activeIndex] ?? items[0];

  return (
    <section className="bw-section-wrap" id="story" data-section="story">
      <div className="bw-section-inner">
        <div className="bw-sec-head">
          <span className="bw-sec-kicker">
            <strong>05</strong>/<span>PASSPORT VISA STAMPS</span>
          </span>
          <span className="bw-sec-meta">KETUK STEMPEL UNTUK BACA LOG</span>
        </div>

        <div className="bw-stamps-grid" role="tablist" aria-label="Tahapan kisah kami">
          {items.map((item, index) => {
            const code = STAMP_CODES[index % STAMP_CODES.length];
            const active = index === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`bw-stamp-btn${active ? " is-active" : ""}`}
                onClick={() => setActiveIndex(index)}
              >
                <span className="bw-mono" style={{ fontSize: "9.5px", fontWeight: 700, letterSpacing: "0.16em" }}>
                  STAMP {String(index + 1).padStart(2, "0")} • {code}
                </span>
                <span className="bw-serif" style={{ fontSize: "19px", fontWeight: 600, color: "var(--bw-ink)" }}>
                  Babak {index + 1}
                </span>
              </button>
            );
          })}
        </div>

        <article className={`bw-card bw-stamp-log${current.url ? "" : " bw-stamp-log--text-only"}`}>
          {current.url ? (
            <div className="bw-stamp-photo">
              <Image
                src={current.url}
                alt={current.caption ?? `Kisah perjalanan ${activeIndex + 1}`}
                width={current.width ?? 900}
                height={current.height ?? 1125}
                sizes="(max-width: 760px) 100vw, 240px"
              />
            </div>
          ) : null}

          <div>
            <div className="bw-stamp-log-head">
              <span className="bw-mono" style={{ fontSize: "10px", fontWeight: 700, letterSpacing: "0.16em", color: "var(--bw-accent-text)" }}>
                STAMP {String(activeIndex + 1).padStart(2, "0")} • {STAMP_CODES[activeIndex % STAMP_CODES.length]}
              </span>
              <span className="bw-stamp-code-pill bw-mono" {...ksuAnim("fade-right", 160)}>
                FLIGHT LOG
              </span>
            </div>

            <h3
              className="bw-serif"
              {...ksuAnim("fade-up", 200, {
                margin: "0 0 10px",
                fontSize: "30px",
                fontWeight: 600,
                lineHeight: 1.15,
                color: "var(--bw-ink)",
              })}
            >
              Kisah Perjalanan #{activeIndex + 1}
            </h3>

            <p
              className="bw-sans"
              {...ksuAnim("fade-up", 240, {
                margin: 0,
                fontSize: "14px",
                lineHeight: 1.7,
                color: "var(--bw-muted)",
              })}
            >
              {current.caption ?? "Momen berharga dalam perjalanan kami menuju hari bahagia."}
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}
