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
    const update = () => setRemaining(diff(target));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [targetIso]);

  const cells = [
    { label: "HARI", value: remaining?.days },
    { label: "JAM", value: remaining?.hours },
    { label: "MENIT", value: remaining?.minutes },
    { label: "DETIK", value: remaining?.seconds },
  ];

  return (
    <div aria-live="off">
      <div className="bw-solari-grid">
        {cells.map((cell) => (
          <div className="bw-flap-tile" key={cell.label}>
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
