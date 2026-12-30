import Link from "next/link";

export default function NotFound() {
  return (
    <main className="bp-night-surface grid min-h-[100dvh] place-items-center px-5 py-10">
      <div className="bp-ticket-card w-full max-w-md">
        <div className="bp-ticket-head-bar">
          <span className="bp-ticket-wordmark">
            Vowed<span>.</span>
          </span>
          <span className="bp-label bp-label--light">Tidak ditemukan</span>
        </div>
        <div className="bg-[var(--bp-paper-bright)] p-6 sm:p-8">
          <h1 className="font-[family-name:var(--font-display)] text-4xl font-semibold leading-none tracking-[-0.035em] text-[var(--bp-ink)]">
            Tautan ini tidak mengarah ke undangan.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[var(--bp-muted)]">
            Periksa kembali tautan dari mempelai, atau buka contoh undangan untuk melihat
            tampilannya.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/" className="bp-button">
              Ke halaman utama
            </Link>
            <Link href="/demo-undangan/budi-santoso" className="bp-button bp-button--ghost">
              Lihat contoh
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
