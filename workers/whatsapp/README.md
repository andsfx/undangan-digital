# Worker WhatsApp untuk pilot satu undangan

Worker persisten ini menjalankan Baileys di VPS. Dashboard dan API tetap berada pada aplikasi Next.js. Antrean dan pemeriksaan terakhir penerima disimpan oleh PostgreSQL di Supabase; worker tidak memerlukan Redis, port masuk, maupun kunci service-role Supabase.

Pada 1 Januari 2027, kode, dependensi, pengguna khusus, dan unit systemd telah dipasang di VPS Tailscale `100.69.24.32`. Pemeriksaan sintaks dan 35 tes Linux lulus sebagai pengguna `undangan-wa`; unit lulus verifikasi statis. Pada 2 Januari 2027 WIB, konfigurasi dan token pilot `andy-ridha` telah dipasang, lalu satu instance worker diaktifkan. Unit berstatus enabled dan active/running, `NRestarts=0`, serta mencatat `worker_started`. Database telah mencatat `first_polled_at` dan heartbeat. Saat pemeriksaan awal aktivasi, QR masih berlaku, koneksi berstatus `connecting`, dan `offline_ready=false`; nomor pengirim saat itu belum terhubung atau diverifikasi.

Pemeriksaan database berikutnya pada 2 Januari 2027 WIB menunjukkan pairing berhasil: `connection=open`, nomor pengirim telah tercatat, `offline_ready=true`, dan heartbeat masih baru. Rekonsiliasi offline selesai, sedangkan antrean tetap dijeda (`queue_state=paused`) dengan 0 pekerjaan serta 0 upaya. Verifikasi nomor secara eksplisit oleh pemilik belum tercatat di server (`verified_phone=null`) dan masih harus diselesaikan melalui dashboard. Pengiriman internal beserta ACK nyata dan STOP/BERHENTI, pengujian ketahanan, serta validasi kapasitas masih tertunda. Kontrak lengkap ada di [dokumen pilot](../../docs/whatsapp-bulk-pilot.md) dan [ADR Baileys](../../docs/adr/0001-baileys-untuk-pilot-pengiriman-undangan.md).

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
2. Kode worker telah dipasang pada `/opt/undangan-digital/workers/whatsapp` dengan dependensi dari `npm ci --ignore-scripts --omit=dev`. Kode dan dependensi dimiliki root; pengguna sistem `undangan-wa` memakai shell `nologin` dan hanya memerlukan akses tulis pada penyimpanan sesi. VPS memakai `/usr/bin/node` versi `22.24.0`. Saat memasang di host lain, ulangi pemeriksaan versi dan izin tersebut.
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

## Pairing dan pengiriman

Worker meminta otorisasi dan lease server sebelum membuka autentikasi WhatsApp. QR berumur pendek dikirim melalui API dan ditampilkan hanya kepada pemilik. Setelah scan, pemilik harus memverifikasi nomor yang benar-benar terhubung, meninjau pesan dan penerima, lalu memulai antrean secara eksplisit. Tersambung kembali tidak melanjutkan antrean secara otomatis.

Worker mengambil satu pekerjaan tiap kali pemeriksaan server mengizinkan. PostgreSQL mengatur waktu ketersediaan pekerjaan dan mengulang pemeriksaan izin, konflik, versi data, pengirim, serta riwayat. Interval polling 10 detik dan satu pengiriman yang menunggu bukti membatasi penggunaan sumber daya; keduanya tidak menjamin akun bebas pemblokiran. Personalisasi berasal dari pesan yang ditinjau pemilik. Tidak ada spintax, pemanasan nomor, atau klaim batas aman. Format nomor Indonesia yang valid juga tidak membuktikan nomor terdaftar di WhatsApp.

Hasil `sendMessage()` yang selesai belum dianggap Terkirim. Worker menunggu ACK WhatsApp dengan ID pesan dan nomor tujuan yang tepat. Bukti yang lebih lanjut dapat menghasilkan Diterima atau Dibaca. Timeout, exception koneksi, crash, atau hasil generik yang tidak membuktikan penolakan akan ditahan sebagai **Hasil pengiriman belum diketahui**; pengulangan otomatis tidak dilakukan. Bukti tepat yang datang belakangan dapat memperbarui upaya yang sama.

STOP/BERHENTI dibaca dari isi balasan sebenarnya. Identitas PN/LID yang belum diketahui, pesan belum terdekripsi, atau identitas alternatif yang bertentangan menahan kesiapan pengiriman sampai bukti dapat diproses. Pesan grup, status, dan kutipan pesan asal tidak diperlakukan sebagai balasan STOP langsung. Setelah nomor pengirim lama diputus, pemilik perlu mencatat sendiri penolakan yang masuk ke nomor lama.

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

Pairing awal sudah berhasil; selesaikan verifikasi nomor oleh pemilik sebelum menjalankan pengujian nomor internal yang diizinkan. Uji ACK/delivery/read yang tersedia, persetujuan dan pencabutan STOP, offline backlog, crash setelah klaim, putus API, restart VPS, sesi kedaluwarsa, dan logout/pembersihan saat VPS sempat tidak tersedia. Rekonsiliasi offline awal yang selesai belum membuktikan pemrosesan STOP dari backlog pada pengujian tersebut. Periksa hasil pada dashboard dan pastikan hasil ambigu tidak terkirim ulang. Ukur memori, swap, ruang disk, serta gangguan ke layanan VPS yang sudah berjalan.

Pelaksanaan pengujian tersebut belum termasuk bukti 35 tes otomatis yang lulus pada Windows dan Linux. Pemeriksaan pada 2 Januari 2027 telah membuktikan polling, heartbeat API, serta koneksi WhatsApp awal; bukti itu belum memvalidasi pengiriman nyata, ketahanan koneksi, atau perilaku batas sumber daya systemd di bawah beban. Angka 300 nomor unik per hari tetap asumsi kapasitas. Penggunaan Baileys membawa risiko pembatasan akun; tidak ada pengaturan worker yang menjamin nol blokir.
