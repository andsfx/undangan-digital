# Undangan Digital

Undangan pernikahan digital: Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 +
Supabase (Postgres, Auth, Storage) + Prisma (migrasi & seed). Produksi berjalan di
Vercel (region `sin1`, lihat `vercel.json`) di `https://vowed.web.id`.

Acuan dokumen ada di vault Obsidian `Projects/Undangan Digital/`. Kalau ada konflik,
**Skema Database** yang menang.

## Status Fase 1

| Item | Status |
| --- | --- |
| Scaffold Next.js + TS + Tailwind (upgrade ke Next.js 16, Des 2026) | selesai, `npm run build` lulus |
| `prisma/schema.prisma` 16 model | selesai, `prisma validate` lulus |
| SQL enum/index/RLS/trigger/storage | selesai, 16 tabel, 13 enum, RLS 16/16 |
| Seed vendor 581 baris | selesai, idempoten, 0 duplikat |
| Migrasi ke project Supabase | **selesai**, 12/12 migrasi applied |
| Harness verifikasi lokal | lulus setelah memuat semua migrasi |
| Harness verifikasi remote (Supabase) | lulus setelah memuat semua migrasi |

## Status Fase 2

| Item | Status |
| --- | --- |
| Halaman undangan + tamu (`/demo-undangan`) | selesai, fixture `npm run seed:demo` idempoten; contoh tamu `/demo-undangan/budi-santoso` |
| `noindex`, tracking kunjungan, OG image | selesai, `app/api/track` + `opengraph-image` |
| Verifikasi performa (Lighthouse-equivalent) | lulus: LCP 0.73–1.65 dtk, transfer 266–292 KB, CLS ≤ 0.043. Diukur via Chrome CDP dengan profil Lighthouse-equivalent (1.6 Mbps/150 ms/CPU 4x); elemen LCP yang terukur adalah teks quote di belakang overlay, bukan foto cover (Chrome tidak menjadikan `<img>` selebar viewport sebagai kandidat LCP) |

Batasan Fase 2:

- ~~Galeri belum dirender karena objek media belum ada di Storage (section di-skip).~~
  **Update Fase 5:** section `#gallery` sudah dirender (`next/image` + signed URL) sejak
  halaman publik membaca `media`; yang masih kosong hanya fixture demo karena seed hanya
  menulis baris `media` tanpa objek Storage (lihat Batasan Fase 5). Audio belum diuji
  dengan trek nyata.
- Catatan: `/` dulu halaman scaffold create-next-app. Sejak Fase 5 diganti landing
  page produk di `app/(landing)/page.tsx`.

## Status Fase 3

| Item | Status |
| --- | --- |
| `/api/rsvp` | RPC `save_rsvp` khusus server menyimpan jawaban per tamu dan acara beserta ucapan dalam satu transaksi. Kuota kursi berlaku dan pengiriman ulang tidak menggandakan jawaban atau ucapan yang sama. |
| `/api/wishes` | selesai; `pending`, `ip_hash`, blokir URL, rate limit 5/10 menit |
| Form RSVP + ucapan | selesai; satu form multi-acara tanpa pilihan default, ringkasan + "Ubah jawaban"; RSVP hanya di halaman tamu, ucapan juga di halaman non-guest |
| Verifikasi | 49/49 remote tetap, build/tsc/lint hijau, fixture `rsvp=0`, deadline 2026-12-05 |

## Status Fase 4

| Item | Status |
| --- | --- |
| Auth + guard | selesai: `/login`, `/register`, `/reset-password`, callback `/auth/callback`; guard `requireUser` / `requireMembership` / `requireRole` / `requireSuperadmin` |
| Editor + publish | selesai: `updateInvitation` (nama, orang tua, kutipan, slug, sampul), `publishInvitation` + `unpublishInvitation` (owner), guard perubahan belum disimpan |
| Ringkasan pemilik | selesai: jumlah tamu, tamu sudah RSVP, ucapan pending, langkah berikutnya, acara aktif |
| Acara | selesai: `upsertEvent` / `deleteEvent`; input `datetime-local` WIB dikonversi ke UTC |
| Tamu + CSV + WA | selesai: `createGuest` / `updateGuest` / `deleteGuest` (soft delete), `importGuestsCsv` (500 baris / 256 KB, all-or-nothing), helper `wa.me` + `markSent` |
| Tema + musik | selesai: 4 preset + warna kustom, urutan/visibilitas section, dress code, live stream, deadline RSVP, `uploadMusic` / `removeMusic` |
| RSVP + export | selesai: rekap per acara, filter, `GET /dashboard/{id}/rsvp/export` (CSV) |
| Moderasi ucapan | selesai: `moderateWish` manual (`pending` → `approved`/`hidden`) |
| Vendor | pratinjau katalog read-only: 581 baris seed, cari/filter, pagination 50; pengelolaan vendor (tambah/ubah/hapus/kontak) dinonaktifkan sementara |

Kredensial fixture demo — **lokal saja**, dibuat ulang oleh `npm run seed:demo`:

```
email    : demo@undangan.local
password : DemoUndangan2027!
```

Fixture ini membuat user Supabase, undangan `demo-undangan` berstatus `active`, dua
acara, tiga tamu, pengaturan tema, dan ucapan. Jangan dipakai di produksi: password-nya
konstanta statis di `scripts/seed-demo.ts`.

Route dashboard:

| Route | Isi |
| --- | --- |
| `/login`, `/register`, `/reset-password` | auth (Supabase email + password) |
| `/auth/callback` | penukaran tautan email/recovery menjadi sesi |
| `/dashboard` | daftar undangan yang bisa dikelola user |
| `/dashboard/vendors` | pratinjau database vendor internal (read-only): cari, filter kategori/kota, pagination 50; pengelolaan menyusul |
| `/dashboard/admin` | panel superadmin platform: statistik global, kelola semua undangan, angkat/cabut superadmin (404 untuk non-superadmin) |
| `/dashboard/{invitationId}` | ringkasan undangan dan statistik kunjungan harian WIB |
| `/dashboard/{invitationId}/edit` | editor mempelai, kutipan, slug, sampul, publish |
| `/dashboard/{invitationId}/events` | acara |
| `/dashboard/{invitationId}/guests` | tamu, import CSV, template WhatsApp tersinkron per kategori |
| `/dashboard/{invitationId}/theme` | tema, section, dress code, live stream, musik |
| `/dashboard/{invitationId}/media` | galeri foto: unggah, caption, urutan, hapus |
| `/dashboard/{invitationId}/gifts` | hadiah: rekening bank, e-wallet, alamat kirim |
| `/dashboard/{invitationId}/rsvp` | rekap RSVP + tautan moderasi ucapan |
| `/dashboard/{invitationId}/rsvp/export` | unduhan CSV RSVP |
| `/dashboard/{invitationId}/wishes` | moderasi ucapan |
| `/dashboard/{invitationId}/team` | pengaturan akses pasangan dan panitia, khusus pemilik |
| `/dashboard/invite/{token}` | penerimaan undangan tim dengan email yang sesuai |

Aturan yang berlaku di Fase 4:

- **Pendaftaran langsung aktif.** `signUp` membuat akun lewat Supabase admin API
  (`email_confirm: true`) lalu langsung `signInWithPassword`; tidak ada email aktivasi.
  Bila sign-in gagal, akun dihapus ulang agar email bisa didaftarkan lagi.
- **Slug hanya bisa diubah saat draf.** `updateInvitation` menolak perubahan slug bila
  `status != 'draft'`; fixture demo (`active`) karena itu read-only untuk slugnya. Format
  `^[a-z0-9-]{3,60}$` dan daftar slug terlarang ada di `lib/dashboard/slug.ts`.
- **Moderasi ucapan manual.** Ucapan masuk dengan `status = 'pending'` (default DB); hanya
  `approved` yang tampil di halaman undangan. Auto-approve belum punya kolom — masih butuh
  keputusan pemilik.
- **Musik upload-only, maks 4 MB.** Satu berkas `audio/*` per undangan di bucket
  `invitation-media`; belum ada katalog/kurasi. Toggle `music_enabled` terpisah dari
  unggahan. `bodySizeLimit` server action diset `5mb` di `next.config.ts`; batas 4 MB
  dipilih karena Vercel Functions menolak body request di atas ~4,5 MB sebelum action
  berjalan.
- **Vendor bersifat internal dan berstatus pratinjau.** Halaman `/dashboard/vendors`
  saat ini read-only untuk melihat katalog 581 baris seed (cari, filter kategori/kota,
  pagination 50). Form tambah/ubah/hapus dan catatan kontak CRM dinonaktifkan sementara
  sampai fitur vendor dikerjakan; skema, RLS privat (`created_by = auth.uid()`), dan data
  seed tetap disimpan untuk pengembangan berikutnya. Kode pengelolaan vendor tetap ada,
  tetapi semua server action tulisnya di-short-circuit oleh flag `VENDORS_PREVIEW_ONLY`
  sehingga klien lama tidak bisa menulis. Tidak ada route publik.
- **Rate limit terdistribusi bila Redis diisi.** `lib/http/rate-limit.ts` memakai Upstash
  Redis REST (`UPSTASH_REDIS_REST_URL`/`TOKEN`) agar hitungan konsisten lintas instance
  serverless; tanpa kredensial itu ia jatuh ke `Map` in-memory per proses yang hanya
  cukup untuk satu instance.
- **Superadmin platform terpisah dari peran undangan.** Peran global dicatat di tabel
  `platform_admins` (bukan kolom `profiles`); hanya service role yang membacanya dan
  user terautentikasi tidak punya akses tabel sama sekali. Guard
  `isCurrentUserSuperadmin` di-cache per request; saat aktif, superadmin mendapat akses
  owner ke undangan mana pun dan menu **Admin** di header. Non-superadmin yang membuka
  `/dashboard/admin` mendapat 404. Superadmin pertama diangkat lewat
  `npx tsx scripts/grant-superadmin.ts email@contoh.com` (`--revoke` untuk mencabut);
  dari halaman Admin, superadmin bisa mengangkat/mencabut pengguna lain tetapi tidak
  akun sendiri.
- **Pembuatan undangan tersedia di dashboard.** Form "Buat undangan" di `/dashboard`
  membuat draf baru; slug boleh dikosongkan (dibuat otomatis dari nama) dan trigger
  `handle_new_invitation` membuat membership owner + `invitation_settings`. Id dibuat di
  server sebelum insert karena `RETURNING` tunduk pada policy SELECT (`is_member`) yang
  belum terpenuhi sampai trigger AFTER INSERT selesai.
- **Foto sampul diunggah dari Editor.** JPG/PNG/WebP maks 4 MB ke bucket publik `covers`;
  path lama dihapus best-effort. Pratinjau memakai public URL bucket.

Dokumen pemakaian: [`docs/panduan-dashboard.md`](docs/panduan-dashboard.md). Pemetaan
keputusan pemilik ke UI/action: [`docs/konfigurasi-dashboard.md`](docs/konfigurasi-dashboard.md).

## Status Fase 5

| Item | Status |
| --- | --- |
| Galeri dashboard (`/dashboard/{invitationId}/media`) | selesai: `uploadMedia` / `updateMedia` / `deleteMedia` / `moveMedia`, guard editor, bucket privat `invitation-media`, JPG/PNG/WebP maks 4 MB, caption ≤ 200, urutan lewat Naik/Turun |
| Hadiah dashboard (`/dashboard/{invitationId}/gifts`) | selesai: `upsertGift` / `deleteGift`, jenis `bank` / `ewallet` / `alamat`, urutan 0–9999 |
| Section publik `#gallery` | selesai: `next/image` + `sizes="(max-width: 640px) 50vw, 25vw"`, sumber signed URL (TTL 1 jam); section di-skip bila tidak ada baris `kind = 'gallery'` yang ber-URL |
| Section publik `#gift` | selesai: kartu per baris `gifts`, semua jenis; section di-skip bila `gifts` kosong |
| Audit mobile 360×800 & 390×844 | selesai untuk halaman yang diuji: tidak ada horizontal overflow; tap target `.inv-link` dan tautan "Vendor" diperbaiki |
| Open Graph / Twitter | selesai: `og:url` + `og:image` 1200×630 PNG (`opengraph-image.tsx`, `contentType: image/png`), `twitter:card = summary_large_image`; `/_next/image` mengembalikan WebP saat `Accept: image/webp` |
| Landing page `/` | selesai: hero dua kolom, specimen undangan, fitur, cara kerja, CTA; Bodoni Moda + Public Sans (boarding pass), tanpa scaffold |

Route baru: `/dashboard/{invitationId}/media` (tab **Galeri**) dan
`/dashboard/{invitationId}/gifts` (tab **Hadiah**), keduanya di antara tab Tema dan
RSVP & Ucapan.

Batasan Fase 5:

- **Galeri demo kosong.** `npm run seed:demo` menyisipkan tiga baris `media` dengan path
  `{invitationId}/gallery-0{1,2,3}.jpg`, tetapi **tidak** mengunggah objek ke Storage.
  Akibatnya tidak ada foto yang bisa ditampilkan: tab Galeri menampilkan tiga baris dengan
  pratinjau gagal ("Berkas tidak tersedia"), sedangkan section `#gallery` di halaman publik
  tidak dirender. Galeri baru tampil setelah ada unggahan nyata. Fixture juga menyisipkan
  `gifts = 2` baris (BCA dan GoPay) dan `cover_photo_path = null`.
- **Unggahan hanya untuk `kind = 'gallery'`.** Form ubah menawarkan `gallery`/`story`
  saja (keduanya dirender). `cover`/`couple` tidak bisa dipilih: sampul memakai
  `invitations.cover_photo_path` dan `couple` belum dikonsumsi section mana pun.
  Tidak ada UI unggah khusus `story`; foto galeri bisa diubah jenisnya menjadi `story`
  lewat form ubah.
- **Belum diuji:** pratinjau WhatsApp asli, konversi AVIF, perubahan jenis ke `story`,
  unggah banyak berkas sekaligus, berkas > 4 MB, MIME tidak valid, dan signed URL yang
  kedaluwarsa saat halaman masih terbuka.
- **`NEXT_PUBLIC_BASE_URL` berbeda per lingkungan.** Di lokal masih
  `http://localhost:3000`; di Vercel production menggunakan `https://vowed.web.id`.
  Setelah mengubah nilainya, **redeploy** karena `NEXT_PUBLIC_*` di-inline saat build.

## Status Fase 6 (pasca-Fase 5)

| Item | Status |
| --- | --- |
| Redesign boarding pass | selesai: landing, undangan, dan dashboard memakai sistem boarding pass (Bodoni Moda + Public Sans + IBM Plex Mono); 4 preset tema (Paper Teal, Deep Teal, Stub Sand, Midnight) |
| E-tiket personal | selesai: unduh PNG tiket berisi nama tamu, mempelai, jadwal, lokasi, kuota kursi, kode undangan; barcode visual (belum untuk check-in) |
| QRIS hadiah | selesai: unggah/ganti/hapus gambar QRIS per hadiah (maks 2 MB, bucket privat), tamu bisa menyimpan QR |
| Tim undangan | selesai: undangan bergabung per email (tabel `invitation_invites`, 14 hari), halaman tim khusus owner, penerimaan di `/dashboard/invite/{token}` |
| Template WhatsApp | selesai: preset pesan per kategori tamu tersimpan di `invitation_settings.whatsapp_templates` |
| Duplikasi & arsip | selesai: duplikasi atomik lewat RPC `duplicate_invitation` (objek Storage disalin), arsip/pulihkan khusus owner, trigger `guard_invitation_lifecycle` |
| Superadmin platform | selesai: tabel `platform_admins` (RLS deny total), helper `is_superadmin()` memperluas policy baca, halaman `/dashboard/admin`, skrip `scripts/grant-superadmin.ts` |
| Keamanan | selesai: header CSP/HSTS, rate limiter terdistribusi (Upstash bila diisi) untuk auth dan API publik, isolasi vendor via RLS, `npm test` + CI GitHub Actions |
| Next.js 16 | selesai: `middleware.ts` → `proxy.ts`, Turbopack default, `eslint-config-next` 16 |

## Deployment (Vercel)

Production: `https://vowed.web.id` (project `andy-safiis-projects/undangan-digital`).
`www.vowed.web.id` mengalihkan ke domain utama. Alias Vercel tetap tersedia di
`https://undangan-digital-orcin-zeta.vercel.app`. Jangan memakai
`undangan-digital.vercel.app` karena domain itu milik aplikasi lain.
Konfigurasi DNS, environment, dan status Supabase ada di
[`docs/deploy-vercel.md`](docs/deploy-vercel.md).

## Setup

```bash
npm install
cp .env.example .env   # lalu isi nilainya
npm run db:migrate     # prisma migrate deploy (pakai DIRECT_URL)
npm run db:seed        # 581 vendor dari prisma/data/vendors_seed.csv
npm run seed:demo      # fixture halaman undangan (/demo-undangan), idempoten
```

- `DATABASE_URL`: pooler transaction mode, port 6543, `?pgbouncer=true&connection_limit=1`.
- `DIRECT_URL`: port 5432. Wajib untuk migrate/seed; Prisma tidak bisa migrate lewat
  transaction pooler.
- `SUPABASE_SERVICE_ROLE_KEY` hanya boleh dipakai di server (route handler / server
  action). Jangan pernah diberi prefix `NEXT_PUBLIC_`.

**Jangan pernah menjalankan `prisma migrate dev` atau `prisma db push`.** Sumber
kebenaran DDL hanya `prisma/migrations/*.sql`. Prisma schema tidak bisa menyatakan
partial index (`invitations`, `guests`, `vendors_source_url_uniq`) dan tidak menulis
`dress_code_colors NOT NULL`; migrasi yang digenerate Prisma akan menghapus keduanya.
Untuk produksi pakai `npm run db:migrate` (`prisma migrate deploy`).

Sebelum merilis API RSVP, terapkan migrasi `20261229000000_save_rsvp` di lingkungan tujuan. Jalankan `npm run db:verify` untuk menguji migrasi secara lokal tanpa terhubung ke Supabase.

Perbaikan review 1 Januari 2027 membutuhkan migrasi `20270101000000_media_path_scope`
dan `20270101010000_guest_state_consistency` **sebelum aplikasi baru dirilis**.
Server action tamu memakai RPC `update_guest`, sedangkan tracking dan penandaan
terkirim bergantung pada trigger penjaga status/waktu. Jalankan `npm run db:migrate`
di lingkungan tujuan; pengujian lokal tidak menerapkan migrasi ke Supabase.

Migrasi konsistensi membuang RSVP yang acaranya sudah dicabut dari assignment
eksplisit tamu. Assignment kosong tetap berarti semua acara. Constraint path media
ditambahkan sebagai `NOT VALID` agar referensi lama tidak menghalangi pemasangan;
referensi baru langsung diperiksa dan loader mengabaikan path lama yang tidak sah.
Audit dan perbaiki referensi lama sebelum menjalankan `VALIDATE CONSTRAINT` untuk
`media_storage_path_scope` dan `invitation_settings_music_path_scope`.

## Keamanan kredensial

- **Service key pernah terekspos di transkrip.** Rotasi key di Supabase Dashboard
  (Settings → API), lalu perbarui `SUPABASE_SERVICE_ROLE_KEY` dan `SUPABASE_SECRET_KEY`
  di `.env` serta di environment deploy. Key lama dianggap tidak valid.
- **Jangan pernah `cat`, `read`, atau `grep` isi `.env`** — nilainya bisa ikut tercetak
  ke terminal, log, atau transkrip. Gunakan `npm run env:status`; perintah itu hanya
  menampilkan host, port, dan panjang nilai.
- `SUPABASE_SERVICE_ROLE_KEY` hanya untuk server (route handler / server action).
  Jangan pernah memberi prefix `NEXT_PUBLIC_`; variabel berprefix itu ikut ke bundle klien.
- `IP_HASH_SALT` ditetapkan sekali. Menggantinya membuat hash IP lama tidak lagi cocok,
  sehingga rate limit dan deduplikasi kunjungan kehilangan jejak historisnya.

## Verifikasi

```bash
npm run env:status  # cetak status env tanpa nilai secret (pakai ini, jangan `read .env`)
npm run db:probe    # cek konsistensi env + hak role DB sebelum migrate
npm run db:verify   # jalankan migrasi yang sama di Postgres WASM + uji RLS/trigger/seed
npm run db:verify:remote  # uji skema + RLS di Supabase (butuh DIRECT_URL; SKIP kalau belum ada)
npx tsc --noEmit    # typecheck
npm run lint        # eslint
npm test            # tes unit (node:test via tsx)
npm run build
```

`db:verify` membuat stub `auth.users`/`auth.uid()` dan `storage.*` (bagian milik
Supabase), menjalankan semua file migrasi apa adanya, lalu menguji: isolasi tenant,
viewer/editor/owner, tabel deny (`rsvp`, `wishes`, `invitation_views`), upsert RSVP,
soft delete, unique slug, cascade, RLS vendor, policy storage, dan seed idempoten.

## Struktur

```
app/                     # Next.js App Router (halaman undangan + dashboard)
app/(public)/            # halaman undangan publik + opengraph-image
app/(auth)/              # login, register, reset password
app/dashboard/           # dashboard: ringkasan, editor, acara, tamu, tema, galeri, hadiah, RSVP, ucapan, vendor
app/dashboard/admin/     # panel superadmin platform (hanya role global platform_admins)
app/api/track/           # pencatatan kunjungan (service role + rate limiter terdistribusi)
components/invitation/   # cover, section, theme, countdown, peta lazy
components/dashboard/    # field/alert form bersama
lib/dashboard/           # server action, guard role, slug, util tamu/RSVP/vendor, konversi WIB
lib/auth/                # server action auth + validasi path redirect
lib/invitation/          # loader (admin client), tipe/zod, format tanggal
lib/vendors/seed-sql.ts  # parser CSV + builder upsert (dipakai seed & verifikasi)
prisma/schema.prisma     # 16 model, mirror Skema Database
prisma/migrations/       # SQL sumber kebenaran DDL + RLS + storage
prisma/seed.ts           # seed vendor via pg (DIRECT_URL)
prisma/data/             # vendors_seed.csv (581 baris)
scripts/seed-demo.ts     # fixture demo halaman undangan (idempoten)
scripts/verify-schema.ts # harness RLS lokal (Postgres WASM, tanpa Supabase)
scripts/verify-remote.ts # harness RLS ke Supabase, semua uji dalam transaksi rollback
scripts/db-probe.ts      # preflight env + hak role DB sebelum migrate
scripts/env-status.ts    # status env tanpa mencetak nilai secret
scripts/grant-superadmin.ts # angkat/cabut superadmin lewat DIRECT_URL (service role)
```

## Keputusan implementasi

1. **Prisma hanya untuk migrasi/seed.** Prisma terhubung sebagai owner tabel sehingga
   menembus RLS. Semua query runtime lewat `supabase-js` dengan JWT user; halaman tamu
   lewat admin client setelah validasi slug.
2. **`handle_new_invitation`** (trigger `after insert on invitations`) membuat baris
   `invitation_members` owner + `invitation_settings`. Tanpa ini, policy
   `invitation_members` INSERT (`is_owner`) tidak mungkin lolos untuk owner pertama.
3. **`set search_path = ''`** pada semua fungsi `security definer`, dengan nama
   ter-kualifikasi. Perilaku sama, menutup hijack lewat schema lain.
4. **Policy storage** ditulis eksplisit (dokumen hanya memberi tabel deskripsi):
   `covers` public read + write oleh editor; `invitation-media` read oleh member,
   write oleh editor. Folder pertama path = `invitation_id`.
5. **`invitation_views` tidak punya `ip_hash`** (kolomnya `ua_hash`), jadi rate limit
   kunjungan dihitung di memori; IP mentah tidak pernah disimpan.
6. **Seed upsert** memakai `on conflict (source_url) where source_url is not null`,
   sehingga status/created_by/deleted_at milik user tidak tertimpa saat seed diulang.

## Batasan yang tidak boleh dilanggar

- `service_role` hanya di server, tidak pernah di komponen client.
- RLS wajib; `rsvp`/`wishes`/`invitation_views` deny untuk semua klien.
- `platform_admins` deny total untuk klien (tanpa policy + privilege dicabut); hanya
  service role dan skrip SQL yang boleh membaca/menulis peran superadmin.
- Halaman undangan `noindex`.
- Musik mulai saat klik "Buka Undangan", bukan autoplay.
- Batch WA satu klik per tamu; tidak ada blast otomatis.
- Direktori vendor internal; tidak ada route publik.
- Foto galeri disajikan lewat **signed URL** dari bucket privat `invitation-media`
  (TTL 1 jam); bucket tidak pernah dibuka untuk baca publik.
- Unggahan media dibatasi action: JPG/PNG/WebP maks 4 MB, satu berkas per unggahan,
  `kind` unggahan hanya `gallery`. Bucket `invitation-media` tidak punya
  `file_size_limit`/`allowed_mime_types`, jadi batas ini tidak ditegakkan di storage.
- Waktu `timestamptz` (UTC), tampil Asia/Jakarta. Uang/rating `numeric`.
