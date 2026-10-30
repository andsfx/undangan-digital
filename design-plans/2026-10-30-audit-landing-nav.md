# Audit UI: navigasi header landing

## Design language

- **Audited surface:** header navigasi landing publik `/` — `app/(landing)/layout.tsx` (`.lp-page`), `app/(landing)/page.tsx` (`.lp-header` + `.lp-nav`), `app/(landing)/landing.css`. Dirender dari build produksi yang sudah ada (`.next/BUILD_ID` = `lUuO88ZEXCyktDVXAqwA`, tidak ada sumber yang lebih baru) lewat `npm start` di port 3000. Viewport: 390×844, 619×844, 620×844, 621×844, 1440×900. Yang diukur di setiap viewport: rect header/brand/nav/tautan, `display` tiap tautan, `font-family`/`font-size`/`letter-spacing`/`text-transform`, `background-color`/`border`/`border-radius`/`min-height`, `scrollWidth` vs `clientWidth` header dan dokumen, urutan fokus keyboard (delapan Tab pertama), posisi skip link saat fokus, resolusi tiap `href="#…"` + posisi scroll setelah diklik, `href` CTA, dan pesan konsol.
- **Design sources:** `DESIGN.md` → Components → Navigation (entri **Landing**), `DESIGN.md` → Layout (paragraf mobile), `DESIGN.md` → Do's and Don'ts (Do: "use 44px targets for every button, input, tab, and chip on touch surfaces"; Do: "preserve keyboard focus"); `app/(landing)/landing.css` (baris 18–21 `.lp-wrap`, 23–43 `.lp-skip`, 45–54 `.lp-header`, 56–69 `.lp-brand`, 71–91 `.lp-nav`, 93–104 `.lp-nav-cta`, 532–543 media `max-width: 620px`); `app/(landing)/page.tsx` (baris 54–73 header, id `#utama` 63, `#fitur` 152, `#cara-kerja` 168); fokus global `app/globals.css:44-47` dengan penimpa `.lp-page :focus-visible` (`landing.css:11-13`).
- **Documented decisions:** Kontrak entri Navigation: "Landing: mono uppercase links on deep teal; the 'Buat undangan' link is a pill outline. The header collapses to the wordmark and the pill below 620px." Ditambah Layout: "On mobile, the landing header keeps only the wordmark and 'Buat undangan'." Tidak ada aturan lain di `DESIGN.md` yang menyebut header landing, ukuran huruf tautan navigasi, atau warna stroke pill CTA.
- **Governing owners and consumers:** `app/(landing)/landing.css` memiliki seluruh kelas `.lp-*`; `app/globals.css` menyediakan token `--bp-*`, `--font-code` (IBM Plex Mono) dan `--font-display` (Bodoni Moda) serta aturan fokus global; header dikonsumsi hanya oleh `app/(landing)/page.tsx`. Surface undangan, dashboard, dan auth tidak berbagi kelas header ini.
- **Explicit exceptions:** Tidak ada yang terdokumentasi.

## Findings

No supported findings were found.

## Improve first

No supported recommendation.
