# Worker WhatsApp untuk pilot satu undangan

Worker persisten ini menjalankan Baileys di VPS. Dashboard dan API tetap berada pada aplikasi Next.js. Antrean dan pemeriksaan terakhir penerima disimpan oleh PostgreSQL di Supabase; worker tidak memerlukan Redis, port masuk, maupun kunci service-role Supabase.

## Checkpoint produksi 3 Januari 2027 WIB

Commit kode `88f4b48b6469fca67cfa364b5f4bc8603949a701` sudah didorong ke `main` dan menjadi deployment Vercel `dpl_H3EPgqMC2uTvQFsSKCtwjaxpo6En`, READY pada target production dengan SHA sama dan `aliasAssigned=true` untuk `vowed.web.id` serta `www.vowed.web.id`. Migrasi `20270103000000_whatsapp_review_fixes` sudah diterapkan; total 20 migrasi selesai. `npm run db:verify:remote` lulus 254/254, dengan rollback fixture dan pemeriksaan tanpa sisa data uji. Hasil lokal aplikasi 311/311 tes dalam 64 suite, lint, TypeScript, dan build tetap merupakan bukti pengujian kode; rincian checkpoint lokal sebelum deployment ada dalam [dokumen pilot](../../docs/whatsapp-bulk-pilot.md#checkpoint-lokal-sebelum-deployment-pada-3-januari-2027).

Worker lama dihentikan bersih (`MainPID=0`, `Result=success`). Artefak `git archive` dari SHA kode yang sama, dengan SHA-256 `dbf5f67a7a260b79a3935d757d64663a32fea97cd9b5299926ac606e8d476701`, dipasang sebagai rilis tetap milik root di `/opt/undangan-digital/worker-releases/88f4b48b6469fca67cfa364b5f4bc8603949a701`. Sesudah `npm ci --ignore-scripts --omit=dev`, `npm run check` dan 47/47 tes Linux lulus sebagai `undangan-wa`. Drop-in `90-release.conf` khusus instance mengarahkan `WorkingDirectory` dan `ExecStart` ke rilis itu; template unit, logging, konfigurasi, token, serta data sesi dipertahankan.

Start pada 3 Januari pukul 01.21.06 WIB berhasil; pada pemeriksaan terakhir unit tetap enabled dan active/running dengan PID yang sama serta `NRestarts=0`. Sampel idle terbaru mencatat `MemoryCurrent=51085312` dan `MemoryPeak=55312384` byte, belum membuktikan kapasitas saat pengiriman. Log baru hanya berisi `worker_started`, tanpa error. Pemeriksaan database pukul 01.21.41 WIB mencatat koneksi `open`, `offline_ready=true`, pengirim cocok dengan nomor terverifikasi, heartbeat dan lease baru, serta antrean tetap `paused`. Identitas upaya persis sama dengan baseline dan jumlahnya tetap satu; pekerjaan tetap satu `sent` dan satu `cancelled`, tanpa STOP yang belum terurai.

Smoke test HTTP dari VPS lulus 4/4: owner tanpa autentikasi 401 `unauthorized`, worker tanpa token 401 `invalid_token`, token acak baru 409 `unauthorized`, dan dashboard 307 ke login; semua respons `no-store`. Tidak ada pesan nyata baru selama update dan verifikasi. Satu bukti Terkirim serta Diterima berasal dari uji internal 2 Januari melalui alur sebelumnya. Uji nyata tombol Kirim undangan baru, STOP/BERHENTI, dan sisa pengujian operasional masih menunggu.

## Checkpoint historis 1–2 Januari 2027

Pada 1 Januari 2027, kode, dependensi, pengguna khusus, dan unit systemd telah dipasang di VPS Tailscale `100.69.24.32`. Pemeriksaan sintaks dan 35 tes Linux lulus sebagai pengguna `undangan-wa`; unit lulus verifikasi statis. Pada 2 Januari 2027 WIB, konfigurasi dan token pilot `andy-ridha` telah dipasang, lalu satu instance worker diaktifkan. Unit berstatus enabled dan active/running, `NRestarts=0`, serta mencatat `worker_started`. Database telah mencatat `first_polled_at` dan heartbeat. Saat pemeriksaan awal aktivasi, QR masih berlaku, koneksi berstatus `connecting`, dan `offline_ready=false`; nomor pengirim saat itu belum terhubung atau diverifikasi.

Pemeriksaan database berikutnya pada 2 Januari 2027 WIB menunjukkan pairing dan verifikasi nomor secara eksplisit oleh pemilik telah selesai: `connection=open`, `sender_verified=true`, nilai `verified_phone` cocok dengan nomor yang terhubung, `offline_ready=true`, dan heartbeat masih baru. Rekonsiliasi offline selesai. Pada checkpoint sebelum uji internal itu, antrean tetap dijeda (`queue_state=paused`) dengan 0 pekerjaan serta 0 upaya. Kontrak lengkap ada di [dokumen pilot](../../docs/whatsapp-bulk-pilot.md) dan [ADR Baileys](../../docs/adr/0001-baileys-untuk-pilot-pengiriman-undangan.md).

Pada tanggal yang sama, satu restart terkontrol pada satu-satunya worker berhasil saat antrean dijeda, tanpa upaya atau pekerjaan yang sedang dikirim. PID berubah, unit kembali aktif, lalu database mencatat koneksi `open`, pengirim tetap terverifikasi, `offline_ready=true`, dan heartbeat baru; antrean tetap dijeda. Docker dan Caddy tetap aktif. Hasil ini membuktikan pemulihan restart proses dalam kondisi tersebut, sedangkan crash saat kirim, reboot VPS, putus koneksi lama, sesi kedaluwarsa, serta logout/pembersihan belum diuji melalui langkah ini.

Pada checkpoint awal uji internal sebelum penyederhanaan alur tanggal 2 Januari 2027 WIB, penerima berizin sudah disiapkan tetapi pekerjaan tertahan sebagai `legacy_review` karena riwayat terkirim manual beserta waktu terkirim dan pembukaan tautan. Pada checkpoint itu belum ada upaya worker. Alur baru menyatukan peninjauan riwayat, persetujuan eksplisit kirim ulang beserta alasan, dan tindakan kirim di formulir utama; penahanan tidak otomatis diabaikan.

Pada checkpoint produksi berikutnya tanggal 2 Januari 2027 WIB, pemilik telah meminta kirim ulang secara eksplisit melalui alur sebelumnya. Pekerjaan lama dibatalkan sebagai `explicit_resend_requested`; pekerjaan pengganti memiliki satu upaya dengan `sent_at` dan `delivered_at` terisi. Satu pesan nyata memiliki bukti Terkirim dan Diterima, sedangkan `read_at` serta `confirmed_at` belum terisi dan uji STOP/BERHENTI masih menunggu. Saat diperiksa antrean `running`, koneksi `open`, pengirim terverifikasi, `offline_ready=true`, serta heartbeat baru. Bukti ini terpisah dari validasi RPC `wa_send` yang sedang dikembangkan.

Validasi lokal alur baru pada 2 Januari 2027 mencatat `npm test` penuh lulus dengan 284 tes dalam 64 suite, lint penuh, serta build sampai kompilasi, pemeriksaan TypeScript, dan pembuatan halaman statis lulus dengan exit 0. Tiga tes SSR dan `tsc --noEmit` juga lulus. Review ulang `antigravity/gemini-4-neon` dijalankan sebagai `gemini-4-neon-high` dan menyatakan keenam temuan kode produksi selesai tanpa cacat produksi tersisa dalam cakupan review.

Migrasi tambahan `20270102010000_whatsapp_direct_send` kemudian diterapkan; total 19 migrasi selesai. Setelah koreksi ekspektasi policy harness untuk tabel internal `wa_send_requests`, `npm run db:verify:remote` lulus 172/172: pilihan penerima, pengulangan sesudah Jeda tanpa pekerjaan atau kelanjutan tambahan, serta grants RPC dan pemilik diperiksa lewat fixture transaksi. Rollback bersih; satu upaya dan dua pekerjaan nyata tidak berubah, `wa_send_requests` kembali kosong. Verifikasi tersebut tidak mengirim pesan nyata.

Deployment aplikasi alur baru pada 2 Januari 2027 WIB adalah Vercel `dpl_BUWEp4j7VrrNzjsfoVBjmPmKkYsf`, READY dengan SHA tepat `c80a2f24636e6ff88ea76b56a306d37da3f42a66` pada `main`, target production, dan kedua alias `vowed.web.id` serta `www.vowed.web.id` terpasang. Empat smoke test autentikasi dari VPS lulus, semuanya `no-store`. Sesudah deployment, worker active/running dengan `NRestarts=0` dan `MemoryCurrent=60256256` byte; koneksi open, antrean running, pengirim terverifikasi, rekonsiliasi offline siap, heartbeat dan lease baru. Pekerjaan tetap satu cancelled dan satu sent, satu upaya Terkirim dan Diterima, tanpa bukti Dibaca atau konfirmasi pemilik, serta `wa_send_requests=0`. Tidak ada pesan nyata tambahan; bukti kirim berasal dari alur sebelumnya. Uji nyata `wa_send` dan STOP/BERHENTI masih menunggu.

Cuplikan aktivasi awal sebelum pairing menunjukkan `MemoryCurrent=93782016` byte (sekitar 89,4 MiB) dan `MemoryPeak=105000960` byte (sekitar 100,1 MiB), dengan batas memori tetap 384 MiB. Docker dan Caddy tetap aktif saat itu. Pengukuran tersebut belum membuktikan kapasitas pengiriman atau ketahanan di bawah beban.

## Prasyarat dan pemeriksaan lokal

Gunakan Node.js `>=22.24.0 <25`. Baileys dikunci pada `7.4.0` dan memakai penyimpanan autentikasi SQLite resmi dengan driver `node:sqlite`. Dependensi worker terpisah dari dependensi aplikasi utama.

```sh
cd workers/whatsapp
npm ci --ignore-scripts
npm run check
npm test
```

Tes mencakup crash dan hasil ambigu, ACK dengan identitas tepat, STOP yang belum terdekripsi, konflik PN/LID, pencabutan sesi, batas API, token, dan path sesi. Smoke test menginisialisasi SQLite serta socket Baileys tanpa memanggil `connect()` atau mengirim pesan. Tes Linux pada VPS juga memeriksa izin Unix; hasilnya belum membuktikan kapasitas saat menerima dan mengirim pesan nyata.

## Konfigurasi dan pemasangan oleh operator

1. Selesaikan migrasi serta deployment API aplikasi lebih dahulu. Gunakan jalur HTTPS `/api/whatsapp/worker` pada domain aplikasi yang benar.
2. Pemasangan awal memakai `/opt/undangan-digital/workers/whatsapp`. Sejak 3 Januari 2027, instance pilot memakai `/opt/undangan-digital/worker-releases/<SHA>` melalui drop-in khusus instance; lihat [prosedur update dan rollback](#update-dan-rollback-rilis-worker). Dependensi dipasang dengan `npm ci --ignore-scripts --omit=dev`. Kode dan dependensi dimiliki root; pengguna sistem `undangan-wa` memakai shell `nologin` dan hanya memerlukan akses tulis pada penyimpanan sesi. VPS memakai `/usr/bin/node` versi `22.24.0`. Saat memasang di host lain, ulangi pemeriksaan versi dan izin tersebut.
3. Siapkan `/etc/undangan-whatsapp` milik root dengan mode `0755`. Buat sesi pengirim dari dashboard pemilik. Simpan UUID sesi sebagai nama berkas `<UUID>.env`, mengikuti [.env.example](.env.example). Berkas env dapat dimiliki root dengan grup `undangan-wa`, mode `0640`.
4. Simpan token satu kali yang ditampilkan dashboard dalam `/etc/undangan-whatsapp/<UUID>.token`, milik `undangan-wa`, mode `0600`. Gunakan **Salin ID sesi** untuk UUID pengenal sepanjang 36 karakter dan **Salin token** untuk kunci rahasia sepanjang 43 karakter. Token tetap disamarkan dan hanya tersedia di memori halaman; simpan sebelum menutup atau memuat ulang halaman. Jika token hilang dan worker belum pernah terhubung, pemilik dapat memilih **Batalkan penyiapan yang belum digunakan**, lalu menyiapkan sesi baru. Masukkan token memakai editor lokal melalui koneksi administrasi yang terlindung. Hindari argumen perintah, riwayat shell, repositori, log, dan tangkapan layar. Worker menolak token nonkanonis, file yang dapat dibaca grup/publik pada Linux, dan path bersymlink.
5. [Unit systemd](deploy/undangan-whatsapp@.service) telah dipasang pada `/etc/systemd/system/undangan-whatsapp@.service`. Direktori `/var/lib/undangan-whatsapp` dimiliki `undangan-wa` dengan mode `0700`; env harus menunjuk ke lokasi itu. Satu instance untuk pilot `andy-ridha` telah diaktifkan pada 2 Januari 2027 WIB. Berkas env dimiliki `root:undangan-wa` dengan mode `0640`; token dimiliki `undangan-wa` dengan mode `0600`. Konfigurasi dibuat secara eksklusif tanpa mengikuti symlink, dan token dikirim melalui stdin SSH. Saat memasang di host lain, salin unit beserta kedua konfigurasi log pada langkah berikut, lalu jalankan `systemd-analyze verify` sebelum aktivasi.
6. [Konfigurasi namespace journald](deploy/journald@undangan-whatsapp.conf) telah dipasang pada `/etc/systemd/journald@undangan-whatsapp.conf`. [Drop-in log unit](deploy/undangan-whatsapp@.service.d/10-logging.conf) telah dipasang pada `/etc/systemd/system/undangan-whatsapp@.service.d/10-logging.conf`. Log worker memakai namespace `undangan-whatsapp`, anggaran penyimpanan persisten `32M`, penyimpanan runtime `8M`, dan masa simpan maksimal 7 hari. Penerusan ke syslog dimatikan untuk namespace ini. Konfigurasi journald global tidak diubah. Namespace berjalan bersama instance worker yang telah diaktifkan.
7. Perintah berikut digunakan untuk aktivasi awal pada pemasangan baru, setelah konfigurasi ditinjau dan nilai `SESSION_ID` diganti dengan UUID sesi yang sebenarnya. Pilot `andy-ridha` sudah memiliki satu instance yang berjalan; jangan membuat instance kedua atau menjalankan `npm start` lain pada sesi yang sama.

```sh
SESSION_ID='ganti-dengan-uuid-sesi-dari-dashboard'
sudo systemctl daemon-reload
sudo systemctl enable --now "undangan-whatsapp@${SESSION_ID}.service"
sudo systemctl status "undangan-whatsapp@${SESSION_ID}.service"
sudo journalctl --namespace=undangan-whatsapp -u "undangan-whatsapp@${SESSION_ID}.service" -n 50 --no-pager
sudo journalctl --namespace=undangan-whatsapp --disk-usage
```

Token memberi wewenang hanya pada satu sesi. Simpan token asli sampai terminasi selesai; setelah pencabutan, token hanya dapat membaca perintah terminasi serta mengakui hasilnya selama jendela terminasi 15 menit. VPS tidak menerima service-role Supabase. Jangan membuka inbound port untuk worker. Koneksi keluar HTTPS/WSS, DNS, serta jalur administrasi Tailscale harus tersedia.

Unit membatasi heap Node pada 256 MiB dan memori proses pada 384 MiB. Nilai ini merupakan batas awal pengukuran pada VPS bersama, bukan bukti worker pasti cukup dengan memori tersebut. Periksa pemakaian memori dan log setelah aktivasi untuk nomor internal; batas journald dapat terlampaui sementara oleh berkas aktif. `Restart=on-failure` tidak menghidupkan kembali proses yang keluar normal setelah pembersihan sesi. Kegagalan berulang memerlukan pemeriksaan operator; jangan menaikkan batas atau menjalankan salinan worker tambahan untuk menghindari penghentian.

## Update dan rollback rilis worker

Gunakan instance dan UUID sesi yang sudah berjalan. Rilis kode dipisahkan dari `/etc/undangan-whatsapp/<UUID>.env`, `/etc/undangan-whatsapp/<UUID>.token`, serta `/var/lib/undangan-whatsapp/<UUID>/`. Ketiga lokasi konfigurasi dan data tersebut dipertahankan saat update maupun rollback.

1. Pilih **Jeda** dari dashboard. Pastikan antrean `paused`, tidak ada pekerjaan `dispatching`, lalu catat identitas serta jumlah upaya sebagai baseline. Hentikan unit yang sama dan periksa `MainPID=0`, `ActiveState=inactive`, serta `Result=success` sebelum mengganti kode.

```sh
SESSION_ID='uuid-sesi-yang-sudah-berjalan'
UNIT="undangan-whatsapp@${SESSION_ID}.service"
sudo systemctl stop "$UNIT"
sudo systemctl show "$UNIT" -p ActiveState -p SubState -p MainPID -p Result
```

2. Buat artefak `git archive` dari commit final yang sama dengan aplikasi. Catat SHA commit dan SHA-256 arsip, lalu cocokkan checksum sesudah transfer ke VPS. Pasang ke direktori rilis baru milik root, bukan menimpa direktori rilis sebelumnya. Contoh berikut dijalankan di VPS setelah arsip tersedia dan `SHA` diisi dengan SHA commit final 40 karakter.

```sh
SHA='sha-commit-final-40-karakter'
case "$SHA" in *[!0-9a-f]*|'') exit 1 ;; esac
test "${#SHA}" -eq 40 || exit 1
RELEASE="/opt/undangan-digital/worker-releases/$SHA"
sha256sum "/tmp/wa-worker-$SHA.tar"
test ! -e "$RELEASE" || exit 1
sudo install -d -o root -g root -m 0755 "$RELEASE"
sudo tar --extract --file="/tmp/wa-worker-$SHA.tar" \
  --directory="$RELEASE" --strip-components=2 --no-same-owner
sudo npm --prefix "$RELEASE" ci --ignore-scripts --omit=dev
sudo chown -R root:root "$RELEASE"
sudo -u undangan-wa npm --prefix "$RELEASE" run check
sudo -u undangan-wa npm --prefix "$RELEASE" test
```

Arsip harus berisi subtree `workers/whatsapp/` dari perintah `git archive --format=tar --output=<arsip> <SHA> workers/whatsapp`, sehingga penghapusan dua komponen path saat ekstraksi sesuai. Hentikan prosedur jika checksum atau tes tidak cocok. Jangan menjalankan `npm start` sebagai smoke test.

3. Catat `WorkingDirectory`, `ExecStart`, dan drop-in efektif sebelum perubahan. Simpan salinan `90-release.conf` sebelumnya di lokasi administrasi milik root jika berkas itu sudah ada; bila belum ada, catat ketiadaannya. Pasang `/etc/systemd/system/undangan-whatsapp@<UUID>.service.d/90-release.conf` khusus instance dengan isi berikut, mengganti `<SHA>` dengan SHA rilis. Template serta drop-in logging tetap dipertahankan.

```ini
[Service]
WorkingDirectory=/opt/undangan-digital/worker-releases/<SHA>
ExecStart=
ExecStart=/usr/bin/node --max-old-space-size=256 /opt/undangan-digital/worker-releases/<SHA>/src/index.mjs
```

4. Muat ulang unit, verifikasi, periksa path efektif, lalu nyalakan instance yang sama.

```sh
sudo systemctl daemon-reload
sudo systemd-analyze verify "$UNIT"
sudo systemctl show "$UNIT" -p WorkingDirectory -p ExecStart -p DropInPaths
sudo systemctl start "$UNIT"
sudo systemctl show "$UNIT" \
  -p ActiveState -p SubState -p MainPID -p NRestarts -p MemoryCurrent -p MemoryPeak
sudo journalctl --namespace=undangan-whatsapp -u "$UNIT" -n 50 --no-pager
```

5. Pastikan koneksi kembali `open`, pengirim tetap cocok dan terverifikasi, rekonsiliasi offline selesai, heartbeat serta lease baru, dan antrean **tetap `paused`**. Identitas serta jumlah upaya harus sama dengan baseline; penerimaan receipt atau STOP dapat memperbarui bukti/status. Catat SHA aplikasi, migrasi, checksum artefak, path rilis efektif, waktu start, dan hasil verifikasi dalam checkpoint. Kelanjutan pengiriman memerlukan peninjauan serta tindakan eksplisit pemilik.

Untuk rollback kode, lakukan Jeda dan stop yang sama, lalu pulihkan `90-release.conf` sebelumnya; jika sebelumnya tidak ada, lepaskan hanya berkas override baru itu agar path awal berlaku lagi. Jalankan `daemon-reload`, verifikasi unit serta path efektif, start instance yang sama, dan ulangi pemeriksaan antrean tetap dijeda. Pertahankan keadaan terkini autentikasi, journal, WAL/SHM, dan outbox; jangan memulihkan salinan data sesi lama karena dapat menghilangkan STOP atau bukti yang diterima sesudah update. Rollback kode tidak mengembalikan migrasi database.

## Pairing dan pengiriman

Alur utama pemilik adalah **Hubungkan WhatsApp → Pilih tamu → Kirim undangan**. Worker meminta otorisasi dan lease server sebelum membuka autentikasi WhatsApp. QR berumur pendek dikirim melalui API dan ditampilkan hanya kepada pemilik. Setelah scan, pemilik memverifikasi nomor yang benar-benar terhubung dan menunggu rekonsiliasi offline selesai. Pemilik lalu memilih tamu, memeriksa izin yang sudah diperoleh, serta meninjau pesan personal dan tautannya. Formulir yang sama meminta persetujuan eksplisit beserta alasan jika riwayat memerlukan peninjauan atau kirim ulang.

Satu tindakan **Kirim undangan** memvalidasi pilihan, mencatat peninjauan atau kirim ulang yang disetujui, menyiapkan pekerjaan, dan melanjutkan antrean secara atomik melalui RPC `wa_send`. Pemanggilan dibatasi pada server aplikasi dengan `service_role` setelah pemeriksaan pemilik sebenarnya; database memeriksa kembali pemilik, sesi aktif, pengirim terverifikasi, dan fingerprint data/pesan/tautan terkini. Worker tidak memegang hak tersebut dan tetap memeriksa izin kirim per upaya. Pekerjaan tertunda di luar pilihan menghalangi tindakan utama; penerima lain tidak ikut dilanjutkan diam-diam. Pengulangan identitas permintaan yang sama memakai hasil terdahulu dan tidak membuat pekerjaan atau melanjutkan antrean lagi.

Jika hasil permintaan API belum pasti, UI membekukan pengirim, penerima, dan peninjauan serta mempertahankan identitas permintaan untuk percobaan ulang eksplisit. Respons 4xx yang memastikan penolakan menghapus permintaan tertunda; tamu yang dihapus juga dikeluarkan dari pilihan. API pemilik membatasi pembacaan body pada 4 MiB, sedangkan batas API worker tetap 96 KiB.

Jeda, Lanjutkan, Batalkan, Putuskan Nomor, Akhiri Pilot, serta riwayat tetap tersedia pada bagian lanjutan. Tersambung kembali tidak melanjutkan antrean secara otomatis. Persetujuan dan STOP/BERHENTI tetap berlaku, sedangkan hasil belum diketahui tidak diulang otomatis; kirim ulang tetap memerlukan peninjauan, persetujuan eksplisit, dan alasan pemilik.

Worker mengambil satu pekerjaan tiap kali pemeriksaan server mengizinkan. PostgreSQL mengatur waktu ketersediaan pekerjaan dan mengulang pemeriksaan izin, konflik, versi data, pengirim, serta riwayat. Interval polling 10 detik dan satu pengiriman yang menunggu bukti membatasi penggunaan sumber daya; keduanya tidak menjamin akun bebas pemblokiran. Personalisasi berasal dari pesan yang ditinjau pemilik. Tidak ada spintax, pemanasan nomor, atau klaim batas aman. Format nomor Indonesia yang valid juga tidak membuktikan nomor terdaftar di WhatsApp.

Sesudah rekonsiliasi offline awal selesai, receipt atau buffer sementara hanya menunda klaim baru. Keduanya tidak membatalkan kesiapan rekonsiliasi atau menjeda antrean. Peristiwa dan outbox yang masuk selama klaim diproses sebelum pemeriksaan terakhir dan pemanggilan kirim. STOP, putus koneksi, pembatasan, serta penghentian proses tetap membatalkan klaim yang belum dikirim.

Hasil `sendMessage()` yang selesai belum dianggap Terkirim. Worker menunggu ACK WhatsApp dengan ID pesan dan nomor tujuan yang tepat. Bukti yang lebih lanjut dapat menghasilkan Diterima atau Dibaca. Timeout, exception koneksi, crash, atau hasil generik yang tidak membuktikan penolakan akan ditahan sebagai **Hasil pengiriman belum diketahui**; pengulangan otomatis tidak dilakukan. Bukti tepat yang datang belakangan dapat memperbarui upaya yang sama.

STOP/BERHENTI dibaca dari isi balasan sebenarnya. Identitas PN/LID yang belum diketahui, pesan belum terdekripsi, atau identitas alternatif yang bertentangan menahan kesiapan pengiriman sampai bukti dapat diproses. Pesan grup, status, dan kutipan pesan asal tidak diperlakukan sebagai balasan STOP langsung. Setelah nomor pengirim lama diputus, pemilik perlu mencatat sendiri penolakan yang masuk ke nomor lama.

Balasan dari PN yang pasti berada di luar cakupan nomor Indonesia pilot tidak mengubah persetujuan penerima pilot. Guard untuk pesan yang sama dapat diselesaikan dengan bukti PN tersebut; LID yang belum terpetakan, PN yang tidak valid, atau identitas alternatif yang bertentangan tetap ditahan.

## Penyimpanan, penghentian, dan pemulihan

Penyimpanan tiap sesi berada di:

```text
/var/lib/undangan-whatsapp/<UUID>/
  auth/auth.sqlite       autentikasi Baileys beserta berkas WAL/SHM
  journal.sqlite         identitas upaya, hasil, outbox, dan guard STOP
```

Direktori dilindungi mode `0700`; file mode `0600`. Journal terikat ke UUID sesi dan tidak menyimpan isi pesan, daftar tamu, QR, atau token. Journal tetap mengandung nomor telepon dan identitas pesan; perlakukan sebagai data pribadi dengan akses terbatas. Log aplikasi hanya berisi waktu dan kode kejadian tetap. Riwayat izin serta pengiriman utama berada di database aplikasi. Hindari backup otomatis direktori `auth` ke penyimpanan bersama.

**Jeda** menyimpan antrean; **Batalkan** membatalkan sisa pekerjaan. Pesan yang sudah melewati pemanggilan kirim masih mungkin sampai. Gangguan API, koneksi, indikasi pembatasan, atau sesi tidak valid menahan pengambilan pekerjaan baru. Saat proses pulih, upaya lokal yang belum memiliki hasil pasti berubah menjadi hasil belum diketahui dan dilaporkan melalui outbox persisten.

Untuk pemeliharaan VPS, jeda dari dashboard lebih dahulu, lalu hentikan unit sesi. SIGTERM menutup socket, menahan pekerjaan yang belum pasti, dan meminta server menjeda; lease yang kedaluwarsa juga mencegah worker lain melanjutkan otomatis. Menyalakan kembali unit tetap memerlukan pemeriksaan serta Lanjutkan oleh pemilik.

```sh
sudo systemctl stop "undangan-whatsapp@${SESSION_ID}.service"
```

**Putuskan Nomor** mencabut otorisasi kirim; **Akhiri Pilot** juga membatalkan antrean tersisa. Jalur terminasi terpisah mencoba logout dan menghapus hanya anak direktori `auth` untuk sesi tersebut setelah socket serta penyimpanan ditutup. Logout hanya terkonfirmasi bila IQ unlink dari server sesuai permintaan; penutupan socket saja tidak cukup. Pembersihan lokal tetap dicoba bila logout tidak terkonfirmasi. Dua hasil ini dilaporkan terpisah dan journal dipertahankan.

Jika socket terputus atau masih menyambung, jalur terminasi mencoba menyambungkan kembali sesi terdaftar untuk meminta unlink. Sesi yang terbukti belum pernah mendaftarkan perangkat dilaporkan dengan bukti `no_device`, terpisah dari logout, dan hanya dikirim ke server setelah pembersihan berhasil. Berkas autentikasi yang hilang tidak dianggap bukti tersebut. Kemajuan terminasi disimpan di journal agar pelaporan dapat dicoba ulang setelah gangguan.

Jika VPS tidak tersedia atau batas waktu perintah habis, dashboard harus tetap menunjukkan bagian yang belum terkonfirmasi. Pemilik dapat melepas perangkat tertaut melalui WhatsApp. Operator lalu memastikan unit sesi telah berhenti, memeriksa UUID serta path absolut yang benar, dan membersihkan direktori `auth` sesi itu melalui akses administrasi. Jangan hapus journal atau seluruh root penyimpanan. Pengakuan manual bahwa perangkat dilepas bukan bukti file lokal sudah dihapus. Jika logout gagal tetapi auth telah dibersihkan, pemilik tetap harus melepas perangkat tertaut secara manual.

Jangan menyalin direktori autentikasi ke UUID baru, menjalankan dua proses untuk satu sesi, atau mengirim ulang pekerjaan ambigu melalui sesi pengganti. Token proses baru dapat ditolak sementara lease proses lama belum kedaluwarsa (45 detik); periksa bahwa proses lama benar-benar berhenti. Kegagalan baca/tulis disk atau journal memerlukan pemeriksaan operator sebelum melanjutkan.

### STOP belum terurai setelah sesi dicabut

Penahanan STOP berlaku untuk seluruh undangan, termasuk sesi pengganti. Token sesi baru tidak berwenang menyelesaikan identitas dari sesi lama; token sesi yang sudah dicabut hanya memiliki jalur terminasi. Membuat sesi baru, mengimpor ulang tamu, menandai izin lagi, atau mencentang hasil manual tidak melepas penahanan tersebut. Dashboard tidak menyediakan tombol untuk mengabaikannya.

1. Biarkan antrean seluruh undangan dijeda. Pastikan unit sesi lama berhenti, lalu pertahankan `journal.sqlite` beserta berkas WAL/SHM yang masih terkait. Untuk salinan pemeriksaan, gunakan backup SQLite yang konsisten setelah proses berhenti; jangan membagikan journal karena memuat identitas pribadi. Jangan menghidupkan autentikasi yang telah dicabut untuk memaksa pemetaan.
2. Catat UUID undangan dan sesi asal, identitas guard yang persis, jenisnya (`stop` atau `ciphertext`), waktu, serta bukti yang dapat menghubungkannya dengan nomor kanonis. Konflik PN/LID atau identitas alternatif harus ikut ditinjau. Nama tamu, perkiraan nomor, dan catatan percakapan umum tidak cukup untuk menyelesaikan identitas yang berbeda.
3. Pemilik memeriksa percakapan WhatsApp asli. Bila nomor penolak sudah diketahui, catat penolakan nomor itu melalui dashboard agar semua data bernomor sama tetap tersupresi. Pencatatan nomor saja belum menyelesaikan guard identitas lama. Guard `stop` memerlukan pemetaan yang pasti; guard `ciphertext` hanya dapat dinyatakan bukan penolakan bila pesan yang sama terbukti terdekripsi sebagai bukan STOP.
4. Versi pilot ini belum menyediakan perintah maintenance untuk menyelesaikan guard dari sesi yang dicabut. Operator perlu menyiapkan perubahan maintenance terpisah yang ditinjau berdasarkan bukti tadi dan mendapat persetujuan pemilik, terikat ke UUID sesi dan identitas asal, mempertahankan penolakan nomor, serta mencatat audit. Jangan menghapus baris `wa_unresolved_stops`, mengubah status izin secara langsung, menyalin outbox ke sesi baru, atau mengirim ulang permintaan dengan token lain. Jika bukti belum cukup, pertahankan penahanan dan tunda pengiriman tamu pilot.

Penghapusan autentikasi tetap mengikuti perintah terminasi; kebutuhan pemeriksaan STOP tidak memberi alasan menunda pembersihan sesi. Journal serta riwayat database dipertahankan untuk pemeriksaan. Setelah maintenance yang sah selesai, pemilik tetap meninjau data terbaru dan melanjutkan antrean secara eksplisit.

## Validasi sebelum tamu pilot

Pairing awal, verifikasi nomor oleh pemilik, pemulihan satu restart proses saat antrean dijeda, serta satu pengiriman internal dengan bukti Terkirim dan Diterima melalui alur sebelumnya sudah selesai. Peninjauan riwayat dan permintaan kirim ulang untuk uji itu tercatat tanpa mengubah bukti riwayat lama. Transaksi alur baru sudah diperiksa melalui tes lokal dan fixture database jarak jauh; deployment selesai, sedangkan uji operasional alur baru masih menunggu. Bukti Dibaca bila tersedia, pencabutan STOP, offline backlog, crash setelah klaim, putus API, reboot VPS, sesi kedaluwarsa, dan logout/pembersihan saat VPS sempat tidak tersedia masih perlu diuji. Rekonsiliasi offline awal yang selesai belum membuktikan pemrosesan STOP dari backlog pada pengujian tersebut. Periksa hasil pada dashboard dan pastikan hasil ambigu tidak terkirim ulang. Ukur memori, swap, ruang disk, serta gangguan ke layanan VPS yang sudah berjalan.

Pelaksanaan pengujian tersebut terpisah dari bukti otomatis: checkpoint awal memiliki 35 tes worker, sedangkan rilis 3 Januari lulus 47/47 tes Linux. Pemeriksaan pada 2 Januari telah membuktikan polling, heartbeat API, koneksi WhatsApp awal, pemulihan restart proses saat antrean dijeda, serta satu pesan Terkirim dan Diterima melalui alur sebelumnya. Pemeriksaan rilis 3 Januari membuktikan pemulihan worker yang diperbarui dengan antrean tetap dijeda dan tanpa upaya baru. Bukti ini belum membuktikan pengiriman nyata alur satu tombol, ketahanan koneksi lama, atau perilaku batas sumber daya systemd di bawah beban. Rincian deployment dan pemeriksaan HTTP terbaru ada di [dokumen pilot](../../docs/whatsapp-bulk-pilot.md#status-keputusan-dan-implementasi). Angka 300 nomor unik per hari tetap asumsi kapasitas. Penggunaan Baileys membawa risiko pembatasan akun; tidak ada pengaturan worker yang menjamin nol blokir.
