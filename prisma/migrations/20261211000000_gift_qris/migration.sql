-- 20261211000000_gift_qris
-- Gambar QRIS (QR pembayaran) disimpan sebagai path objek di bucket
-- `invitation-media`, folder {invitation_id}/qris. Signed URL dibuat saat
-- halaman undangan dirender, sama seperti media galeri.

alter table gifts
  add column if not exists qris_path text;
