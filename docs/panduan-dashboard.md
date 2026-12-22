# Panduan Dashboard

Panduan pemakaian dashboard undangan (Fase 5). Semua contoh memakai fixture demo lokal.
Untuk pemetaan keputusan skema, lihat [`konfigurasi-dashboard.md`](konfigurasi-dashboard.md).

## 1. Masuk, lupa password, keluar

**Fixture demo (lokal).** Jalankan `npm run seed:demo`, lalu masuk dengan:

```
email    : demo@undangan.local
password : DemoUndangan2027!
```

Seed membuat undangan `demo-undangan` berstatus `active`, dua acara (akad + resepsi), tiga
tamu, pengaturan tema, dan beberapa ucapan. Jangan pakai kredensial ini di produksi.

- **Masuk** — `/login`, email + password. Pesan gagal selalu generik ("Email atau password
  salah."), tidak membedakan email tidak terdaftar dari password salah.
- **Daftar** — `/register`, email + password (8–72 karakter). Akun langsung aktif dan
  langsung masuk (tanpa email konfirmasi); email yang sudah terdaftar mendapat pesan gagal
  generik. Pendaftaran **tidak** otomatis membuat undangan; setelah masuk, buat undangan
  pertama lewat formulir "Buat undangan" di `/dashboard`.
- **Lupa password** — tautan "Lupa password?" di `/login` → `/reset-password`. Masukkan
  email; balasan selalu sama ("Jika email terdaftar, tautan reset password sudah dikirim.")
  agar tidak bisa dipakai menebak email terdaftar. Tautan email mengarah ke
  `/auth/callback?next=/update-password`; setelah sesi dibuat, `/update-password` meminta
  password baru (8–72 karakter, konfirmasi harus sama) lalu kembali ke dashboard.
- **Keluar** — tombol "Keluar" di header dashboard memanggil `signOut` lalu kembali ke
  `/login`.

## 2. Navigasi dan peran

Header berisi "Undangan Saya" (`/dashboard`), "Vendor" (`/dashboard/vendors`), email user,
dan tombol Keluar. Di dalam satu undangan tersedia tab Ringkasan, Editor, Acara, Tamu,
Tema, Galeri, Hadiah, RSVP, dan Ucapan. Pemilik juga melihat tab Tim untuk mengatur akses.

Peran anggota undangan (`invitation_members.role`):

| Peran | Baca | Ubah data undangan | Publikasi |
| --- | --- | --- | --- |
| `viewer` | ya | tidak | tidak |
| `editor` | ya | ya | tidak |
| `owner` | ya | ya | ya |

Non-anggota mendapat 404 agar keberadaan undangan orang lain tidak bisa ditebak.
Panel Publikasi dan tab Tim hanya tersedia bagi pemilik. Di halaman Tamu, kontrol
perubahan dan penyimpanan template WhatsApp dinonaktifkan bagi peran hanya lihat.
Server tetap memeriksa peran setiap kali perubahan dikirim.

**Superadmin platform.** Selain peran per undangan, ada peran global superadmin
yang tercatat di tabel `platform_admins` (bukan kolom di `profiles`; tabel ini
tanpa policy RLS dan privilege-nya dicabut dari user biasa, sehingga hanya service
role yang bisa membacanya). Superadmin melihat menu **Admin** di header dashboard,
membuka `/dashboard/admin`, lalu bisa:

- melihat dan mengelola semua undangan (aktifkan, jadikan draf, arsipkan,
  pulihkan, hapus/pulihkan dari daftar hapus) tanpa menjadi anggota;
- membuka dashboard undangan mana pun sebagai owner;
- menjadikan pengguna lain superadmin atau mencabutnya (tidak bisa mengubah
  peran akun sendiri, sehingga selalu tersisa minimal satu superadmin).

Superadmin pertama diangkat lewat skrip service-role/SQL, setelah akunnya
terdaftar lewat `/register`:

```bash
npx tsx scripts/grant-superadmin.ts email@contoh.com
npx tsx scripts/grant-superadmin.ts email@contoh.com --revoke
```

Login tetap sama seperti pengguna biasa di `/login`; tidak ada halaman login
terpisah. Setelah login, superadmin diarahkan ke dashboard dan dapat memilih
menu **Admin**.

Batasan akses superadmin:
- Non-superadmin yang membuka `/dashboard/admin` mendapat halaman 404, bukan 403.
- Superadmin mendapat akses setara `owner` ke undangan mana pun yang datanya masih ada,
  tanpa perlu baris di `invitation_members`.
- Superadmin tidak dapat mencabut perannya sendiri dari halaman Admin. Untuk
  mengembalikan akun menjadi pengguna biasa, pakai skrip `--revoke` di atas.
- Status superadmin dibaca lewat service role dan di-cache per request; error query
  tidak pernah menaikkan hak akses.

## 3. Membuat undangan dan ringkasan

**Membuat undangan.** Form "Buat undangan" di `/dashboard` meminta dua nama panggilan dan
slug opsional. Slug kosong dibuat otomatis dari nama (mis. `rangga-ayu`); bila bentrok,
server menambahkan `-2`, `-3`, dan seterusnya. Undangan baru berstatus draf dan langsung
membuka halaman Editor. Trigger database membuat membership `owner` dan baris
`invitation_settings`; tidak ada langkah tambahan.

`/dashboard/{invitationId}` menampilkan nama panggilan mempelai, tautan slug publik
(`/{slug}`), status undangan (`draft`/`active`/`archived`), peran Anda, dan ID undangan.
ID berguna saat menyiapkan fixture atau menelusuri baris database.

Statistik kunjungan menampilkan total tayangan, jumlah 7 hari terakhir, dan bar harian.
Hari berganti pukul 00.00 WIB. Tayangan menghitung kunjungan tercatat, termasuk
kunjungan berulang, bukan orang berbeda. Jika pencatatan belum aktif atau data gagal
dimuat, ringkasan menampilkan keterangannya.

### Arsip dan salinan undangan

Di daftar Undangan saya, pemilik dapat memilih **Arsipkan** untuk menutup tautan
publik tanpa menghapus data. **Kembalikan ke draf** memulihkan undangan agar bisa
diedit dan dipublikasikan lagi.

**Duplikasi** membuat draf baru dengan alamat unik. Informasi mempelai, acara,
tema, pengaturan, hadiah, dan berkas ikut disalin. Tamu, jawaban RSVP, ucapan,
statistik kunjungan, dan anggota tim tidak ikut disalin.

### Mengatur tim

Pemilik membuka tab Tim, mengisi email pasangan atau panitia, lalu memilih Editor
atau Hanya lihat. Pilih Buat undangan, lalu Salin pesan undangan untuk membagikan
tautan lewat WhatsApp atau kanal lain. Aplikasi tidak mengirim email otomatis.

Penerima masuk atau membuat akun dengan email yang diundang, lalu membuka tautan
dan memilih Terima akses. Tautan berlaku 14 hari dan hanya bisa diterima sekali.
Pemilik bisa mencabut tautan yang belum diterima, mengubah peran anggota, atau
menghapus aksesnya. Akses pemilik tidak bisa dihapus dari halaman ini.


## 4. Editor dan publikasi

`/dashboard/{invitationId}/edit`.

| Isian | Aturan |
| --- | --- |
| Nama panggilan pria / wanita | wajib, maks 60 karakter; dipakai cover |
| Nama lengkap pria / wanita | opsional, maks 120 |
| Orang tua pria / wanita | opsional, maks 160 |
| Teks kutipan | opsional, maks 500 |
| Sumber kutipan | opsional, maks 120 |
| Foto sampul | panel terpisah di bawah form: unggah JPG/PNG/WebP maks 4 MB ke bucket `covers`, pratinjau langsung, tombol hapus |
| Slug | wajib; `^[a-z0-9-]{3,60}$`, tanpa `-` di awal/akhir, bukan slug terlarang |

Slug terlarang: `dashboard`, `login`, `register`, `reset-password`, `auth`, `api`, `demo`,
`admin`, `undangan`, `_next`. Daftar ada di `lib/dashboard/slug.ts` — menambah route baru
berarti memperbarui daftar itu.

**Slug hanya bisa diubah selama undangan masih draf.** Bila status sudah `active`, isian
slug ditolak dengan pesan "Slug hanya bisa diubah selama undangan masih draf." Slug unik
global, termasuk terhadap undangan yang sudah di-soft-delete; bentrok dilaporkan sebagai
"Slug sudah dipakai." Fixture demo berstatus aktif, jadi slug `demo-undangan` read-only.

**Publikasi** (tombol "Publikasikan undangan", hanya `owner`) mensyaratkan:

1. slug valid (format + bukan terlarang),
2. kedua nama panggilan tidak kosong,
3. minimal satu acara dengan `is_active = true`.

Bila lolos: `status = 'active'` dan `published_at` diisi sekali (tidak ditimpa saat
publikasi ulang). Undangan yang sudah aktif hanya menampilkan "Undangan sudah aktif dan
bisa dibuka tamu."

## 5. Acara

`/dashboard/{invitationId}/events`. Satu baris = satu acara; **tidak ada batas dua acara**
— akad, resepsi, dan `lainnya` boleh lebih dari satu.

| Isian | Aturan |
| --- | --- |
| Jenis | `akad`, `resepsi`, `lainnya` |
| Judul | wajib, maks 120 |
| Mulai (WIB) | wajib, `datetime-local` |
| Selesai (WIB) | opsional, harus **setelah** waktu mulai |
| Nama venue | opsional, maks 160 |
| Alamat | opsional, maks 300 |
| URL peta | opsional, `http`/`https`, maks 500 |
| Lintang / Bujur | opsional; −90..90 dan −180..180; harus diisi berpasangan |
| Urutan | bilangan bulat 0–9999 |
| Aktif | checkbox; nonaktif menyembunyikan acara tanpa menghapus |

**Zona waktu.** Input dibaca sebagai **WIB (Asia/Jakarta, UTC+7 tetap)** lalu disimpan
sebagai `timestamptz` UTC. Contoh: `2026-12-12T09:00` → `2026-12-12T02:00:00.000Z`. Nilai
yang tidak ada (mis. 30 Februari) ditolak, bukan digeser ke bulan berikutnya.

**Hapus acara = hapus data terkait.** `deleteEvent` adalah hard delete; FK
`rsvp.event_id` dan `guest_events.event_id` memakai `on delete cascade`. Dialog konfirmasi
menyebutkan RSVP dan jadwal tamu ikut terhapus. Untuk sekadar menyembunyikan acara,
matikan **Aktif**, jangan hapus.

## 6. Tamu

`/dashboard/{invitationId}/guests`.

Tambah/ubah tamu: nama (wajib, maks 120), gelar (`tanpa_gelar`, `bapak`, `ibu`, `sdr`,
`saudara`, `keluarga`), telepon (opsional, maks 40), kategori (`keluarga`, `kantor`,
`teman`, `tetangga`, `vip`, `lainnya`), kursi (1–20), dan centang acara yang diundang.
Slug tamu dibuat otomatis dari nama (`Budi Santoso` → `budi-santoso`, variasi `-2`…`-20`
bila bentrok) dan menjadi bagian tautan pribadi `/{slugUndangan}/{slugTamu}`.

**Hapus tamu = soft delete** (`deleted_at`). Tamu tidak bisa lagi membuka undangan, tetapi
RSVP, ucapan, dan statistik kunjungannya tetap tersimpan. Slug tamu yang sudah dihapus
tetap "menahan" nama tersebut, jadi menambah tamu dengan nama sama akan memakai sufiks.

### Import CSV

Header wajib **persis** ini, enam kolom, urutan tetap (tidak peka huruf besar/kecil):

```
nama,gelar,telepon,kategori,kursi,acara
```

Contoh:

```
nama,gelar,telepon,kategori,kursi,acara
Budi Santoso,bapak,081234567890,vip,2,akad;resepsi
Siti Aminah,ibu,+6281234567891,keluarga,2,
Andi Wijaya,tanpa_gelar,,teman,1,resepsi
```

Aturan per kolom:

| Kolom | Nilai | Kosong |
| --- | --- | --- |
| `nama` | wajib, maks 120 | baris ditolak |
| `gelar` | `tanpa_gelar`, `bapak`, `ibu`, `sdr`, `saudara`, `keluarga` | `tanpa_gelar` |
| `telepon` | maks 40 | `null` (tombol WA nonaktif) |
| `kategori` | `keluarga`, `kantor`, `teman`, `tetangga`, `vip`, `lainnya` | `lainnya` |
| `kursi` | bilangan bulat 1–20 | `1` |
| `acara` | jenis acara dipisah `;` (`akad;resepsi`), satu atau lebih | semua acara **aktif** |

- Jenis acara di kolom `acara` harus sudah ada di undangan; `akad` tanpa acara akad
  menghasilkan error "acara akad belum dibuat".
- Batas: **500 baris data** dan **256 KB** per import (file `.csv` atau teks yang
  ditempel; keduanya bisa dipakai, isi file menang bila keduanya diisi).
- **All-or-nothing:** semua baris divalidasi lebih dulu; satu error membatalkan seluruh
  import dan tidak ada data yang ditulis. Daftar error menampilkan maksimal 10 baris
  pertama, dengan nomor baris (baris 1 = header).
- Slug bentrok (termasuk dengan tamu soft-deleted) dilaporkan per baris.
- Penulisan tetap dijaga: bila insert tamu atau tautan acara gagal di tengah jalan,
  tamu yang sudah masuk dihapus lagi.

### Helper WhatsApp

- Nomor dinormalisasi ke format internasional tanpa `+`. Diterima: `+62…`, `62…`, `08…`
  → `628…`. Nomor lain (tanpa awalan yang dikenal, atau kosong) membuat tombol WA diganti
  label "Nomor tidak valid"; perbaiki nomor lewat form Ubah.
- Tombol **WhatsApp** membuka `https://wa.me/{nomor}?text=...` di tab baru. Tidak ada
  pengiriman otomatis/blast: satu klik per tamu.
- Template pesan mendukung `{nama}`, `{mempelai}`, `{link}`, `{acara}`, dan `{kursi}`.
  Acara dan jumlah orang mengikuti data masing-masing tamu.
- Tersedia tiga pesan yang bisa diubah: Formal / Keluarga, Santai / Teman, dan Rekan
  Kantor. Kategori keluarga, teman, dan kantor memakai pesan masing-masing. Kategori
  lain memakai template bawaan yang dipilih.
- Pemilik dan editor memilih Simpan template agar pesan tersimpan untuk semua perangkat
  dan anggota tim. Tautan WhatsApp memakai versi tersimpan. Perubahan yang belum
  disimpan tidak ikut dikirim. Peran hanya lihat tidak bisa menyimpan template.
- **Tandai terkirim** mengisi `delivery = 'terkirim'` dan `sent_at` (klik ulang tidak
  menggeser waktu pertama). Kolom status menampilkan "Dibuka" bila tamu sudah membuka
  undangan, plus tanda "Sudah RSVP" bila sudah mengisi konfirmasi.

Filter tamu: Semua, Belum dikirim, Terkirim, Dibuka, Belum RSVP.

## 7. Tema dan musik

`/dashboard/{invitationId}/theme`. Satu form menyimpan seluruh pengaturan sekaligus
(`updateSettings`); perubahan baru berlaku setelah tombol simpan ditekan.

- **Tema** — 4 preset: Editorial Ivory, Forest Sage, Terracotta Sunset, Midnight Ink.
  Setelah memilih preset, lima warna bisa dikustom: `bg`, `surface`, `text`, `muted`,
  `accent`. Semua wajib format `#rrggbb`; nilai tidak valid menolak seluruh simpanan.
  `font`/`scale`/`radius`/`spacing` di `design_tokens` dipertahankan, hanya `colors` yang
  diganti.
- **Urutan & visibilitas section** — section yang dikenal: Sampul, Kutipan, Mempelai,
  Hitung mundur, Acara & dress code, Lokasi, Cerita, Galeri, Hadiah, RSVP & ucapan, Live
  streaming, Penutup. Sampul selalu di posisi pertama dan selalu tampil (tidak bisa
  dipindah/dimatikan). Urutan dikirim lengkap; daftar tidak lengkap atau duplikat menolak
  simpanan.
- **Dress code** — toggle, teks maks 300, maksimal 6 warna `#rrggbb`.
- **Live streaming** — toggle; bila aktif, URL wajib (`http`/`https`, maks 500).
- **Musik** — toggle "Putar musik di halaman undangan" dan panel "Berkas musik" yang
  terpisah. Unggah satu berkas `audio/*` maksimal **4 MB**; berkas lama dihapus otomatis
  saat diganti. "Hapus musik" menghapus objek storage dan mengosongkan path. Toggle tidak
  otomatis menyala setelah unggah. Belum ada katalog trek kurasi. Musik mulai saat tamu
  menekan "Buka Undangan", bukan autoplay; halaman publik memakai signed URL.
- **Deadline RSVP** — tanggal `YYYY-MM-DD` (dianggap tengah malam WIB). Kosong = tanpa
  batas.
- **Gelar tamu default** — dipakai saat menambah tamu: `tanpa_gelar`, `bapak`, `ibu`,
  `sdr`, `saudara`, `keluarga`.
- **Izin ucapan** — toggle `allow_guest_message`: menyalakan/mematikan form ucapan di
  halaman tamu. Mematikan form **tidak** menyembunyikan ucapan lama; yang tampil tetap
  ditentukan status moderasi.

## 8. Galeri

`/dashboard/{invitationId}/media`. Halaman ini hanya membaca baris `media` dengan
`kind = 'gallery'` — filter yang sama dipakai section publik `#gallery`.

- **Unggah satu foto per kiriman.** Tombol "Tambah foto" membuka form: berkas, caption
  (opsional, maks 200 karakter), dan urutan (0–9999, default 0). Jenis dikirim otomatis
  `gallery`.
- **Berkas:** JPG, PNG, atau WebP, maksimal **4 MB**. Tipe lain ditolak dengan "Foto harus
  JPG, PNG, atau WebP."; berkas lebih dari 4 MB ditolak "Ukuran foto maksimal 4 MB."
  Path objek berbentuk `{invitationId}/gallery/{uuid}.{ext}` di bucket privat
  `invitation-media`.
- **Dimensi terdeteksi otomatis di browser** (`createImageBitmap`, fallback `Image`) lalu
  dikirim sebagai `width`/`height`. Gagal membaca dimensi **bukan** alasan batal: nilainya
  dikirim kosong dan server menyimpan `NULL`; halaman publik kemudian memakai 900×1200.
  Dimensi tidak bisa diubah lewat form Ubah — form itu hanya mengubah jenis, caption, dan
  urutan.
- **Pratinjau memakai signed URL** (berlaku 1 jam) yang dibuat halaman server. Bila
  pembuatan tautan gagal, muncul peringatan "Pratinjau tidak bisa dimuat karena tautan
  media gagal dibuat" dan daftar/unggahan tetap bisa dipakai. Kartu tanpa URL menampilkan
  "Berkas tidak tersedia".
- **Urutan kecil tampil lebih dulu** (`sort_order asc`, lalu `created_at asc`). Tidak ada
  drag-and-drop; mengubah urutan berarti mengedit angka.
- **Hapus** menghapus baris `media` lebih dulu, lalu objek storage best-effort (kegagalan
  hapus objek hanya dicatat di log server). Tidak ada dialog konfirmasi dan tidak ada soft
  delete.
- **Mengubah jenis** hanya ke `gallery` atau `story` (keduanya dirender). `cover` dan
  `couple` tidak ditawarkan: sampul undangan diambil dari `cover_photo_path` (bucket
  `covers`), dan `couple` belum dikonsumsi section mana pun. Mengganti ke `story`
  memindahkan foto dari galeri ke section cerita.

## 9. Hadiah

`/dashboard/{invitationId}/gifts`. Satu baris = satu cara memberi hadiah; section publik
`#gift` menampilkan semua baris (`provider`, nomor rekening, "a.n. {nama}", alamat) dan
di-skip bila tabel kosong.

| Isian | Aturan |
| --- | --- |
| Jenis | `bank`, `ewallet`, `alamat`; default `bank` |
| Nama bank / e-wallet / lokasi | wajib, maks 120 (mis. "BCA", "GoPay", "Rumah mempelai wanita") |
| Nomor rekening / e-wallet | opsional, maks 120; kosongkan untuk hadiah berupa alamat |
| Atas nama | opsional, maks 120 |
| Alamat (hadiah barang) | opsional, maks 300 |
| Urutan | bilangan bulat 0–9999; kecil tampil lebih dulu |
| Gambar QRIS | JPG/PNG/WebP, maks 2 MB; unggah setelah menyimpan hadiah |

- **Tambah dan ubah memakai action yang sama** (`upsertGift`): `gift_id` kosong berarti
  baris baru, terisi berarti update.
- **Salin nomor** menyalin rekening atau e-wallet. Jika gambar QRIS tersedia,
  tamu dapat memilih **Simpan QR** untuk mengunduhnya. Gambar bisa diganti atau
  dihapus dari halaman Hadiah tanpa menghapus rekening.
- **Hapus = hard delete** tanpa dialog konfirmasi.
- **Nomor tidak divalidasi formatnya**, hanya panjang maksimal; nomor e-wallet atau
  rekening disimpan sebagai teks.
- Perubahan hanya bisa dilakukan `editor`/`owner`; `viewer` mendapat pesan penolakan saat
  menyimpan.

### E-tiket personal dan musik

Tamu yang membuka tautan pribadi dapat memilih **Simpan e-tiket** di sampul.
Berkas PNG memuat nama tamu, mempelai, tanggal, waktu, lokasi, kuota kursi, dan
kode undangan. Tombol ini tidak tampil pada tautan undangan umum. Barcode pada
tiket bersifat visual dan belum digunakan untuk pemindaian check-in.

Musik mulai setelah **Buka Undangan** ditekan. Volume naik perlahan selama sekitar
1,5 detik; tombol musik dapat menjeda dan melanjutkan pemutaran.

## 10. RSVP dan export

`/dashboard/{invitationId}/rsvp`.

- Ringkasan per acara: jumlah hadir, total pax, tidak hadir, ragu, dan total respons.
- Filter acara (semua / satu acara) dan filter kehadiran (Semua, Hadir, Tidak hadir, Ragu).
- Tabel menampilkan tamu, acara, kehadiran, jumlah pax, pesan, dan waktu pembaruan.

**Export CSV** (`/dashboard/{invitationId}/rsvp/export`) mengunduh
`rsvp-{slugUndangan}.csv` dengan header:

```
tamu,acara,kehadiran,jumlah,pesan,waktu
```

`waktu` diformat Asia/Jakarta. Export selalu memuat **semua** acara undangan — filter di
layar tidak ikut terbawa ke unduhan. Tamu yang sudah dihapus tetap muncul sebagai
"Tamu dihapus" (baris RSVP tidak ikut terhapus saat soft delete).

RSVP ditulis tamu lewat `POST /api/rsvp` (satu baris per tamu per acara, upsert); dashboard
hanya membaca.

## 11. Moderasi ucapan

`/dashboard/{invitationId}/wishes`, dibuka lewat tombol "Moderasi ucapan".

- Semua ucapan masuk dengan status **`pending`** dan tidak tampil di halaman undangan.
  Hanya `approved` yang dirender publik.
- Filter: Semua, Menunggu, Disetujui, Disembunyikan.
- Aksi per ucapan: dari `pending` → Setujui / Sembunyikan; dari `approved` → Sembunyikan /
  Kembalikan ke pending; dari `hidden` → Setujui / Kembalikan ke pending.
- Tidak ada auto-approve. "Langsung tampil" butuh kolom baru di skema dan belum
  diputuskan.
- Ucapan disaring di jalur kirim (`POST /api/wishes`): maks 500 karakter, URL ditolak,
  rate limit 5 kiriman / 10 menit per IP.

## 12. Vendor (mode pratinjau)

`/dashboard/vendors` — pratinjau database vendor **internal** yang saat ini **read-only**.
Database vendor masih dalam pengembangan; fitur pengelolaan (tambah/ubah/hapus vendor dan
catatan kontak CRM) dinonaktifkan sementara dan akan dikerjakan nanti. Skema, RLS privat
(`created_by = auth.uid()`), dan data seed tetap disimpan. Tidak ada route publik.

- Data awal 581 baris dari `npm run db:seed` (`prisma/data/vendors_seed.csv`), ditandai
  lencana **Katalog**; data milik akun tetap tampil tanpa lencana tersebut.
- Pencarian `q` mencocokkan nama, kota, dan Instagram. Filter kategori (`dekorasi`,
  `dokumentasi`, `catering`, `makeup`, `venue`, `lainnya`) dan kota; pagination 50
  baris/halaman. Filter status dan catatan kontak tidak ditampilkan di mode ini.
- Kartu vendor menampilkan nama, kategori, kota, alamat, deskripsi, catatan harga,
  rating/jumlah ulasan, kontak (telepon/email/Instagram), dan tautan sumber bila ada.
- Halaman menampilkan banner **Mode pratinjau** yang menjelaskan bahwa pengelolaan vendor
  akan tersedia nanti. Tidak ada tombol tambah, ubah, hapus, atau catat kontak, dan
  server action tulis vendor menolak perubahan selama mode ini aktif.
- Berbeda dari halaman undangan, halaman vendor hanya mensyaratkan login (`requireUser`),
  bukan keanggotaan undangan.

## 13. Catatan teknis

- Dashboard memakai klien Supabase dengan **anon key + cookie sesi user**, jadi RLS
  berjalan sebagai user login (`is_member`). Service role tidak dipakai di dashboard.
- Guard dijalankan di layout **dan** di setiap page (navigasi klien antar
  `[invitationId]` tidak menjamin layout dirender ulang). `requireMembership` memetakan
  non-anggota ke 404; `requireRole`/`authorize` dipakai action agar bisa membalas pesan
  tanpa mengubah status halaman.
- Setiap mutasi memanggil `revalidatePath` untuk halaman dashboard terkait **dan** halaman
  publik `/{slug}` lama/baru.
- Waktu acara dan deadline disimpan UTC, ditampilkan WIB.
- Upload musik memakai `bodySizeLimit: "5mb"` di `next.config.ts`. Batas file 4 MB dipilih
  karena Vercel Functions menolak body request di atas ~4,5 MB sebelum action berjalan;
  unggahan lebih besar butuh Supabase signed upload URL (belum diimplementasikan).
- Foto galeri memakai **signed URL** (TTL 1 jam) dari bucket privat `invitation-media`,
  baik di dashboard maupun halaman publik. Halaman undangan dirender per request sehingga
  URL selalu segar saat HTML dikirim; tab yang dibiarkan terbuka lebih dari 1 jam bisa
  gagal memuat gambar sampai halaman dimuat ulang.
- `uploadMedia` hanya menerima `kind = 'gallery'`; `updateMedia` menerima semua nilai enum
  `media_kind`. Pembatasan 4 MB hanya di action — bucket tidak punya `file_size_limit`
  maupun `allowed_mime_types`.
- Rate limit memakai `checkRateLimitDistributed` di `/api/wishes`, `/api/rsvp`,
  `/api/track`, serta login/daftar/reset password. Bila `UPSTASH_REDIS_REST_URL`/`TOKEN`
  diisi, hitungan dibagi lintas instance; tanpa itu jatuh ke `Map` in-memory per proses
  (maks 10.000 bucket).

## 14. Keterbatasan yang diketahui

- **Slug tidak bisa diubah setelah aktif** dan tidak ada alias/redirect untuk URL lama.
- **Hapus acara** permanen dan menghapus RSVP/tautan tamu acara tersebut.
- **Musik** satu berkas per undangan, tanpa katalog kurasi dan tanpa validasi durasi.
- **Moderasi ucapan manual**; auto-approve menunggu keputusan skema.
- **Database vendor mode pratinjau**; 581 baris seed read-only, pengelolaan vendor
  menyusul.
- **Galeri demo kosong.** `npm run seed:demo` menulis tiga baris `media` tanpa objek
  Storage, jadi tab Galeri menampilkan tiga baris dengan pratinjau gagal ("Berkas tidak
  tersedia") dan section `#gallery` publik tidak dirender sampai ada unggahan nyata.
  Fixture juga menyisipkan dua hadiah (BCA, GoPay) dan tidak punya foto sampul
  (`cover_photo_path = null`).
- **Galeri satu berkas per unggahan**: belum ada unggah massal, drag-and-drop, atau
  pengubahan dimensi. Unggahan baru selalu `gallery`; `story` hanya lewat ubah jenis.
  `couple`/`cover` tidak tersedia sebagai baris media.
- **Hapus foto dan hapus hadiah memakai dialog konfirmasi** (`ConfirmSubmit`). Hapus foto
  menghapus objek storage secara best-effort.
- **Hadiah belum punya validasi format nomor** rekening/e-wallet; tombol salin dan QRIS
  sudah tersedia.
- **Pratinjau tautan belum diuji.** `og:url`, `og:image` 1200×630 PNG, dan
  `twitter:card = summary_large_image` sudah dirender, tetapi pratinjau WhatsApp asli,
  konversi AVIF, dan perilaku saat `NEXT_PUBLIC_BASE_URL` masih `http://localhost:3000`
  belum diverifikasi. Produksi wajib memakai domain nyata.
- **Signed URL kedaluwarsa setelah 1 jam**; belum diuji apa yang terjadi pada tab yang
  dibiarkan terbuka melewati batas itu.
