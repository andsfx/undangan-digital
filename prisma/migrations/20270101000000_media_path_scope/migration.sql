-- Referensi aset privat harus tetap berada dalam folder undangan pemiliknya.
-- NOT VALID mempertahankan baris lama tanpa menghapus data atau objek Storage;
-- INSERT/UPDATE baru langsung diperiksa. Loader mengabaikan referensi lama yang
-- tidak valid. Setelah audit/perbaikan data lama, VALIDATE CONSTRAINT dapat
-- dijalankan terpisah tanpa mengubah aturan penulisan.
alter table public.media
  add constraint media_storage_path_scope check (
    split_part(storage_path, '/', 1) = invitation_id::text
    and storage_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(/[A-Za-z0-9._-]+)+$'
    and storage_path !~ '(^|/)[.]{1,2}(/|$)'
  ) not valid;

alter table public.invitation_settings
  add constraint invitation_settings_music_path_scope check (
    music_track_path is null or (
      split_part(music_track_path, '/', 1) = invitation_id::text
      and music_track_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/music/[A-Za-z0-9._-]+$'
      and split_part(music_track_path, '/', 3) not in ('.', '..')
    )
  ) not valid;
