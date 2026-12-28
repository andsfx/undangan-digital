"use client";

import { useEffect, useRef, useState } from "react";

interface Remaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  finished: boolean;
}

type CellKey = "days" | "hours" | "minutes" | "seconds";

function diff(target: number): Remaining {
  const delta = target - Date.now();
  if (!Number.isFinite(delta) || delta <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, finished: true };
  }
  const totalSeconds = Math.floor(delta / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    finished: false,
  };
}

/**
 * Solari split-flap countdown: setiap digit yang berubah memicu animasi
 * `bwFlapTick` (0.34s perspective rotateX) persis seperti papan keberangkatan referensi.
 */
export function Countdown({ targetIso }: { targetIso: string }) {
  const [remaining, setRemaining] = useState<Remaining | null>(null);
  const [flipping, setFlipping] = useState<Record<CellKey, boolean>>({
    days: false,
    hours: false,
    minutes: false,
    seconds: false,
  });
  const prevRef = useRef<Remaining | null>(null);
  const timersRef = useRef<Partial<Record<CellKey, number>>>({});

  useEffect(() => {
    const target = Date.parse(targetIso);
    const timers = timersRef.current;

    const update = () => {
      const next = diff(target);
      const prev = prevRef.current;
      if (prev) {
        const changed: CellKey[] = [];
        for (const key of ["days", "hours", "minutes", "seconds"] as CellKey[]) {
          if (prev[key] !== next[key]) changed.push(key);
        }
        if (changed.length > 0) {
          setFlipping((cur) => {
            const copy = { ...cur };
            for (const key of changed) copy[key] = true;
            return copy;
          });
          for (const key of changed) {
            if (timers[key]) window.clearTimeout(timers[key]);
            timers[key] = window.setTimeout(() => {
              setFlipping((cur) => ({ ...cur, [key]: false }));
            }, 350);
          }
        }
      }
      prevRef.current = next;
      setRemaining(next);
    };

    update();
    const timer = window.setInterval(update, 1000);
    return () => {
      window.clearInterval(timer);
      for (const key of Object.keys(timers) as CellKey[]) {
        if (timers[key]) window.clearTimeout(timers[key]);
      }
    };
  }, [targetIso]);

  const cells: { key: CellKey; label: string; value: number | undefined }[] = [
    { key: "days", label: "HARI", value: remaining?.days },
    { key: "hours", label: "JAM", value: remaining?.hours },
    { key: "minutes", label: "MENIT", value: remaining?.minutes },
    { key: "seconds", label: "DETIK", value: remaining?.seconds },
  ];

  return (
    <div aria-live="off">
      <div className="bw-solari-grid">
        {cells.map((cell) => (
          <div
            className={`bw-flap-tile${flipping[cell.key] ? " is-flipping" : ""}`}
            key={cell.label}
          >
            <span className="bw-flap-num">
              {cell.value === undefined ? "00" : String(cell.value).padStart(2, "0")}
            </span>
            <span className="bw-flap-label">{cell.label}</span>
          </div>
        ))}
      </div>
      {remaining?.finished ? (
        <p className="bw-countdown-finished bw-sans">
          Acara telah berlangsung. Terima kasih atas doa dan kehadirannya.
        </p>
      ) : null}
    </div>
  );
}
