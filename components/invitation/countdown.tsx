"use client";

import { useEffect, useState } from "react";

const UNITS = ["Hari", "Jam", "Menit", "Detik"];

function digits(seconds: number) {
  return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
}

export function Countdown({ target, initialNow }: { target: number; initialNow: number }) {
  const [tick, setTick] = useState(() => {
    const values = digits(Math.max(0, Math.ceil((target - initialNow) / 1000)));
    return { values, previous: values };
  });

  useEffect(() => {
    let timer: number;
    const update = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const delta = target - Date.now();
      const values = digits(Math.max(0, Math.ceil(delta / 1000)));
      setTick((last) => values.every((value, i) => value === last.values[i])
        ? last : { values, previous: last.values });
      if (delta > 0) timer = window.setTimeout(update, (delta - 1) % 1000 + 1);
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [target]);

  return (
    <div className="bw-solari-grid" role="timer" aria-live="off">
      {UNITS.map((unit, i) => (
        <div key={unit} className={`bw-flap-tile${tick.previous[i] !== tick.values[i] ? " is-flipping" : ""}`}>
          <span key={tick.values[i]} className="bw-flap-num">{String(tick.values[i]).padStart(2, "0")}</span>
          <span className="bw-flap-label">{unit}</span>
        </div>
      ))}
    </div>
  );
}
