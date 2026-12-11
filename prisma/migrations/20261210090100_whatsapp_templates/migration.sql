-- Template pesan WhatsApp disimpan per undangan supaya ikut ke semua perangkat
-- dan dibagi antar anggota tim. Kolom terpisah dari design_tokens: kolom itu
-- divalidasi sebagai token tema, bukan teks pesan.
alter table invitation_settings
  add column whatsapp_templates jsonb not null default '{}'::jsonb;
