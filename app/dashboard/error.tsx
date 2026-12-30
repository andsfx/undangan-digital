"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[dashboard] render error:", error.message);
  }, [error]);

  return (
    <div className="bp-ticket-card mx-auto max-w-xl">
      <div className="bp-ticket-head-bar">
        <span className="bp-label bp-label--light">Gangguan tampilan</span>
        <span className="font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.12em] text-[var(--bp-gold)]">
          Dashboard
        </span>
      </div>
      <div className="p-6">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.015em] text-[var(--bp-ink)]">
          Halaman ini gagal dimuat
        </h1>
        <p className="mt-2 text-sm text-[var(--bp-muted)]">
          Data tidak berubah. Coba muat ulang bagian ini; bila masih gagal, kembali ke
          daftar undangan.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={reset} className="bp-button">
            Coba lagi
          </button>
          <Link href="/dashboard" className="bp-button bp-button--ghost">
            Kembali ke dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
