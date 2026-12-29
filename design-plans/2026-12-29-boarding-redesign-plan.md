# Rencana Redesign UI/UX — Selaraskan ke Tema Boarding Wedding (First-Class Rimowa)

Tanggal persiapan: 29 Desember 2026  
Basis commit: `c70394c` (`main`)  
Tujuan: Menyelaraskan tampilan UI/UX Dashboard (dan opsional Auth + Landing) dengan bahasa visual **Boarding Wedding — First-Class Rimowa** yang sudah dipakai di undangan publik (`app/(public)/invitation.css` + `components/invitation/theme.tsx`), tanpa mengubah logika bisnis, schema DB, server actions, route, atau menambah dependensi baru.

---

## 1. Diagnosis Ketidakselarasan Saat Ini

Saat ini produk memiliki **dua identitas visual yang terpisah**:

| Aspek | Undangan Publik (Sudah Tema Boarding) | Dashboard, Auth & Landing (Masih Tema Lama) |
| --- | --- | --- |
| Latar utama | `#f6f5f1` + tekstur alur vertikal halus Rimowa (`12px` pitch) | `#f8f2e7` polos (Dashboard) / `#0b2b2b` Deep Teal (Auth & Landing) |
| Permukaan kartu | `#ffffff` + `--bw-card-alt` (`#f9f8f5`) + shadow lembut navy | `#fffdf8` flat tanpa kedalaman kartu |
| Warna primer & aksen | First-Class Deep Navy `#0f1e36` + Champagne Gold `#b8965a` (`#7d5e29` di latar terang) | Stamp Teal `#1f5f58` + Sage `#b9d3c6` |
| Teks sekunder | Slate `#58657a` | Hijau keabuan `#53615a` |
| Tipografi | `Cormorant Garamond` (display), `Plus Jakarta Sans` (UI), `JetBrains Mono` (data) — **sudah self-hosted di `public/fonts/`** | `Bodoni Moda`, `Public Sans`, `IBM Plex Mono` (Google Fonts di `app/layout.tsx`) |
| Gramatika komponen | Header bar navy + garis emas `2px`, kartu `16px–18px`, garis perforasi + notch, Solari dark board, tombol tegas `10px`, segmented toggle kompak | Panel rata polos, tombol pill `999px` serba sama, tanpa aksen boarding pass di kartu undangan |

---

## 2. Prinsip & Batasan Mutlak (Guardrails untuk OMP)

1. **Tetap alat kerja (bukan halaman pemasaran):** Mengacu pada `PRODUCT.md`, dashboard harus tetap cepat dipindai, padat secara sehat untuk tabel/form, dan memprioritaskan kejelasan tugas. Hindari gimmick maskapai (logo maskapai, nomor penerbangan palsu, QR check-in palsu, atau animasi berat).
2. **Nol dependensi baru & nol migrasi DB:** Semua font (`.woff2`) sudah tersedia di `public/fonts/`:
   - `cormorant-garamond.woff2` & `cormorant-garamond-italic.woff2`
   - `plus-jakarta-sans.woff2`
   - `jetbrains-mono.woff2`
   - `caveat-latin-400.woff2`
   - **Jangan hapus** `BodoniModa-Regular.ttf` dan `IBMPlexMono-Regular.ttf` karena masih dipakai oleh route OG image (`opengraph-image.tsx`).
3. **Kontras WCAG AA wajib terjaga:**
   - Teks utama `#0f1e36` di atas `#ffffff` (~16.5:1) dan `#f6f5f1` (~15.2:1).
   - Teks sekunder `#58657a` di atas `#ffffff` (~5.9:1) dan `#f6f5f1` (~5.4:1).
   - **Aturan Emas:** `#b8965a` (Champagne Gold) **hanya** untuk garis aksen, border, dekorasi, atau teks/badge di atas latar gelap `#0f1e36` (~6.3:1). Untuk teks aksen di atas latar terang (`#ffffff` / `#f6f5f1`) **wajib** memakai `#7d5e29` (~5.4–5.9:1).
   - Batas field input (`--bp-line-strong`) wajib kontras `>= 3:1` terhadap latar putih (gunakan `#8892a3` / `rgba(15, 30, 54, 0.38)`).
4. **Aksesibilitas & fungsi tetap utuh:**
   - Target sentuh `>= 44px` (`min-h-11`) untuk semua tombol, input, tab, dan chip di perangkat sentuh.
   - Focus ring (`:focus-visible`) jelas dengan `#0f1e36` di permukaan terang dan `#b8965a` di permukaan navy gelap.
   - Pertahankan semantik `<dialog>`, `aria-*`, `prefers-reduced-motion`, seluruh server action, route, dan seluruh `150` unit test yang sudah ada.
5. **Strategi token aman:** Pertahankan nama CSS custom properties `--bp-*` di `app/globals.css` dengan nilai yang diremap ke palet First-Class Rimowa (dan tambahkan token pelengkap `--bp-gold`, `--bp-gold-text`, `--bp-groove`, `--bp-card-shadow`), sehingga seluruh file dashboard yang sudah memakai `var(--bp-*)` langsung ter-upgrade tanpa regresi.

---

## 3. Spesifikasi Sistem Desain Target (First-Class Boarding System)

### 3.1 Token Warna (`app/globals.css`)

```css
:root {
  /* First-Class Rimowa Boarding Palette */
  --bp-deep: #0f1e36;              /* Primary Navy: header bar, Solari board, dark surface */
  --bp-deep-2: #172b4a;            /* Elevated Navy panel / hover on dark */
  --bp-teal: #0f1e36;              /* Primary action fill (dipertahankan alias nama agar kompatibel) */
  --bp-teal-strong: #1b3154;       /* Hover/pressed navy */
  --bp-gold: #b8965a;              /* Champagne Gold: 2px accent bar, dark-surface highlight */
  --bp-gold-text: #7d5e29;         /* AA-compliant gold text on light surfaces */
  --bp-gold-soft: rgba(184, 150, 90, 0.1);
  --bp-paper: #f6f5f1;             /* Rimowa Warm Ivory canvas */
  --bp-paper-bright: #ffffff;      /* Crisp Boarding Card surface */
  --bp-stub: #efede7;              /* Ticket stub / secondary alt surface */
  --bp-ink: #0f1e36;               /* Primary text */
  --bp-muted: #58657a;             /* Muted slate labels & helper copy */
  --bp-line: rgba(15, 30, 54, 0.13);
  --bp-line-strong: rgba(15, 30, 54, 0.36); /* >= 3:1 boundary for inputs & outline buttons */
  --bp-sage: #d5bc8d;              /* Soft gold/champagne focus & subtle text on dark navy */
  --bp-groove: rgba(15, 30, 54, 0.032);
  --bp-light: rgba(246, 245, 241, 0.8);
  --bp-line-light: rgba(246, 245, 241, 0.18);
  --bp-card-shadow: 0 10px 30px rgba(15, 30, 54, 0.055), 0 1px 2px rgba(15, 30, 54, 0.04);
  --bp-shadow: 0 24px 56px -24px rgba(10, 18, 32, 0.52);
}
```

### 3.2 Tipografi (`app/globals.css` + `app/layout.tsx`)

- Deklarasikan `@font-face` lokal (`Cormorant Garamond` normal + italic, `Plus Jakarta Sans`, `JetBrains Mono`) di `app/globals.css` menunjuk langsung ke `/fonts/*.woff2` yang sudah ada di `public/fonts/`.
- Petakan token font:
  - `--font-display: "Cormorant Garamond", Georgia, "Times New Roman", serif;`
  - `--font-ui: "Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif;`
  - `--font-code: "JetBrains Mono", ui-monospace, "SFMono-Regular", Consolas, monospace;`
- Hapus impor Google Fonts lama (`Bodoni_Moda`, `Public_Sans`, `IBM_Plex_Mono`) dari `app/layout.tsx` (cek dulu apakah ada referensi lain ke `--font-bodoni`/`--font-public`/`--font-plex`; bila perlu, sediakan fallback alias di `:root`).
- Aturan pemakaian:
  - **Display (`Cormorant Garamond` 600):** judul halaman (`h1`), nama mempelai, judul section (`h2`), angka metrik utama di Solari summary.
  - **UI (`Plus Jakarta Sans` 400–600):** seluruh copy, tabel, form, tombol aksi.
  - **Mono (`JetBrains Mono` 400–700, `tabular-nums`):** `.bp-label`, slug (`/rangga-ayu`), tanggal/waktu pendek, badge status, angka statistik, header kelompok tab.

### 3.3 Bahasa Visual Permukaan & Komponen

1. **Kanvas Rimowa (`.owner-surface`):**
   - Latar `#f6f5f1` dengan pola garis vertikal tipis 12px (`repeating-linear-gradient(90deg, transparent 0px, transparent 11px, var(--bp-groove) 11px, var(--bp-groove) 12px)`) — ringan, elegan, identik dengan `.bw-rimowa-bg`.
2. **Kartu & Panel (`.bp-panel`):**
   - Latar `#ffffff`, border `1px solid var(--bp-line)`, radius `16px`, shadow lembut `var(--bp-card-shadow)`.
   - Varian baru `.bp-ticket-card`: kartu bergaya boarding pass dengan header strip navy `#0f1e36` + garis bawah `2px solid var(--bp-gold)`, pemisah **perforasi putus-putus + *notch* kiri-kanan** (`.bp-perf-divider`), dan bagian stub `#f6f5f1`/`#efede7`.
   - Varian baru `.bp-solari-band`: panel gelap `#0f1e36` dengan tekstur garis halus terang `rgba(255,255,255,0.025)` dan border emas halus untuk ringkasan metrik/status utama.
3. **Hierarki Tombol vs Pill Status (Perbaikan UI/UX Utama):**
   - **Tombol aksi (`.bp-button`):** radius `10px` (selaras dengan `.bw-btn` di undangan publik), `font-weight: 600`, `min-height: 44px` (`36px` untuk `.bp-button--sm` di pointer fine).
     - Primer (`.bp-button`): latar `#0f1e36`, teks `#ffffff`, hover `#1b3154`.
     - Sekunder (`.bp-button--ghost`): latar `#ffffff`/transparan, border `var(--bp-line-strong)`, teks `#0f1e36`, hover latar `var(--bp-gold-soft)` + border `var(--bp-gold)`.
     - Emas opsional (`.bp-button--gold`): latar `#b8965a`, teks `#0f1e36` (untuk aksi sorotan di atas permukaan gelap seperti StickySaveBar atau header navy).
     - Destruktif (`.bp-button--danger`): transparan/merah lembut kontras AA.
   - **Badge status & chip filter:** tetap berbentuk `rounded-full` atau `rounded-md` gaya `.bw-suite-pill` (mono uppercase `10px`, tracking `0.12em`), sehingga mata pengguna langsung bisa membedakan **tombol aksi** vs **status/filter**.
4. **Input & Dropzone (`.bp-field` & `FileDropzone`):**
   - Radius `10px`, border `var(--bp-line-strong)`, latar `#ffffff`, focus ring `2px solid var(--bp-deep)` + border `#0f1e36`.
   - `FileDropzone`: garis putus-putus bergaya stempel/dokumen, state drag menggunakan `var(--bp-gold-soft)` + border `var(--bp-gold-text)`.

---

## 4. Rencana Eksekusi Bertahap untuk OMP

### Fase 1 — Fondasi Token, Tipografi, Chrome Header & Komponen Bersama (Dashboard Core)

**Target:** Seluruh shell dashboard dan komponen shared langsung beralih ke First-Class Rimowa tanpa merusak satu halaman pun.

**Berkas yang disentuh:**
- `app/layout.tsx` (hapus font Google lama bila tidak dipakai lagi; pastikan `lang="id"` dan body bersih)
- `app/globals.css` (`@font-face` lokal, token `--bp-*` First-Class Rimowa, `.owner-surface` Rimowa groove, `.bp-panel`, `.bp-ticket-card`, `.bp-perf-divider`, `.bp-solari-band`, `.bp-button` radius `10px`, `.bp-seg`, `.bp-badge`)
- `app/dashboard/layout.tsx` & `app/dashboard/top-nav.tsx` (header bar navy `#0f1e36` + garis bawah emas `2px`, wordmark `Cormorant Garamond` putih + titik emas, nav link putih/champagne + underline emas saat aktif, tombol `Keluar` ghost di atas navy)
- `components/dashboard/form-ui.tsx` (tuning alert status & label)
- `components/dashboard/file-dropzone.tsx` (styling zona dropzone First-Class + state drag emas/navy)
- `components/dashboard/sticky-save-bar.tsx` (bilah simpan navy `#0f1e36` + border atas emas `2px` + indikator titik emas + tombol simpan kontras tinggi)
- `components/dashboard/confirm-submit.tsx` (dialog konfirmasi dengan strip header navy/emas & backdrop navy lembut)
- `app/dashboard/loading.tsx`, `app/dashboard/error.tsx`, `app/dashboard/[invitationId]/loading.tsx`

**Kriteria selesai Fase 1:**
- Tidak ada warna teal lama (`#1f5f58`, `#0b2b2b`, `#f8f2e7`) yang bocor di chrome utama dashboard.
- Kontras header navy + tombol Keluar + StickySaveBar lulus AA.
- `npx tsc --noEmit`, `npm run lint`, `npm test` lulus penuh.

---

### Fase 2 — Redesign Permukaan Dashboard: Kartu Boarding Pass, Workspace Shell, Manifest & Tab Operasional

**Target:** Mengubah tampilan halaman kerja owner agar punya karakter First-Class Boarding yang kohesif, rapi, dan makin enak dipakai di desktop & mobile.

**Berkas yang disentuh:**
- `app/dashboard/page.tsx` + `app/dashboard/create-invitation-form.tsx` + `app/dashboard/create-invitation-toggle.tsx` + `app/dashboard/invitation-actions.tsx`:
  - Kartu daftar undangan didesain sebagai **Boarding Pass Card**: header bar navy tipis (status + paket + peran), badan kartu putih (nama mempelai `Cormorant Garamond` + `&` italic emas + slug mono), pemisah perforasi putus-putus + notch kiri-kanan, stub bawah berisi 3 metrik (`Acara terdekat`, `Tamu`, `RSVP`) + bar aksi owner.
- `app/dashboard/[invitationId]/workspace-shell.tsx`, `nav-tabs.tsx`, `mini-preview.tsx`:
  - Context bar bergaya **Manifest Header Strip** dengan badge `.bw-suite-pill` dan tombol aksi tegas.
  - Tab navigasi dengan gaya rail bersih (grup `Undangan`, `Tampilan`, `Tamu`, tab aktif navy `#0f1e36` teks putih + badge ucapan emas/putih terbalik, *fade cue* di tepi kanan menggunakan `#f6f5f1`).
  - `MiniPreview`: bingkai HP navy `#0f1e36` dengan *segmented toggle* bergaya `.bw-seg` (`Tamu contoh / Umum`, `Sampul / Isi`).
- `app/dashboard/[invitationId]/page.tsx` (Ringkasan Manifest):
  - Header manifest + **Solari Summary Band** gelap `#0f1e36` untuk 3 angka utama (`Tamu`, `Sudah RSVP`, `Ucapan menunggu`) dengan label mono champagne gold & angka serif besar.
  - Statistik kunjungan 7 hari (bar fill navy/emas), checklist kesiapan (progres bar navy + centang navy/emas), kartu `Langkah berikutnya` dengan border putus-putus perforasi.
- Sub-halaman tab & operasional (audit + penyelarasan visual kelas/badge/header section):
  - `app/dashboard/[invitationId]/edit/*`
  - `app/dashboard/[invitationId]/events/*`
  - `app/dashboard/[invitationId]/theme/theme-form.tsx`
  - `app/dashboard/[invitationId]/media/media-manager.tsx`
  - `app/dashboard/[invitationId]/gifts/gifts-manager.tsx`
  - `app/dashboard/[invitationId]/guests/*`
  - `app/dashboard/[invitationId]/rsvp/*`
  - `app/dashboard/[invitationId]/wishes/*`
  - `app/dashboard/[invitationId]/team/*`
  - `app/dashboard/vendors/page.tsx`
  - `app/dashboard/admin/*`
  - `app/dashboard/invite/[token]/*`
  - `app/(preview)/dashboard/[invitationId]/preview/*` (`preview-toolbar.tsx`)

**Kriteria selesai Fase 2:**
- Semua halaman dashboard (desktop 1440px & mobile 390px) konsisten: header section `.bw-sec-head`, kartu putih lembut di atas kanvas Rimowa `#f6f5f1`, badge seragam, tombol aksi `10px`, tidak ada overflow horizontal.
- `MiniPreview` & `PreviewToolbar` menyatu rapi dengan tema undangan yang di-embed.
- Unit test baru (jika ada helper visual/token) + seluruh 150 test lama lulus, `tsc` + `lint` + `next build` lulus.

---

### Fase 3 (Opsional — Jika Ruang Lingkup Menyeluruh) — Auth, Landing Page & Sinkronisasi `DESIGN.md`

**Target:** Menyatukan pintu masuk (Landing & Auth) dengan Dashboard dan Undangan Publik sehingga **seluruh perjalanan pengguna dari beranda → daftar/masuk → kelola dashboard → buka undangan tamu** berada dalam satu dunia First-Class Rimowa.

**Berkas yang disentuh:**
- `app/(auth)/auth.css`, `app/(auth)/layout.tsx`, `app/(auth)/form-ui.tsx`, dan form login/register/reset/update password:
  - Latar `#0f1e36` Deep Navy dengan alur vertikal Rimowa halus + kartu form bergaya Boarding Ticket (strip kepala navy/emas + garis perforasi menuju footer link).
- `app/(landing)/landing.css`, `app/(landing)/page.tsx`, `app/(landing)/hero-ticket.tsx`, `app/(landing)/privasi/page.tsx`:
  - Migrasikan hero & section gelap dari `#0b2b2b` Teal ke `#0f1e36` First-Class Navy + aksen `#b8965a` Champagne Gold.
  - Migrasikan section showcase terang ke `#f6f5f1` Rimowa Ivory + kartu `#ffffff`.
  - Perbarui `HeroTicket` agar header bar & perforasinya identik dengan cover tiket asli `First Class`.
- `app/not-found.tsx` & `app/(public)/[invitation]/error.tsx` (selaraskan palet navy/ivory).
- Perbarui `DESIGN.md` dan `.impeccable/design.json` agar dokumentasi sistem desain mencerminkan palet & tipografi First-Class Rimowa terbaru.

---

## 5. Daftar Periksa Verifikasi Sebelum Selesai (OMP + Review Pebble)

Setiap fase wajib melewati:
1. `npx tsc --noEmit` — 0 error.
2. `npm run lint` — 0 error, 0 warning.
3. `npm test` — seluruh test lulus (minimal 150/150 + test tambahan bila ada).
4. `npm run build` — build production Next.js 16.5.3 sukses tanpa warning baru.
5. **Visual & Consistency Check:**
   - Grep warna teal lama (`#0b2b2b`, `#103a39`, `#1f5f58`, `#f8f2e7`) di scope fase terkait — pastikan tidak ada yang tertinggal kecuali preset tema `forest-sage` (`Deep Teal`) di `lib/invitation/themes.ts` yang memang salah satu dari 4 pilihan tema undangan tamu!
   - Verifikasi visual di viewport desktop (`1440px`) dan mobile (`390px`) untuk `/dashboard`, `/dashboard/[id]`, `/dashboard/[id]/edit`, `/dashboard/[id]/guests`, dan (jika Fase 3 ikut) `/login` serta `/`.
