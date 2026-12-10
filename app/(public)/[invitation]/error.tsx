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
    <main className="grid min-h-[100dvh] place-items-center bg-[var(--bp-deep)] px-5 py-10 text-[var(--bp-paper)]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-[var(--bp-paper)] text-[var(--bp-ink)] shadow-[0_30px_70px_-36px_rgba(0,0,0,0.7)]">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--bp-line)] px-5 py-4">
          <span className="font-[family-name:var(--font-display)] text-xl leading-none tracking-tight">
            Undangan<span className="text-[var(--bp-teal)]">.</span>
          </span>
          <span className="font-[family-name:var(--font-code)] text-[0.625rem] uppercase tracking-[0.12em] text-[var(--bp-muted)]">
            Gangguan layanan
          </span>
        </div>
        <div className="p-6 sm:p-8">
          <h1 className="font-[family-name:var(--font-display)] text-4xl leading-none tracking-[-0.035em]">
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
