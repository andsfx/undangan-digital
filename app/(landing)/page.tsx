import Link from "next/link";

const features = [
  {
    code: "RSVP",
    title: "RSVP per acara",
    body: "Tamu memilih hadir di akad, resepsi, atau keduanya. Jumlah orang ikut tercatat, bukan sekadar tebakan.",
  },
  {
    code: "UCAPAN",
    title: "Ucapan yang dimoderasi",
    body: "Setiap ucapan masuk sebagai pending. Anda memilih mana yang tampil di halaman undangan.",
  },
  {
    code: "TAUTAN",
    title: "Tamu dan WhatsApp",
    body: "Satu tautan pribadi per tamu. Kirim lewat WhatsApp, lalu tandai sudah terkirim tanpa blast otomatis.",
  },
  {
    code: "TEMA",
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

const faqs = [
  {
    question: "Apakah halaman undangan muncul di Google?",
    answer:
      "Tidak. Setiap halaman undangan dan tautan tamu otomatis diberi header noindex sehingga tidak terindeks mesin pencari, dan tamu tidak perlu membuat akun untuk membuka undangan atau mengisi RSVP.",
  },
  {
    question: "Bagaimana cara memasukkan daftar tamu dalam jumlah banyak?",
    answer:
      "Anda bisa menambahkan tamu satu per satu atau mengimpor file CSV (hingga 500 baris per unggah) langsung dari dashboard lengkap dengan gelar, kategori, jumlah kursi, dan pilihan acara akad atau resepsi.",
  },
  {
    question: "Apakah ada pengiriman blast WhatsApp otomatis?",
    answer:
      "Tidak ada blast otomatis agar nomor Anda tetap aman. Dashboard menyediakan tautan WhatsApp satu klik dengan pesan siap kirim untuk tiap tamu, lalu menandai status terkirim hingga dibuka.",
  },
];

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Undangan Digital",
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Web",
  inLanguage: "id-ID",
  description:
    "Undangan pernikahan digital privat dengan RSVP per acara, ucapan termoderasi, daftar tamu CSV, dan tautan pribadi per tamu.",
};

export default function Home() {
  const currentYear = new Date().getFullYear();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <a href="#utama" className="lp-skip">
        Lewati ke konten
      </a>

      <header className="lp-header lp-wrap">
        <Link href="/" className="lp-brand" aria-label="Undangan Digital, beranda">
          Undangan<span>.</span>
        </Link>

        <nav className="lp-nav" aria-label="Navigasi utama">
          <Link href="#fitur">Fitur</Link>
          <Link href="#cara-kerja">Cara kerja</Link>
          <Link href="/login" className="lp-nav-login">
            Masuk
          </Link>
          <Link href="/register" className="lp-nav-cta">
            Buat undangan
          </Link>
        </nav>
      </header>

      <main id="utama">
        <section className="lp-hero lp-wrap" aria-labelledby="hero-title">
          <div>
            <h1 id="hero-title" className="lp-title">
              Satu tiket <em>untuk satu tamu.</em>
            </h1>
            <p className="lp-lede">
              Undangan personal, RSVP per acara, dan manifest tamu yang siap
              berangkat. Tamu membuka tautannya, Anda melihat jawabannya.
            </p>
            <div className="lp-actions">
              <Link href="/register" className="bp-button bp-button--light">
                Buat undangan
              </Link>
              <Link href="/demo-undangan/budi-santoso" className="lp-link">
                Buka contoh undangan
              </Link>
            </div>

            <div className="lp-facts" aria-label="Ringkasan produk">
              <div>
                <span className="bp-label bp-label--light">Tautan</span>
                <strong>Satu per tamu</strong>
              </div>
              <div>
                <span className="bp-label bp-label--light">RSVP</span>
                <strong>Akad dan resepsi</strong>
              </div>
              <div>
                <span className="bp-label bp-label--light">Ucapan</span>
                <strong>Termoderasi</strong>
              </div>
            </div>
          </div>

          <article className="lp-ticket" aria-label="Contoh tiket undangan Rangga dan Ayu">
            <div className="lp-ticket-head">
              <span>Boarding pass</span>
              <span>Undangan pribadi</span>
            </div>

            <div className="lp-route">
              <div>
                <span className="bp-label">Mempelai</span>
                <p>Rangga</p>
              </div>
              <div className="lp-route-mid" aria-hidden="true">
                <span>&amp;</span>
              </div>
              <div>
                <span className="bp-label">Mempelai</span>
                <p>Ayu</p>
              </div>
            </div>

            <div className="lp-passenger">
              <span className="bp-label">Tamu undangan</span>
              <strong>Bapak Budi Santoso</strong>
            </div>

            <div className="lp-fields">
              <div>
                <span className="bp-label">Tanggal</span>
                <strong>29 Januari 2027</strong>
              </div>
              <div>
                <span className="bp-label">Lokasi</span>
                <strong>Balai Kartini</strong>
              </div>
              <div>
                <span className="bp-label">Acara</span>
                <strong>Akad &amp; Resepsi</strong>
              </div>
              <div>
                <span className="bp-label">Kursi</span>
                <strong>2 orang</strong>
              </div>
            </div>

            <div className="lp-stub">
              <span className="bp-label">Undangan pernikahan</span>
              <Link href="/demo-undangan/budi-santoso" className="bp-button">
                Buka undangan
              </Link>
              <p className="lp-stub-note">Data ilustrasi · demo Rangga &amp; Ayu</p>
            </div>
          </article>
        </section>

        <section id="fitur" className="lp-section lp-wrap">
          <h2>Semua yang dibutuhkan, tanpa menu yang membingungkan.</h2>

          <div className="lp-features">
            {features.map((feature) => (
              <article className="lp-feature" key={feature.code}>
                <span className="bp-label">{feature.code}</span>
                <div>
                  <h3>{feature.title}</h3>
                  <p>{feature.body}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="cara-kerja" className="lp-section lp-wrap">
          <h2>Dari draf ke tamu.</h2>

          <ol className="lp-steps">
            {steps.map((step, index) => (
              <li className="lp-step" key={step.title}>
                <span className="bp-label bp-label--light">Langkah {index + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="faq" className="lp-section lp-wrap" aria-labelledby="faq-title">
          <h2 id="faq-title">Pertanyaan yang sering muncul.</h2>

          <div className="lp-faq">
            {faqs.map((item) => (
              <details className="lp-faq-item" key={item.question}>
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="lp-close lp-wrap">
          <div className="lp-close-card">
            <div>
              <h2>Mulai dari satu undangan.</h2>
              <p>
                Buat draf, atur tamu, lalu bagikan. Halaman contoh sudah bisa
                dibuka sekarang.
              </p>
            </div>
            <div>
              <div className="lp-close-actions">
                <Link href="/register" className="bp-button bp-button--light">
                  Buat undangan
                </Link>
                <Link href="/demo-undangan/budi-santoso" className="bp-button">
                  Lihat contoh
                </Link>
              </div>
              <p className="lp-close-note">
                Sudah punya akun?{" "}
                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center underline"
                >
                  Masuk dashboard
                </Link>
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner lp-wrap">
          <p>Undangan Digital · {currentYear}</p>
          <nav aria-label="Navigasi footer">
            <Link href="/demo-undangan/budi-santoso">Contoh undangan</Link>
            <Link href="/register">Buat undangan</Link>
            <Link href="/login">Masuk</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
