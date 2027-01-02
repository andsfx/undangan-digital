# Pilot pengiriman massal pesan undangan WhatsApp

Catatan keputusan wawancara desain pada 1 Januari 2027, diperjelas setelah review desain pada tanggal yang sama. Pengguna telah menyetujui implementasi serta peluncuran sesuai dokumen yang dirapikan pada 1 Januari 2027. Dokumen ini mencatat kontrak pilot, hasil implementasi, dan status validasi operasional.

Istilah domain mengikuti [glosarium](../GLOSSARY.md).

## Keputusan yang sudah disepakati

- Alur utama pemilik adalah **Hubungkan WhatsApp → Pilih tamu → Kirim undangan**. Satu tindakan kirim memeriksa pilihan, mencatat peninjauan yang diperlukan, menyiapkan antrean, dan melanjutkan pengiriman secara atomik.
- Setiap pesan memakai personalisasi dan tautan undangan khusus penerimanya.
- Pengiriman menggunakan Baileys dan nomor WhatsApp masing-masing pemilik undangan.
- Pilot memakai satu nomor pengirim aktif milik pemilik undangan. Seluruh kontrol pengirim, izin, dan antrean hanya tersedia bagi pemilik sebenarnya, sebagaimana dirinci pada kontrak wewenang di bawah. Pemilik memindai kode QR sendiri dan memverifikasi nomor yang benar-benar terhubung.
- Pilot mencakup satu Undangan (`invitations.id`), yang dapat memuat beberapa Acara Undangan seperti akad dan resepsi (`events.id`). Pesan berupa satu teks awal beserta tautan; tanpa media, lampiran, atau pengingat otomatis.
- Anggaran diusahakan nol. Asumsi kapasitas sementara adalah 300 nomor penerima unik dalam satu hari; angka ini bukan batas aman terhadap pemblokiran.
- Dashboard tetap di Vercel. Proses Baileys dan pengiriman berjalan di VPS agar mudah dioperasikan oleh pengguna. Keputusan ini menggantikan rencana komputer/laptop lokal. Pengiriman memerlukan proses VPS dan koneksi WhatsApp yang tersedia; saat proses atau koneksi tidak tersedia, pengiriman menunggu.
- Pengguna sudah memiliki VPS yang akan digunakan, dengan alamat Tailscale `100.69.24.32`. Pemeriksaan awal menunjukkan akses dan runtime dasar tersedia, tetapi kapasitas pengiriman belum diuji. Target anggaran tetap diusahakan nol; biaya tambahan belum terverifikasi.
- Izin menerima pesan harus sudah diperoleh. Keberadaan tamu di daftar tamu tidak dianggap sebagai persetujuan.
- Catatan izin memuat sumber, tanggal izin, dan pemilik yang mencatatnya. Tamu hasil impor berstatus persetujuan belum tercatat. Mencentang kolom hanya mencatat izin yang sudah diperoleh dan tidak dapat mengaktifkan kembali nomor yang telah mencabut izin selama pilot.
- Konflik nomor ditampilkan sebelum pengiriman dan diperiksa terhadap seluruh undangan, termasuk antrean serta riwayat pengirimannya. Pemilik memilih satu data tamu beserta tautan undangannya untuk nomor tersebut. Data lain tetap ditahan dan tidak ditandai terkirim.
- Jika koneksi terputus dan hasil kirim tidak dapat dipastikan, tandai hasil pengiriman belum diketahui. Pemilik memeriksa percakapan WhatsApp, lalu mencatat bahwa pesan terlihat atau secara eksplisit meminta kirim ulang. Sistem tidak mengulang otomatis. Pesan yang terlihat di percakapan bukan bukti pesan sudah diterima atau dibaca tamu.
- Status Terkirim, Diterima, dan Dibaca mengikuti bukti masing-masing yang tersedia dari WhatsApp. Pembukaan tautan undangan dicatat terpisah. Pemeriksaan percakapan oleh pemilik diberi label Dikonfirmasi pemilik dan tidak menggantikan bukti dari WhatsApp.
- Riwayat lama yang ditandai terkirim secara manual atau berstatus dibuka tanpa bukti WhatsApp ditahan dari pengiriman otomatis sampai ditinjau. Penandaan tersebut tidak diubah menjadi bukti pengiriman WhatsApp.
- Antrean disimpan secara persisten. Setelah proses pengiriman atau koneksi terputus, kelanjutan tetap memerlukan tindakan eksplisit pemilik sesudah peninjauan, melalui Kirim undangan untuk pilihan yang diperiksa atau kontrol Lanjutkan pada bagian lanjutan. Hasil pengiriman yang belum diketahui tetap ditahan untuk pemeriksaan dan tidak diulang otomatis.
- Jeda menyimpan antrean agar dapat dilanjutkan. Batalkan membatalkan sisa pesan yang belum dikirim. Pesan yang sedang dikirim masih bisa selesai setelah Jeda, Batalkan, Putuskan Nomor, atau Akhiri Pilot.
- Sesi yang tidak valid atau indikasi pembatasan menghentikan antrean untuk diperiksa. Antrean tidak dilanjutkan otomatis setelah gangguan.
- Pesan yang masih menunggu ditahan untuk ditinjau jika salah satu input pembentuk pesan atau tautan berubah. Pengiriman tertunda dibatalkan jika tamu dihapus atau izin dicabut; undangan yang tidak aktif atau dihapus tidak boleh dipakai mengirim.
- Balasan STOP atau BERHENTI otomatis mencabut persetujuan untuk semua data tamu dengan nomor yang sama pada seluruh undangan tersebut, termasuk semua subacaranya, dan membatalkan pesan yang masih menunggu. Pencabutan tetap berlaku setelah penghapusan, impor ulang, atau penggantian pengirim. Selama pilot, pencabutan tidak dapat diaktifkan kembali melalui centang izin, impor, atau kontrol lainnya. Pemilik dapat mencatat penolakan dengan kata lain melalui dashboard. Percakapan masuk lain tidak perlu disimpan.
- Sesi WhatsApp disimpan secara terlindung di VPS selama pilot. Putuskan Nomor mencabut akses worker. Akhiri Pilot juga membatalkan sisa antrean. Riwayat izin dan pengiriman tetap disimpan.
- Pencabutan akses worker, logout WhatsApp, dan pembersihan sesi dilacak terpisah. Jika VPS tidak tersedia, dashboard menampilkan pembersihan tertunda dan petunjuk melepas perangkat tertaut di WhatsApp; logout atau pembersihan tidak ditampilkan berhasil tanpa konfirmasi.

## Alur utama pemilik

Pada 2 Januari 2027, pengguna meminta alur pengiriman disederhanakan menjadi tiga langkah berikut. Perubahan menggabungkan tindakan operasional; syarat izin, peninjauan riwayat, dan pemeriksaan sebelum kirim tetap berlaku.

1. **Hubungkan WhatsApp.** Pemilik memindai QR sendiri, memverifikasi nomor yang terhubung, dan menunggu rekonsiliasi offline selesai.
2. **Pilih tamu.** Pemilik memilih penerima, memeriksa pesan personal serta tautannya, dan mencatat izin yang sudah diperoleh. Jika riwayat memerlukan peninjauan atau kirim ulang, formulir yang sama menampilkan konteks serta meminta persetujuan eksplisit dan alasan pemilik. Memilih tamu saja bukan persetujuan menerima pesan atau permintaan kirim ulang.
3. **Kirim undangan.** Satu tombol menjalankan pemeriksaan pilihan, peninjauan atau permintaan kirim ulang yang disetujui, penyiapan pekerjaan, dan kelanjutan antrean dalam satu transaksi. Pemilik tidak perlu menjalankan langkah terpisah untuk memasukkan pesan ke antrean lalu menekan Lanjutkan pada alur utama.

Kontrol Jeda, Lanjutkan, Batalkan, Putuskan Nomor, Akhiri Pilot, dan riwayat tetap tersedia pada bagian lanjutan untuk pengoperasian serta pemulihan. Gangguan tidak pernah melanjutkan antrean otomatis. Hasil belum diketahui memerlukan peninjauan dan permintaan kirim ulang eksplisit; tombol utama tidak menghapus syarat itu.

### Kontrak transaksi Kirim undangan

- API memeriksa pemilik sebenarnya, lalu memanggil RPC `wa_send` yang hanya tersedia bagi `service_role` dari server aplikasi. Database memeriksa kepemilikan kembali; worker tetap hanya memegang token sesi terbatas.
- Transaksi mengikat tindakan pada sesi aktif yang sedang ditinjau, nomor pengirim yang sudah diverifikasi, penerima yang dipilih, dan fingerprint data/pesan/tautan terbaru. Ketidaksesuaian membatalkan tindakan agar isi atau pengirim yang belum disetujui tidak ikut dikirim.
- Validasi, pencatatan peninjauan atau kirim ulang yang disetujui beserta alasan, penyiapan pekerjaan, dan kelanjutan antrean harus atomik. Kegagalan pemeriksaan tidak meninggalkan sebagian pekerjaan siap kirim atau antrean yang sudah dilanjutkan.
- Tindakan hanya mencakup penerima yang dipilih. Pekerjaan tertunda untuk penerima di luar pilihan menghalangi tindakan utama sampai ditinjau; melanjutkan antrean tidak boleh diam-diam ikut mengirim kepada penerima lain. Pemeriksaan konflik dan duplikasi tetap mencakup seluruh undangan.
- Pengulangan permintaan dengan identitas permintaan yang sama memakai hasil yang sudah dicatat; tidak membuat pekerjaan ganda atau melanjutkan antrean sekali lagi. Sesudah antrean dijeda, pengulangan permintaan lama tidak boleh menghidupkannya kembali.
- Jika hasil permintaan API belum pasti, UI mempertahankan identitas permintaan, pengirim, penerima, serta peninjauan yang sudah disetujui untuk percobaan ulang eksplisit. Pilihan tersebut dibekukan sampai hasil diperiksa; tidak ada percobaan ulang otomatis. Respons 4xx yang memastikan penolakan menghapus permintaan tertunda, dan tamu yang telah dihapus tidak dipertahankan dalam pilihan.
- Pembacaan body API pemilik dibatasi 4 MiB; API worker tetap dibatasi 96 KiB.
- Persetujuan dan STOP/BERHENTI tetap diperiksa seperti kontrak sebelumnya. Riwayat lama atau hasil belum diketahui tidak boleh diulang otomatis; persetujuan kirim ulang harus jelas, terikat pada pilihan serta riwayat yang ditinjau, dan disertai alasan. Bukti upaya lama tetap disimpan.

## Makna status dan bukti

| Label | Bukti yang mendasari | Batas makna |
| --- | --- | --- |
| Terkirim | Bukti pengiriman dari WhatsApp untuk pesan terkait | Bukan bukti diterima atau dibaca; keberhasilan masuk antrean atau pemanggilan fungsi kirim saja tidak cukup |
| Diterima | Konfirmasi WhatsApp bahwa pesan diterima pada perangkat tujuan | Bukan konfirmasi baca |
| Dibaca | Konfirmasi baca yang tersedia dari WhatsApp | Tidak adanya konfirmasi tidak membuktikan pesan belum dibaca |
| Tautan undangan dibuka | Akses tercatat pada tautan undangan tamu | Terpisah dari status pesan WhatsApp dan tidak memastikan siapa yang membuka |
| Dikonfirmasi pemilik | Pemilik mencatat pesan terlihat dalam percakapan | Bukan bukti dari WhatsApp untuk status Terkirim, Diterima, atau Dibaca |
| Hasil pengiriman belum diketahui | Bukti belum cukup untuk menentukan hasil upaya kirim | Tidak diulang otomatis; pemeriksaan dicatat terpisah dan pengiriman berikutnya memerlukan permintaan kirim ulang eksplisit |

Status diperbarui sesuai bukti yang tersedia. Pembukaan tautan dan konfirmasi pemilik tidak menaikkan status pengiriman WhatsApp secara otomatis. Implementasi menyimpan bukti WhatsApp per upaya. Satu uji internal pada 2 Januari 2027 sudah menghasilkan bukti Terkirim dan Diterima melalui alur sebelumnya; bukti Dibaca belum tersedia. Cakupan pengujian status lainnya tetap harus diselesaikan sebelum pilot ke tamu.

Status antrean merupakan dimensi terpisah: Menunggu, Sedang dikirim, Ditahan untuk ditinjau, Dibatalkan, dan Gagal kirim. Antrean yang dijeda tetap tersimpan. Tidak satu pun status antrean dengan sendirinya menjadi bukti Terkirim, Diterima, atau Dibaca.

## Lima kontrak hasil perapian review

Bagian ini merinci batas pilot yang perlu diterapkan dan diuji. Rincian konservatif untuk pilot ini adalah pencabutan izin yang tetap berlaku selama pilot, cakupan nomor Indonesia, dan penahanan pergantian sesi sampai pembersihan sesi lama terkonfirmasi. Seluruh kontrak ini termasuk dalam desain yang telah disetujui untuk implementasi pada 1 Januari 2027.

### 1. Pencabutan wewenang dan terminasi sesi

- Putuskan Nomor segera mencabut wewenang operasional sesi di server: mengambil pekerjaan, membaca data tamu, memperoleh izin kirim, atau memulai upaya baru. Worker tidak boleh melanjutkan dari salinan antrean atau data yang tersimpan lokal. Akhiri Pilot melakukan hal yang sama dan membatalkan seluruh sisa antrean. Permintaan kirim yang sudah berjalan tetap dapat selesai.
- Pengiriman memakai pemeriksaan server per upaya, bukan izin di muka untuk satu batch. Pemeriksaan terakhir harus menolak sesi yang telah dicabut; pencabutan tidak menunggu VPS online atau mengirim konfirmasi.
- Worker tetap menggunakan koneksi keluar. Jalur terminasi khusus mengenali kredensial sesi lama hanya untuk menerima perintah logout/pembersihan dan mengirim konfirmasi untuk sesi tersebut, maksimal 15 menit sejak pencabutan. Jalur ini tidak memberikan akses pekerjaan, pesan, data tamu, pairing, atau hak memperpanjang kredensial. Tidak diperlukan endpoint masuk di VPS.
- Perintah terminasi dan konfirmasinya dapat dicoba ulang secara idempoten selama jendela tersebut. Konfirmasi mengacu pada identitas sesi lama dan versi perintah yang benar, sehingga pengulangan atau respons sesi lain tidak mengubah status sesi baru.
- Pencabutan wewenang, logout WhatsApp, dan penghapusan sesi lokal dicatat sebagai hasil terpisah. Worker hanya mengonfirmasi pembersihan setelah penyimpanan sesi benar-benar dihapus; konfirmasi logout saja tidak cukup. Bukti berhasil yang sudah diterima tetap disimpan.
- Jika VPS tidak tersedia, terminasi gagal, atau batas waktu habis tanpa konfirmasi, hasil yang belum terbukti tetap tertunda. Dashboard menampilkan pembersihan tertunda beserta petunjuk melepas perangkat tertaut. Konfirmasi yang belum diterima tidak diasumsikan berhasil; rekonsiliasi berikutnya menggunakan prosedur pemeliharaan yang disetujui pemilik tanpa menghidupkan kembali hak kirim sesi lama.

### 2. Wewenang pemilik dan pemeriksaan sebelum kirim

- Identitas pemilik adalah `invitations.owner_id` yang sama dengan pengguna terautentikasi. Pemeriksaan berlaku di Server Action, API, dan kebijakan database; menyembunyikan tombol saja tidak cukup. Helper `getMembership()` yang dapat memberi peran owner sintetis serta `public.is_owner()` yang juga mengizinkan superadmin tidak boleh menjadi dasar otorisasi sumber daya pilot.
- Kontrol khusus pemilik mencakup melihat QR; menghubungkan, mengganti, atau memutuskan pengirim; memulai, melanjutkan, menjeda, dan membatalkan antrean; mengakhiri pilot; menyelesaikan konflik nomor; meninjau dan melepas penahanan; meminta kirim ulang; mencatat izin, penolakan, atau Dikonfirmasi pemilik. Admin platform, editor, viewer, dan anggota lain tidak mendapat wewenang tersebut. Tidak ada kontrol untuk memulihkan izin yang telah dicabut selama pilot.
- Penerimaan STOP/BERHENTI oleh worker boleh mencabut izin secara otomatis melalui jalur terbatas untuk sesi terkait, tetapi tidak boleh membuat izin baru atau melepas penahanan. Persetujuan tidak dapat diperoleh hanya dari daftar tamu atau tindakan editor.
- Setiap API dashboard memverifikasi pengguna dan pemilik secara eksplisit. QR hanya dapat dibaca pemilik, berumur pendek, dan tidak ditulis ke log. Kredensial worker disimpan dalam bentuk hash di server, dibatasi pada undangan, pemilik, dan sesi pengirim; VPS tidak memegang kunci service-role Supabase.
- Sebelum setiap upaya, server memeriksa ulang pemilik, wewenang dan versi sesi, status pilot/antrean, keberadaan tamu, persetujuan terkini, pencabutan per nomor, serta konflik dan riwayat pengiriman. Perubahan pemilik membatalkan wewenang sesi lama.
- Isi yang disetujui mencakup semua input pembentuk pesan dan tautan: template, gelar/sapaan, nama, nomor, kursi, kategori, acara yang diikuti dan judulnya, nama panggilan mempelai, serta slug/tujuan tautan. Perubahan input tersebut oleh siapa pun menahan pekerjaan terkait untuk ditinjau ulang oleh pemilik; hasil render lama tidak dipakai diam-diam.
- Jika nomor tamu berubah, normalisasi, pencabutan izin, dan konflik dievaluasi kembali. Nomor baru yang telah mencabut izin membatalkan pekerjaan; nomor yang bentrok atau berubah menahannya untuk ditinjau. Persetujuan pada nomor lama tidak otomatis dipindahkan ke nomor baru.
- Pengiriman hanya boleh berlangsung ketika `invitations.status = 'active'` dan `deleted_at IS NULL`. Undangan draft, archived, atau terhapus menghentikan pengiriman; mengaktifkannya kembali tetap memerlukan peninjauan dan Lanjutkan oleh pemilik.

### 3. Bukti WhatsApp terpisah dari status lama

- Setiap Upaya Pengiriman Pesan Undangan memiliki identitas, riwayat, dan hasilnya sendiri. Bukti WhatsApp disimpan per upaya, terpisah dari `guests.delivery` dan `guests.sent_at`. Catatan Dikonfirmasi pemilik, akses tautan, status antrean, dan hasil belum diketahui juga tidak saling menggantikan.
- Alur lama `/api/track` dapat mengisi status dibuka dan `sent_at`, trigger `guests_preserve_delivery` mempertahankan status tersebut, sedangkan `markSent`/`bulkMarkSent` mencatat penandaan manual. Seluruh nilai ini adalah riwayat aplikasi lama dan tidak boleh menghasilkan bukti Terkirim, Diterima, atau Dibaca dari WhatsApp.
- Tamu dengan riwayat terkirim manual maupun dibuka tanpa bukti WhatsApp ditahan sampai ditinjau pemilik. Peninjauan mencatat keputusan dan alasannya; pemeriksaan percakapan menghasilkan Dikonfirmasi pemilik. Mengirim lagi memerlukan permintaan kirim ulang eksplisit dan tetap tunduk pada izin, STOP, serta pemeriksaan konflik.
- Mode Sebar Cepat berbasis wa.me tetap memiliki penandaan manualnya sendiri. Penandaan baru pada tamu yang sedang antre menahan pekerjaan pilot terkait untuk ditinjau; penandaan tersebut tidak dipakai sebagai konfirmasi WhatsApp atau alasan mengirim ulang otomatis.
- Kirim ulang membuat upaya baru dengan hubungan ke upaya sebelumnya, identitas pengirim, nomor tujuan, dan isi yang digunakan. Riwayat serta bukti upaya lama tidak ditimpa.
- Pemetaan bukti status dan identitas pesan diverifikasi terhadap versi Baileys yang dipasang. Keberhasilan pemanggilan fungsi kirim atau masuk antrean saja tidak dianggap Terkirim; bukti dari pesan, sesi, atau upaya lain tidak boleh menaikkan status upaya ini.

### 4. Pergantian pengirim dan pencegahan duplikasi lintas batch

- Setiap sesi pengirim memiliki identitas serta versi unik. Dashboard menampilkan nomor WhatsApp yang benar-benar terhubung setelah pemindaian QR agar diverifikasi pemilik sebelum dipakai. Hanya satu sesi yang boleh memiliki wewenang operasional aktif untuk undangan pilot.
- Antrean menautkan pekerjaan ke versi data yang ditinjau dan sesi yang disetujui. Setiap upaya yang sudah dimulai menyimpan identitas sesi serta nomor pengirim asal secara tetap, termasuk upaya dengan hasil belum diketahui.
- Putuskan Nomor mempertahankan sisa antrean dalam keadaan ditahan; Akhiri Pilot membatalkannya. Sesi baru, termasuk sambungan baru ke nomor yang sama, tidak otomatis mengambil alih pekerjaan sesi lama.
- Pairing pengganti ditahan selama logout atau pembersihan sesi lama belum terkonfirmasi. Petunjuk melepas perangkat tertaut tetap ditampilkan saat tertunda; pencatatan bahwa perangkat telah dilepas bukan bukti berkas sesi VPS telah dihapus.
- Setelah sesi lama selesai diterminasi, pemilik dapat menghubungkan pengirim pengganti, memverifikasi nomornya, lalu meninjau ulang penerima, izin, isi, tautan, dan riwayat sisa antrean sebelum menekan Lanjutkan. Pemindahan pekerjaan yang belum dimulai dicatat; identitas upaya lama tidak diganti.
- Upaya yang hasilnya belum diketahui tetap ditahan pada pengirim asal dan tidak ikut dipindahkan untuk dikirim ulang. Jika pemilik meminta kirim ulang dari pengirim baru, sistem mencatat upaya baru dan menampilkan risiko pesan ganda.
- Konflik dan duplikasi diperiksa terhadap seluruh tamu pada `invitation_id` tersebut serta pekerjaan Menunggu/Sedang dikirim/Ditahan, upaya ambigu, dan riwayat terkirim atau Dikonfirmasi pemilik, termasuk data yang telah dihapus. Pemilihan subset tamu atau batch baru tidak menghindari pemeriksaan ini. Pemeriksaan dan pencadangan nomor tujuan harus atomik agar dua batch tidak sama-sama lolos.
- Memilih satu data tamu untuk menyelesaikan konflik tidak menghapus riwayat nomor tersebut atau otomatis mengizinkan kirim ulang. Nomor yang sudah antre tidak dibuatkan pekerjaan kedua; nomor dengan riwayat ambigu, terkirim, atau Dikonfirmasi pemilik memerlukan peninjauan dan permintaan kirim ulang eksplisit.
- Pencabutan izin tetap berlaku meskipun pengirim diganti. Setelah pengirim lama diputus, sistem tidak menjanjikan penerimaan otomatis STOP/BERHENTI yang dikirim ke nomor lama; pemilik harus mencatat penolakan itu melalui dashboard sebelum melanjutkan pengiriman terkait.

### 5. Cakupan undangan dan identitas nomor kanonis

- Cakupan pilot, persetujuan, pencabutan izin, konflik, dan pencegahan duplikasi adalah `invitations.id`. `events.id` hanya membedakan subacara seperti akad/resepsi dan tidak memisahkan izin kirim. STOP untuk tamu akad juga menutup pengiriman ke nomor yang sama untuk resepsi dalam undangan tersebut.
- Identitas penerima adalah pasangan `(invitation_id, nomor_kanonis)`. Catatan izin dan pencabutannya tetap dapat ditemukan setelah data tamu dihapus, diimpor ulang, atau pengirim diganti. Persetujuan dari undangan lain tidak otomatis berlaku.
- Pilot membatasi tujuan pada nomor seluler Indonesia. Bentuk masukan yang diterima adalah `08...`, `628...`, atau `+628...`; hasil kanonis berupa digit `628...` tanpa tanda plus atau pemisah. Masukan internasional non-Indonesia ditolak dengan penjelasan dan tidak ditebak negaranya.
- Satu aturan normalisasi dipakai di impor, edit, peninjauan data lama, pemeriksaan konflik, antrean, dispatch, dan pencocokan pencabutan izin. Hapus spasi serta pemisah `-`, `(`, `)`, dan `.`; hapus karakter format tak terlihat U+200B, U+200E, U+200F, U+202A–U+202E, U+2066–U+2069, dan U+FEFF. Karakter lain di luar digit ASCII dan satu plus di awal ditolak.
- Ubah awalan `08` menjadi `628`, lepaskan satu plus pada `+628`, dan pertahankan `628`. Untuk validasi format aplikasi pilot, hasil wajib 9–15 digit dan berawalan `628`; format ini tidak membuktikan nomor terdaftar di WhatsApp atau memiliki persetujuan.
- Bentuk salah seperti `+62 0812...` atau `620812...` ditolak untuk diperbaiki pemilik, bukan dibetulkan diam-diam atau diperlakukan sebagai nomor baru. Data lama yang tidak lolos validasi ditahan dan tidak boleh melewati pemeriksaan duplikasi. Bentuk asli boleh ditampilkan untuk koreksi, tetapi identitas dan pencocokan selalu memakai hasil kanonis yang tervalidasi.
- Pencocokan STOP/BERHENTI memetakan identitas pengirim pesan masuk ke nomor kanonis yang sama, termasuk bila identitas WhatsApp berupa LID. Identitas yang belum terpetakan menahan kelanjutan antrean untuk diperiksa, bukan mengabaikan penolakan atau menebak nomornya. Pesan penolakan yang diterima dari masa offline diproses sebelum antrean boleh dilanjutkan.
- Penahanan STOP yang belum terurai dari sesi lama tetap berlaku pada sesi pengganti. Token sesi baru tidak dapat menyelesaikan identitas sesi lama, sedangkan token yang dicabut hanya memiliki jalur terminasi. Versi pilot ini belum menyediakan perintah maintenance untuk kasus tersebut. Penanganannya memerlukan perubahan maintenance terpisah yang disetujui pemilik, berdasarkan bukti identitas yang pasti, mempertahankan penolakan nomor, dan mencatat audit; tanpa bukti yang cukup, pengiriman tetap ditahan. Prosedur pemeriksaan tercatat dalam [panduan worker](../workers/whatsapp/README.md#stop-belum-terurai-setelah-sesi-dicabut).

## Status keputusan dan implementasi

Keputusan Q19–Q21 telah disetujui pengguna: pemisahan bukti status, perilaku antrean dan pencabutan persetujuan per nomor, serta pengelolaan sesi selama dan setelah pilot. Pada 1 Januari 2027, pengguna meminta kelima kontrak hasil review dirapikan, kemudian menyetujui implementasi sesuai dokumen tersebut. Tidak ada keputusan produk lain yang sedang menunggu jawaban.

Validasi lokal terakhir alur utama baru pada 2 Januari 2027 mencatat `npm test` penuh lulus dengan 284 tes dalam 64 suite, `npm run lint` penuh lulus, serta `npm run build` lulus sampai kompilasi, pemeriksaan TypeScript, dan pembuatan halaman statis selesai; ketiganya exit 0. Tiga tes SSR dan `tsc --noEmit` juga lulus. Review ulang `antigravity/gemini-4-neon`, dengan model yang dijalankan `gemini-4-neon-high`, menyatakan keenam temuan kode produksi telah diselesaikan tanpa cacat produksi tersisa dalam cakupan review.

Pada 2 Januari 2027, `npm run db:migrate` menerapkan migrasi tambahan `20270102010000_whatsapp_direct_send`; total 19 migrasi selesai. Verifikasi awal mencatat 170/171 karena ekspektasi jumlah policy pada harness keliru menyertakan tabel internal `wa_send_requests`, yang memang tanpa policy. Setelah harness diperbaiki, `npm run db:verify:remote` lulus 172/172. Fixture transaksi membuktikan `wa_send` hanya memulai penerima yang dipilih, pengulangan sesudah Jeda tetap dijeda tanpa pekerjaan tambahan, serta pembatasan grants RPC dan pemilik. Rollback dan pemeriksaan sisa data lulus: satu upaya serta dua pekerjaan nyata tetap tidak berubah, dan `wa_send_requests` kembali kosong. Tidak ada pesan nyata yang dikirim oleh pemeriksaan tersebut.

Deployment aplikasi alur baru pada 2 Januari 2027 WIB berhasil: commit `c80a2f24636e6ff88ea76b56a306d37da3f42a66` telah didorong ke `main`, dan Vercel `dpl_BUWEp4j7VrrNzjsfoVBjmPmKkYsf` berstatus READY dengan SHA yang sama, target production, serta `aliasAssigned=true` untuk `vowed.web.id` dan `www.vowed.web.id`. Smoke test dari VPS pada alias produksi lulus 4/4: API pemilik tanpa autentikasi 401 `unauthorized`, worker tanpa token 401 `invalid_token`, token acak baru yang tidak dikenal 409 `unauthorized`, dan dashboard tanpa autentikasi 307 ke login; semuanya `no-store`. Worker active/running, `NRestarts=0`, `MemoryCurrent=60256256` byte. Database mencatat sesi active, koneksi open, antrean running, pengirim terverifikasi, rekonsiliasi offline siap, serta heartbeat dan lease baru. Pekerjaan tetap satu cancelled dan satu sent; satu upaya sent memiliki bukti Diterima, tanpa bukti Dibaca atau konfirmasi pemilik; `wa_send_requests=0`. Tidak ada pesan nyata tambahan: satu bukti Terkirim dan Diterima berasal dari alur sebelumnya. Uji nyata `wa_send` dan STOP/BERHENTI masih menunggu. Checkpoint deployment dan operasi terdahulu di bawah tetap bersifat historis.

Implementasi mencakup dashboard pemilik, API pemilik dan worker, migrasi penyimpanan pilot, serta worker Baileys untuk VPS. Antrean persisten memakai PostgreSQL di Supabase, tanpa Redis tambahan. Upstash Redis yang sudah ada tetap digunakan untuk pembatasan permintaan aplikasi.

API pemilik mengautentikasi pengguna melalui SSR dan memeriksa `invitations.owner_id` yang sebenarnya sebelum memanggil RPC `wa_owner(p_owner_id,p_invitation,p_action,p_input)`. RPC ini hanya dapat dipanggil dengan role `service_role` dari server aplikasi dan memeriksa kepemilikan kembali di database. Worker VPS memakai token terbatas pada sesi yang disimpan sebagai hash di server; kunci service-role Supabase tidak diberikan ke VPS.

Kode lokal menempatkan snapshot pesan dan pemeriksaan terakhir di server, menyimpan bukti WhatsApp per upaya, dan memerlukan permintaan eksplisit untuk kirim ulang. Penanganan STOP/BERHENTI dan pemisahan pencabutan wewenang, logout, serta pembersihan sesi mengikuti kontrak di atas. Petunjuk pengoperasian worker dan persiapan VPS berada dalam [panduan worker WhatsApp](../workers/whatsapp/README.md).

Pemeriksaan lokal pada 1 Januari 2027 selesai dengan hasil berikut:

| Pemeriksaan | Hasil |
| --- | --- |
| Aplikasi: `npm test` | 255 tes lulus, 63 suite, tanpa tes yang dilewati |
| Aplikasi: `npm run lint` | Lulus |
| Aplikasi: `npm run build` | Lulus, termasuk pemeriksaan TypeScript dan route WhatsApp |
| Worker: `npm test` | 35 tes lulus |
| Worker: `npm run check` | Lulus |

Pengujian integrasi database memakai PostgreSQL tertanam melalui PGlite; 14 hasil uji lulus dan termasuk dalam total tes aplikasi. Pengujian ini berjalan serial, sehingga belum membuktikan ketahanan dua transaksi yang benar-benar bersamaan. Tes worker memakai bukti simulasi serta smoke test SQLite/socket tanpa koneksi WhatsApp; hasilnya belum membuktikan pemetaan ACK pada layanan WhatsApp nyata atau ketahanan koneksi yang bertahan lama.

Migrasi production `20270101020000_whatsapp_pilot` telah diterapkan dengan `npm run db:migrate`; 17 migrasi sebelumnya cocok dengan checksum lokal dan total 18 migrasi tercatat selesai. Tidak dilakukan reset atau pengisian ulang database. Worker telah dipasang di VPS dengan pengguna `undangan-wa`, penyimpanan privat, batas memori 384 MiB, serta namespace log khusus dengan retensi tujuh hari dan batas penyimpanan 32 MiB. Pemeriksaan sintaks, 35 tes worker sebagai pengguna tersebut, dan verifikasi unit systemd lulus di Linux. Pada 2 Januari 2027 WIB, konfigurasi serta token sesi pemilik dipasang dan tepat satu instance systemd diaktifkan. Pada pemeriksaan awal aktivasi itu, nomor WhatsApp belum selesai dipasangkan atau diverifikasi; perkembangan sesudahnya dicatat di bawah.

Verifikasi database produksi melalui `npm run db:verify:remote` lulus 149 dari 149 pemeriksaan, tanpa kegagalan. Pemeriksaan mencakup batas akses pemilik, editor, dan viewer; grants dan RLS; persetujuan dan STOP; idempotensi dan pencegahan pesan ganda; bukti ACK dan hasil belum diketahui; serta konfirmasi logout dan pembersihan sesi yang terpisah. Rollback dan pemeriksaan sisa data juga lulus: seluruh data uji dibatalkan dan jumlah akun autentikasi kembali seperti sebelum pengujian. Hasil ini belum membuktikan pengiriman melalui WhatsApp nyata.

Pada 2 Januari 2027 WIB, deployment fitur awal Vercel `dpl_FCbScxNzmygT94Aiz25iU6c5gnqp` berstatus READY untuk commit `0ddc76fafadee3c7030e2509265f9bdecd473279`. SHA diperiksa melalui API Vercel; alias produksi mencakup `vowed.web.id` dan `www.vowed.web.id`. Pemeriksaan HTTP pada deployment tersebut lulus 4 dari 4: API pemilik tanpa autentikasi mengembalikan 401, worker tanpa token 401, worker dengan token acak yang tidak dikenal 409 `unauthorized`, dan dashboard mengarahkan ke login dengan 307. Seluruh respons API yang diperiksa memakai `Cache-Control: no-store`.

Deployment UI berikutnya pada 2 Januari 2027 WIB adalah `dpl_HNXcMrgtH9u1S9kx7FWEm6he1crK`, berstatus READY pada commit `6158ebea6b51f3a8df8c38d4f51f2711b65ccd4c` dengan alias `vowed.web.id`. Lint dan build beserta pemeriksaan TypeScript terbaru lulus. Hasil empat pemeriksaan HTTP di atas tetap merupakan bukti deployment fitur awal; belum ada catatan bahwa keempatnya diulang pada deployment UI ini.

Pemeriksaan HTTP kemudian diulang dari VPS pada 2 Januari 2027 WIB terhadap deployment READY `dpl_GrFrCUBfJjVEaoem2Vdm5iccjyim`, commit `69970b2fa105cd15a7fd2182122158f14691357a`. Empat pemeriksaan lulus: API pemilik tanpa autentikasi mengembalikan 401 `unauthorized`, worker tanpa token 401 `invalid_token`, worker dengan token acak yang tidak dikenal 409 `unauthorized`, serta dashboard tanpa autentikasi mengarahkan ke login dengan 307. Keempat respons memakai `Cache-Control: no-store`.

Pilot yang dipilih pemilik adalah undangan `andy-ridha`. Token diberikan secara terlindung dan hash-nya cocok dengan sesi aktif milik pemilik sebenarnya, dengan antrean dijeda. Berkas env dibuat secara eksklusif tanpa mengikuti symlink, dimiliki `root:undangan-wa` dengan mode `0640`; token dikirim melalui stdin SSH dan disimpan sebagai milik `undangan-wa` dengan mode `0600`. Tepat satu instance worker berstatus enabled dan active/running, `NRestarts=0`, serta mencatat `worker_started`. Database mencatat `first_polled_at` dan heartbeat. Pada pemeriksaan awal aktivasi, QR masih berlaku dan koneksi berstatus `connecting`; pengirim saat itu belum terhubung atau diverifikasi, `offline_ready=false`, dengan 0 pekerjaan serta 0 upaya pengiriman.

Pemeriksaan database berikutnya pada 2 Januari 2027 WIB menunjukkan pairing dan verifikasi nomor secara eksplisit oleh pemilik telah selesai: `connection=open`, `sender_verified=true`, nilai `verified_phone` cocok dengan nomor yang terhubung, `offline_ready=true`, dan heartbeat masih baru. Rekonsiliasi offline selesai. Pada checkpoint sebelum uji internal ini, antrean tetap dijeda (`queue_state=paused`) dengan `total_jobs=0` dan `total_attempts=0`. Status tersambung, verifikasi pemilik, dan rekonsiliasi awal ini belum membuktikan pengiriman, ACK, atau pemrosesan STOP nyata.

Sesudah verifikasi pengirim, satu restart terkontrol dilakukan pada satu-satunya worker melalui systemd ketika antrean dijeda, belum ada upaya, dan tidak ada pekerjaan yang sedang dikirim. PID berubah dan unit kembali aktif. Pemeriksaan database sesudah restart menunjukkan `connection=open`, `sender_verified=true`, `offline_ready=true`, heartbeat baru, dan antrean tetap dijeda. Docker dan Caddy tetap aktif. Hasil ini membuktikan pemulihan restart proses pada kondisi tersebut; crash saat kirim, reboot VPS, putus koneksi lama, sesi kedaluwarsa, serta logout/pembersihan belum diuji melalui langkah ini.

Pada checkpoint awal uji internal sebelum penyederhanaan alur, masih pada 2 Januari 2027 WIB, satu penerima berizin telah disiapkan dan satu pekerjaan tertahan dengan alasan `legacy_review`, akibat riwayat penandaan terkirim manual beserta waktu terkirim dan pembukaan tautan. Pada checkpoint tersebut belum ada upaya worker. Riwayat ini tetap dipertahankan; alur baru menyatukan peninjauan percakapan, persetujuan eksplisit kirim ulang beserta alasan, dan tindakan kirim dalam formulir utama. Pemeriksaan izin serta konflik tetap berlaku. Penahanan dan riwayat aplikasi lama sendiri tidak membuktikan pesan sudah terkirim melalui WhatsApp.

Checkpoint produksi berikutnya mencatat satu pengiriman nyata melalui alur pemilik sebelumnya. Audit pada 2 Januari 2027 WIB mencatat permintaan kirim ulang pukul 02.16.45, kelanjutan antrean pukul 02.17.00, dispatch pukul 02.17.07, dan bukti WhatsApp pukul 02.17.17. Pekerjaan lama dibatalkan dengan alasan `explicit_resend_requested`; pekerjaan penggantinya berstatus `sent` dengan `explicit_resend=true`. Terdapat satu upaya berstatus `sent` dengan `sent_at` dan `delivered_at` terisi, sedangkan `read_at` serta `confirmed_at` belum terisi. Bukti ini mendukung status Terkirim dan Diterima, belum Dibaca atau Dikonfirmasi pemilik. Pada pemeriksaan tersebut antrean `running`, koneksi `open`, pengirim terverifikasi, `offline_ready=true`, dan heartbeat baru; dua pekerjaan mencakup pekerjaan lama yang dibatalkan beserta penggantinya. Uji STOP/BERHENTI masih menunggu. Hasil ini tidak memvalidasi RPC `wa_send` yang sedang dikembangkan.

Cuplikan memori aktivasi awal sebelum pairing adalah `MemoryCurrent=93782016` byte (sekitar 89,4 MiB) dan `MemoryPeak=105000960` byte (sekitar 100,1 MiB), dengan batas tetap 384 MiB. Docker dan Caddy tetap aktif saat itu. Angka tersebut belum membuktikan kapasitas pengiriman atau ketahanan di bawah beban.

Dashboard menyediakan tombol terpisah untuk menyalin ID sesi dan token; token hanya tersedia di memori halaman saat penyiapan. Jika token hilang pada sesi lain yang belum pernah digunakan worker, pemilik membatalkan penyiapan tersebut lalu membuat sesi baru. Sesi pilot yang telah mencatat polling worker tidak termasuk penyiapan belum digunakan. Uji nyata alur satu tombol, bukti Dibaca bila tersedia, balasan STOP/BERHENTI, sisa pengujian ketahanan koneksi/proses, pemeriksaan kuota dan biaya, serta validasi kapasitas masih harus diselesaikan sebelum mengirim ke tamu. Target anggaran nol dan 300 nomor unik per hari tetap merupakan sasaran dan asumsi kapasitas, bukan hasil yang sudah dibuktikan atau batas aman terhadap pemblokiran.

## Catatan teknis yang membatasi desain

- Dashboard dan API tetap memakai fungsi serverless di Vercel. Proses Baileys persisten berjalan sebagai satu worker terpisah di VPS memakai sesi yang telah dibuat pemilik. Pairing awal, verifikasi nomor pengirim oleh pemilik, dan rekonsiliasi offline selesai. Keadaan antrean pada tiap tahap dicatat sebagai checkpoint di atas.
- Supabase menyimpan data pilot dan antrean persisten dalam PostgreSQL. Implementasi ini tidak menambah Redis untuk antrean; Upstash Redis yang sudah ada dipakai melalui REST untuk pembatasan permintaan.
- Worker menghubungi layanan aplikasi melalui koneksi keluar. Proses Baileys tidak perlu diekspos langsung ke internet. Polling, heartbeat API, dan pemulihan satu restart proses saat antrean dijeda sudah terverifikasi; ketahanan pada gangguan lain, pemakaian kuota layanan, dan penyimpanan persisten masih perlu diuji selama pengujian internal di VPS.
- Pemeriksaan akses dan kebijakan database harus mengikuti pemilik sebenarnya pada kontrak 2, termasuk untuk Lanjutkan, Kirim ulang, dan pencatatan izin. Hak akses admin atau anggota undangan tidak memberi wewenang operasional pilot.
- Worker di VPS menggunakan kredensial yang dapat dicabut dan dibatasi pada undangan serta pengirim yang diizinkan; tidak menggunakan kunci service-role Supabase. Data sesi pengirim dilindungi di VPS selama pilot, terpisah dari data tamu yang bisa diakses anggota undangan. Pencabutan akses tidak dianggap sebagai bukti logout atau pembersihan sesi.
- Sebelum upaya kirim, server memeriksa wewenang pengirim, data tamu, dan persetujuan yang berlaku menurut kontrak 2. Pencabutan persetujuan dikenali menurut nomor kanonis dan `invitation_id`, meskipun data tamu lama dihapus atau diimpor ulang.
- Antrean persisten dan pencegahan duplikasi mengurangi kemungkinan pengiriman ganda, tetapi tidak menjamin satu pesan pasti terkirim tepat satu kali. Hasil yang belum diketahui tetap membutuhkan pemeriksaan pemilik.
- Status terkirim pada alur wa.me saat ini merupakan penandaan aplikasi, bukan konfirmasi pesan diterima di perangkat tamu.
- Jeda pengiriman, variasi kata, pemeriksaan pendaftaran nomor, dan angka pemanasan tidak memberikan jaminan bebas pembatasan akun. Pemeriksaan pendaftaran nomor juga bukan bukti persetujuan.

## Kriteria penerimaan implementasi sebelum pilot ke tamu

- Uji transaksi Kirim undangan melalui `wa_send`: pemilik sebenarnya dan role server wajib sesuai; sesi, pengirim terverifikasi, serta fingerprint harus terkini; kegagalan membatalkan seluruh perubahan; pekerjaan tertunda di luar pilihan menghalangi kelanjutan. Pengulangan identitas permintaan harus mengembalikan hasil lama tanpa membuat pekerjaan atau melanjutkan antrean lagi, termasuk sesudah Jeda.
- Uji peninjauan riwayat di formulir utama: persetujuan kirim ulang dan alasan wajib untuk riwayat terkait; pilihan tamu tidak otomatis dianggap izin atau permintaan kirim ulang. Hasil belum diketahui tetap tidak diulang otomatis; STOP dan perubahan data tetap menghalangi tindakan yang tidak lagi sah.
- Uji semua kontrol pemilik melalui UI, Server Action, API, dan kebijakan database: superadmin, editor, viewer, serta pengguna lain harus ditolak. Perubahan pemilik, input pembentuk pesan/tautan, nomor, status undangan, atau persetujuan harus membatalkan atau menahan pekerjaan sesuai kontraknya.
- Uji pencabutan saat VPS online dan offline. Hak operasional langsung ditolak; jalur terminasi hanya melayani sesi terkait selama jendela terbatas, menerima konfirmasi ulang secara idempoten, dan menampilkan hasil logout/pembersihan masing-masing tanpa mengklaim sukses dari ketiadaan respons.
- Uji pembukaan tautan, trigger lama, Mode Sebar Cepat, markSent/bulkMarkSent, dan Dikonfirmasi pemilik: semuanya tidak boleh menciptakan bukti WhatsApp. Riwayat lama terkirim manual atau dibuka tanpa bukti tetap ditahan sampai ditinjau.
- Uji dua batch bersamaan dan dua data tamu bernomor sama dengan format berbeda: hanya satu pekerjaan yang dapat memperoleh hak mengirim ke nomor tersebut. Ganti pengirim tidak otomatis melanjutkan pekerjaan lama atau menimpa identitas upaya terdahulu; pairing tertahan bila terminasi lama belum selesai.
- Catat transisi Menunggu ke Sedang dikirim secara persisten dan atomik sebelum memanggil pengiriman. Crash atau putus koneksi setelah transisi tanpa bukti hasil harus menghasilkan Hasil pengiriman belum diketahui, bukan pengulangan otomatis. Pakai penguncian agar hanya satu worker yang dapat mengoperasikan sesi yang sama.
- Uji STOP/BERHENTI dengan variasi huruf besar/kecil dan spasi, teks biasa maupun balasan kutipan, identitas nomor maupun LID, serta pesan yang diterima saat offline. Seluruh data bernomor sama pada satu undangan, termasuk subacara berbeda dan hasil hapus/impor ulang, harus tetap tersupresi; tanda baca sederhana di sekitar kata perintah tidak menghilangkan pencabutan.
- Uji normalisasi yang sama pada seluruh pintu masuk: `081234567890`, `6281234567890`, dan `+62 812-3456-7890` menghasilkan identitas yang sama; `+62 081234567890`, nomor negara lain, dan masukan invalid ditolak untuk dikoreksi.
- Gunakan penyimpanan sesi yang atomik dan terlindung di bawah pengguna OS dengan hak minimum. Terapkan batas memori, pembatasan sinkronisasi riwayat, dan rotasi log pada VPS bersama. Uji dengan nomor internal serta koneksi yang bertahan lama sambil mengukur dampak pada layanan yang sudah ada dan pemakaian kuota layanan sebelum mengirim ke tamu.

## Pemeriksaan VPS pada 1 Januari 2027

Pemeriksaan awal ini hanya membaca keadaan server, dilakukan sekitar pukul 20.41 WIB, sebelum pemasangan worker yang dicatat pada bagian status implementasi. Pada pemeriksaan awal tidak ada instalasi, perubahan konfigurasi, restart layanan, atau deployment aplikasi. Angka penggunaan sumber daya merupakan cuplikan saat pemeriksaan.

- VPS `100.69.24.32`, hostname `VM-2-245-ubuntu`, online di Tailscale. Koneksi menggunakan relay Singapura dengan latensi sekitar 28–37 ms; koneksi langsung belum terbentuk.
- Port SSH 22 dapat dijangkau. Login SSH sebagai `root` berhasil setelah pengguna menyelesaikan verifikasi akun Tailscale tambahan. Konfigurasi SSH dan kunci host yang sudah dikenal tersedia pada komputer operator; isi kunci privat tidak dibaca atau dicetak.
- Sistem operasi Ubuntu 24.04.5 LTS, arsitektur x86_64, virtualisasi KVM, dengan 2 vCPU. Uptime sekitar 28 hari dan load average `0.22, 0.20, 0.25`.
- RAM total 3.659 MiB, dengan sekitar 759 MiB tersedia. Swap total 5.499 MiB, dengan sekitar 2.859 MiB terpakai. Sampel lanjutan menunjukkan sedikit aktivitas swap-in dan CPU 88–97% idle; ini belum membuktikan perilaku saat beban puncak atau adanya thrashing.
- Filesystem root ext4 berkapasitas sekitar 59 GB: 46 GB terpakai, 12 GB tersedia, dan utilisasi 80% menurut keluaran pemeriksaan.
- Runtime yang terpasang: Node.js 22.24.0, npm 10.9.9, Docker 29.1.3, dan Python 3.12.3.
- systemd berjalan; Docker, Caddy, dan `pm2-ubuntu` aktif untuk dijalankan saat boot. Delapan container sudah berjalan untuk beberapa aplikasi dan database PostgreSQL. Container tersebut memakai kebijakan restart `unless-stopped` dan penyimpanan yang di-mount. Penyimpanan serta pengelolaan proses khusus worker pilot belum dibuat.
- Tidak ditemukan nama layanan systemd yang cocok dengan Baileys, WhatsApp, atau undangan. Pemeriksaan nama layanan ini tidak membuktikan tidak adanya integrasi di lokasi lain.
- Akses HTTPS keluar berhasil dengan verifikasi TLS: `web.whatsapp.com` merespons HTTP 302; registry npm, halaman utama Vercel, dan halaman utama Supabase merespons HTTP 200. Pemeriksaan ini belum memverifikasi sesi WebSocket WhatsApp, endpoint serta autentikasi proyek, atau koneksi yang bertahan lama.

Kesimpulan awal: VPS dapat diakses dan memiliki prasyarat runtime dasar untuk mencoba pilot satu nomor. Kesiapan operasional dan asumsi kapasitas 300 nomor unik per hari belum terbukti. Ruang RAM yang tersisa menjadi perhatian utama karena server dipakai bersama layanan yang sudah ada. Sebelum mengirim ke tamu, implementasi perlu mengukur penggunaan memori worker, pemulihan proses, dan koneksi WhatsApp tanpa mengganggu layanan tersebut. Biaya tambahan belum dapat dipastikan dari pemeriksaan teknis ini.

Rujukan: [ketentuan WhatsApp Business](https://business.whatsapp.com/policy), [panduan produksi Baileys](https://baileys.wiki/production), dan [panduan koneksi Baileys](https://baileys.wiki/features/connecting).
