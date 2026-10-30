# Aksi utama di kepala halaman tab memakai keluarga tombol `bp-button`

Written against: `9aef08c` + working tree (dibaca ulang 2026-10-30).

## Evidence chain

- Surface: `/dashboard/f49ab026-5ea0-4a9f-9ee7-9ffb473ab85f` (Ringkasan), `/…/events`, `/…/guests`, `/…/media`, dan `/…/gifts` pada 1440×900 dan 390×844.
- Problem: tombol aksi utama di kepala setiap halaman tab berbentuk kotak radius 8px dengan tipe 14px/600, sedangkan aksi utama di slot yang sama pada Ringkasan berbentuk pill radius 999px dengan tipe 13px/600. Keduanya memakai latar `#1f5f58` yang sama dan menempati posisi kanan-atas blok judul, jadi perbedaan bentuknya hanya berasal dari string kelasnya.
- Design evidence: `DESIGN.md:193` — "**Shape:** full pill (999px), 44px minimum height" (bagian Buttons, berlaku untuk seluruh produk); komponen owner `.bp-button` di `app/globals.css:87-106` (pill, `min-height: 44px`, latar `var(--bp-teal)`, hover `var(--bp-ink)`) dan `.bp-button--ghost` di `app/globals.css:112-121`. Lapisan `.owner-surface .bg-neutral-900` (`app/globals.css:226-228`) hanya memetakan warna tombol mentah ke `--bp-teal`; radius, padding, dan tipe huruf tombol mentah tetap berasal dari utilitas Tailwind (`rounded-lg`, `text-sm`).
- Owner: `app/globals.css` (kelas `.bp-button`, bukan komponen React). Tidak ada komponen tombol bersama di `app/dashboard/**`.
- Scope and affected surfaces: lima tombol di empat berkas — `app/dashboard/[invitationId]/events/events-manager.tsx:80`, `app/dashboard/[invitationId]/gifts/gifts-manager.tsx:81`, `app/dashboard/[invitationId]/guests/guests-manager.tsx:258` dan `:268`, `app/dashboard/[invitationId]/media/media-manager.tsx:147`.
- Uncertainty: rendah. Satu-satunya efek samping yang perlu dipantau adalah tipe label yang menyusut dari 14px ke 13px (milik `.bp-button`) dan padding horizontal 1.15rem, yang bisa mengubah lebar pasangan tombol di 390px.

## Design decision

Pasangan aksi di kepala halaman tab memakai keluarga tombol owner yang sudah ada: `.bp-button` untuk aksi primer dan `.bp-button--ghost` untuk aksi sekunder. Ini menghapus bentuk ketiga (kotak 8px) dari slot yang di Ringkasan dan di form auth sudah pill, tanpa membuat komponen baru dan tanpa menyentuh `.bp-button` itu sendiri (yang juga dipakai `app/(auth)/form-ui.tsx:48-50`).

## Reuse

- `.bp-button` — `app/globals.css:87-106` (pill 999px, 44px, `--bp-teal`, hover `--bp-ink`, `:disabled` di `:134-137`).
- `.bp-button--ghost` — `app/globals.css:112-121` (garis `--bp-line-strong`, latar transparan, teks `--bp-ink`).
- Exemplar: `app/dashboard/[invitationId]/page.tsx:194-196` (`<Link … className="bp-button mt-4">`), dan pasangan primer+ghost di `app/(auth)/form-ui.tsx:48-50`.
- Tidak perlu primitif baru: keluarga tombol ini sudah menjadi owner tunggal untuk aksi owner, dan kelima tombol yang diubah adalah `<button type="button">` yang membuka form, jadi tidak ada perilaku form yang bergantung pada kelasnya.

## Changes

1. `app/dashboard/[invitationId]/events/events-manager.tsx:80` — tombol "Tambah acara"
   - Change: `className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700"` → `className="bp-button"`.
   - Preserve: `type="button"`, handler `onClick` yang mengosongkan notice dan menyetel `setEditing("new")`, serta teks "Tambah acara".
   - Verify: pada `/dashboard/<id>/events`, tombol tampil pill radius 999px, tinggi 44px, latar `#1f5f58`, teks paper; hover menjadi `#14231f`.

2. `app/dashboard/[invitationId]/gifts/gifts-manager.tsx:81` — tombol "Tambah hadiah"
   - Change: string kelas yang sama → `className="bp-button"`.
   - Preserve: `type="button"`, `onClick` (`setNotice(null)`, `setEditing("new")`), teks tombol.
   - Verify: bentuk dan warna sama dengan butir 1 pada `/…/gifts`.

3. `app/dashboard/[invitationId]/guests/guests-manager.tsx:258` — tombol "Tambah tamu"
   - Change: string kelas yang sama → `className="bp-button"`.
   - Preserve: `type="button"`, `onClick` yang menutup notice, mengosongkan `editingId`, dan mengalihkan `mode` ke `"create"`/`"none"`; teks dinamis tidak berubah.
   - Verify: pada `/…/guests`, pasangan tombol kepala halaman berbentuk dua pill (primer + ghost) yang sejajar, dan form "Tambah tamu" tetap terbuka di bawahnya.

4. `app/dashboard/[invitationId]/guests/guests-manager.tsx:268` — tombol "Import CSV"
   - Change: `className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"` → `className="bp-button bp-button--ghost"`.
   - Preserve: `type="button"`, `onClick` yang mengalihkan `mode` ke `"import"`/`"none"`, ukuran minimum 44px yang sudah ada.
   - Verify: garis tombol memakai `--bp-line-strong`, latar transparan, teks `--bp-ink`, radius pill; hover hanya menguatkan garis (bukan mengisi latar).

5. `app/dashboard/[invitationId]/media/media-manager.tsx:147` — tombol "Tambah foto"
   - Change: string kelas primer yang sama → `className="bp-button"`.
   - Preserve: `type="button"`, `onClick` (`setNotice(null)`, `setDimensions(null)`, `setEditing("new")`), teks tombol.
   - Verify: bentuk dan warna sama dengan butir 1 pada `/…/media`.

## Scope

- Inherit: hanya lima tombol di atas. `.bp-button` dan `.bp-button--ghost` tidak diubah, sehingga Ringkasan (`app/dashboard/[invitationId]/page.tsx:194`) dan form auth (`app/(auth)/form-ui.tsx:48-50`) tidak terpengaruh.
- Verify: pasangan tombol kepala halaman pada `/…/guests` di 390px (dua pill harus tetap muat satu baris atau membungkus rapi dengan `flex-wrap` yang sudah ada di wadahnya); tombol "Tambah acara"/"Tambah hadiah"/"Tambah foto" di 390px tidak bertabrakan dengan judul `h1` saat judul dua baris.
- Exclude: tombol padat di dalam baris tabel dan kartu (`px-2`/`px-3` + `text-xs`, mis. `guests-manager.tsx:717, 728, 740`), tombol submit di kaki form (`guests-manager.tsx:294, 366, 546`; `events-manager.tsx:216`; `gifts-manager.tsx:168`; `media-manager.tsx:220, 291`; `theme-form.tsx:195, 560, 599`; `rsvp/page.tsx:250`; `vendors/**`), bar aksi massal (`guests-manager.tsx:480`), paginasi vendor, dan `app/dashboard/error.tsx:28, 34`. Semua itu konteks berbeda (kontrol dalam daftar/form) dan tidak termasuk temuan ini.

## Validation

- Product: pemilik membuka satu undangan lalu berpindah tab; aksi utama setiap tab terbaca sebagai satu jenis kontrol yang sama, dan setiap tombol masih membuka panel form yang sama seperti sebelumnya.
- Interface: rute `/dashboard/<id>` dan `/dashboard/<id>/{events,guests,media,gifts}` pada 390×844, 768×1024, dan 1440×900; keadaan daftar kosong (belum ada acara/tamu/hadiah/foto) dan keadaan setelah tombol diklik dua kali (buka–tutup panel) — tidak ada panel yang tertinggal terbuka atau hilang.
- System: `document.querySelectorAll('main .bp-button')` pada tiap halaman harus memuat tombol kepala halaman; tidak ada lagi `rounded-lg bg-neutral-900 px-4 py-2.5` di empat berkas itu; kelas `.bp-button` di `app/globals.css` tidak berubah.
- Repository:
  - `npx tsc --noEmit` → 0 error.
  - `npm run lint` → 0 error.
  - `npm run build` → sukses. Jangan menjalankan `next dev` (rusak di mesin ini karena `next/font/google`), dan hentikan `next start` sebelum membangun ulang `.next`.

## Stop conditions

- Stop jika `.bp-button` perlu diubah untuk memenuhi tampilan ini (mis. mengubah `font-size` atau padding): itu akan ikut mengubah form auth dan Ringkasan, dan berarti keputusan desain baru — laporkan, jangan diakali di kelima tombol.
- Stop jika pada 390px pasangan tombol "Tambah tamu" + "Import CSV" mendorong judul `h1` atau menyebabkan gulir horizontal (`document.documentElement.scrollWidth > innerWidth`).
- Stop jika salah satu tombol ternyata dipakai sebagai submit form (periksa `type`), karena `bp-button` tidak mengubah perilaku submit dan kasus itu di luar scope.

## Design documentation

- Setelah diterima dan tervalidasi: tidak ada entri baru. `DESIGN.md:193` sudah menetapkan bentuk pill; plan ini mengembalikan halaman tab ke keputusan itu. Jika kelak ada keputusan bahwa kontrol di dalam daftar/form memakai bentuk kotak, itu revisi `DESIGN.md` tersendiri dan perlu dicatat sebagai pengecualian eksplisit — jangan disimpulkan dari plan ini.
