"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Tampil saat undangan gagal dimuat karena masalah layanan, bukan karena
 * tautannya salah. 404 sudah ditangani `app/not-found.tsx`.
 */
export default function InvitationError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    console.error("[invitation] halaman tidak bisa dimuat:", error);
  }, [error]);

  return (
    <main className="bp-night-surface grid min-h-[100dvh] place-items-center px-5 py-10">
      <div className="bp-ticket-card w-full max-w-md">
        <div className="bp-ticket-head-bar">
          <span className="bp-ticket-wordmark">
            Vowed<span>.</span>
          </span>
          <span className="bp-label bp-label--light">Gangguan layanan</span>
        </div>
        <div className="bg-[var(--bp-paper-bright)] p-6 sm:p-8">
          <h1 className="font-[family-name:var(--font-display)] text-4xl font-semibold leading-none tracking-[-0.035em] text-[var(--bp-ink)]">
            Undangan belum bisa dimuat.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[var(--bp-muted)]">
            Tautan ini tidak salah. Layanan data sedang tidak merespons, jadi isi undangan
            tidak bisa diambil. Coba muat ulang beberapa saat lagi.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="bp-button"
            >
              Muat ulang
            </button>
            <Link href="/" className="bp-button bp-button--ghost">
              Ke halaman utama
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
