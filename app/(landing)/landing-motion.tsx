"use client";

import { useEffect } from "react";

const REVEAL_SELECTOR = [
  ".lp-showcase",
  "#fitur",
  "#cara-kerja",
  "#harga",
  "#faq",
  ".lp-close",
].join(",");

/**
 * Gerak landing mengikuti bahasa tiket: kertas masuk pelan, lalu diam.
 * Hero dianimasikan dengan CSS agar sudah mulai sebelum hidrasi.
 * Reveal bawah fold memakai IntersectionObserver + kelas CSS; focusin di
 * dalam section yang belum muncul langsung mengungkapkannya supaya kontrol
 * tidak pernah terfokus saat masih tak terlihat.
 */
export function LandingMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".lp-page");
    if (!root) return;

    const sections = Array.from(root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    if (sections.length === 0) return;

    const onBeforePrint = () => {
      for (const section of sections) {
        section.classList.add("is-revealed", "is-revealed-instant");
      }
    };
    window.addEventListener("beforeprint", onBeforePrint);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches || typeof IntersectionObserver === "undefined") {
      onBeforePrint();
      return () => window.removeEventListener("beforeprint", onBeforePrint);
    }

    const pending = new Set<HTMLElement>();
    const viewportHeight = window.innerHeight;
    for (const section of sections) {
      // Section yang sudah di viewport saat mount dibiarkan tampil tanpa kedip.
      if (section.getBoundingClientRect().top <= viewportHeight) {
        section.classList.add("is-revealed");
      } else {
        pending.add(section);
      }
    }

    root.dataset.reveal = "ready";

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const section = entry.target as HTMLElement;
          observer.unobserve(section);
          pending.delete(section);
          section.classList.add("is-revealed");
        }
      },
      { rootMargin: "0px 0px -15% 0px" },
    );

    for (const section of pending) observer.observe(section);

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const section = target.closest<HTMLElement>(REVEAL_SELECTOR);
      if (!section || !root.contains(section)) return;

      observer.unobserve(section);
      pending.delete(section);
      // Hentikan juga reveal yang sedang berjalan saat fokus keyboard masuk.
      section.classList.add("is-revealed", "is-revealed-instant");
    };

    const onMotionPreferenceChange = (event: MediaQueryListEvent) => {
      if (!event.matches) return;
      observer.disconnect();
      pending.clear();
      onBeforePrint();
    };

    root.addEventListener("focusin", onFocusIn, true);
    reducedMotion.addEventListener("change", onMotionPreferenceChange);

    return () => {
      observer.disconnect();
      root.removeEventListener("focusin", onFocusIn, true);
      reducedMotion.removeEventListener("change", onMotionPreferenceChange);
      window.removeEventListener("beforeprint", onBeforePrint);
    };
  }, []);

  return null;
}
