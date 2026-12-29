"use client";

import { useEffect, useRef, useState } from "react";

const UNITS = ["Hari", "Jam", "Menit", "Detik"];

function digits(seconds: number) {
  return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
}

export function Countdown({ target, initialNow }: { target: number; initialNow: number }) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [tick, setTick] = useState(() => {
    const values = digits(Math.max(0, Math.ceil((target - initialNow) / 1000)));
    return { values, previous: values };
  });

  useEffect(() => {
    let timer = 0;
    let inView = true;

    const update = () => {
      window.clearTimeout(timer);
      if (document.hidden || !inView) return;
      const delta = target - Date.now();
      const values = digits(Math.max(0, Math.ceil(delta / 1000)));
      setTick((last) => values.every((value, i) => value === last.values[i])
        ? last : { values, previous: last.values });
      if (delta > 0) timer = window.setTimeout(update, (delta - 1) % 1000 + 1);
    };

    const el = gridRef.current;
    let observer: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          const next = entries.some((entry) => entry.isIntersecting);
          if (next === inView) return;
          inView = next;
          if (inView) update();
          else window.clearTimeout(timer);
        },
        { rootMargin: "120px 0px" },
      );
      observer.observe(el);
    }

    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [target]);

  return (
    <div ref={gridRef} className="bw-solari-grid" role="timer" aria-live="off">
      {UNITS.map((unit, i) => (
        <div key={unit} className={`bw-flap-tile${tick.previous[i] !== tick.values[i] ? " is-flipping" : ""}`}>
          <span key={tick.values[i]} className="bw-flap-num">{String(tick.values[i]).padStart(2, "0")}</span>
          <span className="bw-flap-label">{unit}</span>
        </div>
      ))}
    </div>
  );
}
