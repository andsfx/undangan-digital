-- 20261027000001_storage
-- Sumber: Skema Database.md §6. Dokumen hanya menuliskan tabel policy, bukan SQL;
-- ini implementasi literal dari tabel tersebut.
--   covers            : public read (OG image), write oleh member (editor)
--   invitation-media  : read oleh member, write oleh editor
-- Path: {invitation_id}/{file}. Folder pertama = invitation_id.

insert into storage.buckets (id, name, public)
values ('invitation-media', 'invitation-media', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('covers', 'covers', true)
on conflict (id) do nothing;

-- Folder pertama path disimpan sebagai uuid invitation_id. Kalau bukan uuid,
-- kembalikan null supaya policy menolak, bukan error 500.
create or replace function public.path_invitation_id(p_name text)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
begin
  return ((storage.foldername(p_name))[1])::uuid;
exception when others then
  return null;
end;
$$;

-- RLS pada storage.objects sudah aktif di Supabase. Role `postgres` bukan owner
-- tabel ini, sehingga ALTER TABLE ... ENABLE ROW LEVEL SECURITY gagal 42501.
-- Jangan menambahkan baris itu kembali.

-- ---------- covers ----------

drop policy if exists covers_public_read on storage.objects;
create policy covers_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'covers');

drop policy if exists covers_member_insert on storage.objects;
create policy covers_member_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'covers' and public.can_edit(public.path_invitation_id(name)));

drop policy if exists covers_member_update on storage.objects;
create policy covers_member_update on storage.objects
  for update to authenticated
  using (bucket_id = 'covers' and public.can_edit(public.path_invitation_id(name)))
  with check (bucket_id = 'covers' and public.can_edit(public.path_invitation_id(name)));

drop policy if exists covers_member_delete on storage.objects;
create policy covers_member_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'covers' and public.can_edit(public.path_invitation_id(name)));

-- ---------- invitation-media ----------

drop policy if exists invitation_media_member_read on storage.objects;
create policy invitation_media_member_read on storage.objects
  for select to authenticated
  using (bucket_id = 'invitation-media' and public.is_member(public.path_invitation_id(name)));

drop policy if exists invitation_media_editor_insert on storage.objects;
create policy invitation_media_editor_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'invitation-media' and public.can_edit(public.path_invitation_id(name)));

drop policy if exists invitation_media_editor_update on storage.objects;
create policy invitation_media_editor_update on storage.objects
  for update to authenticated
  using (bucket_id = 'invitation-media' and public.can_edit(public.path_invitation_id(name)))
  with check (bucket_id = 'invitation-media' and public.can_edit(public.path_invitation_id(name)));

drop policy if exists invitation_media_editor_delete on storage.objects;
create policy invitation_media_editor_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'invitation-media' and public.can_edit(public.path_invitation_id(name)));