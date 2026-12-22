"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const MOTION_OK = "(prefers-reduced-motion: no-preference)";
const CLEAR_PROPS = "transform,opacity,visibility";

type Reveal = {
  container: Element;
  timeline: gsap.core.Timeline;
};

/**
 * Gerak landing mengikuti bahasa tiket: kertas masuk pelan, lalu diam.
 * Hero memakai autoAlpha agar elemen yang belum muncul tidak bisa difokus.
 * Reveal bawah fold memakai opacity; focusin di dalamnya langsung menuntaskan
 * timeline supaya kontrol tidak pernah terfokus saat masih tak terlihat.
 */
export function LandingMotion() {
  useGSAP(() => {
    const root = document.querySelector<HTMLElement>(".lp-page");
    if (!root) return;

    // Lepas state hero SSR tepat sebelum GSAP memasang start state-nya.
    root.dataset.heroMotion = "ready";

    const mm = gsap.matchMedia(root);

    mm.add(MOTION_OK, () => {
      const hero = gsap.timeline({
        defaults: { ease: "power3.out", clearProps: CLEAR_PROPS },
      });

      hero
        .from(".lp-title", { y: 22, autoAlpha: 0, duration: 0.6 }, 0.04)
        .from(".lp-lede", { y: 12, autoAlpha: 0, duration: 0.48 }, 0.1)
        .from(".lp-actions", { y: 8, autoAlpha: 0, duration: 0.4 }, 0.18)
        .from(".lp-hero-note", { autoAlpha: 0, duration: 0.3 }, 0.24)
        .from(
          ".lp-facts > div",
          { y: 10, autoAlpha: 0, duration: 0.4, stagger: 0.05 },
          0.28,
        )
        .from(".lp-theme-switcher", { autoAlpha: 0, duration: 0.25 }, 0.34)
        .from(
          ".lp-ticket",
          { y: 24, rotation: -1, autoAlpha: 0, duration: 0.65 },
          0.35,
        );

      const reveals: Reveal[] = [];

      const reveal = (
        container: Element | null,
        build: (timeline: gsap.core.Timeline) => void,
        start = "top 85%",
      ) => {
        if (!container) return;

        const timeline = gsap.timeline({
          defaults: {
            ease: "power3.out",
            duration: 0.45,
            clearProps: CLEAR_PROPS,
          },
          scrollTrigger: {
            trigger: container,
            start,
            once: true,
          },
        });

        build(timeline);
        reveals.push({ container, timeline });
      };

      reveal(root.querySelector(".lp-showcase"), (timeline) => {
        timeline
          .from(".lp-showcase h2", { y: 16, opacity: 0 })
          .from(
            ".lp-showcase-lead",
            { y: 12, opacity: 0, duration: 0.42 },
            0.06,
          )
          .from(
            ".lp-showcase-card",
            { y: 20, opacity: 0, duration: 0.48, stagger: 0.06 },
            0.26,
          )
          .from(
            ".lp-showcase-cta",
            { y: 8, opacity: 0, duration: 0.4 },
            0.6,
          );
      });

      reveal(root.querySelector("#fitur"), (timeline) => {
        timeline
          .from("#fitur h2", { y: 16, opacity: 0 })
          .from(
            "#fitur .lp-feature",
            { y: 14, opacity: 0, stagger: 0.06 },
            0.23,
          );
      });

      reveal(root.querySelector("#cara-kerja"), (timeline) => {
        timeline
          .from("#cara-kerja h2", { y: 16, opacity: 0 })
          .from(
            "#cara-kerja .lp-step",
            { y: 14, opacity: 0, stagger: 0.07 },
            0.21,
          );
      });

      reveal(root.querySelector("#harga"), (timeline) => {
        timeline
          .from("#harga h2", { y: 16, opacity: 0 })
          .from(
            "#harga .lp-section-lead",
            { y: 12, opacity: 0, duration: 0.42 },
            0.06,
          )
          .from(
            "#harga .lp-price-card",
            { y: 20, opacity: 0, duration: 0.48, stagger: 0.07 },
            0.26,
          )
          .from(
            "#harga .lp-price-disclaimer",
            { y: 8, opacity: 0, duration: 0.38 },
            0.53,
          );
      });

      reveal(root.querySelector("#faq"), (timeline) => {
        timeline
          .from("#faq h2", { y: 16, opacity: 0 })
          .from(
            "#faq .lp-faq-item",
            { y: 10, opacity: 0, stagger: 0.05 },
            0.23,
          );
      });

      reveal(
        root.querySelector(".lp-close"),
        (timeline) => {
          timeline.from(".lp-close-card", {
            y: 20,
            opacity: 0,
            duration: 0.55,
          });
        },
        "top 85%",
      );

      const finishReveal = ({ timeline }: Reveal) => {
        if (timeline.progress() >= 1) return;
        timeline.scrollTrigger?.kill(false, true);
        timeline.progress(1);
      };

      const onFocusIn = (event: FocusEvent) => {
        const target = event.target;
        if (!(target instanceof Element)) return;

        for (const item of reveals) {
          if (item.container.contains(target)) {
            finishReveal(item);
          }
        }
      };

      root.addEventListener("focusin", onFocusIn, true);

      const faqList = root.querySelector<HTMLElement>(".lp-faq");
      const refreshOnToggle = () => ScrollTrigger.refresh();
      faqList?.addEventListener("toggle", refreshOnToggle, true);

      let active = true;
      if (document.fonts) {
        document.fonts.ready.then(() => {
          if (active) ScrollTrigger.refresh();
        });
      }

      return () => {
        active = false;
        root.removeEventListener("focusin", onFocusIn, true);
        faqList?.removeEventListener("toggle", refreshOnToggle, true);
      };
    });
  });

  return null;
}
