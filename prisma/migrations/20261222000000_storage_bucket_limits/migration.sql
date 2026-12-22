-- 20261222000000_storage_bucket_limits
-- Batas infrastruktur Supabase Storage: mencegah klien yang memanggil Storage
-- API langsung (dengan JWT-nya) mengunggah file ratusan MB atau HTML/SVG yang
-- lolos dari validasi Server Action. Server Action tetap melakukan validasi
-- magic bytes; ini lapisan kedua di level bucket.

update storage.buckets
set
  file_size_limit = 4194304,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'covers';

update storage.buckets
set
  file_size_limit = 4194304,
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'audio/mpeg',
    'audio/mp4',
    'audio/ogg',
    'audio/wav',
    'audio/webm'
  ]
where id = 'invitation-media';
