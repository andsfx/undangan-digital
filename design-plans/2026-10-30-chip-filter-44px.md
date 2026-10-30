# Chip filter Tamu dan Ucapan setinggi 44px seperti chip dan tab lain

Written against: `9aef08c` + working tree (dibaca ulang 2026-10-30).

## Evidence chain

- Surface: `/dashboard/f49ab026-5ea0-4a9f-9ee7-9ffb473ab85f/guests` (nav "Filter tamu") dan `/dashboard/f49ab026-5ea0-4a9f-9ee7-9ffb473ab85f/wishes` (nav "Filter ucapan"), pada 1440×900 dan 390×844.
- Problem: chip filter dirender setinggi 30px, sementara tab strip di halaman yang sama setinggi 44px dan spesifikasi chip owner menyebut pill 44px. Di 390px chip inilah kontrol filter utama untuk daftar tamu dan daftar ucapan.
- Design evidence: `DESIGN.md:200` — "**Style:** 44px pill with a 1px rule stroke and Ink text; selected state uses the invitation's accent as ground with the surface colour as text"; `DESIGN.md:201` menyebut chip dipakai untuk "owner filter chips"; `DESIGN.md:169` — "Touch controls are 44px high". Bukti runtime: chip memakai `rounded-full … px-3 py-1` tanpa tinggi minimum (`app/dashboard/[invitationId]/guests/guests-manager.tsx:575-576`, `app/dashboard/[invitationId]/wishes/page.tsx:95-96`), dan `py-1` + teks 14px menghasilkan kotak 30px; aturan 44px di `.owner-surface` hanya menyasar `button/summary/select/input/textarea` (`app/globals.css:255-261`) sehingga tidak menjangkau `<a>`. Tab strip pada berkas yang sama sudah benar karena memakai `min-h-11` (`app/dashboard/[invitationId]/nav-tabs.tsx:74, 84`).
- Owner: dua nav filter di `guests-manager.tsx` (561-580) dan `wishes/page.tsx` (81-103). Keduanya string kelas kembar, bukan komponen bersama.
- Scope and affected surfaces: empat chip di Ucapan (Semua, Menunggu, Disetujui, Disembunyikan) dan lima chip di Tamu (Semua, Belum dikirim, Terkirim, Dibuka, Belum RSVP), dalam dua keadaan (aktif dan tidak aktif).
- Uncertainty: rendah. Satu-satunya efek yang perlu dipantau: tinggi 44px membuat lima chip Tamu memakan dua baris di 390px (sekarang pun sudah dua baris karena `flex-wrap`), dan jarak vertikal ke tabel/kartu di bawahnya bertambah ±14px.

## Design decision

Kedua nav filter memakai tinggi minimum 44px dengan pola `inline-flex min-h-11 items-center` yang sudah dipakai tab strip owner, tanpa mengubah radius, warna, label, atau perilaku navigasinya. Ini menyamakan chip filter dengan tab dan dengan spesifikasi chip, dan memperbesar target sentuh pada satu-satunya kontrol filter di layar kecil.

## Reuse

- Pola yang sudah ada: `inline-flex min-h-11 items-center rounded-full px-3` pada tab strip (`app/dashboard/[invitationId]/nav-tabs.tsx:74` untuk tab aktif, `:84` untuk tab tidak aktif).
- Warna yang sudah ada: `bg-neutral-900`/`text-white` yang dipetakan ke `--bp-teal`/`--bp-paper` (`app/globals.css:226-228` dan `:241-243`), serta `border-neutral-300`/`text-neutral-700` yang dipetakan ke `--bp-line`/`--bp-ink` (`:221-224`, `:209-212`).
- Tidak perlu primitif baru dan tidak perlu kelas baru di `globals.css`; `min-h-11` adalah utilitas Tailwind yang sudah dipakai di seluruh dashboard (mis. `app/dashboard/layout.tsx:15, 21, 27, 39`).

## Changes

1. `app/dashboard/[invitationId]/guests/guests-manager.tsx:573-577` — nav "Filter tamu"
   - Change:
     - aktif: `"rounded-full bg-neutral-900 px-3 py-1 font-medium text-white"` → `"inline-flex min-h-11 items-center rounded-full bg-neutral-900 px-3 font-medium text-white"`;
     - tidak aktif: `"rounded-full border border-neutral-300 px-3 py-1 text-neutral-700 transition hover:bg-neutral-100"` → `"inline-flex min-h-11 items-center rounded-full border border-neutral-300 px-3 text-neutral-700 transition hover:bg-neutral-100"`.
   - Preserve: `<Link>`, `href` yang dibentuk dari `filterOption.value`, `aria-current={active ? "page" : undefined}`, label `filterOption.label`, serta `className="flex flex-wrap gap-2 text-sm"` pada `<nav>`.
   - Verify: setiap chip setinggi 44px (diukur `getBoundingClientRect().height`), radius 999px, label tetap satu baris, dan estado aktif tetap teal berteks paper.

2. `app/dashboard/[invitationId]/wishes/page.tsx:93-97` — nav "Filter ucapan"
   - Change: dua string yang sama seperti butir 1 (aktif dan tidak aktif) ditambah `inline-flex min-h-11 items-center`, dan `py-1` dihapus dari keduanya.
   - Preserve: `<Link>`, `href` dengan `?status=`, `aria-current`, label beserta hitungan `({counts[...]})` di dalam kurung, serta wadah `flex flex-wrap gap-2 text-sm`.
   - Verify: empat chip setinggi 44px; chip dengan hitungan ("Disembunyikan (0)") tetap satu baris; jumlah baris chip tidak bertambah dibanding sekarang pada 390px dan 1440px.

## Scope

- Inherit: hanya dua nav filter di atas. Tab strip (`nav-tabs.tsx`), chip status pill (tidak ada), dan chip pemilihan kehadiran RSVP (tidak ada di dashboard) tidak terpengaruh.
- Verify: `/…/guests` dan `/…/wishes` pada 390×844, 768×1024, 1440×900; keadaan filter aktif berbeda-beda (termasuk filter yang menghasilkan daftar kosong, mis. "Dibuka" tanpa tamu), sehingga chip aktif bergeser dan tinggi baris nav tetap seragam.
- Exclude: chip/pill lain yang lebih kecil dari 44px tetapi bukan kontrol filter (mis. pill status kartu tamu `guests-manager.tsx:808-812`, pill "Aktif" pada `[invitationId]/page.tsx:158-160`) — itu penanda status, bukan target sentuh; juga `py-1` pada elemen non-chip.

## Validation

- Product: di ponsel pemilik menyaring 150 tamu dengan ibu jari; setiap chip terasa sebagai target 44px dan tetap satu baris label.
- Interface: kedua rute, tiga viewport, semua nilai filter, plus keadaan daftar kosong; tidak ada gulir horizontal (`document.documentElement.scrollWidth === innerWidth` pada 390px).
- System: tidak ada string `rounded-full … py-1` tersisa di kedua nav itu; tinggi chip sama dengan tinggi tab (44px); `globals.css` tidak berubah.
- Repository:
  - `npx tsc --noEmit` → 0 error.
  - `npm run lint` → 0 error.
  - `npm run build` → sukses. Jangan pakai `next dev` (rusak karena `next/font/google` di mesin ini).

## Stop conditions

- Stop jika menaikkan tinggi chip menggeser daftar tamu sehingga pencarian + chip + tabel tidak lagi terlihat pada satu layar 844px — laporkan hasil ukurnya, jangan mengurangi tinggi di bawah 44px.
- Stop jika ada keputusan desain yang menyatakan chip filter owner sengaja lebih kecil dari 44px; itu revisi `DESIGN.md:200` dan bukan bagian dari plan ini.
- Stop jika ada chip yang dibungkus komponen bersama baru di antara audit dan eksekusi (saat ini tidak ada) — perbaiki di komponen itu dan perbarui plan.

## Design documentation

- Setelah diterima dan tervalidasi: tidak ada entri baru. `DESIGN.md:200-201` sudah menetapkan chip 44px untuk filter owner; plan ini menghapus penyimpangan, bukan menetapkan keputusan baru.
