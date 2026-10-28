# Deploy Vercel

## Status saat ini

| Item | Nilai |
| --- | --- |
| Project | `andy-safiis-projects/undangan-digital` (dibuat 28 Okt 2026, bukan project lama) |
| Production sementara | `https://undangan-digital-orcin-zeta.vercel.app` |
| Alias tim | `https://undangan-digital-andy-safiis-projects.vercel.app` |
| Domain final (rencana) | `https://undangan.andotherstori.my.id` |

**Jangan memakai `https://undangan-digital.vercel.app`.** Domain itu sudah menyajikan
aplikasi lain (bukan project ini). Alias project ini adalah `undangan-digital-orcin-zeta`
dan `undangan-digital-andy-safiis-projects`.

Preview deployment dilindungi Vercel Authentication; production publik.

## Environment variables (production)

Nilai tidak ditulis di dokumen ini. Yang dipasang:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (sensitive)
- `IP_HASH_SALT` (sensitive)
- `NEXT_PUBLIC_BASE_URL` = URL production sementara

`NEXT_PUBLIC_*` di-inline saat build. Setelah mengubah nilainya, **wajib redeploy**;
mengubah env saja tidak mengubah bundle yang sudah ada.

## Batas unggahan di Vercel

Vercel Functions menolak body request di atas **~4,5 MB** sebelum Server Action berjalan.
Karena itu aplikasi membatasi unggahan sampul, musik, dan galeri ke **4 MB** (dengan
`bodySizeLimit: "5mb"` untuk overhead multipart). Jangan menaikkan batas action melewati
4 MB tanpa memindahkan unggahan ke **Supabase signed upload URL** (klien unggah langsung
ke Storage), karena validasi action tidak akan pernah tercapai.

## Supabase Auth (belum dikonfigurasi untuk Vercel)

Supabase Auth masih memakai konfigurasi URL lama. Ini tidak bisa diubah lewat SQL/RLS;
harus lewat dashboard atau Management API. Tambahkan:

- Site URL: `https://undangan-digital-orcin-zeta.vercel.app`
- Redirect URLs: `https://undangan-digital-orcin-zeta.vercel.app/**`

Tanpa itu, tautan konfirmasi email dan reset password bisa ditolak atau diarahkan ke
localhost. Login email + password tetap berjalan.

## Deploy

```bash
npx vercel deploy --prod --yes
```

Project sudah ter-link di `.vercel/` (masuk `.gitignore`) dan terhubung ke GitHub:

- Repository: `andsfx/undangan-digital`
- Production branch: `main`
- Push ke `main` memicu deployment production otomatis lewat integrasi Git Vercel.
- `npx vercel deploy --prod --yes` tetap bisa dipakai untuk deploy dari lokal.

## Pindah ke `undangan.andotherstori.my.id`

1. Vercel → project `undangan-digital` → **Settings → Domains → Add** →
   `undangan.andotherstori.my.id`.
2. Di DNS `andotherstori.my.id`, buat `CNAME` untuk host `undangan` ke
   `cname.vercel-dns.com`. Jika memakai Cloudflare, awalnya **DNS only** (proxy off)
   sampai verifikasi Vercel selesai; setelah itu proxy boleh dinyalakan.
3. Set `NEXT_PUBLIC_BASE_URL=https://undangan.andotherstori.my.id` di environment
   Production, lalu redeploy.
4. Supabase → **Authentication → URL Configuration**:
   - Site URL: `https://undangan.andotherstori.my.id`
   - Redirect URLs: `https://undangan.andotherstori.my.id/**` dan
     `https://undangan-digital-orcin-zeta.vercel.app/**` (untuk masa transisi).
   Tanpa ini, tautan konfirmasi email dan reset password bisa ditolak/diarahkan ke
   localhost. Tambahkan juga URL Vercel sementara selama masa transisi.
5. Uji login, reset password, buka undangan, RSVP, dan kirim satu tautan ke WhatsApp
   untuk memastikan `og:url`/`og:image` memakai domain baru.

## Checklist sebelum go-live

- [ ] Ganti password akun demo `demo@undangan.local` atau hapus akun + undangan demo.
      **Ditunda selama development** (keputusan owner, 28 Okt 2026).
- [ ] Daftarkan Site URL + Redirect URLs Vercel/custom domain di Supabase Auth.
- [ ] Tambahkan domain `undangan.andotherstori.my.id`, ganti `NEXT_PUBLIC_BASE_URL`,
      redeploy.
- [ ] Rotasi `SUPABASE_SERVICE_ROLE_KEY` (ditunda sampai project final), lalu perbarui
      env Vercel dan redeploy.
- [ ] Hapus baris kredensial plaintext di `.env` (baris 19–20) sebelum repo dibagikan.
- [ ] Kirim satu tautan ke WhatsApp dan cek preview OG di perangkat nyata.
- [ ] Uji unggah sampul/galeri dengan foto ponsel (ingat batas 4 MB).

## Catatan keamanan

- `SUPABASE_SERVICE_ROLE_KEY` hanya ada di server action/route handler dan environment
  Vercel; jangan pernah memakai prefix `NEXT_PUBLIC_`.
- Rotasi service key tetap ditunda sampai project final; setelah rotasi, perbarui nilai
  di Vercel lalu redeploy.
