"use client";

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
  function handleDownload() {
    const ics = buildIcsContent(event);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = safeFilename(event.title);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <button
      type="button"
      className="inv-button inv-button--ghost"
      onClick={handleDownload}
      aria-label={`Unduh jadwal (.ics) untuk ${event.title}`}
    >
      Unduh jadwal (.ics)
    </button>
  );
}
