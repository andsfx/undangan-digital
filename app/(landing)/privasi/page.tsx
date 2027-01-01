import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL, contactEmailHref, contactWhatsappHref } from "@/lib/contact";

const TITLE = "Kebijakan Privasi — Vowed";
const DESCRIPTION =
  "Cara Vowed memperlakukan data tamu: halaman undangan noindex, tanpa penyimpanan IP mentah, dan berkas undangan di penyimpanan privat dengan signed URL.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/privasi",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/privasi",
    siteName: "Vowed",
    type: "website",
    locale: "id_ID",
  },
  twitter: {
    card: "summary",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function PrivacyPage() {
  const currentYear = new Date().getFullYear();
  const contactEmail = contactEmailHref();
  const contactWhatsapp = contactWhatsappHref();

  return (
    <>
      <a href="#utama" className="lp-skip">
        Lewati ke konten
      </a>

      <header className="lp-header lp-wrap">
        <Link href="/" className="lp-brand" aria-label="Vowed, beranda">
          Vowed<span>.</span>
        </Link>
        <nav className="lp-nav" aria-label="Navigasi utama">
          <Link href="/">Beranda</Link>
          <Link href="/register" className="lp-nav-cta">
            Coba gratis
          </Link>
        </nav>
      </header>

      <main id="utama" className="lp-legal lp-wrap">
        <article className="lp-legal-card">
          <h1>Kebijakan privasi</h1>
          <p className="lp-legal-lead">
            Vowed adalah layanan undangan pernikahan digital. Halaman ini
            menjelaskan data apa yang diproses saat tamu membuka undangan,
            mengisi RSVP, atau mengirim ucapan, serta cara kami melindunginya.
          </p>

          <h2>Data tamu</h2>
          <p>
            Tamu tidak perlu membuat akun. Dari pasangan, dashboard menyimpan
            nama tamu, gelar, kategori, jumlah kursi, pilihan acara, nomor
            WhatsApp bila diisi, status pengiriman, dan waktu tautan pertama kali
            dibuka. Dari tamu, kami menyimpan jawaban RSVP per acara (hadir atau
            tidak hadir beserta jumlah orang) dan pesan ucapan yang dikirim.
            Jawaban ragu yang pernah dikirim tetap tersimpan sebagai riwayat.
          </p>
          <p>
            Tautan undangan bersifat personal per tamu. Siapa pun yang memegang
            tautan tersebut dapat membuka undangan, jadi bagikan hanya kepada tamu
            yang dimaksud.
          </p>

          <h2>Tidak diindeks mesin pencari</h2>
          <p>
            Semua halaman undangan dan tautan tamu diberi header{" "}
            <code>X-Robots-Tag: noindex, nofollow, noarchive</code> serta metadata{" "}
            <code>noindex</code>. Halaman undangan juga tidak didaftarkan di
            sitemap dan tidak ditautkan dari halaman publik Vowed.
          </p>

          <h2>Alamat IP dan kunjungan</h2>
          <p>
            Kami tidak menyimpan alamat IP mentah. Alamat IP hanya dipakai sesaat
            untuk menghitung hash SHA-256 dengan salt (<code>IP_HASH_SALT</code>);
            yang tersimpan di database hanyalah hash tersebut untuk membatasi laju
            permintaan RSVP dan ucapan. Saat undangan dibuka, kami mencatat
            kunjungan berupa hash user-agent dan waktu buka, tidak pernah alamat
            IP mentah.
          </p>

          <h2>Foto dan berkas</h2>
          <p>
            Foto galeri, gambar QRIS, dan musik disimpan di penyimpanan privat
            dan hanya diakses lewat signed URL yang berlaku 6 jam. Foto cover
            disimpan di bucket publik karena dipakai untuk gambar pratinjau tautan
            (Open Graph); berkas cover dapat dibuka oleh siapa pun yang mengetahui
            URL-nya. Jangan unggah berkas cover yang berisi data pribadi sensitif.
          </p>

          <h2>Ucapan dan moderasi</h2>
          <p>
            Ucapan tamu masuk berstatus menunggu dan baru tampil di halaman
            undangan setelah Anda setujui dari dashboard. Pesan yang berisi tautan
            ditolak, dan jumlah kiriman dibatasi per hash IP.
          </p>

          <h2>Kendali atas data</h2>
          <ul>
            <li>Mengubah atau menghapus data tamu dari halaman Tamu.</li>
            <li>Mengganti atau menghapus foto galeri, foto cover, QRIS, dan musik.</li>
            <li>Menyetujui atau menghapus ucapan dari halaman Ucapan.</li>
            <li>Mengarsipkan undangan sehingga tautannya berhenti bisa dibuka publik.</li>
          </ul>

          <h2>Kontak</h2>
          <p>
            Untuk pertanyaan tentang privasi atau permintaan penghapusan data,
            hubungi kontak dukungan Vowed berikut.
          </p>
          {contactEmail || contactWhatsapp ? (
            <div className="lp-legal-actions">
              {contactWhatsapp ? (
                <a
                  href={contactWhatsapp}
                  className="bp-button"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp
                </a>
              ) : null}
              {contactEmail ? (
                <a href={contactEmail} className="bp-button">
                  {CONTACT_EMAIL}
                </a>
              ) : null}
            </div>
          ) : (
            <p>
              Kontak dukungan belum diatur di halaman ini. Situs Vowed akan
              menampilkan kanal kontak setelah owner mengatur alamat email atau
              nomor WhatsApp dukungan.
            </p>
          )}
        </article>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner lp-wrap">
          <p>Vowed · {currentYear}</p>
          <nav aria-label="Navigasi footer">
            <Link href="/">Beranda</Link>
            <Link href="/register">Buat undangan</Link>
            <Link href="/login">Masuk</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
