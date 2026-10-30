# Papan keberangkatan ikut sistem band ber-garis

Written against: `9aef08c` + working tree belum di-commit (nilai dibaca ulang 2026-10-30; render build produksi 390×844 dan 1440×900).

## Evidence chain

- Surface: dokumen undangan terbuka, band papan keberangkatan (`#countdown`) dan band sesudahnya (`#events`), di dalam kolom 430px.
- Problem: papan keberangkatan dirender sebagai `<section className="inv-board">`, bukan `.inv-section`, sehingga aturan pemisah band tidak berlaku. Hasil render: garis 1px hilang **di atas papan** (batas band "Kedua mempelai" → papan) dan **di atas band "Jadwal keberangkatan"** (batas papan → events). Enam band lain tetap bergaris.
- Design evidence:
  - `DESIGN.md` → Layout: "Inside the column every band is separated by a hairline, and cards are 84–100% of the column width."
  - `DESIGN.md` → Components → Cards / Containers → "Invitation bands: flat paper sections separated by a 1px rule; cards inside them carry the short lift." Papan sendiri tetap panel gelap (`Departure board: one dark accent panel…`), jadi yang ditambahkan hanya garis pemisah band, bukan panel baru.
  - Tidak ada pengecualian terdokumentasi untuk band papan.
- Owner: `app/(public)/invitation.css` — selektor `.inv-section + .inv-section` (baris 112–114) sebagai satu-satunya pemilik garis band; `.inv-board` (baris 586–588) hanya mendeklarasikan padding.
- Scope and affected surfaces: hanya dua batas band yang melibatkan `#countdown`; padding, lebar panel, latar gelap papan, dan aturan `.inv-board__*` tidak berubah.
- Uncertainty: rendah. Satu-satunya penjelasan alternatif adalah papan sengaja dilepas dari ritme band karena panelnya gelap; tetapi band setelah papan (`#events`) juga kehilangan garisnya, yang menunjukkan akibat selektor, bukan keputusan tampilan.

## Design decision

Kembalikan papan ke sistem pemisah band dengan memperluas selektor yang sudah ada, tanpa menyentuh padding band. Papan tetap tampil sebagai panel gelap dengan padding horizontal 1.1rem; yang berubah hanya munculnya garis 1px di kedua sisinya, sehingga jarak 41,6px + 41,6px antar band tidak lagi terbaca sebagai satu blok tanpa batas.

## Reuse

- Selektor dan deklarasi garis yang sudah ada: `.inv-section + .inv-section` (`app/(public)/invitation.css:112-114`), memakai `color-mix(in srgb, var(--c-text) 12%, transparent)` yang sama dengan `border-bottom` header dokumen (baris 71) dan garis dalam band.
- Exemplar: batas `#gift` → `#rsvp` dan `#rsvp` → `#closing` (keduanya 1px, terukur pada render).
- Tidak ada token, kelas, atau komponen baru.

## Changes

1. `app/(public)/invitation.css` — selektor garis band (baris 112–114)
   - Change: ganti selektor menjadi
     ```css
     .inv-section + .inv-section,
     .inv-section + .inv-board,
     .inv-board + .inv-section {
       border-top: 1px solid color-mix(in srgb, var(--c-text) 12%, transparent);
     }
     ```
     (deklarasi `border-top` tidak berubah sama sekali; hanya daftar selektor yang bertambah).
   - Preserve: nilai `border-top` (1px, `color-mix` 12%), `.inv-board` (586–588, `padding: 2.6rem 1.1rem`), `.inv-board__panel` (590 dst., latar `color-mix(… var(--c-accent-fill), #000 22%)` dan `box-shadow`), `.inv-board__rule`, serta `.inv-section + .inv-section` untuk band lain.
   - Verify: computed `border-top-width` = `1px` pada `#countdown` dan `#events`; lebar `.inv-board__panel` tetap 354.8px pada viewport 390px (padding band tidak berubah).

## Scope

- Inherit: dua batas band yang melibatkan `#countdown`; tidak ada band lain yang berubah karena selektornya tetap.
- Verify: band pertama setelah header dokumen (`#quote`) tetap tanpa `border-top` (pemisahnya `border-bottom` header, baris 71); `#couple`, `#location`, `#gallery`, `#gift`, `#rsvp`, `#closing` tetap 1px; tidak ada garis ganda pada papan.
- Exclude: menyamakan padding `.inv-board` dengan `.inv-section` (1.1rem vs 1.35rem) atau menambahkan kelas `inv-section` ke `countdown.tsx` — keduanya akan mengubah lebar panel dan berada di luar temuan ini; juga dikecualikan urutan band, jarak vertikal band, dan surface dashboard.

## Validation

- Product: buka undangan, gulir dari band "Kedua mempelai" ke papan keberangkatan dan ke "Jadwal keberangkatan"; kedua batas band memperlihatkan garis rambut 1px seperti band lain, tanpa mengubah lebar panel gelap.
- Interface: rute `http://localhost:3000/demo-undangan/budi-santoso` pada 390×844 dan 1440×900; papan dalam keadaan menghitung (angka countdown berjalan) dan keadaan acara lewat bila memungkinkan. Tidak ada scroll horizontal, konsol tanpa error.
- System: pastikan garis memakai deklarasi yang sudah ada (bukan nilai warna/ketebalan paralel baru) dan tidak ada aturan `.inv-board` tambahan di media query.
- Repository:
  - `npx tsc --noEmit` → 0 error.
  - `npm run lint` → 0 error.
  - `rm -rf .next && npm run build` → sukses, lalu `npm start`.

## Stop conditions

- Stop jika ada aturan lain yang sudah memberi `border-top` pada `.inv-board` (saat audit tidak ada) atau jika perluasannya menghasilkan garis ganda pada papan.
- Stop jika panel papan berubah lebar setelah perubahan (berarti padding ikut tersentuh); kembalikan dan laporkan alih-alih menyamakan padding.

## Design documentation

- Setelah diterima dan divalidasi: tidak ada. Aturan "every band is separated by a hairline" sudah ada di `DESIGN.md` → Layout.
