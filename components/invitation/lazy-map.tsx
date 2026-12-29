"use client";

import { useEffect, useRef, useState } from "react";
import { refreshBoardingTriggers } from "./boarding-motion";
import type { EventData } from "@/lib/invitation/types";

function mapEmbedSrc(event: EventData): string | null {
  if (event.mapsLat !== null && event.mapsLng !== null) {
    return `https://maps.google.com/maps?q=${event.mapsLat},${event.mapsLng}&z=16&output=embed`;
  }
  const query = event.address ?? event.venueName;
  if (query) {
    return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
  }
  return null;
}

/**
 * Placeholder dulu; iframe Google Maps baru dipasang setelah section masuk
 * viewport (IntersectionObserver). Tidak ada request ke Google sebelum itu.
 */
export function LazyMap({ event }: { event: EventData }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const src = mapEmbedSrc(event);

  useEffect(() => {
    const element = containerRef.current;
    if (!element || visible) return;

    // Cek di dalam effect, bukan saat render: nilai ini hanya ada di browser
    // dan membaca saat render akan membuat HTML server berbeda dari klien.
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px 0px" },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div className="inv-map" ref={containerRef}>
      {visible && src ? (
        <iframe
          className="inv-map__frame"
          src={src}
          title={`Peta lokasi ${event.venueName ?? event.title}`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
          onLoad={refreshBoardingTriggers}
        />
      ) : (
        <div className={`inv-map__placeholder${src ? " is-loading" : ""}`}>
          <svg
            className="inv-map__pin"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M12 21s7-5.1 7-11a7 7 0 1 0-14 0c0 5.9 7 11 7 11Z" />
            <circle cx="12" cy="10" r="2.4" />
          </svg>
          <p>{event.venueName ?? "Lokasi acara"}</p>
          <span className="inv-map__note">
            {src ? "Memuat peta…" : "Peta belum tersedia."}
          </span>
        </div>
      )}
    </div>
  );
}
