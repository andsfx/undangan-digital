"use client";

import { useEffect, useState } from "react";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");

  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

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
      <button type="button" className="inv-gift__copy" onClick={copy} aria-live="polite">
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
