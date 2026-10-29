import Link from "next/link";

const displayFont = { fontFamily: "var(--font-landing-display)" };

const features = [
  {
    title: "RSVP per acara",
    body: "Tamu memilih hadir di akad, resepsi, atau keduanya. Jumlah orang ikut tercatat, bukan sekadar tebakan.",
  },
  {
    title: "Ucapan yang dimoderasi",
    body: "Setiap ucapan masuk sebagai pending. Anda memilih mana yang tampil di halaman undangan.",
  },
  {
    title: "Tamu dan WhatsApp",
    body: "Satu tautan pribadi per tamu. Kirim lewat WhatsApp, lalu tandai sudah terkirim tanpa blast otomatis.",
  },
  {
    title: "Tema, galeri, dan musik",
    body: "Empat preset warna, foto galeri, dan musik yang baru berbunyi setelah tamu menekan Buka Undangan.",
  },
];

const steps = [
  {
    title: "Buat undangan",
    body: "Isi nama mempelai, tanggal, dan dua acara. Undangan tersimpan sebagai draf sampai Anda siap.",
  },
  {
    title: "Atur tamu",
    body: "Tambah satu per satu atau impor CSV. Setiap tamu mendapat tautan sendiri, lengkap dengan jumlah kursi.",
  },
  {
    title: "Bagikan tautan",
    body: "Kirim dari dashboard lewat WhatsApp. Jawaban RSVP dan ucapan masuk ke halaman yang sama.",
  },
];

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9a6b3f]";

export default function Home() {
  return (
    <div className="min-h-[100dvh]">
      <a
        href="#utama"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#241c14] focus:px-5 focus:py-2 focus:text-sm focus:text-[#f6f1e8]"
      >
        Lewati ke konten
      </a>

      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link href="/" className={`flex items-baseline gap-2 ${focusRing}`}>
          <span className="text-2xl leading-none" style={displayFont}>
            Undangan
          </span>
          <span className="text-[11px] uppercase tracking-[0.28em] text-[#7a6c5c]">
            digital
          </span>
        </Link>

        <nav className="flex items-center gap-6 text-sm">
          <Link href="#fitur" className={`hidden text-[#5f5144] hover:text-[#241c14] sm:inline ${focusRing}`}>
            Fitur
          </Link>
          <Link href="#cara-kerja" className={`hidden text-[#5f5144] hover:text-[#241c14] sm:inline ${focusRing}`}>
            Cara kerja
          </Link>
          <Link href="/login" className={`rounded-full border border-[#cfc0aa] px-4 py-2 text-[#241c14] transition hover:border-[#241c14] ${focusRing}`}>
            Masuk
          </Link>
        </nav>
      </header>

      <main id="utama">
        <section className="mx-auto grid max-w-6xl gap-14 px-6 pb-20 pt-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16 lg:pb-28 lg:pt-14">
          <div>
            <p className="text-[11px] uppercase tracking-[0.3em] text-[#7d5428]">
              Undangan pernikahan
            </p>
            <h1
              className="mt-6 text-[clamp(2.75rem,5.2vw,4.4rem)] leading-[1.02] tracking-[-0.025em]"
              style={displayFont}
            >
              Undangan yang terasa seperti <em>kertas.</em>
            </h1>
            <p className="mt-7 max-w-[46ch] text-base leading-relaxed text-[#5f5144]">
              RSVP, ucapan, dan daftar tamu dalam satu halaman. Tamu membuka
              satu tautan, Anda melihat jawabannya.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/demo-undangan/budi-santoso"
                className={`inline-flex items-center justify-center rounded-full bg-[#241c14] px-6 py-3.5 text-sm font-medium text-[#f6f1e8] transition hover:bg-[#3a2d20] active:translate-y-px ${focusRing}`}
              >
                Buka contoh undangan
              </Link>
              <Link
                href="/login"
                className={`inline-flex items-center justify-center rounded-full border border-[#cfc0aa] px-6 py-3.5 text-sm font-medium text-[#241c14] transition hover:border-[#241c14] active:translate-y-px ${focusRing}`}
              >
                Masuk dashboard
              </Link>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[430px]">
            <div
              aria-hidden="true"
              className="absolute inset-0 translate-x-3 translate-y-3 rounded-[22px] border border-[#d9cdbb] bg-[#ece2d2]"
            />
            <Link
              href="/demo-undangan/budi-santoso"
              aria-label="Buka contoh undangan Rangga dan Ayu"
              className={`group relative block rounded-[22px] border border-[#d9cdbb] bg-[#fffdf9] p-8 shadow-[0_30px_70px_-38px_rgba(36,28,20,0.55)] transition hover:-translate-y-0.5 ${focusRing}`}
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] uppercase tracking-[0.26em] text-[#7d5428]">
                  Undangan pernikahan
                </p>
                <span className="text-[11px] uppercase tracking-[0.2em] text-[#7a6c5c]">
                  Contoh
                </span>
              </div>

              <p className="mt-9 text-[11px] uppercase tracking-[0.24em] text-[#7a6c5c]">
                Dengan penuh sukacita
              </p>
              <p
                className="mt-2 text-[2.9rem] leading-[1.02] tracking-[-0.02em]"
                style={displayFont}
              >
                Rangga <span className="italic">&amp;</span> Ayu
              </p>

              <div className="my-7 h-px bg-[#ddd2c1]" />

              <p className="text-sm text-[#3f342a]">Sabtu, 12 Desember 2026</p>
              <p className="mt-1 text-sm text-[#7a6c5c]">Akad dan resepsi, Jakarta</p>

              <div className="mt-9 flex items-center justify-between gap-4">
                <span className="text-[11px] uppercase tracking-[0.22em] text-[#7a6c5c]">
                  Demo undangan
                </span>
                <span className="rounded-full bg-[#241c14] px-4 py-2 text-xs font-medium text-[#f6f1e8] transition group-hover:bg-[#9a6b3f]">
                  Buka undangan
                </span>
              </div>
            </Link>
          </div>
        </section>

        <section id="fitur" className="border-y border-[#ded3c2] bg-[#f1e9dc]">
          <div className="mx-auto max-w-6xl px-6 py-16 lg:py-20">
            <h2 className="max-w-[18ch] text-4xl leading-[1.05] tracking-[-0.02em] lg:text-5xl" style={displayFont}>
              Semua yang dibutuhkan, tanpa menu yang membingungkan.
            </h2>

            <div className="mt-12 grid border-t border-[#d7c9b6] sm:grid-cols-2">
              {features.map((feature, index) => (
                <article
                  key={feature.title}
                  className={[
                    "border-[#d7c9b6] py-8 sm:px-8",
                    index % 2 === 1 ? "sm:border-l" : "",
                    index > 1 ? "border-t" : "",
                    index === 0 ? "sm:pl-0" : "",
                    index === 2 ? "sm:pl-0" : "",
                  ].join(" ")}
                >
                  <h3 className="text-2xl tracking-[-0.01em]" style={displayFont}>
                    {feature.title}
                  </h3>
                  <p className="mt-3 max-w-[36ch] text-sm leading-relaxed text-[#5f5144]">
                    {feature.body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="cara-kerja" className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <h2 className="text-4xl leading-[1.05] tracking-[-0.02em] lg:text-5xl" style={displayFont}>
              Dari draf ke tamu.
            </h2>

            <ol className="grid gap-8 sm:grid-cols-3">
              {steps.map((step, index) => (
                <li key={step.title} className="border-t border-[#cfc0aa] pt-5">
                  <span className="text-[11px] uppercase tracking-[0.26em] text-[#7d5428]">
                    Langkah {index + 1}
                  </span>
                  <h3 className="mt-3 text-xl" style={displayFont}>
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5f5144]">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-20 lg:pb-28">
          <div className="rounded-[24px] border border-[#d9cdbb] bg-[#fffdf9] p-8 lg:flex lg:items-end lg:justify-between lg:gap-12 lg:p-12">
            <div>
              <h2 className="max-w-[16ch] text-4xl leading-[1.05] tracking-[-0.02em] lg:text-5xl" style={displayFont}>
                Mulai dari satu undangan.
              </h2>
              <p className="mt-4 max-w-[48ch] text-sm leading-relaxed text-[#5f5144]">
                Buat draf, atur tamu, lalu bagikan. Halaman contoh sudah bisa
                dibuka sekarang.
              </p>
            </div>
            <div className="mt-7 lg:mt-0">
              <div className="flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/register"
                  className={`inline-flex items-center justify-center rounded-full bg-[#241c14] px-6 py-3.5 text-sm font-medium text-[#f6f1e8] transition hover:bg-[#3a2d20] active:translate-y-px ${focusRing}`}
                >
                  Buat undangan
                </Link>
                <Link
                  href="/demo-undangan/budi-santoso"
                  className={`inline-flex items-center justify-center rounded-full border border-[#cfc0aa] px-6 py-3.5 text-sm font-medium text-[#241c14] transition hover:border-[#241c14] active:translate-y-px ${focusRing}`}
                >
                  Lihat contoh
                </Link>
              </div>
              <p className="mt-3 text-xs text-[#7a6c5c]">
                Sudah punya akun?{" "}
                <Link href="/login" className={`font-medium text-[#241c14] underline underline-offset-4 ${focusRing}`}>
                  Masuk dashboard
                </Link>
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#ded3c2]">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-[#7a6c5c] sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="text-lg text-[#241c14]" style={displayFont}>
              Undangan
            </span>{" "}
            digital
          </p>
          <nav className="flex flex-wrap gap-4 sm:gap-6">
            <Link href="/demo-undangan/budi-santoso" className={`hover:text-[#241c14] ${focusRing}`}>
              Contoh undangan
            </Link>
            <Link href="/register" className={`hover:text-[#241c14] ${focusRing}`}>
              Buat undangan
            </Link>
            <Link href="/login" className={`hover:text-[#241c14] ${focusRing}`}>
              Masuk
            </Link>
          </nav>
          <p>{new Date().getFullYear()}</p>
        </div>
      </footer>
    </div>
  );
}
