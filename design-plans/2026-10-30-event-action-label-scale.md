# Aksi kartu acara memakai skala label tombol

Written against: `9aef08c` + working tree belum di-commit (nilai dibaca ulang 2026-10-30; render build produksi 390×844 dan 360×800).

## Evidence chain

- Surface: dua aksi di badan kartu acara — "Lihat peta" dan "Simpan" — di band "Jadwal keberangkatan" (`components/invitation/sections/events.tsx:69-92`), kolom undangan terbuka.
- Problem: aturan `.inv-event__actions .inv-button` menurunkan label tombol ke `0.5625rem` (9px, hasil render: 9px dengan tracking 1.44px), sementara setiap tombol lain di kolom memakai skala tombol terdokumentasi 10px/0.16em (hasil render: 10px, tracking 1.6px). Dua tombol yang paling sering ditekan di band acara justru memakai label terkecil di antarmuka.
- Design evidence:
  - `DESIGN.md` → Components → Buttons → **Primary**: "accent-fill ground with surface text; 18px horizontal padding; **10px IBM Plex Mono, 0.16em tracking**, uppercase."
  - `DESIGN.md` → Components → Buttons → **Shape**: "full pill (999px), 44px minimum height." (Tinggi sudah benar; hanya label yang menyimpang.)
  - Pembanding render yang sesuai kontrak: `.inv-button` dasar (10px/1.6px) pada "Buka di Google Maps", "Kirim jawaban", "Kirim ucapan"; `.inv-board__cta`, `.inv-rsvp-jump`, dan `.inv-gift__copy` juga 10px.
- Owner: `app/(public)/invitation.css` — `.inv-event__actions .inv-button` (baris 837–840), menimpa `.inv-button` dasar (baris 144–166, `font-size: 0.625rem` baris 156, `letter-spacing: 0.16em` baris 158).
- Scope and affected surfaces: hanya dua tautan `.inv-button` di dalam `.inv-event__actions` (dua kartu acara pada data demo; jumlah kartu mengikuti `data.events`).
- Uncertainty: rendah. Tidak ada pengecualian terdokumentasi untuk skala label tombol di kartu; rasio 9px hanya muncul di aturan ini.

## Design decision

Naikkan label dua aksi kartu acara ke 10px yang terdokumentasi dengan mengubah satu deklarasi di aturan penimpa. Tracking tidak perlu ditulis ulang: `.inv-button` dasar sudah memakai `0.16em`, sehingga nilainya ikut naik dari 1.44px menjadi 1.6px saat ukuran huruf kembali 10px. Padding 0.85rem pada aturan penimpa dibiarkan — ia menyempitkan tombol agar dua aksi muat satu baris, dan bukan bagian dari temuan ini.

## Reuse

- `.inv-button` (`app/(public)/invitation.css:144-166`) sebagai satu-satunya pemilik bentuk, tinggi 44px, warna, dan skala label tombol.
- Exemplar label 10px pada surface yang sama: `.inv-board__cta` (baris 685–698, `font-size: 0.625rem`, `letter-spacing: 0.16em`) dan `.inv-rsvp-jump` (baris 1575–1594).
- Tidak ada token, kelas, atau komponen baru.

## Changes

1. `app/(public)/invitation.css` — `.inv-event__actions .inv-button` (baris 837–840)
   - Change: `font-size: 0.5625rem` → `font-size: 0.625rem` (baris 838). Sisakan `padding: 0 0.85rem` apa adanya.
   - Preserve: selektor `.inv-event__actions .inv-button`, `padding: 0 0.85rem`, `.inv-event__actions` (830–835, `display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.9rem`), `.inv-button` dasar, `.inv-button--ghost`, dan `min-height: 44px`.
   - Verify: computed `font-size` = `10px` dan `letter-spacing` = `1.6px` pada kedua aksi; masing-masing tetap `min-height: 44px`; kedua aksi tetap satu baris pada 360px dan 390px (lebar konten badan kartu ≈208px pada 360px, kebutuhan dua tombol ≈197px).

## Scope

- Inherit: hanya dua aksi di dalam `.inv-event__actions`; tombol lain di kolom tidak berubah karena tidak memakai penimpa ini.
- Verify: "Lihat peta" dan "Simpan" tidak terpotong/terlipat ke dua baris pada viewport 360px, 390px, dan 430px; kartu acara tidak menumbuhkan scroll horizontal (`document.documentElement.scrollWidth === clientWidth`); tombol "Simpan" bergaya ghost tetap terbaca di latar kertas.
- Exclude: `padding: 0 0.85rem` (kepadatan dua tombol per baris), skala label mono `.inv-label` (rencana `2026-10-30-label-scale.md`), ukuran judul section (rencana `2026-10-30-section-title-scale.md`), dan tombol di surface dashboard.

## Validation

- Product: buka undangan, gulir ke "Jadwal keberangkatan"; label "Lihat peta" dan "Simpan" terbaca pada skala yang sama dengan "Buka di Google Maps" di band Lokasi.
- Interface: rute `http://localhost:3000/demo-undangan/budi-santoso` pada 360×800, 390×844, dan 430×932; periksa kedua kartu acara (akad dan resepsi) dan keadaan tombol `:hover`/`:focus-visible`.
- System: konfirmasi nilainya berasal dari satu deklarasi `.inv-event__actions .inv-button` dan tidak ada aturan keempat yang menimpa `font-size` tombol di kartu acara.
- Repository:
  - `npx tsc --noEmit` → 0 error.
  - `npm run lint` → 0 error.
  - `rm -rf .next && npm run build` → sukses, lalu `npm start`.

## Stop conditions

- Stop jika kedua aksi tidak lagi muat satu baris pada 360px (mereka akan bertumpuk dan menambah tinggi kartu). Laporkan hasilnya; jangan menurunkan kembali label ke 9px dan jangan memperkecil padding di luar rencana ini.
- Stop jika ada aturan baru yang menimpa `font-size` tombol kartu acara, atau jika `DESIGN.md` merevisi skala label tombol.

## Design documentation

- Setelah diterima dan divalidasi: tidak ada. Skala 10px/0.16em sudah tertulis di `DESIGN.md` → Components → Buttons; rencana ini mengembalikan implementasi ke kontrak.
