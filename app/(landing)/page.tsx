import Link from "next/link";
import { Barcode } from "@/components/invitation/barcode";
import { HeroTicket } from "./hero-ticket";
import { LandingMotion } from "./landing-motion";
import {
  CONTACT_EMAIL,
  contactEmailHref,
  contactWhatsappHref,
} from "@/lib/contact";

const SITE_URL = "https://vowed.web.id";

/** Nominal paket dipisah di sini supaya owner dapat mengubahnya tanpa menyentuh JSX. */
const PRICING = {
  draft: {
    name: "Draf Gratis",
    price: "Rp0",
    priceNote: "tanpa biaya",
    note: "Untuk mencoba alur sebelum publikasi.",
    features: [
      "Menyusun undangan",
      "Mengatur acara",
      "Mencoba tema & warna",
      "Mengecek alur dashboard",
    ],
    ctaLabel: "Coba buat gratis",
    ctaHref: "/register",
  },
  full: {
    name: "Paket Lengkap",
    price: "Rp79.000",
    priceNote: "sekali bayar",
    note: "Aktif selamanya.",
    features: [
      "Tema First Class & warna kustom",
      "Tamu & impor CSV",
      "RSVP multi-acara",
      "Amplop digital & QRIS",
      "E-tiket PNG",
      "Kolaborasi tim",
      "Musik latar",
      "Galeri foto",
    ],
    ctaLabel: "Buat draf dulu",
    ctaHref: "/register",
  },
} as const;

const features = [
  {
    title: "RSVP per acara",
    body: "Tamu menjawab kehadiran untuk akad, resepsi, atau keduanya. Jumlah orang mengikuti kuota kursi yang Anda tetapkan.",
  },
  {
    title: "Daftar tamu CSV & kirim WhatsApp",
    body: "Impor hingga 500 tamu per berkas atau tambah satu per satu. Template pesan bisa diatur per kategori; tautan WhatsApp dibuka satu klik, tanpa blast otomatis.",
  },
  {
    title: "Amplop digital & QRIS",
    body: "Tampilkan rekening bank, e-wallet, alamat kirim hadiah, dan gambar QRIS yang bisa disimpan tamu.",
  },
  {
    title: "E-tiket personal & simpan kalender",
    body: "Setiap tamu bisa mengunduh e-tiket PNG atas namanya, membuka peta lokasi, dan menyimpan jadwal lewat Google Calendar atau berkas .ics.",
  },
  {
    title: "Kolaborasi tim",
    body: "Ajak pasangan sebagai Editor dan panitia sebagai Viewer. Keduanya memakai akun sendiri dengan akses yang sudah diatur.",
  },
  {
    title: "Privasi sebagai bawaan",
    body: "Semua halaman undangan diberi noindex, tautan tamu bersifat personal tanpa akun, dan ucapan baru tampil setelah Anda moderasi.",
  },
];

const steps = [
  {
    title: "Buat draf & atur tampilan",
    body: "Isi nama mempelai, tanggal, dan acara. Sesuaikan tampilan dan warna undangan, lalu simpan sebagai draf sampai Anda siap.",
  },
  {
    title: "Masukkan daftar tamu",
    body: "Tambah satu per satu atau impor CSV hingga 500 baris. Setiap tamu mendapat tautan sendiri lengkap dengan kuota kursi dan acara yang diundang.",
  },
  {
    title: "Bagikan lewat WhatsApp & pantau RSVP",
    body: "Kirim tautan dari dashboard lewat WhatsApp, lalu pantau status terkirim, dibuka, dan jawaban RSVP per acara di satu halaman.",
  },
];

const faqs = [
  {
    question: "Apakah bisa mencoba buat undangan dulu sebelum bayar, dan berapa lama masa aktifnya?",
    answer:
      `Bisa. Undangan tersimpan sebagai draf gratis (Rp0) tanpa masa kedaluwarsa otomatis dan tidak bisa dibuka publik sampai Anda publikasikan. Selama masih draf, Anda bebas mengatur acara, tema, dan daftar tamu; undangan juga bisa diarsipkan kapan saja. Untuk membuka tautan ke tamu, aktifkan Paket Lengkap (${PRICING.full.price} sekali bayar, aktif selamanya) lewat admin terlebih dahulu.`,
  },
  {
    question: "Apakah data acara, foto, atau daftar tamu masih bisa diubah setelah undangan disebar?",
    answer:
      "Masih. Perubahan acara, tema, foto, musik, amplop, dan daftar tamu berlaku di tautan yang sudah dibagikan setelah disimpan. Yang terkunci setelah publikasi hanya slug alamat undangan; untuk menggantinya, kembalikan undangan ke draf terlebih dahulu.",
  },
  {
    question: "Apakah halaman undangan muncul di pencarian Google?",
    answer:
      "Tidak. Setiap halaman undangan dan tautan tamu diberi header X-Robots-Tag: noindex, nofollow, noarchive serta metadata noindex, sehingga tidak diindeks mesin pencari. Tamu juga tidak perlu membuat akun untuk membuka undangan, mengisi RSVP, atau mengirim ucapan.",
  },
  {
    question: "Apakah mendukung amplop digital, QRIS, galeri foto, dan musik latar sendiri?",
    answer:
      "Mendukung. Anda bisa menambahkan rekening bank, e-wallet, alamat kirim hadiah, dan gambar QRIS yang bisa disimpan tamu. Galeri foto dan musik latar memakai berkas yang Anda unggah sendiri; musik baru berbunyi setelah tamu menekan Buka Undangan, tidak autoplay.",
  },
  {
    question: "Bagaimana cara memasukkan banyak tamu sekaligus?",
    answer:
      "Gunakan impor CSV di halaman Tamu, maksimal 500 baris per unggah. Kolom yang dikenali: nama, gelar, telepon, kategori, kursi, dan acara. Untuk jumlah sedikit, tamu bisa ditambah satu per satu.",
  },
  {
    question: "Apakah ada pengiriman blast WhatsApp otomatis?",
    answer:
      "Tidak ada blast otomatis agar nomor Anda tetap aman. Dashboard menyediakan tautan WhatsApp satu klik dengan pesan yang sudah diisi dari template per kategori; Anda tetap mengirim dari aplikasi WhatsApp sendiri. Setelah ditandai, status tamu berubah dari Belum dikirim menjadi Terkirim, lalu Dibuka saat tautannya dibuka.",
  },
];

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Vowed",
  url: SITE_URL,
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Web",
  inLanguage: "id-ID",
  description:
    "Vowed - Undangan Pernikahan Digital Privat dengan RSVP per Acara. Undangan pernikahan digital privat dengan nama tamu personal, RSVP akad & resepsi, amplop digital QRIS, e-tiket PNG, dan kirim WhatsApp satu klik.",
};

/** Pola dekoratif QRIS untuk kartu ilustrasi; bukan kode QR yang dapat dipindai. */
const MOCK_QR = [
  "111111101",
  "100010101",
  "101110101",
  "101000001",
  "101011111",
  "000010100",
  "111100101",
  "100000001",
  "111111101",
];

function MockQr() {
  return (
    <svg className="lp-mock-qr" viewBox="0 0 9 9" aria-hidden="true" focusable="false">
      {MOCK_QR.flatMap((row, y) =>
        [...row].map((cell, x) =>
          cell === "1" ? (
            <rect key={`${x}-${y}`} x={x} y={y} width="0.92" height="0.92" />
          ) : null,
        ),
      )}
    </svg>
  );
}

export default function Home() {
  const currentYear = new Date().getFullYear();
  const contactEmail = contactEmailHref();
  const contactWhatsapp = contactWhatsappHref();
  const contactHref = contactWhatsapp ?? contactEmail;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <LandingMotion />

      <a href="#utama" className="lp-skip">
        Lewati ke konten
      </a>

      <header className="lp-header lp-wrap">
        <Link href="/" className="lp-brand" aria-label="Vowed, beranda">
          Vowed<span>.</span>
        </Link>

        <nav className="lp-nav" aria-label="Navigasi utama">
          <Link href="#pratinjau" className="lp-nav-secondary">
            Pratinjau
          </Link>
          <Link href="#fitur" className="lp-nav-secondary">
            Fitur
          </Link>
          <Link href="#cara-kerja" className="lp-nav-secondary">
            Cara kerja
          </Link>
          <Link href="#harga" className="lp-nav-secondary">
            Harga
          </Link>
          <Link href="#faq" className="lp-nav-secondary">
            FAQ
          </Link>
          <Link href="/login">Masuk</Link>
          <Link href="/register" className="lp-nav-cta">
            Coba gratis
          </Link>
        </nav>
      </header>

      <nav className="lp-subnav lp-wrap" aria-label="Navigasi seksi">
        <Link href="#pratinjau">Pratinjau</Link>
        <Link href="#fitur">Fitur</Link>
        <Link href="#cara-kerja">Cara kerja</Link>
        <Link href="#harga">Harga</Link>
        <Link href="#faq">FAQ</Link>
      </nav>

      <main id="utama">
        <section className="lp-hero lp-wrap" aria-labelledby="hero-title">
          <div>
            <h1 id="hero-title" className="lp-title">
              Satu tiket <em>untuk satu tamu.</em>
            </h1>
            <p className="lp-lede">
              Undangan pernikahan digital privat dengan nama tamu personal, RSVP
              akad &amp; resepsi, amplop digital QRIS, dan kirim lewat WhatsApp
              cukup satu klik. Setiap tamu membuka tautannya sendiri tanpa perlu
              membuat akun, dan Anda memantau semua jawaban dari satu dashboard.
            </p>
            <div className="lp-actions">
              <Link href="/register" className="bp-button bp-button--light">
                Coba buat gratis
              </Link>
              <Link href="/demo-undangan/budi-santoso" className="lp-link">
                Buka contoh undangan
              </Link>
            </div>
            <p className="lp-hero-note">
              Susun sebagai draf dulu, publikasikan saat sudah siap.
            </p>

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

          <HeroTicket />
        </section>

        <section id="pratinjau" className="lp-showcase" aria-labelledby="pratinjau-title">
          <div className="lp-wrap">
            <h2 id="pratinjau-title">Lihat sendiri, bukan janji.</h2>
            <p className="lp-showcase-lead">
              Empat tampilan dari undangan dan dashboard Vowed. Semua nama,
              tanggal, dan angka di bawah adalah ilustrasi demo Rangga &amp; Ayu.
            </p>

            <div className="lp-showcase-grid">
              <article className="lp-showcase-card">
                <div className="lp-mock" aria-hidden="true">
                  <div className="lp-mock-head">
                    <span>RSVP</span>
                    <span>Undangan pribadi</span>
                  </div>
                  <div className="lp-mock-event">
                    <p className="lp-mock-event-title">Akad Nikah</p>
                    <p className="lp-mock-meta">12 Des 2026 · 09.00 · Masjid Al-Azhar</p>
                    <div className="lp-mock-chips">
                      <span className="is-selected">Hadir</span>
                      <span>Tidak hadir</span>
                      <span>Ragu</span>
                    </div>
                  </div>
                  <div className="lp-mock-event">
                    <p className="lp-mock-event-title">Resepsi</p>
                    <p className="lp-mock-meta">12 Des 2026 · 11.00 · Balai Kartini</p>
                    <div className="lp-mock-chips">
                      <span className="is-selected">Hadir</span>
                      <span>Tidak hadir</span>
                      <span>Ragu</span>
                    </div>
                  </div>
                  <div className="lp-mock-pax">
                    <span className="lp-mock-meta">Jumlah orang</span>
                    <span className="lp-mock-stepper">
                      <span>−</span>
                      <strong>2</strong>
                      <span>+</span>
                    </span>
                    <span className="lp-mock-meta">dari kuota 2 kursi</span>
                  </div>
                </div>
                <h3>RSVP per Acara &amp; Kuota Kursi</h3>
                <p>
                  Tamu menjawab kehadiran untuk akad, resepsi, atau keduanya.
                  Jumlah orang mengikuti kuota kursi yang Anda tetapkan.
                </p>
                <span className="bp-label lp-showcase-tag">Ilustrasi tampilan</span>
              </article>

              <article className="lp-showcase-card">
                <div className="lp-mock lp-mock-gift" aria-hidden="true">
                  <div className="lp-mock-head">
                    <span>Transfer bank</span>
                    <span>BCA</span>
                  </div>
                  <p className="lp-mock-number">1234567890</p>
                  <p className="lp-mock-meta">a.n. Rangga Pratama</p>
                  <div className="lp-mock-qris-row">
                    <MockQr />
                    <div className="lp-mock-qris-copy">
                      <p className="lp-mock-event-title">QRIS</p>
                      <p className="lp-mock-meta">
                        Pindai lewat aplikasi bank atau e-wallet.
                      </p>
                      <span className="lp-mock-btn">Simpan QR</span>
                    </div>
                  </div>
                </div>
                <h3>Amplop Digital &amp; QRIS</h3>
                <p>
                  Rekening bank, e-wallet, alamat kirim hadiah, dan gambar QRIS
                  yang bisa disimpan tamu.
                </p>
                <span className="bp-label lp-showcase-tag">Ilustrasi tampilan</span>
              </article>

              <article className="lp-showcase-card">
                <div className="lp-mock lp-mock-eticket" aria-hidden="true">
                  <div className="lp-mock-head">
                    <span>E-tiket</span>
                    <span>Undangan pribadi</span>
                  </div>
                  <p className="lp-mock-meta">Kepada</p>
                  <p className="lp-mock-passenger">Bapak Budi Santoso</p>
                  <div className="lp-mock-grid">
                    <div>
                      <span className="lp-mock-meta">Tanggal</span>
                      <strong>12 Des 2026</strong>
                    </div>
                    <div>
                      <span className="lp-mock-meta">Kursi</span>
                      <strong>2 orang</strong>
                    </div>
                  </div>
                  <div className="lp-mock-eticket-stub">
                    <Barcode
                      value="demo-eticket-budi-santoso"
                      count={26}
                      className="lp-mock-barcode"
                    />
                    <span className="lp-mock-btn">Simpan e-tiket PNG</span>
                  </div>
                </div>
                <h3>E-Tiket Personal PNG</h3>
                <p>
                  Tamu bisa mengunduh tiket PNG atas namanya sendiri, lengkap
                  dengan tanggal, acara, dan jumlah kursi.
                </p>
                <span className="bp-label lp-showcase-tag">Ilustrasi tampilan</span>
              </article>

              <article className="lp-showcase-card">
                <div className="lp-mock" aria-hidden="true">
                  <div className="lp-mock-head">
                    <span>Daftar tamu</span>
                    <span>Dashboard</span>
                  </div>
                  <div className="lp-mock-guest">
                    <div>
                      <p className="lp-mock-passenger">Bapak Budi Santoso</p>
                      <p className="lp-mock-meta">VIP · 2 kursi</p>
                    </div>
                    <span className="lp-mock-btn">Kirim WA</span>
                  </div>
                  <div className="lp-mock-flow">
                    <span className="lp-mock-status">Belum dikirim</span>
                    <span className="lp-mock-arrow">→</span>
                    <span className="lp-mock-status">Terkirim</span>
                    <span className="lp-mock-arrow">→</span>
                    <span className="lp-mock-status">Dibuka</span>
                    <span className="lp-mock-arrow">→</span>
                    <span className="lp-mock-status is-done">Hadir</span>
                  </div>
                </div>
                <h3>Dashboard Tamu &amp; Kirim WA</h3>
                <p>
                  Pantau status Belum dikirim, Terkirim, Dibuka, sampai Hadir.
                  Tombol WhatsApp membuka pesan siap kirim untuk tiap tamu.
                </p>
                <span className="bp-label lp-showcase-tag">Ilustrasi tampilan</span>
              </article>
            </div>

            <div className="lp-showcase-cta">
              <Link href="/demo-undangan/budi-santoso" className="bp-button">
                Buka contoh undangan lengkap
              </Link>
            </div>
          </div>
        </section>

        <section id="fitur" className="lp-section lp-wrap" aria-labelledby="fitur-title">
          <h2 id="fitur-title">Semua yang dibutuhkan, tanpa menu yang membingungkan.</h2>

          <div className="lp-features">
            {features.map((feature) => (
              <article className="lp-feature" key={feature.title}>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="cara-kerja" className="lp-section lp-wrap" aria-labelledby="cara-kerja-title">
          <h2 id="cara-kerja-title">Dari draf ke tamu.</h2>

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

        <section id="harga" className="lp-section lp-wrap" aria-labelledby="harga-title">
          <h2 id="harga-title">Harga yang jelas, tanpa kejutan.</h2>
          <p className="lp-section-lead">
            Tanpa hitungan mundur dan tanpa diskon coret. Mulai dari draf gratis
            sampai paket lengkap sekali bayar.
          </p>

          <div className="lp-pricing">
            <article className="lp-price-card">
              <h3>{PRICING.draft.name}</h3>
              <p className="lp-price-amount">{PRICING.draft.price}</p>
              <p className="lp-price-note">{PRICING.draft.priceNote}</p>
              <p className="lp-price-desc">{PRICING.draft.note}</p>
              <ul className="lp-price-list">
                {PRICING.draft.features.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <Link href={PRICING.draft.ctaHref} className="bp-button">
                {PRICING.draft.ctaLabel}
              </Link>
            </article>

            <article className="lp-price-card lp-price-card--full">
              <h3>{PRICING.full.name}</h3>
              <p className="lp-price-amount">{PRICING.full.price}</p>
              <p className="lp-price-note">{PRICING.full.priceNote}</p>
              <p className="lp-price-desc">{PRICING.full.note}</p>
              <ul className="lp-price-list">
                {PRICING.full.features.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              {contactHref ? (
                <a
                  href={contactHref}
                  className="bp-button"
                  {...(contactWhatsapp
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : {})}
                >
                  {contactWhatsapp ? "Hubungi via WhatsApp" : "Email untuk aktivasi"}
                </a>
              ) : (
                <Link href={PRICING.full.ctaHref} className="bp-button">
                  {PRICING.full.ctaLabel}
                </Link>
              )}
            </article>
          </div>

          <p className="lp-price-disclaimer">
            Pembayaran otomatis belum aktif.{" "}
            {contactHref ? (
              <>
                Buat draf dulu di{" "}
                <Link href="/register">halaman pendaftaran</Link>, atau hubungi{" "}
                {contactWhatsapp ? (
                  <a href={contactWhatsapp} target="_blank" rel="noopener noreferrer">
                    WhatsApp
                  </a>
                ) : null}
                {contactWhatsapp && contactEmail ? " / " : null}
                {contactEmail ? <a href={contactEmail}>{CONTACT_EMAIL}</a> : null}{" "}
                untuk aktivasi Paket Lengkap.
              </>
            ) : (
              <>
                Tombol Paket Lengkap diarahkan ke{" "}
                <Link href="/register">pendaftaran</Link> agar Anda bisa membuat
                draf terlebih dahulu.
              </>
            )}
          </p>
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

        <section className="lp-close lp-wrap" aria-labelledby="mulai-title">
          <div className="lp-close-card">
            <div>
              <h2 id="mulai-title">Mulai dari satu undangan.</h2>
              <p>
                Buat draf, atur tamu, lalu bagikan. Halaman contoh sudah bisa
                dibuka sekarang.
              </p>
            </div>
            <div>
              <div className="lp-close-actions">
                <Link href="/register" className="bp-button bp-button--light">
                  Coba buat gratis
                </Link>
                <Link href="/demo-undangan/budi-santoso" className="bp-button bp-button--ghost-light">
                  Buka contoh undangan
                </Link>
              </div>
              <p className="lp-close-note">
                <span>Sudah punya akun?</span>
                <Link href="/login">Masuk dashboard</Link>
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner lp-wrap">
          <p>Vowed · {currentYear}</p>
          <nav aria-label="Navigasi footer">
            <Link href="/demo-undangan/budi-santoso">Contoh undangan</Link>
            <Link href="/register">Buat undangan</Link>
            <Link href="/login">Masuk</Link>
            <Link href="/privasi">Kebijakan privasi</Link>
          </nav>
          {contactEmail || contactWhatsapp ? (
            <nav className="lp-footer-contact" aria-label="Kontak dukungan">
              {contactEmail ? <a href={contactEmail}>Email</a> : null}
              {contactWhatsapp ? (
                <a href={contactWhatsapp} target="_blank" rel="noopener noreferrer">
                  WhatsApp
                </a>
              ) : null}
            </nav>
          ) : null}
        </div>
      </footer>
    </>
  );
}
