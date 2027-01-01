"use client";

import type { RefObject } from "react";
import gsap from "gsap";
import { Draggable } from "gsap/Draggable";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { Flip } from "gsap/Flip";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(
  useGSAP,
  ScrollTrigger,
  Flip,
  ScrollToPlugin,
  DrawSVGPlugin,
  MotionPathPlugin,
  Draggable,
);

export { gsap, Draggable, Flip, ScrollTrigger, useGSAP };

export const MOTION_OK = "(prefers-reduced-motion: no-preference)";
export const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
export const CLEAR_PROPS = "transform,opacity,visibility";

export function prefersReducedMotion(): boolean {
  return typeof window === "undefined" || window.matchMedia(REDUCED_MOTION).matches;
}

let refreshFrame = 0;

/** Memperbarui kalkulasi posisi ScrollTrigger secara ter-debounce setelah perubahan layout. */
export function refreshBoardingTriggers(): void {
  if (typeof window === "undefined") return;
  if (refreshFrame) window.cancelAnimationFrame(refreshFrame);
  refreshFrame = window.requestAnimationFrame(() => {
    refreshFrame = 0;
    ScrollTrigger.refresh();
  });
}

export function scrollBoardingTo({
  contained,
  shell,
  y,
}: {
  contained: boolean;
  shell: HTMLElement | null;
  y: number;
}): void {
  const target = contained ? shell : window;
  if (!target) return;

  if (prefersReducedMotion()) {
    if (contained && shell) {
      shell.scrollTo({ top: y, behavior: "instant" });
    } else {
      window.scrollTo({ top: y, behavior: "instant" });
    }
    return;
  }

  gsap.to(target, {
    scrollTo: { y, autoKill: true },
    duration: 0.6,
    ease: "power2.inOut",
    overwrite: "auto",
  });
}

type RevealEntry = {
  container: Element;
  finish: () => void;
};

interface UseBoardingScrollMotionOptions {
  shellRef: RefObject<HTMLDivElement | null>;
  mainRef: RefObject<HTMLElement | null>;
  navRef: RefObject<HTMLElement | null>;
  quickRef: RefObject<HTMLElement | null>;
  opened: boolean;
  contained: boolean;
  linkedIds: string[];
  onActiveSection: (id: string) => void;
}

function query(selector: string, scope: Element): HTMLElement[] {
  return gsap.utils.toArray<HTMLElement>(selector, scope);
}

/**
 * Orkestrasi gerak tema Boarding Wedding berbasis GSAP.
 * Bahasa gerak: kertas tiket masuk tenang lalu diam, dengan aksen tematik
 * pada sobek tiket, radar penerbangan, dan interaksi fisik (Flip / stempel).
 */
export function useBoardingScrollMotion({
  shellRef,
  mainRef,
  navRef,
  quickRef,
  opened,
  contained,
  linkedIds,
  onActiveSection,
}: UseBoardingScrollMotionOptions): void {
  const linkedKey = linkedIds.join(",");

  useGSAP(
    () => {
      const shell = shellRef.current;
      const main = mainRef.current;
      if (!opened || !shell || !main) return;

      const scroller = contained ? shell : undefined;
      const stickyOffset = () =>
        (navRef.current?.getBoundingClientRect().height ?? 0) +
        (quickRef.current?.getBoundingClientRect().height ?? 0) +
        14;

      const sectionEls = gsap.utils.toArray<HTMLElement>(".bw-section-wrap", main);
      const linkedSet = new Set(linkedKey ? linkedKey.split(",") : []);
      const linkedSections = sectionEls.filter((el) => el.id && linkedSet.has(el.id));

      // Active section spy berjalan pada mode normal maupun reduced-motion.
      for (const section of linkedSections) {
        ScrollTrigger.create({
          trigger: section,
          scroller,
          start: () => `top ${stickyOffset()}px`,
          end: () => `bottom ${stickyOffset()}px`,
          onEnter: () => onActiveSection(section.id),
          onEnterBack: () => onActiveSection(section.id),
        });
      }

      const heroEl = main.querySelector<HTMLElement>("#hero");
      if (heroEl && !linkedSet.has("hero")) {
        ScrollTrigger.create({
          trigger: heroEl,
          scroller,
          start: "top top",
          end: () => `bottom ${stickyOffset()}px`,
          onEnterBack: () => onActiveSection(""),
        });
      }

      const lastLinked = linkedSections.at(-1);
      if (lastLinked) {
        ScrollTrigger.create({
          trigger: main,
          scroller,
          start: "bottom bottom-=4",
          onEnter: () => onActiveSection(lastLinked.id),
        });
      }

      const mm = gsap.matchMedia(shell);

      mm.add(
        {
          motionOk: MOTION_OK,
          isMobile: "(max-width: 767px)",
        },
        (context) => {
          const { motionOk, isMobile } = context.conditions ?? {};
          if (!motionOk) return;

          const dist = isMobile ? 12 : 16;
          const distLg = isMobile ? 15 : 20;
          const staggerBase = isMobile ? 0.05 : 0.06;
          const reveals: RevealEntry[] = [];

          const addReveal = (
            triggerEl: Element,
            build: (tl: gsap.core.Timeline) => void,
            start = "top 85%",
          ) => {
            const tl = gsap.timeline({
              defaults: {
                duration: 0.45,
                ease: "power3.out",
                clearProps: CLEAR_PROPS,
              },
              scrollTrigger: {
                trigger: triggerEl,
                scroller,
                start,
                once: true,
              },
            });
            build(tl);
            // Initialize before another trigger can refresh this once-only timeline.
            tl.scrollTrigger?.refresh();
            reveals.push({
              container: triggerEl,
              finish: () => {
                if (tl.progress() >= 1) return;
                tl.scrollTrigger?.kill(false, true);
                tl.progress(1);
              },
            });
          };

          // 0. Nav bar masuk lembut bersamaan dengan Hero saat undangan baru dibuka.
          const navEls = [navRef.current, quickRef.current].filter(
            (el): el is HTMLElement => Boolean(el),
          );
          if (navEls.length) {
            gsap.from(navEls, {
              y: -10,
              opacity: 0,
              duration: 0.35,
              stagger: 0.05,
              ease: "power3.out",
              clearProps: CLEAR_PROPS,
            });
          }

          // 1. Iterasi seluruh section mengikuti urutan DOM aktual (aman untuk custom sectionOrder).
          for (const section of sectionEls) {
            const kind = section.dataset.section || section.id;

            if (kind === "hero") {
              const heroTl = gsap.timeline({
                defaults: {
                  duration: 0.45,
                  ease: "power3.out",
                  clearProps: CLEAR_PROPS,
                },
              });

              const head = query(".bw-sec-head", section);
              const badge = query(".bw-flight-badge", section);
              const title = query(".bw-hero-title", section);
              const details = query(
                ".bw-hero-date, .bw-hero-sub, .bw-passenger-chip, .bw-hero-actions",
                section,
              );
              const board = query(".bw-solari-board", section);
              const flaps = query(".bw-solari-board .bw-flap-tile", section);

              if (head.length) heroTl.from(head, { y: dist * 0.75, opacity: 0, duration: 0.35 }, 0);
              if (badge.length) heroTl.from(badge, { y: dist * 0.75, opacity: 0, duration: 0.35 }, 0.06);
              if (title.length) heroTl.from(title, { y: distLg, opacity: 0, duration: 0.48 }, 0.12);
              if (details.length) {
                heroTl.from(
                  details,
                  { y: dist, opacity: 0, duration: 0.4, stagger: staggerBase },
                  0.22,
                );
              }
              if (board.length) heroTl.from(board, { y: distLg, opacity: 0, duration: 0.46 }, 0.3);
              if (flaps.length) {
                heroTl.from(
                  flaps,
                  { y: 10, opacity: 0, duration: 0.34, stagger: 0.05 },
                  0.4,
                );
              }

              reveals.push({
                container: section,
                finish: () => {
                  if (heroTl.progress() < 1) heroTl.progress(1);
                },
              });
              continue;
            }

            // Countdown yang berdiri sebagai section terpisah.
            if (!kind && section.querySelector(".bw-solari-board")) {
              addReveal(section, (tl) => {
                const board = query(".bw-solari-board", section);
                const flaps = query(".bw-flap-tile", section);
                if (board.length) tl.from(board, { y: distLg, opacity: 0, duration: 0.46 });
                if (flaps.length) {
                  tl.from(flaps, { y: 10, opacity: 0, duration: 0.34, stagger: 0.05 }, "-=0.25");
                }
              });
              continue;
            }

            if (kind === "quote") {
              addReveal(section, (tl) => {
                const head = query(".bw-sec-head", section);
                const lines = query(".bw-quote-line", section);
                const icon = query(".bw-quote-ornament svg", section);
                const text = query(".bw-quote-text", section);
                const source = query(".bw-quote-source", section);
                if (head.length) tl.from(head, { y: dist * 0.75, opacity: 0, duration: 0.35 });
                if (lines.length) {
                  tl.from(
                    lines,
                    {
                      scaleX: 0,
                      opacity: 0,
                      duration: 0.45,
                      transformOrigin: (index: number) =>
                        index === 0 ? "right center" : "left center",
                    },
                    "-=0.15",
                  );
                }
                if (icon.length) {
                  tl.from(icon, { rotation: -20, scale: 0.88, opacity: 0, duration: 0.45 }, "<");
                }
                if (text.length) tl.from(text, { y: dist, opacity: 0, duration: 0.5 }, "-=0.2");
                if (source.length) tl.from(source, { y: 10, opacity: 0, duration: 0.35 }, "-=0.25");
              });
              continue;
            }

            if (kind === "profiles" || kind === "couple") {
              addReveal(section, (tl) => {
                const head = query(".bw-sec-head", section);
                const cards = query(".bw-passport-card", section);
                const seals = query(".bw-monogram-seal", section);
                if (head.length) tl.from(head, { y: dist * 0.75, opacity: 0, duration: 0.35 });
                if (cards.length) {
                  tl.from(cards, { y: distLg, opacity: 0, duration: 0.48, stagger: 0.1 }, "-=0.18");
                }
                if (seals.length) {
                  tl.from(seals, { scale: 0.94, opacity: 0, duration: 0.35, stagger: 0.1 }, "-=0.28");
                }
              });
              continue;
            }

            if (kind === "events") {
              addReveal(section, (tl) => {
                const head = query(".bw-sec-head", section);
                const cards = query(".bw-stub-card", section);
                if (head.length) tl.from(head, { y: dist * 0.75, opacity: 0, duration: 0.35 });
                if (cards.length) {
                  tl.from(cards, { y: distLg, opacity: 0, duration: 0.48, stagger: 0.1 }, "-=0.18");
                }
              });

              // Signature moment: radar penerbangan SVG (DrawSVG + MotionPath + off-screen pause).
              const radarCard = section.querySelector<HTMLElement>(".bw-radar-card");
              if (radarCard) {
                const originDot = radarCard.querySelector<SVGElement>(".bw-radar-origin");
                const destDot = radarCard.querySelector<SVGElement>(".bw-radar-dest");
                const routePath = radarCard.querySelector<SVGPathElement>(".bw-radar-route");
                const maskPath = radarCard.querySelector<SVGPathElement>(".bw-radar-mask-path");
                const plane = radarCard.querySelector<SVGGElement>(".bw-radar-plane");
                const pulseRing = radarCard.querySelector<SVGCircleElement>(".bw-radar-pulse");

                let arrived = false;
                let radarInView = false;
                let pulseTween: gsap.core.Tween | null = null;
                if (pulseRing) {
                  pulseTween = gsap.fromTo(
                    pulseRing,
                    { scale: 1, opacity: 0.78, svgOrigin: "515 94" },
                    {
                      scale: 2.6,
                      opacity: 0,
                      duration: 2.2,
                      ease: "power1.out",
                      repeat: -1,
                      svgOrigin: "515 94",
                      paused: true,
                    },
                  );
                }

                const radarTl = gsap.timeline({
                  defaults: { ease: "power3.out" },
                  scrollTrigger: {
                    trigger: radarCard,
                    scroller,
                    start: "top 85%",
                    once: true,
                  },
                  onComplete: () => {
                    arrived = true;
                    if (pulseTween && radarInView) {
                      pulseTween.play();
                    }
                  },
                });

                radarTl.from(radarCard, {
                  y: dist,
                  opacity: 0,
                  duration: 0.42,
                  clearProps: CLEAR_PROPS,
                });

                if (originDot) {
                  radarTl.from(
                    originDot,
                    { scale: 0.6, opacity: 0, svgOrigin: "118 106", duration: 0.28 },
                    "-=0.16",
                  );
                }

                if (maskPath) {
                  radarTl.fromTo(
                    maskPath,
                    { drawSVG: "0%" },
                    { drawSVG: "100%", duration: 1.1, ease: "power2.inOut" },
                    "-=0.08",
                  );
                }

                if (plane && routePath) {
                  radarTl.fromTo(
                    plane,
                    { opacity: 0 },
                    { opacity: 1, duration: 0.2, ease: "power1.out" },
                    "<",
                  );
                  radarTl.to(
                    plane,
                    {
                      motionPath: {
                        path: routePath,
                        align: routePath,
                        alignOrigin: [0.5, 0.5],
                        autoRotate: true,
                        start: 0.02,
                        end: 0.92,
                      },
                      duration: 1.1,
                      ease: "power2.inOut",
                    },
                    "<",
                  );
                }

                if (destDot) {
                  radarTl.from(
                    destDot,
                    { scale: 0.7, opacity: 0, svgOrigin: "515 94", duration: 0.3 },
                    "-=0.2",
                  );
                }

                radarTl.scrollTrigger?.refresh();

                if (pulseTween) {
                  ScrollTrigger.create({
                    trigger: radarCard,
                    scroller,
                    start: "top bottom",
                    end: "bottom top",
                    onToggle: (self) => {
                      radarInView = self.isActive;
                      if (!arrived) return;
                      if (self.isActive) pulseTween?.play();
                      else pulseTween?.pause();
                    },
                  });
                }

                reveals.push({
                  container: radarCard,
                  finish: () => {
                    if (radarTl.progress() < 1) {
                      radarTl.scrollTrigger?.kill(false, true);
                      radarTl.progress(1);
                    }
                  },
                });
              }

              const dressCard = section.querySelector<HTMLElement>(".bw-dress-card");
              if (dressCard) {
                addReveal(
                  dressCard,
                  (tl) => {
                    const swatches = query(".bw-swatch-btn", dressCard);
                    tl.from(dressCard, { y: dist, opacity: 0, duration: 0.42 });
                    if (swatches.length) {
                      tl.from(
                        swatches,
                        { scale: 0.94, opacity: 0, duration: 0.3, stagger: 0.04 },
                        "-=0.24",
                      );
                    }
                  },
                  "top 90%",
                );
              }
              continue;
            }

            if (kind === "location") {
              addReveal(section, (tl) => {
                const head = query(".bw-sec-head", section);
                const cards = query(".bw-location-card", section);
                if (head.length) tl.from(head, { y: dist * 0.75, opacity: 0, duration: 0.35 });
                if (cards.length) {
                  tl.from(cards, { y: distLg, opacity: 0, duration: 0.45, stagger: 0.1 }, "-=0.18");
                }
              });
              continue;
            }

            if (kind === "story") {
              addReveal(section, (tl) => {
                const head = query(".bw-sec-head", section);
                const stamps = query(".bw-stamp-btn", section);
                const visaMarks = query(".bw-visa-stamp-wrap", section);
                const log = query(".bw-stamp-log", section);
                if (head.length) tl.from(head, { y: dist * 0.75, opacity: 0, duration: 0.35 });
                if (stamps.length) {
                  tl.from(stamps, { y: 12, opacity: 0, duration: 0.32, stagger: 0.06 }, "-=0.18");
                }
                if (visaMarks.length) {
                  tl.fromTo(
                    visaMarks,
                    { scale: 1.5, opacity: 0 },
                    {
                      scale: 1,
                      opacity: 1,
                      duration: 0.28,
                      stagger: 0.07,
                      ease: "back.out(1.8)",
                      clearProps: "opacity",
                    },
                    "-=0.22",
                  );
                }
                if (log.length) tl.from(log, { y: dist, opacity: 0, duration: 0.45 }, "-=0.18");
              });
              continue;
            }

            if (kind === "gallery") {
              addReveal(section, (tl) => {
                const head = query(".bw-sec-head", section);
                const card = query(".bw-gallery-card", section);
                if (head.length) tl.from(head, { y: dist * 0.75, opacity: 0, duration: 0.35 });
                if (card.length) tl.from(card, { y: dist, opacity: 0, duration: 0.42 }, "-=0.18");
              });

              const items = query(".inv-gallery__item", section);
              if (items.length) {
                gsap.set(items, { opacity: 0, y: distLg });
                const batchTriggers = ScrollTrigger.batch(items, {
                  scroller,
                  start: "top 88%",
                  once: true,
                  interval: 0.08,
                  batchMax: 6,
                  onEnter: (batch) => {
                    gsap.to(batch, {
                      opacity: 1,
                      y: 0,
                      duration: 0.45,
                      stagger: staggerBase,
                      ease: "power3.out",
                      clearProps: CLEAR_PROPS,
                      overwrite: true,
                    });
                  },
                });
                reveals.push({
                  container: section,
                  finish: () => {
                    for (const trigger of batchTriggers) trigger.kill();
                    gsap.set(items, { clearProps: CLEAR_PROPS });
                  },
                });
              }
              continue;
            }

            if (kind === "live_stream") {
              addReveal(section, (tl) => {
                const head = query(".bw-sec-head", section);
                const card = query(".bw-card", section);
                if (head.length) tl.from(head, { y: dist * 0.75, opacity: 0, duration: 0.35 });
                if (card.length) tl.from(card, { y: dist, opacity: 0, duration: 0.45 }, "-=0.18");
              });
              continue;
            }

            if (kind === "gifts" || kind === "gift") {
              addReveal(section, (tl) => {
                const intro = query(".bw-sec-head, .bw-gifts-title, .bw-gifts-lead", section);
                const metallic = query(".bw-metallic-card", section);
                const cargo = query(".bw-cargo-card", section);
                if (intro.length) {
                  tl.from(intro, { y: dist, opacity: 0, duration: 0.42, stagger: staggerBase });
                }
                if (metallic.length) {
                  tl.from(
                    metallic,
                    { y: distLg, opacity: 0, duration: 0.48, stagger: 0.09 },
                    "-=0.2",
                  );
                }
                if (cargo.length) {
                  tl.from(cargo, { y: dist, opacity: 0, duration: 0.45 }, "-=0.2");
                }
              });
              continue;
            }

            if (kind === "rsvp") {
              addReveal(section, (tl) => {
                const head = query(".bw-sec-head", section);
                const kpis = query(".bw-kpi-card", section);
                const panels = query(".bw-rsvp-panel", section);
                if (head.length) tl.from(head, { y: dist * 0.75, opacity: 0, duration: 0.35 });
                if (kpis.length) {
                  tl.from(kpis, { y: dist, opacity: 0, duration: 0.4, stagger: 0.07 }, "-=0.18");
                }
                if (panels.length) {
                  tl.from(panels, { y: distLg, opacity: 0, duration: 0.48, stagger: 0.09 }, "-=0.2");
                }
              });
              continue;
            }

            if (kind === "closing") {
              addReveal(
                section,
                (tl) => {
                  const head = query(".bw-sec-head", section);
                  const stamp = query(".bw-closing-stamp", section);
                  const textGroup = query(
                    ".bw-closing-text, .bw-closing-guest, .bw-closing-label",
                    section,
                  );
                  const couple = query(".bw-closing-couple", section);
                  const parents = query(".bw-closing-parents", section);

                  if (head.length) tl.from(head, { y: dist * 0.75, opacity: 0, duration: 0.3 }, 0);
                  if (stamp.length) {
                    // Hentakan cap tinta paspor: jatuh cepat lalu mantul tipis sebelum menempel diam.
                    tl.fromTo(
                      stamp,
                      { scale: 1.75, rotation: -12, opacity: 0 },
                      {
                        scale: 0.93,
                        rotation: -1.5,
                        opacity: 1,
                        duration: 0.24,
                        ease: "power4.in",
                        clearProps: "",
                      },
                      0.06,
                    ).to(
                      stamp,
                      {
                        scale: 1,
                        rotation: 0,
                        duration: 0.2,
                        ease: "back.out(2.2)",
                        clearProps: CLEAR_PROPS,
                      },
                      ">",
                    );
                  }
                  if (textGroup.length) {
                    tl.from(
                      textGroup,
                      { y: dist, opacity: 0, duration: 0.4, stagger: 0.06 },
                      0.26,
                    );
                  }
                  if (couple.length) {
                    tl.from(couple, { y: distLg, opacity: 0, duration: 0.44 }, 0.42);
                  }
                  if (parents.length) {
                    tl.from(parents, { y: 10, opacity: 0, duration: 0.32 }, 0.52);
                  }
                },
                "top 92%",
              );
              continue;
            }
          }

          // Aksesibilitas keyboard: elemen terfokus di dalam section belum tuntas langsung ditampilkan.
          const onFocusIn = (event: FocusEvent) => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            for (const entry of reveals) {
              if (entry.container.contains(target)) {
                entry.finish();
              }
            }
          };

          main.addEventListener("focusin", onFocusIn, true);

          let active = true;
          if (document.fonts) {
            void document.fonts.ready.then(() => {
              if (active) ScrollTrigger.refresh();
            });
          }

          return () => {
            active = false;
            main.removeEventListener("focusin", onFocusIn, true);
          };
        },
      );
    },
    { scope: shellRef, dependencies: [opened, contained, linkedKey], revertOnUpdate: true },
  );
}
