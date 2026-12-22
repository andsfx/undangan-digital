# Deploy Vercel

## Status saat ini

| Item | Nilai |
| --- | --- |
| Project | `andy-safiis-projects/undangan-digital` (dibuat 28 Okt 2026, bukan project lama) |
| Production | `https://vowed.web.id` |
| Alias Vercel | `https://undangan-digital-orcin-zeta.vercel.app` |
| Alias www | `https://www.vowed.web.id` (308 ke domain utama) |

**Jangan memakai `https://undangan-digital.vercel.app`.** Domain itu sudah menyajikan
aplikasi lain (bukan project ini). Alias project ini adalah `undangan-digital-orcin-zeta`
dan `undangan-digital-andy-safiis-projects`.

Domain kustom publik; URL deployment dilindungi Vercel Authentication sesuai pengaturan project.

## Environment variables (production)

Nilai tidak ditulis di dokumen ini. Yang dipasang:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (sensitive)
- `IP_HASH_SALT` (sensitive)
- `NEXT_PUBLIC_BASE_URL` = `https://vowed.web.id`
- `KV_REST_API_URL` + `KV_REST_API_TOKEN` (dari integrasi Vercel Marketplace "Upstash for Redis",
  resource `undangan-digital-ratelimit`) atau nama manual `UPSTASH_REDIS_REST_URL` +
  `UPSTASH_REDIS_REST_TOKEN`; dipakai rate limit terdistribusi

`NEXT_PUBLIC_*` di-inline saat build. Setelah mengubah nilainya, **wajib redeploy**;
mengubah env saja tidak mengubah bundle yang sudah ada.

## Batas unggahan di Vercel

Vercel Functions menolak body request di atas **~4,5 MB** sebelum Server Action berjalan.
Karena itu aplikasi membatasi unggahan sampul, musik, dan galeri ke **4 MB** (dengan
`bodySizeLimit: "5mb"` untuk overhead multipart). Jangan menaikkan batas action melewati
4 MB tanpa memindahkan unggahan ke **Supabase signed upload URL** (klien unggah langsung
ke Storage), karena validasi action tidak akan pernah tercapai.

## Supabase Auth (belum terverifikasi)

Pastikan konfigurasi berikut di **Authentication → URL Configuration**:

- Site URL: `https://vowed.web.id`
- Redirect URLs: `https://vowed.web.id/**`
- Pertahankan `https://undangan-digital-orcin-zeta.vercel.app/**` selama masa transisi.

Dua nilai ini dipakai `resetPasswordForEmail` untuk tautan reset password; pendaftaran
baru tidak lagi mengirim email konfirmasi (akun dibuat lewat admin API dengan
`email_confirm: true`).

**Konsekuensi keamanan.** Karena pendaftaran tidak membuktikan kepemilikan email, siapa
pun bisa membuat akun dengan alamat email orang lain; `email_confirmed_at` ikut terisi
oleh `email_confirm: true`, jadi memeriksa kolom itu tidak menutup celahnya. Penerimaan
undangan tim (`/dashboard/invite/{token}`) hanya mencocokkan `sessionEmail === invite.email`,
sehingga **tautan undangan tim harus dianggap rahasia** — kirim langsung ke penerima lewat
kanal pribadi, jangan di grup/kanal publik. Sebelum go-live, putuskan apakah verifikasi
email diaktifkan lagi untuk pendaftaran biasa atau penerimaan tim dipersyaratkan bukti
kepemilikan email (mis. OTP).

Project Supabase `piprmonhvpmlrijqfbho` aktif kembali: `/auth/v1/settings` menjawab 200
(GoTrue v2.199.0) dan REST mengembalikan undangan `demo-undangan` berstatus `active`.
Halaman produksi `https://vowed.web.id/demo-undangan/budi-santoso` menjawab 200.

Nilai **Site URL** dan **Redirect URLs** belum diperiksa; keduanya hanya terbaca lewat
dashboard atau Management API dengan token pemilik. Login, pendaftaran, reset password,
dan RSVP belum diuji end-to-end, jadi belum dinyatakan siap.

## Superadmin platform

Peran superadmin global tersimpan di tabel `platform_admins` (migrasi
`20261224000000_platform_admins`, sudah applied di Supabase production). Tabel ini
tanpa policy RLS dan privilege-nya dicabut dari `anon`/`authenticated`; hanya service
role dan skrip SQL yang boleh mengaksesnya.

Mengangkat superadmin pertama setelah akunnya terdaftar lewat `/register`:

```bash
npx tsx scripts/grant-superadmin.ts email@contoh.com
npx tsx scripts/grant-superadmin.ts email@contoh.com --revoke
```

Skrip memakai `DIRECT_URL` dari `.env` lokal (tidak mencetak password). Setelah itu
login biasa di `/login`; menu **Admin** muncul di header dan membuka
`/dashboard/admin`. Verifikasi skema remote dengan `npm run db:verify:remote`; bila
PostgREST belum melihat tabel baru (menu Admin tidak muncul / REST membalas
`PGRST205`), jalankan `notify pgrst, 'reload schema';` lewat SQL editor Supabase.

## Deploy

```bash
npx vercel deploy --prod --yes
```

Project sudah ter-link di `.vercel/` (masuk `.gitignore`) dan terhubung ke GitHub:

- Repository: `andsfx/undangan-digital`
- Production branch: `main`
- Push ke `main` memicu deployment production otomatis lewat integrasi Git Vercel.
- `npx vercel deploy --prod --yes` tetap bisa dipakai untuk deploy dari lokal.

## Domain `vowed.web.id`

Domain utama terpasang pada project `undangan-digital`. `www.vowed.web.id`
mengalihkan ke `https://vowed.web.id` dengan status 308.

DNS dikelola di Cloudflare dengan **DNS only** (proxy off):

| Tipe | Nama | Target |
| --- | --- | --- |
| CNAME | `@` | `7b90bb52d140d9a1.vercel-dns-017.com` |
| CNAME | `www` | `7b90bb52d140d9a1.vercel-dns-017.com` |

Cloudflare melakukan flattening CNAME pada apex. Sertifikat HTTPS diterbitkan
dan diperbarui otomatis oleh Vercel. Jangan kembalikan apex ke host lama
`143.20.199.50`.

Setelah perubahan URL production, redeploy agar metadata dan tautan tamu
menggunakan nilai `NEXT_PUBLIC_BASE_URL` terbaru. Uji halaman utama, pendaftaran, login,
reset password, undangan, RSVP, serta pratinjau WhatsApp sebelum go-live.

## Checklist sebelum go-live

- [ ] Ganti password akun demo `demo@undangan.local` atau hapus akun + undangan demo.
      **Ditunda selama development** (keputusan owner, 28 Okt 2026).
- [ ] Daftarkan Site URL + Redirect URLs Vercel/custom domain di Supabase Auth (tujuan
      tautan reset password).
- [x] Pasang `vowed.web.id`, atur `NEXT_PUBLIC_BASE_URL`, dan redeploy production.
- [ ] Rotasi `SUPABASE_SERVICE_ROLE_KEY` (ditunda sampai project final), lalu perbarui
      env Vercel dan redeploy.
- [ ] Hapus baris kredensial plaintext di `.env` (baris 19–20) sebelum repo dibagikan.
- [ ] Putuskan trade-off verifikasi email pendaftaran: tautan undangan tim dianggap
      rahasia selama pendaftaran tidak memverifikasi email (lihat bagian Supabase Auth).
- [ ] Kirim satu tautan ke WhatsApp dan cek preview OG di perangkat nyata.
- [ ] Uji unggah sampul/galeri dengan foto ponsel (ingat batas 4 MB).
- [ ] Angkat minimal satu superadmin lewat `npx tsx scripts/grant-superadmin.ts
      email@contoh.com`, lalu pastikan menu Admin muncul dan `/dashboard/admin` bisa
      dibuka; akun biasa tetap mendapat 404.

## Catatan keamanan

- `SUPABASE_SERVICE_ROLE_KEY` hanya ada di server action/route handler dan environment
  Vercel; jangan pernah memakai prefix `NEXT_PUBLIC_`.
- Rotasi service key tetap ditunda sampai project final; setelah rotasi, perbarui nilai
  di Vercel lalu redeploy.
