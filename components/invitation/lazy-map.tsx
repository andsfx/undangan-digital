"use client";

import { useEffect, useRef, useState } from "react";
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
        />
      ) : (
        <div className="inv-map__placeholder" aria-hidden={src ? undefined : true}>
          <span className="inv-map__pin">⌖</span>
          <p>{event.venueName ?? "Lokasi acara"}</p>
          <span className="inv-map__note">
            {src ? "Peta dimuat saat bagian ini terlihat." : "Peta belum tersedia."}
          </span>
        </div>
      )}
    </div>
  );
}
