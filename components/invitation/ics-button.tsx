"use client";

import { useEffect, useId, useState } from "react";
import { buildIcsContent } from "@/lib/invitation/format";
import type { EventData } from "@/lib/invitation/types";

function safeFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "acara"}.ics`;
}

export function IcsButton({ event }: { event: EventData }) {
  const id = useId();
  const [status, setStatus] = useState<"idle" | "downloaded" | "error">("idle");
  const buttonLabel = status === "downloaded" ? "Jadwal diunduh"
    : status === "error" ? "Coba unduh lagi" : "Simpan ke kalender";

  useEffect(() => {
    if (status !== "downloaded") return;
    const timer = window.setTimeout(() => setStatus("idle"), 4000);
    return () => window.clearTimeout(timer);
  }, [status]);

  function handleDownload() {
    let url: string | undefined;
    const anchor = document.createElement("a");
    try {
      const ics = buildIcsContent(event);
      const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
      url = URL.createObjectURL(blob);
      anchor.href = url;
      anchor.download = safeFilename(event.title);
      document.body.appendChild(anchor);
      anchor.click();
      setStatus("downloaded");
    } catch {
      setStatus("error");
    } finally {
      anchor.remove();
      if (url) {
        const downloadUrl = url;
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      }
    }
  }

  return (
    <>
      <button
        type="button"
        className="inv-button inv-button--ghost inv-button--stable"
        onClick={handleDownload}
        aria-label={`${buttonLabel}: ${event.title}`}
        aria-describedby={`${id}-calendar-hint`}
      >
        <span className="inv-button__sizer" aria-hidden="true">Simpan ke kalender</span>
        <span className="inv-button__text" aria-hidden="true">
          {buttonLabel}
        </span>
      </button>
      <span id={`${id}-calendar-hint`} className="inv-sr-only" role="status" aria-atomic="true">
        {status === "downloaded"
          ? "Buka file jadwal yang diunduh untuk menambahkannya ke kalender."
          : status === "error" ? "Jadwal belum terunduh. Coba lagi atau gunakan Google Calendar."
            : "Mengunduh file jadwal untuk kalender Anda."}
      </span>
    </>
  );
}
