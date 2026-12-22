"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const MOTION_OK = "(prefers-reduced-motion: no-preference)";

/**
 * Gerak landing mengikuti bahasa tiket: kertas masuk pelan, lalu diam.
 * Animasi hanya menyentuh transform dan opacity. Saat prefers-reduced-motion
 * aktif, konten tampil apa adanya tanpa animasi. Reveal saat scroll memakai
 * opacity agar konten tetap terbaca pembaca layar sebelum terlihat.
 */
export function LandingMotion() {
  useGSAP(() => {
    const root = document.querySelector<HTMLElement>(".lp-page");
    if (!root) return;

    const mm = gsap.matchMedia(root);

    mm.add(MOTION_OK, () => {
      const hero = gsap.timeline({
        defaults: { ease: "power3.out" },
      });

      hero
        .from(".lp-header", { y: -10, autoAlpha: 0, duration: 0.45 })
        .from(
          [".lp-title", ".lp-lede", ".lp-actions", ".lp-hero-note"],
          { y: 18, autoAlpha: 0, duration: 0.58, stagger: 0.08 },
          "-=0.28",
        )
        .from(
          ".lp-facts > div",
          { y: 12, autoAlpha: 0, duration: 0.45, stagger: 0.06 },
          "-=0.38",
        )
        .from(
          ".lp-theme-switcher",
          { y: 8, autoAlpha: 0, duration: 0.4 },
          "-=0.45",
        )
        .from(
          ".lp-ticket",
          {
            y: 28,
            rotation: -1.1,
            autoAlpha: 0,
            duration: 0.85,
            ease: "power3.out",
          },
          "-=0.48",
        );

      const showcase = gsap.timeline({
        defaults: { ease: "power2.out", duration: 0.58 },
        scrollTrigger: {
          trigger: ".lp-showcase",
          start: "top 78%",
          once: true,
        },
      });

      showcase
        .from(".lp-showcase h2", { y: 18, opacity: 0 })
        .from(".lp-showcase-lead", { y: 14, opacity: 0 }, "<0.1")
        .from(
          ".lp-showcase-card",
          { y: 24, opacity: 0, duration: 0.68, stagger: 0.08 },
          "-=0.28",
        )
        .from(".lp-showcase-cta", { y: 12, opacity: 0 }, "-=0.32");

      const features = gsap.timeline({
        defaults: { ease: "power2.out", duration: 0.55 },
        scrollTrigger: {
          trigger: "#fitur",
          start: "top 78%",
          once: true,
        },
      });

      features
        .from("#fitur h2", { y: 18, opacity: 0 })
        .from(
          "#fitur .lp-feature",
          { y: 18, opacity: 0, stagger: 0.07 },
          "-=0.26",
        );

      const steps = gsap.timeline({
        defaults: { ease: "power2.out", duration: 0.55 },
        scrollTrigger: {
          trigger: "#cara-kerja",
          start: "top 78%",
          once: true,
        },
      });

      steps
        .from("#cara-kerja h2", { y: 18, opacity: 0 })
        .from(
          "#cara-kerja .lp-step",
          { y: 18, opacity: 0, stagger: 0.1 },
          "-=0.26",
        );

      const pricing = gsap.timeline({
        defaults: { ease: "power2.out", duration: 0.6 },
        scrollTrigger: {
          trigger: "#harga",
          start: "top 78%",
          once: true,
        },
      });

      pricing
        .from("#harga h2", { y: 18, opacity: 0 })
        .from("#harga .lp-section-lead", { y: 14, opacity: 0 }, "<0.1")
        .from(
          "#harga .lp-price-card",
          { y: 24, opacity: 0, stagger: 0.1 },
          "-=0.3",
        )
        .from("#harga .lp-price-disclaimer", { y: 10, opacity: 0 }, "-=0.36");

      const faq = gsap.timeline({
        defaults: { ease: "power2.out", duration: 0.55 },
        scrollTrigger: {
          trigger: "#faq",
          start: "top 78%",
          once: true,
        },
      });

      faq
        .from("#faq h2", { y: 18, opacity: 0 })
        .from(
          "#faq .lp-faq-item",
          { y: 12, opacity: 0, stagger: 0.06 },
          "-=0.26",
        );

      gsap.from(".lp-close-card", {
        y: 24,
        opacity: 0,
        duration: 0.7,
        ease: "power2.out",
        scrollTrigger: {
          trigger: ".lp-close",
          start: "top 82%",
          once: true,
        },
      });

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
        faqList?.removeEventListener("toggle", refreshOnToggle, true);
      };
    });
  });

  return null;
}
