-- Referensi QRIS hanya boleh menunjuk folder QRIS milik undangan yang sama.
alter table gifts
  add constraint gifts_qris_path_scope check (
    qris_path is null or (
      split_part(qris_path, '/', 1) = invitation_id::text
      and qris_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/qris/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    )
  );
