import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-[100dvh] place-items-center bg-[#f6f1e8] px-6 text-[#241c14]">
      <div className="w-full max-w-md border border-[#ded3c2] bg-[#fffdf9] p-8 text-center">
        <p className="text-[11px] uppercase tracking-[0.28em] text-[#7a6c5c]">Halaman tidak ditemukan</p>
        <h1 className="mt-3 font-serif text-3xl leading-tight">
          Tautan ini tidak mengarah ke undangan.
        </h1>
        <p className="mt-3 text-sm text-[#5f5144]">
          Periksa kembali tautan dari mempelai, atau buka contoh undangan untuk melihat
          tampilannya.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="rounded-full bg-[#241c14] px-5 py-2.5 text-sm font-medium text-[#f6f1e8]"
          >
            Ke halaman utama
          </Link>
          <Link
            href="/demo-undangan/budi-santoso"
            className="rounded-full border border-[#cfc0aa] px-5 py-2.5 text-sm text-[#241c14]"
          >
            Lihat contoh
          </Link>
        </div>
      </div>
    </main>
  );
}
