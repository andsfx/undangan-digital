# Sampul memakai satu anotasi script saja

Written against: `9aef08c` + working tree belum di-commit (nilai dibaca ulang 2026-10-30; render build produksi 390×844, 360×800, 1440×900).

## Evidence chain

- Surface: tiket sampul publik, keadaan tertutup. `components/invitation/cover-gate.tsx` dirender `InvitationShell` selama undangan belum dibuka (`invitation-shell.tsx:102`).
- Problem: sampul merender dua baris Caveat — `.inv-cover__script` ("tujuan akhir: hari bahagia kami", 18.4px) dan `.inv-cover__note` ("sampai jumpa di gerbang keberangkatan", 17.6px). Baris kedua bukan hanya anotasi kedua di band yang sama, tetapi kalimat yang **identik** dengan ucapan perpisahan papan keberangkatan.
- Design evidence:
  - `DESIGN.md` → Components → Tickets → Cover ticket: "a 370px paper ticket centred on the cover photo: mono header, mono "Mempelai" labels over two names, a dotted route line with the script ampersand, **one script annotation**, guest block, and four data fields (date, time, venue, seats/event)."
  - `DESIGN.md` → Typography → Named Rules → **The One Script Rule**: "Caveat appears once per band — a route annotation, a board farewell, or a closing thanks. It never sets body copy, labels, or button text."
  - `DESIGN.md` → Do's and Don'ts → Do: "reserve Caveat for one annotation per band."
- Owner: `components/invitation/cover-gate.tsx` (baris 85 dan 111) dan `app/(public)/invitation.css` (aturan `.inv-cover__script` 359–363, `.inv-cover__note` 402–407).
- Scope and affected surfaces: hanya isi `.inv-cover__top` (badan tiket sampul). Stub (barcode, kode booking, tombol "Buka Undangan", hint) tidak berubah. Papan keberangkatan (`components/invitation/sections/countdown.tsx:44`, `.inv-board__note`) tetap menjadi satu-satunya pemilik kalimat perpisahan; band couple, story, dan closing tidak tersentuh.
- Uncertainty: tidak ada. Dua baris Caveat pada satu band bertentangan langsung dengan spesifikasi tiket ("one script annotation") dan dengan Aturan Satu Script; yang dihapus adalah baris yang menduplikasi peran "board farewell" yang sudah dimiliki papan.

## Design decision

Sampul kembali ke satu anotasi: simpan `.inv-cover__script` — anotasi rute yang duduk tepat di bawah garis rute bertitik, sesuai urutan elemen pada spesifikasi tiket — dan hapus `.inv-cover__note` di ujung badan tiket. Ucapan perpisahan tetap hidup di papan keberangkatan, tempat Aturan Satu Script menugaskannya, sehingga tidak ada informasi yang hilang dan tidak ada baris tangan yang diulang.

## Reuse

- `.inv-script` (`app/(public)/invitation.css:98-103`) — satu-satunya gaya Caveat dasbor undangan; tidak ada token, kelas, atau komponen baru.
- Exemplar anotasi tunggal per band: `.inv-board__note` (`app/(public)/invitation.css:710-714`, dirender `sections/countdown.tsx:44`) dan `.inv-closing__script` (`invitation.css:1504-1508`, `sections/closing.tsx:7`).
- Kalimat "sampai jumpa di gerbang keberangkatan" tetap dimiliki papan; jangan menyalinnya ke surface lain.

## Changes

1. `components/invitation/cover-gate.tsx` — hapus baris 111
   - Change: hapus `<p className="inv-script inv-cover__note">sampai jumpa di gerbang keberangkatan</p>` (baris terakhir `.inv-cover__top`, tepat setelah `.inv-cover__fields`).
   - Preserve: `<p className="inv-script inv-cover__script">tujuan akhir: hari bahagia kami</p>` (baris 85), `.inv-cover__route`, `.inv-cover__guest`, `.inv-cover__fields`, seluruh `.inv-cover__stub` (barcode, `boardingCode`, tombol "Buka Undangan", `.inv-cover__hint`), dan atribut `aria-label`/`h1` sampul.
   - Verify: `document.querySelectorAll(".inv-cover .inv-script").length === 1`; hasil render final 390×844: tinggi `.inv-cover__ticket` = **520.8px**, bukan ≈508px seperti perkiraan awal audit. Selisihnya berasal dari `2026-10-30-label-scale.md` yang menaikkan label sampul dari 10px/14px ke 11px/16.5px setelah perkiraan ini ditulis, sehingga pengurangan ±35px dari baris yang dihapus sebagian tertutup pertumbuhan kotak label. Stop condition tidak terpicu: "Buka Undangan" tetap terlihat tanpa scroll (bottom 640.5 < 844 pada 390×844; 617.3 < 800 pada 360×800).
2. `app/(public)/invitation.css` — hapus aturan `.inv-cover__note` (baris 402–407)
   - Change: hapus blok `\.inv-cover__note { margin-top: 14px; color: var(--c-muted); font-size: 1.1rem; text-align: center; }` (lima deklarasi).
   - Preserve: `.inv-cover__script` (359–363, `margin-top: 6px; font-size: 1.15rem; text-align: center`), `.inv-cover__fields` (379, `margin-top: 12px; padding-top: 10px; border-top`), padding `.inv-cover__top` (247, `14px 18px 16px`; hanya inline yang menjadi 15px di ≤420px), dan `@media (prefers-reduced-motion: reduce)`.
   - Verify: tidak ada deklarasi yatim; `#quote` dan band lain tidak berubah; tidak ada `padding`/`margin` baru yang ditambahkan sebagai pengganti.

## Scope

- Inherit: tiket sampul saja (keadaan tertutup). Semua section terbuka, papan keberangkatan, dan header dokumen tidak menerima perubahan.
- Verify: jarak antara field terakhir ("Kursi/Acara") dan garis perforasi stub masih menyisakan 16px padding badan tiket; sampul tetap terpusat vertikal (`min-height: 100svh`) di 360×800, 390×844, dan 1440×900; tombol "Buka Undangan" tetap terlihat tanpa scroll pada 390×844.
- Exclude: kalimat perpisahan di papan keberangkatan (`countdown.tsx:44`), anotasi `.inv-cover__script`, ukuran/letter-spacing label mono (rencana `2026-10-30-label-scale.md`), dan seluruh surface dashboard.

## Validation

- Product: buka `http://localhost:3000/demo-undangan/budi-santoso`, lihat sampul; hanya satu baris tulisan tangan tampil di badan tiket, dan baris "sampai jumpa di gerbang keberangkatan" tetap muncul sekali di papan keberangkatan setelah undangan dibuka.
- Interface: rute `http://localhost:3000/demo-undangan/budi-santoso` pada 390×844, 360×800, dan 1440×900; keadaan tertutup (sampul) dan terbuka (papan). Hitung `.inv-cover .inv-script` = 1, `.inv-board .inv-script` = 1, `.inv-cover` tidak menghasilkan scroll horizontal (`document.documentElement.scrollWidth === clientWidth`), dan konsol tanpa error/warning.
- System: konfirmasi tidak ada kelas/token baru; satu-satunya gaya Caveat adalah `.inv-script` yang sudah ada.
- Repository:
  - `npx tsc --noEmit` → 0 error.
  - `npm run lint` → 0 error.
  - `rm -rf .next && npm run build` → sukses, lalu `npm start`.

## Stop conditions

- Stop jika `.inv-cover__note` ternyata dikonsumsi elemen lain (saat audit hanya satu simpul) atau jika ada permintaan menambah baris script pengganti di sampul — itu keputusan tipografi baru, bukan bagian rencana ini.
- Stop jika setelah penghapusan field terakhir menempel ke garis perforasi (padding bawah `.inv-cover__top` hilang) atau tiket melebihi tinggi viewport pada 360×800 sehingga tombol "Buka Undangan" butuh scroll; laporkan, jangan menambah margin pengganti.

## Design documentation

- Setelah diterima dan divalidasi: tidak ada. Spesifikasi "one script annotation" dan Aturan Satu Script sudah tertulis di `DESIGN.md`; rencana ini mengembalikan implementasi ke kontrak, bukan mengubahnya.
