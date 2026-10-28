"use client";

import { useEffect, useState } from "react";

interface Remaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  finished: boolean;
}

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
 * Waktu acara dikirim server sebagai ISO (UTC). Selisih dihitung di klien,
 * jadi jam perangkat tamu yang meleset tetap tidak mengubah target acara.
 */
export function Countdown({ targetIso }: { targetIso: string }) {
  const [remaining, setRemaining] = useState<Remaining | null>(null);

  useEffect(() => {
    const target = Date.parse(targetIso);
    setRemaining(diff(target));
    const timer = window.setInterval(() => setRemaining(diff(target)), 1000);
    return () => window.clearInterval(timer);
  }, [targetIso]);

  const cells = [
    { label: "Hari", value: remaining?.days },
    { label: "Jam", value: remaining?.hours },
    { label: "Menit", value: remaining?.minutes },
    { label: "Detik", value: remaining?.seconds },
  ];

  return (
    <div className="inv-countdown" aria-live="off">
      {remaining?.finished ? (
        <p className="inv-countdown__finished">Acara telah berlangsung. Terima kasih atas doanya.</p>
      ) : (
        <div className="inv-countdown__grid">
          {cells.map((cell) => (
            <div className="inv-countdown__cell" key={cell.label}>
              <span className="inv-countdown__value">
                {cell.value === undefined ? "—" : String(cell.value).padStart(2, "0")}
              </span>
              <span className="inv-countdown__label">{cell.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
