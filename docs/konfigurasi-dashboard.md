# Konfigurasi Dashboard (Fase 5)

Dokumen ini memetakan lima keputusan yang **sengaja ditunda** oleh pemilik proyek ke
field skema yang benar-benar ada. Pemilik memutuskan kelima hal ini tidak perlu dijawab
sekarang karena semuanya akan bisa dikustom dari dashboard:

1. Nama panggilan kedua mempelai
2. Tanggal, jam, lokasi dua acara (akad + resepsi)
3. Slug undangan
4. Musik (upload sendiri vs daftar kurasi)
5. Moderasi ucapan (langsung tampil vs pending)

Sumber kebenaran: `prisma/schema.prisma`, `prisma/migrations/20261027000000_init/migration.sql`,
dan `prisma/migrations/20261027000001_storage/migration.sql`. Daftar server action kini
benar-benar ada di repo, di `lib/dashboard/actions.ts` (semua sudah diimplementasikan):

`updateInvitation`, `publishInvitation`, `upsertEvent`, `deleteEvent`, `createGuest`,
`updateGuest`, `deleteGuest`, `importGuestsCsv`, `markSent`, `updateSettings`,
`uploadMusic`, `removeMusic`, `moderateWish`, `uploadMedia`, `updateMedia`,
`deleteMedia`, `upsertGift`, `deleteGift`.

Catatan: action pengelolaan vendor (`upsertVendor`, `deleteVendor`, `addVendorContact`)
tetap ada di kode tetapi di-short-circuit oleh flag `VENDORS_PREVIEW_ONLY` selama
`/dashboard/vendors` berstatus pratinjau read-only; skema
dan RLS vendor tidak berubah.

Konvensi penanda di bawah:

- **DB** — sudah ditegakkan oleh kolom/constraint/migrasi.
- **Aksi** — belum ada di DB, wajib divalidasi di server action.
- **[INFERENCE]** — turunan dari skema/naskah, bukan perilaku yang sudah dikodekan.

Dokumen ini tidak mengubah skema, migrasi, maupun kode aplikasi.

## Status implementasi (Fase 4)

Kelima item yang ditunda pemilik sudah punya UI dan action nyata. Pemetaannya:

| # | Keputusan pemilik | UI | Server action | Sisa keputusan |
| --- | --- | --- | --- | --- |
| 1 | Nama panggilan & data mempelai | `/dashboard/{id}/edit` — isian nama panggilan, nama lengkap, orang tua, kutipan | `updateInvitation` | — (field sudah cukup; batas panjang ditegakkan action) |
| 2 | Dua acara + lokasi | `/dashboard/{id}/events` — form akad/resepsi/lainnya, waktu WIB, venue, alamat, peta, urutan, aktif | `upsertEvent`, `deleteEvent` | Batas "dua acara" tidak ditegakkan (skema mengizinkan lebih); hapus acara tetap hard delete + cascade |
| 3 | Slug undangan | `/dashboard/{id}/edit` — isian slug + pratinjau URL | `updateInvitation` (hanya saat `status = 'draft'`), `publishInvitation` | Alias/redirect slug lama belum ada; dialog konfirmasi slug belum ada |
| 4 | Musik | `/dashboard/{id}/theme` — toggle putar + panel unggah/hapus berkas | `uploadMusic`, `removeMusic`, `updateSettings` (`music_enabled`) | Daftar kurasi belum ada (butuh tabel baru) |
| 5 | Moderasi ucapan | `/dashboard/{id}/wishes` — filter status + aksi setujui/sembunyikan | `moderateWish`; form ucapan diatur `updateSettings` (`allow_guest_message`) | Auto-approve tetap butuh kolom/tabel baru dan keputusan pemilik |

Konsekuensi yang sudah berlaku:

- Slug pada undangan non-draf ditolak action dengan pesan "Slug hanya bisa diubah selama
  undangan masih draf." Fixture `seed:demo` berstatus `active`, jadi slug-nya read-only.
- Publikasi mensyaratkan slug valid, dua nama panggilan terisi, dan minimal satu acara
  `is_active = true`; hanya `owner` yang boleh mempublikasikan.
- Musik dibatasi **4 MB** per berkas di action (bukan 2 MB seperti draf awal), hanya
  `audio/*`, satu berkas per undangan; `bodySizeLimit` Next diset `5mb`. Batas 4 MB
  dipilih karena Vercel Functions menolak body di atas ~4,5 MB sebelum action berjalan.
- Ucapan tetap `pending` secara default; tidak ada jalur auto-approve.
- Tema tak dikenal ditolak action (`isThemeKey`); halaman publik tetap punya fallback ke
  preset pertama untuk data lama/rusak.

Analisis skema di bawah dipertahankan apa adanya; bagian yang sudah tidak berlaku diberi
catatan **Update Fase 4**.

## Status implementasi (Fase 5): media galeri & hadiah

Dua permukaan baru sudah punya UI dan action nyata, dan **tidak ada keputusan skema
baru**: keduanya memakai tabel dan enum yang sudah ada di migrasi awal.

| Area | UI | Server action | Skema yang dipakai | Butuh skema baru? |
| --- | --- | --- | --- | --- |
| Galeri foto | `/dashboard/{id}/media` — daftar kartu + form unggah/ubah | `uploadMedia`, `updateMedia`, `deleteMedia` | `media` (`kind`, `storage_path`, `caption`, `width`, `height`, `sort_order`), enum `media_kind`, bucket privat `invitation-media` | Tidak |
| Hadiah | `/dashboard/{id}/gifts` — daftar + form tambah/ubah | `upsertGift`, `deleteGift` | `gifts` (`kind`, `provider`, `account_number`, `account_name`, `address`, `sort_order`), enum `gift_kind` | Tidak |

Batas yang ditegakkan **action**, bukan DDL:

- `uploadMedia` — JPG/PNG/WebP (dipetakan ke ekstensi `jpg`/`png`/`webp`), maks **4 MB**,
  satu berkas per kiriman, `kind` hanya `gallery`, `caption` ≤ 200, `sort_order` 0–9999,
  `width`/`height` opsional 1–10000 (kosong → `NULL`). Hanya `MEDIA_MIME_EXT` yang
  menentukan tipe yang diterima.
- `updateMedia` — `kind` boleh seluruh nilai `media_kind`; `width`/`height` **tidak**
  ikut diubah, hanya `kind`, `caption`, `sort_order`.
- `upsertGift` — `kind` ∈ {`bank`, `ewallet`, `alamat`}, `provider` wajib ≤ 120,
  `account_number`/`account_name` ≤ 120, `address` ≤ 300, `sort_order` 0–9999. Format
  nomor rekening tidak divalidasi.
- Semua action memakai `authorize(invitationId, "editor")`, memfilter `invitation_id` di
  query, dan memanggil `revalidateInvitation` (dashboard + halaman publik `/{slug}`).
- `deleteMedia`/`deleteGift` adalah hard delete. `deleteMedia` membersihkan objek storage
  best-effort **setelah** baris hilang; tidak ada `deleted_at` di kedua tabel dan tidak ada
  dialog konfirmasi di UI.

Konsekuensi yang perlu dicatat:

- Bucket `invitation-media` tidak punya `file_size_limit`/`allowed_mime_types`, jadi batas
  4 MB dan MIME hanya berlaku untuk jalur dashboard (sama seperti musik).
- Foto galeri disajikan lewat **signed URL** TTL 1 jam (dashboard dan halaman publik);
  tidak ada kebijakan baca publik untuk bucket ini.
- `media.kind = 'couple'` belum dikonsumsi section publik mana pun; sampul undangan
  memakai `invitations.cover_photo_path` di bucket `covers`, bukan baris `media`.
  Form ubah karena itu hanya menawarkan `gallery`/`story`.
- Halaman publik hanya merender `#gallery` bila ada baris `gallery` yang berhasil di-sign,
  dan `#gift` bila `gifts` tidak kosong.
- Fixture `seed:demo` menulis 3 baris `media` tanpa objek Storage dan 2 baris `gifts`
  (BCA, GoPay), jadi galeri demo kosong di halaman publik.

---

## 1. Nama panggilan kedua mempelai

Tabel: `invitations` (satu baris per undangan). Kolom nama ada di tabel ini, **bukan** di
`invitation_settings`.

| Kolom | Tipe | Default | Nullable | Peran |
| --- | --- | --- | --- | --- |
| `groom_nickname` | `text` | — | **NOT NULL** | nama panggilan mempelai pria; dipakai cover |
| `bride_nickname` | `text` | — | **NOT NULL** | nama panggilan mempelai wanita; dipakai cover |
| `groom_full_name` | `text` | — | NULL | nama lengkap (opsional, untuk section couple) |
| `bride_full_name` | `text` | — | NULL | nama lengkap (opsional) |
| `groom_parents` | `text` | — | NULL | nama orang tua (opsional) |
| `bride_parents` | `text` | — | NULL | nama orang tua (opsional) |

**Wajib vs opsional.** Hanya `groom_nickname` dan `bride_nickname` yang wajib — keduanya
`NOT NULL` tanpa default, jadi insert tanpa nilai akan gagal di DB. Empat kolom lainnya
boleh kosong dan tidak boleh dipaksa oleh form.

**Validasi (server action).**

- **DB**: `NOT NULL` pada kedua nickname; `updated_at` diurus trigger
  `invitations_touch_updated_at`, action tidak perlu menulisnya.
- **Aksi**: `trim()` sebelum simpan; tolak string kosong/whitespace. Batas panjang yang
  benar-benar ditegakkan `invitationSchema`: nickname maks **60**, nama lengkap maks **120**,
  orang tua maks **160**, `quote_text` maks **500**, `quote_source` maks **120**,
  `cover_photo_path` maks **500**. Karakter kontrol/tag HTML tidak disaring action; semuanya
  dirender React sebagai teks (tidak menjadi markup aktif), jadi tidak perlu escape manual.

**Cover memakai `nickname`, bukan `full_name` (keputusan brief #19).** Cover menampilkan
`groom_nickname` + `bride_nickname`; `full_name` hanya untuk section couple. Konsekuensi
validasi: form tidak boleh mewajibkan nama lengkap, dan tidak boleh mengosongkan nickname
hanya karena nama lengkap sudah diisi. `full_name` yang kosong **tidak** menjadi fallback
cover.

**Server action.** `updateInvitation` (satu-satunya action di daftar yang menyentuh tabel
`invitations` bersama `publishInvitation`). Tidak ada action khusus nama.

**Kalau kosong.** Tidak mungkin kosong saat baris ada (DB menolak). Tapi kalau dashboard
menyimpan `""`, cover akan menampilkan nama kosong/dua garis pemisah tanpa nama — jadi
penolakan string kosong harus di level action. `full_name`/`parents` kosong: section couple
tetap tampil dengan nickname saja; cover tidak berubah.

**Gap.** Tidak ada kolom nama bersama/pasangan (mis. "Andi & Sari") atau urutan tampil
pria/wanita — urutan ditentukan kode, bukan data. Kalau pemilik ingin urutan atau label
gender yang bisa dikustom, itu perubahan skema dan butuh keputusan.

---

## 2. Tanggal, jam, dan lokasi acara

Tabel: `events`. Satu baris = satu acara. **Tidak ada batas dua acara di skema**:
`kind` hanya memberi label, jadi akad dan resepsi adalah dua baris biasa, dan acara ketiga
(`lainnya`) atau resepsi ganda tetap valid.

| Kolom | Tipe | Default | Nullable | Catatan |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | `gen_random_uuid()` | NOT NULL | PK |
| `invitation_id` | `uuid` | — | NOT NULL | FK `invitations(id)` on delete cascade |
| `kind` | `event_kind` | `'resepsi'` | NOT NULL | enum: `akad`, `resepsi`, `lainnya` |
| `title` | `text` | — | **NOT NULL** | judul acara (mis. "Akad Nikah") |
| `starts_at` | `timestamptz` | — | **NOT NULL** | tanggal + jam mulai, disimpan UTC |
| `ends_at` | `timestamptz` | — | NULL | jam selesai, opsional |
| `venue_name` | `text` | — | NULL | nama venue |
| `address` | `text` | — | NULL | alamat lengkap |
| `maps_url` | `text` | — | NULL | tautan peta |
| `maps_lat` | `numeric(9,6)` | — | NULL | lintang |
| `maps_lng` | `numeric(9,6)` | — | NULL | bujur |
| `sort_order` | `int` | `0` | NOT NULL | urutan tampil |
| `is_active` | `boolean` | `true` | NOT NULL | tampil/sembunyi di undangan |

**Wajib vs opsional.** Wajib: `title` dan `starts_at` (keduanya `NOT NULL` tanpa default),
plus `invitation_id`. `kind` punya default `resepsi`. Sisanya opsional — termasuk seluruh
data lokasi. Artinya acara bisa tersimpan hanya dengan judul + waktu.

**Validasi (server action).**

- **DB**: `starts_at`/`ends_at` bertipe `timestamptz`; index `(invitation_id, sort_order)`;
  `updated_at` lewat trigger `events_touch_updated_at`.
- **Aksi — waktu**: input dashboard `datetime-local` dibaca sebagai **Asia/Jakarta**
  (UTC+7 tetap, lewat `parseJakartaDateTimeLocal`), lalu dikonversi eksplisit ke UTC sebelum
  disimpan. Round-trip WIB menolak tanggal mustahil (mis. 30 Februari).
  **Update Fase 4:** `ends_at` wajib **setelah** `starts_at`; nilai sama ditolak
  ("Waktu selesai harus setelah waktu mulai"), bukan `>=` seperti draf awal.
- **Aksi — koordinat**: `numeric(9,6)` hanya membatasi jumlah digit (maks 999.999999),
  **bukan** rentang geografis. Action membatasi `maps_lat` −90..90 dan `maps_lng` −180..180,
  dan menolak bila hanya salah satu diisi.
- **Aksi — URL**: `maps_url` hanya `http`/`https`, maks 500 karakter.
- **Aksi — urutan**: `sort_order` tidak unik; action menerima bilangan bulat 0–9999.
  Tie-break diimplementasikan di query: `sort_order asc`, lalu `starts_at asc` (dashboard
  acara, guest, dan loader publik).
- **Aksi — title**: `NOT NULL`, dan form mewajibkan judul (maks 120). Tidak ada judul
  default yang diturunkan dari `kind`.

**`is_active` dan `sort_order` mengatur tampilan.** `sort_order` menentukan urutan section
acara; `is_active = false` menyembunyikan acara dari halaman undangan tanpa menghapus
barisnya. **Update Fase 4:** loader publik sudah memfilter `status = 'active'`,
`deleted_at is null`, `events.is_active = true`, dan `wishes.status = 'approved'`, lalu
mengurutkan `sort_order asc` (tie-break `starts_at`). `guest_events` dan `rsvp` tetap bisa
menunjuk acara non-aktif — sembunyikan, jangan hapus, kalau tujuannya hanya menyembunyikan.

**Server action.** `upsertEvent` (buat/ubah, termasuk `sort_order` dan `is_active`) dan
`deleteEvent`.

**Kalau kosong.** Tidak ada baris `events` → section `events` kosong; countdown tidak punya
tanggal acuan sehingga tidak bisa dihitung; tamu tidak bisa RSVP karena `rsvp.event_id`
wajib menunjuk acara. Kalau semua acara `is_active = false`, hasilnya sama dengan kosong
walau data masih ada.

**Gap.**

- Tidak ada unique `(invitation_id, kind)` → dua akad atau dua resepsi boleh tersimpan.
  Dashboard tidak membatasi jumlah/duplikat; pertanyaan "dua acara saja atau bebas?"
  **butuh keputusan** (skema mendukung lebih dari dua, pembatasan hanya bisa di action).
- `deleteEvent` adalah hard delete (tidak ada `deleted_at` di `events`) dan FK
  `guest_events.event_id` serta `rsvp.event_id` memakai `on delete cascade` → menghapus
  acara **ikut menghapus RSVP dan pemetaan tamu** untuk acara itu. **Update Fase 4:** UI
  sudah menampilkan `window.confirm` yang menyebut konsekuensi ini; pilihan nonaktifkan
  (`is_active = false`) tetap tersedia sebagai alternatif. Soft delete acara tetap butuh
  perubahan skema.
- Tidak ada kolom zona waktu per acara/per undangan. Semua acara diasumsikan Asia/Jakarta.
  Undangan di zona lain butuh kolom baru → keputusan pemilik.
- ~~Tidak ada action untuk mengatur `guest_events`.~~ **Update Fase 4 (selesai):**
  `createGuest`/`updateGuest` menerima `event_ids`, memvalidasi bahwa setiap id milik
  undangan yang sama, lalu menyinkronkan `guest_events` (tambah/hapus). `importGuestsCsv`
  juga menulis `guest_events` dari kolom `acara`. Form tamu menampilkan checkbox per acara.

---

## 3. Slug undangan

Tabel: `invitations`. Slug adalah bagian URL undangan; menggantinya memindahkan halaman.

| Kolom | Tipe | Default | Nullable | Catatan |
| --- | --- | --- | --- | --- |
| `slug` | `text` | — | **NOT NULL** | `UNIQUE` global di tabel `invitations` |
| `status` | `invitation_status` | `'draft'` | NOT NULL | enum: `draft`, `active`, `archived` |
| `published_at` | `timestamptz` | — | NULL | diisi saat publish |

`guests.slug` adalah hal berbeda: unik **per undangan** (`unique (invitation_id, slug)`),
dipakai sebagai pembeda link tamu. Slug undangan adalah basis URL; slug tamu menempel
padanya.

**Wajib vs opsional.** `slug` wajib dan tidak punya default — harus dibuat saat undangan
dibuat (atau diturunkan dari nickname oleh action). `status` dan `published_at` diurus
alur publish, bukan form slug.

**Validasi (server action).**

- **DB**: `NOT NULL` + `UNIQUE`. Action menangkap `23505` dan mengembalikan field error
  "Slug sudah dipakai.", bukan 500.
- **Aksi — format**: `^[a-z0-9-]{3,60}$`; lowercase; tidak diawali/diakhiri `-`; tanpa
  spasi, underscore, atau karakter non-ASCII. Diimplementasikan di `validateSlug`
  (`lib/dashboard/slug.ts`); tidak ada normalisasi diam-diam — string dinilai apa adanya
  setelah `trim`, dan pesan kesalahan menyebut aturannya.
- **Aksi — kata terlarang**: `RESERVED_SLUGS` di `lib/dashboard/slug.ts` berisi
  `dashboard`, `login`, `register`, `reset-password`, `auth`, `api`, `demo`, `admin`,
  `undangan`, `_next`. Sudah menjadi satu konstanta bersama; menambah route baru wajib
  memperbarui daftar ini.
- **Aksi — hanya saat draf**: **Update Fase 4.** `updateInvitation` menolak perubahan slug
  bila `status != 'draft'` (field error "Slug hanya bisa diubah selama undangan masih
  draf."). Nama lain pada form tetap bisa diubah saat aktif. Konsekuensi: undangan yang
  sudah `active` (termasuk fixture `demo-undangan`) terkunci slugnya.
- **Aksi — unik & soft delete**: constraint `UNIQUE` berlaku untuk **semua** baris,
  termasuk undangan yang `deleted_at` sudah terisi. Slug milik undangan terhapus tetap
  "menahan" slug tersebut. [INFERENCE] tidak ada pre-check ketersediaan terpisah; UI baru
  tahu setelah simpan gagal.
- **Aksi — konfirmasi**: perubahan slug butuh konfirmasi eksplisit karena link lama
  langsung mati. **Belum diimplementasikan:** form editor hanya menampilkan hint "Rencana
  URL: /{slug}" dan peringatan bahwa slug hanya bisa diubah saat draf — tidak ada dialog
  konfirmasi lama → baru.

**Server action.** `updateInvitation` (menulis `slug` bersama field mempelai) dan
`publishInvitation` (mengubah `status`/`published_at`). Action khusus `changeSlug` dengan
audit terpisah **belum ada**; validasi slug tetap satu fungsi bersama.

**Kalau kosong.** Tidak bisa kosong (DB menolak). Halaman publik hanya tampil bila
`status = 'active'` dan `deleted_at is null` — `publishInvitation` yang mengisi
`status`/`published_at` (dikonfirmasi di Fase 4). Kalau slug diubah setelah publish, URL
lama tidak punya tujuan: tidak ada kolom alias/redirect di skema.

**Gap.**

- Tidak ada tabel/kolom alias slug atau riwayat slug → link lama mati permanen. Butuh
  keputusan: terima putus, atau tambah tabel `invitation_slug_history` (perubahan skema).
  Praktisnya slug kini terkunci setelah aktif, sehingga risiko ini hanya muncul bila status
  dikembalikan ke draf lewat jalur lain.
- Slug yang "tertahan" undangan terhapus tidak bisa dipakai ulang tanpa mengosongkan/
  mengubah baris lama. Butuh keputusan kebijakan.
- ~~Daftar kata terlarang tidak disimpan di DB; siapa pemilik daftar belum diputuskan.~~
  **Update Fase 4:** daftar dimiliki kode (`RESERVED_SLUGS`), bukan tabel; masih perlu
  disiplin manual saat menambah route.
- Tidak ada validasi format di DB (regex hanya di action), jadi jalur tulis lain bisa
  menyimpan slug tidak valid.
- Belum ada dialog konfirmasi perubahan slug di UI.

---

## 4. Musik

Tabel: `invitation_settings` (1:1 dengan undangan, dibuat otomatis oleh trigger
`handle_new_invitation`). Skema **hanya** mendukung satu track hasil upload per undangan.

| Kolom | Tipe | Default | Nullable | Catatan |
| --- | --- | --- | --- | --- |
| `music_enabled` | `boolean` | `false` | NOT NULL | menyalakan pemutar musik |
| `music_track_path` | `text` | — | NULL | path file di storage |

**Wajib vs opsional.** Keduanya opsional secara DB. Idealnya `music_enabled = true` hanya
disimpan bila `music_track_path` terisi, dan track yang dihapus ikut mematikan toggle —
tidak ada constraint DB yang menjaga pasangan ini, dan `removeMusic` saat ini hanya
mengosongkan path (lihat butir toggle di bawah).

**Validasi (server action).**

- **DB**: tidak ada constraint selain tipe. Tidak ada kolom judul, artis, durasi, lisensi,
  atau atribusi.
- **Aksi — path**: `music_track_path` selalu path relatif di bucket
  `invitation-media` yang dibuat `uploadMusic` dengan bentuk
  `{invitation_id}/music/{uuid}-{nama-aman}`; segmen pertama = `invitation_id` (policy
  storage memakai `storage.foldername(name)[1]`). Path di luar folder undangan ditolak policy.
- **Aksi — file**: **Update Fase 4.** Batas **4 MB** (bukan 2 MB), tipe `audio/*`, divalidasi
  di `uploadMusic` sebelum unggah. Nama file dibersihkan (path dibuang, diakritik dilepas,
  karakter non-aman → `-`, maks 100). `bodySizeLimit` server action diset `5mb` di
  `next.config.ts`; batas 4 MB dipilih karena limit body Vercel Functions (~4,5 MB).
  Batas ini tetap **tidak
  ada di migrasi**: bucket `invitation-media` dibuat tanpa `file_size_limit`/
  `allowed_mime_types`, jadi penegakan hanya di action (lihat gap).
- **Aksi — toggle**: `updateSettings` menyimpan `music_enabled` sebagai boolean terpisah
  dari unggahan. Toggle tidak otomatis menyala setelah unggah, dan action **tidak**
  memaksa `false` saat berkas dihapus — `removeMusic` hanya mengosongkan
  `music_track_path`, sehingga `music_enabled = true` + path `NULL` mungkin tersimpan dan
  hasilnya senyap (loader publik mengembalikan `musicUrl = null`).

**Perilaku pemutaran (batasan brief).** `preload="none"` dan musik mulai saat pengguna
menekan tombol "Buka Undangan" — bukan autoplay. Karena `preload="none"`, file tidak
diunduh sebelum interaksi; jangan memakai `autoPlay` atau `preload="auto"`.

**Server action.** `uploadMusic` (unggah + simpan path, hapus objek lama best-effort),
`removeMusic` (hapus objek + kosongkan path), dan `updateSettings` (`music_enabled`).
**Update Fase 4:** unggah kini punya action tersendiri; draf awal menyebut "belum ada".

**Kalau kosong.** `music_enabled = false` atau `music_track_path = NULL` → tidak ada pemutar
musik dan tidak ada audio latar; halaman tetap tampil normal. Tidak ada track default atau
fallback bersama di skema.

**Gap.**

- **Daftar kurasi butuh tabel baru → butuh izin.** Skema tidak punya tabel track kurasi,
  kolom `music_track_id`, atau relasi apa pun; hanya satu `music_track_path` per undangan.
  Menambah daftar kurasi berarti tabel baru (mis. `music_tracks` + kolom referensi di
  `invitation_settings`), termasuk atribusi/lisensi. **Butuh keputusan pemilik, jangan
  diasumsikan.**
- Batas 4 MB dan tipe MIME hanya ditegakkan action, bukan skema/DDL bucket; unggahan ke
  storage di luar dashboard masih bisa melewatinya. Menegakkan di bucket butuh perubahan
  setelan storage.
- ~~Bucket privat vs halaman publik.~~ **Update Fase 4 (selesai):** loader publik membuat
  **signed URL** untuk `music_track_path` (admin client, TTL terbatas), jadi bucket tetap
  privat tanpa perlu kebijakan baca publik.
- Tidak ada validasi durasi; track 4 MB berdurasi panjang tetap lolos.

---

## 5. Moderasi ucapan

Dua tabel terlibat: `invitation_settings.allow_guest_message` (saklar form) dan `wishes`
(data + status). Keduanya terpisah — menyalakan form tidak mengubah status entri.

| Kolom | Tabel | Tipe | Default | Nullable | Catatan |
| --- | --- | --- | --- | --- | --- |
| `allow_guest_message` | `invitation_settings` | `boolean` | `true` | NOT NULL | hanya menyalakan/mematikan form ucapan |
| `status` | `wishes` | `wish_status` | `'pending'` | NOT NULL | enum: `pending`, `approved`, `hidden` |
| `name` | `wishes` | `text` | — | NOT NULL | nama pengirim |
| `message` | `wishes` | `text` | — | NOT NULL | `CHECK (char_length(message) <= 500)` |
| `guest_id` | `wishes` | `uuid` | — | NULL | FK `guests(id)` on delete set null |
| `ip_hash` | `wishes` | `text` | — | NULL | hash IP untuk rate limit/dedupe |
| `invitation_id` | `wishes` | `uuid` | — | NOT NULL | FK cascade |
| `created_at` | `wishes` | `timestamptz` | `now()` | NOT NULL | tidak ada `updated_at` |

**Wajib vs opsional.** `name` dan `message` wajib; `guest_id` opsional (ucapan dari tamu
tanpa link tetap valid); `ip_hash` opsional. `allow_guest_message` default `true` — form
ucapan menyala untuk undangan baru kecuali dimatikan.

**Validasi (route handler / server action).**

- **DB**: `message` dibatasi 500 karakter oleh `CHECK`; `status` enum; `created_at` default.
  `wishes` sengaja **tanpa policy INSERT** (deny untuk klien) → pengiriman ucapan dari
  halaman publik tidak lewat insert browser, melainkan route handler `POST /api/wishes`
  (Fase 3) yang memakai service role di server.
- **Aksi — moderasi**: `moderateWish` hanya boleh mengubah `status` antara
  `pending`/`approved`/`hidden`; `hidden` menyembunyikan tanpa menghapus. `approved` adalah
  satu-satunya status yang tampil di halaman undangan.
- **Aksi — pesan**: tolak `message` kosong setelah trim dan > 500 karakter sebelum
  menyentuh DB; tolak `name` kosong; anggap input sebagai teks (escape, jangan render HTML).
- **Aksi — anti-spam**: `ip_hash` tidak unik dan tidak punya constraint; rate limit/dedupe
  dihitung di server memakai `IP_HASH_SALT` (sudah ditetapkan di env, jangan diubah).
  Implementasinya sudah ada: `POST /api/wishes` mengisi `ip_hash` lewat `lib/http/ip.ts`
  dan membatasi laju lewat `lib/http/rate-limit.ts` (5 kiriman / 10 menit per IP, juga
  menolak `message` berisi URL). Kedua helper itu dipakai bersama oleh `app/api/track`,
  `POST /api/rsvp`, dan `POST /api/wishes`.

**Default `pending`.** Undangan baru: `allow_guest_message = true` dan setiap ucapan masuk
dengan `status = 'pending'`. Artinya tanpa tindakan editor, tidak ada ucapan yang tampil.
`moderateWish` yang memindahkan ke `approved`/`hidden`.

**`allow_guest_message` hanya menyalakan/mematikan form.** Kolom ini tidak menyentuh
`wishes.status` dan tidak menyembunyikan ucapan lama; yang tampil tetap ditentukan
`status`. Mematikan form tidak sama dengan menyembunyikan semua ucapan.

**Auto-approve TIDAK punya kolom.** Tidak ada `auto_approve`, `moderation_mode`, atau
sejenisnya di `invitation_settings`, dan tidak ada tabel pengaturan moderasi. Jadi opsi
"langsung tampil" tidak bisa disimpan hari ini. Menambahkannya butuh kolom baru (mis.
`auto_approve_wishes boolean` di `invitation_settings`) atau tabel baru — **butuh keputusan
pemilik, jangan diisi asumsi**. Kalau nanti ditambahkan, `moderateWish`/jalur kirim ucapan
harus membacanya saat menentukan `status` awal.

**Alur saat ini.** Tamu mengirim dari halaman undangan lewat `POST /api/wishes` →
baris tersimpan dengan `status = 'pending'` → editor memoderasi di dashboard lewat
`moderateWish` (`approved` atau `hidden`). Halaman publik hanya membaca baris
`status = 'approved'`, jadi selama belum dimoderasi ucapan tidak pernah tampil.

**Server action.** `moderateWish` (ubah status) dan pembacaan data ucapan; **Update Fase 4:
keduanya sudah ada** di `/dashboard/{id}/wishes` (filter status + aksi setujui/sembunyikan/
kembalikan ke pending). Menyalakan/mematikan form lewat `updateSettings`
(`allow_guest_message`). Penulisan ucapan publik bukan urusan dashboard: sudah ditangani
`POST /api/wishes` (Fase 3). RSVP tamu juga sudah ditulis lewat `POST /api/rsvp` (upsert
per `guest_id` + `event_id`); dashboard hanya membaca rekapnya.

**Kalau kosong.** `allow_guest_message = false` → form ucapan tidak dirender; ucapan
`approved` yang sudah ada tetap tampil. Tidak ada ucapan sama sekali → section ucapan kosong
(tidak ada empty-state data di skema; teks kosong ditentukan kode). `guest_id = NULL` →
ucapan tetap tampil dengan `name`, tanpa kaitan tamu.

**Gap.**

- Auto-approve: butuh kolom/tabel baru → **butuh keputusan**.
- `wishes` tidak punya `updated_at` maupun `moderated_by`/`moderated_at` → tidak ada jejak
  siapa dan kapan memoderasi. Perlu kolom baru kalau audit dibutuhkan.
- Tidak ada constraint frekuensi (rate limit) di DB; hanya `ip_hash` sebagai bahan.
  Penegakannya di route `POST /api/wishes` (rate limiter terdistribusi Upstash bila
  dikonfigurasi, fallback in-memory), bukan di DB.
- ~~Pengiriman ucapan publik sudah ada; yang belum ada di dashboard hanyalah `moderateWish`
  dan pembacaan data.~~ **Update Fase 4 (selesai):** halaman `/dashboard/{id}/wishes`
  menyediakan keduanya. `moderateWish` hanya menerima `pending`/`approved`/`hidden` dan
  memfilter `invitation_id`, jadi ucapan undangan lain tidak bisa diubah bermodal id.
- `status = 'hidden'` dapat dikembalikan ke `approved`; tidak ada status "spam"/"ditolak"
  permanen selain `hidden`.

---

## Catatan lintas item: tema

Tema **bukan** item yang ditunda, tapi sering tercampur saat membangun dashboard musik/
ucapan.

- `invitation_settings.theme_key` — `text` NOT NULL DEFAULT `'editorial-ivory'`.
- `invitation_settings.design_tokens` — `jsonb` NOT NULL DEFAULT `'{}'`.
- Tidak ada tabel `themes`, tidak ada FK, tidak ada `CHECK` pada `theme_key`. Jumlah tema =
  **kode** (registry di aplikasi), bukan baris tabel.
- Tidak ada kolom tema per undangan selain `theme_key` + `design_tokens`; jangan mencari
  kolom seperti `theme_id`, `primary_color`, atau `font_family` — tidak ada.
- Validasi: `theme_key` harus ada di registry kode. **Update Fase 4:** action **menolak**
  kunci tak dikenal (`isThemeKey` → "Tema tidak dikenal."), sedangkan halaman publik memakai
  fallback `themePreset()` ke preset pertama untuk data lama/rusak. Keputusan "tolak atau
  fallback" karena itu dijawab: tolak saat menulis, fallback saat membaca.
- `design_tokens` harus objek JSON (bukan array/string/null). **Update Fase 4:**
  `updateSettings` mem-parse token yang ada dengan `designTokensSchema`, lalu **hanya**
  mengganti `colors` (5 kunci: `bg`, `surface`, `text`, `muted`, `accent`, wajib `#rrggbb`);
  `fonts`/`scale`/`radius`/`spacing` dipertahankan. Menghapus override warna berarti menulis
  preset baru, bukan `{}`.
- `section_order`/`section_visibility` disimpan lengkap untuk semua `KNOWN_SECTION_KEYS`;
  section `cover` dipaksa tampil dan tidak boleh dipindah dari posisi pertama.
- `dress_code_colors` dibatasi maksimum 6 warna `#rrggbb` di action (DDL hanya menetapkan
  NOT NULL). `live_stream_url` wajib bila `live_stream_enabled = true`.
- `rsvp_deadline` dikirim sebagai `YYYY-MM-DD` (tengah malam WIB) dan `guest_title_default`
  harus salah satu nilai enum gelar.

Field terkait lain yang sudah ada dan tidak perlu tabel baru: `section_order` (urutan
section, termasuk `events`), `section_visibility` (sembunyikan section), `dress_code_*`,
`live_stream_*`, `rsvp_deadline`, `guest_title_default`.

---

## Validasi yang sudah dijaga DB (bukan pekerjaan action)

| Aturan | Lokasi |
| --- | --- |
| `slug` unik global | `invitations.slug UNIQUE` |
| Nickname tidak null | `invitations.groom_nickname`, `bride_nickname` |
| `events.title`, `events.starts_at` tidak null | `events` |
| `seats` 1–20 | `guests.seats CHECK (seats between 1 and 20)` |
| `pax_count` 0–20 | `rsvp.pax_count CHECK (pax_count between 0 and 20)` |
| `message` ≤ 500 | `wishes.message CHECK (char_length(message) <= 500)` |
| `rating` 0–5 | `vendors.rating CHECK (rating >= 0 and rating <= 5)` |
| Satu RSVP per tamu per acara | `rsvp UNIQUE (guest_id, event_id)` |
| Slug tamu unik per undangan | `guests UNIQUE (invitation_id, slug)` |

---

## Ringkasan gap yang butuh keputusan pemilik

1. **Auto-approve ucapan** — tidak ada kolom/tabel; butuh skema baru.
2. **Daftar kurasi musik** — tidak ada tabel track; butuh tabel baru + izin.
3. **Slug lama setelah diganti** — tidak ada alias/redirect; putus atau tambah tabel riwayat.
4. **Slug milik undangan terhapus** — masih menahan `UNIQUE`; kebijakan pemakaian ulang.
5. **Lebih dari dua acara / duplikat akad-resepsi** — skema mengizinkan; perlu aturan action.
6. **Hapus acara = hapus RSVP** (cascade, hard delete) — UI sudah memakai konfirmasi;
   pilihan soft delete/nonaktif permanen masih terbuka.
7. **Zona waktu selain Asia/Jakarta** — tidak ada kolom timezone.
8. **Batas musik & MIME hanya di action** — action menegakkan 4 MB + `audio/*`; DDL bucket
   tetap tanpa `file_size_limit`/`allowed_mime_types`, jadi unggahan di luar dashboard bisa
   melewatinya. Tentukan apakah setelan bucket ikut diperketat.
9. ~~Bucket musik privat vs halaman publik~~ — **selesai**: loader publik memakai signed URL.
10. ~~`theme_key` tak dikenal~~ — **selesai**: action menolak, pembacaan publik fallback ke
    preset pertama.
11. ~~Assign tamu ke acara (`guest_events`)~~ — **selesai**: `createGuest`/`updateGuest`
    menyinkronkan `guest_events` dari `event_ids`; import CSV mengisi kolom `acara`.
12. **Kirim ucapan dari halaman publik** — **selesai di Fase 3**: penulisan ditangani
    `POST /api/wishes` (service role di server; RLS `wishes` tetap deny INSERT untuk
    klien). Dashboard sudah punya `moderateWish` dan pembacaan data (Fase 4). RSVP sejenis:
    `POST /api/rsvp` sudah ada, dashboard hanya membaca rekap + export.
13. **Audit moderasi** — `wishes` tanpa `updated_at`/`moderated_by`.
14. **Konfirmasi perubahan slug** — belum ada dialog lama → baru; hanya hint di form.
15. ~~**Pembuatan undangan dari dashboard** — belum ada form/route create; undangan harus
    sudah ada (fixture/insert manual).~~ **Selesai (Fase 4):** form "Buat undangan" di
    `/dashboard` membuat draf, dengan slug opsional dan trigger `handle_new_invitation`
    yang membuat membership owner + `invitation_settings`.
16. **Format nomor rekening hadiah** — tidak ada validasi/QR; nomor disimpan sebagai teks
    maks 120 karakter. Butuh keputusan bila ingin QRIS atau validasi bank.
17. **Batas ukuran/tipe media hanya di action** — bucket `invitation-media` tanpa
    `file_size_limit`/`allowed_mime_types`; menentukan apakah setelan bucket diperketat.

---

## Tabel ringkas

| Item | Field | Action | Butuh perubahan skema? |
| --- | --- | --- | --- |
| Nama panggilan mempelai | `invitations.groom_nickname`, `bride_nickname` (NOT NULL); `groom_full_name`, `bride_full_name`, `groom_parents`, `bride_parents` (NULL) | `updateInvitation` | Tidak |
| Acara (tanggal/jam/lokasi) | `events.kind`, `title`, `starts_at`, `ends_at`, `venue_name`, `address`, `maps_url`, `maps_lat`, `maps_lng`, `sort_order`, `is_active` | `upsertEvent`, `deleteEvent` | Tidak (kecuali ingin soft delete / batas 2 acara / timezone per acara) |
| Tamu ↔ acara | `guest_events` | `createGuest`, `updateGuest`, `importGuestsCsv` | Tidak |
| Slug undangan | `invitations.slug` (UNIQUE), `status`, `published_at` | `updateInvitation` (hanya draf) + `publishInvitation` (owner) | Tidak (kecuali ingin alias/riwayat slug) |
| Musik | `invitation_settings.music_enabled`, `music_track_path` | `uploadMusic`, `removeMusic`, `updateSettings` | Tidak untuk upload (4 MB, satu berkas); **Ya** untuk daftar kurasi |
| Moderasi ucapan | `wishes.status`, `name`, `message`, `guest_id`, `ip_hash`; `invitation_settings.allow_guest_message` | `moderateWish`, `updateSettings`; route publik `POST /api/wishes` | Tidak untuk pending/approved/hidden; **Ya** untuk auto-approve dan audit |
| Media galeri | `media.kind`, `storage_path`, `caption`, `width`, `height`, `sort_order`; bucket `invitation-media` | `uploadMedia`, `updateMedia`, `deleteMedia` | Tidak (4 MB, satu berkas, kind unggah `gallery`; bucket tetap tanpa batas DDL) |
| Hadiah | `gifts.kind`, `provider`, `account_number`, `account_name`, `address`, `sort_order` | `upsertGift`, `deleteGift` | Tidak (semua kolom sudah ada di migrasi awal) |
| Tema (lintas item) | `invitation_settings.theme_key`, `design_tokens` | `updateSettings` | Tidak; tema = registry kode (4 preset) |