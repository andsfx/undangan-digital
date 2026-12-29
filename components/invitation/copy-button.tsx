"use client";

import { useEffect, useRef, useState } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "./boarding-motion";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

  useGSAP(
    () => {
      if (status !== "copied" || prefersReducedMotion() || !buttonRef.current) return;
      gsap.fromTo(
        buttonRef.current,
        { scale: 0.96 },
        { scale: 1, duration: 0.22, ease: "power2.out", clearProps: "transform", overwrite: true },
      );
    },
    { scope: buttonRef, dependencies: [status] },
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return (
    <>
      <button ref={buttonRef} type="button" className="inv-gift__copy" onClick={copy} aria-live="polite">
        {status === "copied" ? "Tersalin" : label}
      </button>
      {status === "manual" ? (
        <label className="inv-field">
          <span role="status">Gagal menyalin otomatis. Pilih teks berikut lalu salin secara manual.</span>
          <textarea
            className="inv-textarea"
            readOnly
            rows={2}
            value={value}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      ) : null}
    </>
  );
}
