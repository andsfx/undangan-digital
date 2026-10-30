# Status tamu di tabel desktop memakai pill yang sama dengan kartu mobile

Written against: `9aef08c` + working tree (dibaca ulang 2026-10-30).

## Evidence chain

- Surface: `/dashboard/f49ab026-5ea0-4a9f-9ee7-9ffb473ab85f/guests` pada 1440×900 (tabel) dan 390×844 (kartu), dengan tiga tamu demo: `Ibu Siti Aminah` (Dibuka), `Keluarga Wijaya` (Belum dikirim), `Bapak Budi Santoso` (Dibuka).
- Problem: kolom "Status" pada tabel desktop merender status pengiriman tamu sebagai teks biasa, sedangkan kartu tamu di komponen yang sama pada lebar < 768px merender nilai yang sama sebagai pill. Satu nilai, dua penyajian, di satu berkas dan satu state data.
- Design evidence: `DESIGN.md:215` — "**Owner manager lists:** rows separated by 1px rules; status is a pill; actions sit at the row edge". Bukti runtime: `<td>` di `app/dashboard/[invitationId]/guests/guests-manager.tsx:683-695` hanya berisi teks (`{DELIVERY_LABELS[...]}`) + dua baris `<span className="block …">`, tanpa kelas pill; kartu mobile di berkas yang sama `:808-812` sudah memakai `<span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">`. Kelas itu dipetakan ke token owner oleh `app/globals.css:204-207` (`.owner-surface .bg-neutral-100` → `var(--bp-stub)`) dan `:209-218` (teks `neutral-*` → `--bp-ink`/`--bp-muted`).
- Owner: `app/dashboard/[invitationId]/guests/guests-manager.tsx` — cabang tabel desktop (dibungkus `hidden … md:block`, `:606`) dan cabang kartu mobile (`md:hidden`, `:767`).
- Scope and affected surfaces: satu sel tabel, `guests-manager.tsx:683-695`, untuk semua baris tamu di tabel desktop.
- Uncertainty: rendah. Tidak ada keputusan desain yang menyatakan status tabel sengaja berupa teks; sebaliknya `DESIGN.md:215` menyebut pill, dan satu-satunya padanan visual yang ada di produk ini (kartu mobile) sudah pill.

## Design decision

Sel Status di tabel desktop memakai pill yang identik dengan kartu mobile untuk label status, sementara tanggal kirim dan penanda "Sudah RSVP" tetap menjadi baris kecil di bawahnya. Ini menyelaraskan tabel dengan aturan daftar owner dan dengan cabang mobile komponen yang sama, tanpa mengubah data, urutan kolom, atau aksi baris.

## Reuse

- Pill milik komponen ini sendiri: `rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700` (`app/dashboard/[invitationId]/guests/guests-manager.tsx:808`).
- Token yang menopang kelas itu di permukaan owner: `--bp-stub` (`app/globals.css:11`) lewat `.owner-surface .bg-neutral-100` (`app/globals.css:204-207`), dan `--bp-ink` lewat `.owner-surface .text-neutral-700` (`app/globals.css:209-212`).
- Tidak perlu primitif baru; tidak perlu kelas baru di `globals.css`.

## Changes

1. `app/dashboard/[invitationId]/guests/guests-manager.tsx:683-695` — sel kolom Status pada tabel desktop
   - Change: bungkus ekspresi status yang sekarang telanjang dengan pill:
     ```tsx
     <td className="px-3 py-2">
       <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
         {guest.first_opened_at
           ? DELIVERY_LABELS.dibuka
           : (DELIVERY_LABELS[guest.delivery] ?? guest.delivery)}
       </span>
       {guest.sent_at ? (
         <span className="mt-1 block text-xs text-neutral-500">
           {formatShortDate(guest.sent_at)}
         </span>
       ) : null}
       {guest.hasRsvp ? (
         <span className="mt-1 block text-xs text-emerald-700">Sudah RSVP</span>
       ) : null}
     </td>
     ```
   - Preserve: logika prioritas `first_opened_at` di atas `guest.delivery`, fallback `?? guest.delivery`, format tanggal `formatShortDate(guest.sent_at)`, penanda `Sudah RSVP`, serta `className="px-3 py-2"` pada `<td>` agar tinggi baris dan padding tabel tidak berubah.
   - Verify: setiap baris menampilkan satu pill status ("Belum dikirim" / "Terkirim" / "Dibuka") dengan latar `--bp-stub` dan teks `--bp-ink`; tanggal dan "Sudah RSVP" tetap muncul sebagai baris kecil di bawah pill; lebar kolom Status tidak memaksa tabel melebar melewati wadah `overflow-x-auto`.

## Scope

- Inherit: hanya tabel desktop. Kartu mobile (`:767-…`) sudah benar dan tidak boleh diubah; kalau markup pill di kartu mobile diubah kelak, kedua cabang harus tetap memakai string kelas yang sama.
- Verify: `Keluarga Wijaya` (status "Belum dikirim", label terpanjang) pada 768×1024 dan 1440×900 — pill tidak membungkus ke dua baris dan kolom Status tetap ±116px seperti sekarang; baris dengan `sent_at` dan `hasRsvp` sekaligus tetap terbaca berurutan (pill, tanggal, "Sudah RSVP").
- Exclude: kolom "Acara" dan "Aksi" di tabel yang sama; baris status pada daftar Vendor (`app/dashboard/vendors/vendors-manager.tsx:296-299`) dan kartu Ucapan (`app/dashboard/[invitationId]/wishes/wishes-manager.tsx:174-177`), yang statusnya berupa metadata sebaris ("Status: …", "… WIB · Disetujui") dan bukan kolom status — konteks berbeda, di luar temuan ini.

## Validation

- Product: pemilik memindai daftar 150 tamu untuk melihat siapa yang sudah dibuka/terkirim; status terbaca sebagai penanda yang sama bentuknya dengan yang ia lihat di ponsel.
- Interface: `/dashboard/<id>/guests` pada 390×844 (kartu, tidak berubah), 768×1024 (tabel, ambang `md`), dan 1440×900; keadaan status ketiga nilai (`belum_dikirim`, `terkirim`, `dibuka`), baris dengan `sent_at` null dan terisi, baris dengan dan tanpa RSVP; pencarian dan filter chip tidak berubah.
- System: pill di tabel dan pill di kartu memakai string kelas yang identik; tidak ada kelas pill baru yang ditambahkan ke `globals.css`; `.owner-surface` tidak perlu diubah.
- Repository:
  - `npx tsc --noEmit` → 0 error.
  - `npm run lint` → 0 error.
  - `npm run build` → sukses. Jangan pakai `next dev` (rusak karena `next/font/google` di mesin ini).

## Stop conditions

- Stop jika menambahkan pill membuat tabel melewati lebar wadah pada 768px (gulir horizontal muncul) — laporkan, jangan mempersempit kolom lain.
- Stop jika ternyata ada desain status lain yang sudah disetujui untuk tabel owner (mis. warna per status) — pill netral ini yang dipakai sekarang di mobile, jadi keputusan warna baru harus datang sebagai keputusan desain, bukan dari plan ini.
- Stop jika `DELIVERY_LABELS` bertambah nilai baru yang lebih panjang dari "Belum dikirim", karena itu mengubah asumsi lebar kolom.

## Design documentation

- Setelah diterima dan tervalidasi: tidak ada entri baru. `DESIGN.md:215` sudah menyatakan "status is a pill" untuk daftar owner; plan ini hanya membuat tabel Tamu memenuhinya.
