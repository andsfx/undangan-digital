"use client";

import { useEffect, useRef, useState } from "react";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const [copying, setCopying] = useState(false);
  const requestInFlight = useRef(false);
  const manualRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    if (status !== "manual") return;
    manualRef.current?.focus({ preventScroll: true });
    manualRef.current?.select();
  }, [status]);

  async function copy() {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setCopying(true);
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("manual");
      if (status === "manual") {
        manualRef.current?.focus({ preventScroll: true });
        manualRef.current?.select();
      }
    } finally {
      requestInFlight.current = false;
      setCopying(false);
    }
  }

  return (
    <>
      <button type="button" className="inv-gift__copy inv-button--stable" onClick={copy} disabled={copying} aria-busy={copying} aria-live="polite" aria-atomic="true">
        <span className="inv-button__sizer" aria-hidden="true">{label}</span>
        <span className="inv-button__text">{copying ? "Menyalin…" : status === "copied" ? "Tersalin" : label}</span>
      </button>
      {status === "manual" ? (
        <label className="inv-field">
          <span role="status">Gagal menyalin otomatis. Pilih teks berikut lalu salin secara manual.</span>
          <textarea
            ref={manualRef}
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
