-- Data disalin dalam satu transaksi; objek Storage disalin sebelum RPC.
create or replace function public.invitation_duplication_snapshot(p_source uuid, p_actor uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_invitation public.invitations%rowtype;
begin
  select * into v_invitation from public.invitations where id = p_source and deleted_at is null;
  if not found or not exists (
    select 1 from public.invitation_members where invitation_id = p_source and user_id = p_actor and role = 'owner'
  ) then
    raise exception 'Undangan tidak ditemukan atau izin ditolak.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'invitation', to_jsonb(v_invitation),
    'settings', (select to_jsonb(s) from public.invitation_settings s where invitation_id = p_source),
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.id) from public.events e where invitation_id = p_source), '[]'::jsonb),
    'media', coalesce((select jsonb_agg(to_jsonb(m) order by m.id) from public.media m where invitation_id = p_source), '[]'::jsonb),
    'gifts', coalesce((select jsonb_agg(to_jsonb(g) order by g.id) from public.gifts g where invitation_id = p_source), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.invitation_duplication_snapshot(uuid, uuid) from public, anon, authenticated;
grant execute on function public.invitation_duplication_snapshot(uuid, uuid) to service_role;

create or replace function public.duplicated_asset_path(p_assets jsonb, p_bucket text, p_path text, p_target uuid)
returns text
language plpgsql set search_path = ''
as $$
declare v_path text;
begin
  if p_path is null then return null; end if;
  v_path := p_assets -> p_bucket ->> p_path;
  if v_path is null or split_part(v_path, '/', 1) <> p_target::text or v_path ~ '(^|/)\.\.?(/|$)' then
    raise exception 'Asset salinan tidak valid.' using errcode = '22023';
  end if;
  return v_path;
end;
$$;
revoke all on function public.duplicated_asset_path(jsonb, text, text, uuid) from public, anon, authenticated;

create or replace function public.duplicate_invitation(
  p_source uuid, p_actor uuid, p_target uuid, p_slug text, p_snapshot jsonb, p_assets jsonb
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_row jsonb;
  v_invitation public.invitations%rowtype;
  v_settings public.invitation_settings%rowtype;
  v_event public.events%rowtype;
  v_media public.media%rowtype;
  v_gift public.gifts%rowtype;
begin
  perform 1 from public.invitations where id = p_source for update;
  if public.invitation_duplication_snapshot(p_source, p_actor) is distinct from p_snapshot then
    raise exception 'Undangan berubah selama disalin. Coba lagi.' using errcode = '40001';
  end if;
  if p_target = p_source or p_slug !~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'
    or p_slug = any(array['dashboard','login','register','reset-password','update-password','preview','auth','api','demo','admin','undangan']) then
    raise exception 'Slug salinan tidak valid.' using errcode = '22023';
  end if;
  v_invitation := jsonb_populate_record(null::public.invitations, p_snapshot -> 'invitation');
  v_invitation.id := p_target;
  v_invitation.owner_id := p_actor;
  v_invitation.slug := p_slug;
  v_invitation.status := 'draft';
  v_invitation.published_at := null;
  v_invitation.deleted_at := null;
  v_invitation.created_at := now();
  v_invitation.updated_at := now();
  v_invitation.cover_photo_path := public.duplicated_asset_path(p_assets, 'covers', v_invitation.cover_photo_path, p_target);
  insert into public.invitations select (v_invitation).*;

  -- Trigger undangan membuat settings default dan satu anggota owner.
  delete from public.invitation_settings where invitation_id = p_target;
  v_settings := jsonb_populate_record(null::public.invitation_settings, p_snapshot -> 'settings');
  v_settings.invitation_id := p_target;
  v_settings.created_at := now();
  v_settings.updated_at := now();
  v_settings.music_track_path := public.duplicated_asset_path(p_assets, 'invitation-media', v_settings.music_track_path, p_target);
  insert into public.invitation_settings select (v_settings).*;

  for v_row in select value from jsonb_array_elements(p_snapshot -> 'events') loop
    v_event := jsonb_populate_record(null::public.events, v_row);
    v_event.id := gen_random_uuid();
    v_event.invitation_id := p_target;
    v_event.created_at := now();
    v_event.updated_at := now();
    insert into public.events select (v_event).*;
  end loop;
  for v_row in select value from jsonb_array_elements(p_snapshot -> 'media') loop
    v_media := jsonb_populate_record(null::public.media, v_row);
    v_media.id := gen_random_uuid();
    v_media.invitation_id := p_target;
    v_media.created_at := now();
    v_media.storage_path := public.duplicated_asset_path(p_assets, 'invitation-media', v_media.storage_path, p_target);
    insert into public.media select (v_media).*;
  end loop;
  for v_row in select value from jsonb_array_elements(p_snapshot -> 'gifts') loop
    v_gift := jsonb_populate_record(null::public.gifts, v_row);
    v_gift.id := gen_random_uuid();
    v_gift.invitation_id := p_target;
    v_gift.created_at := now();
    v_gift.qris_path := public.duplicated_asset_path(p_assets, 'invitation-media', v_gift.qris_path, p_target);
    insert into public.gifts select (v_gift).*;
  end loop;
  return p_target;
end;
$$;
revoke all on function public.duplicate_invitation(uuid, uuid, uuid, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.duplicate_invitation(uuid, uuid, uuid, text, jsonb, jsonb) to service_role;

-- RLS editor mencakup UPDATE; kolom lifecycle tetap hanya boleh diubah owner.
create or replace function public.guard_invitation_lifecycle()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if current_setting('role', true) in ('authenticated', 'anon') then
    if new.owner_id is distinct from old.owner_id then
      raise exception 'Pemilik undangan tidak bisa diubah.' using errcode = '42501';
    end if;
    if (new.status is distinct from old.status or new.published_at is distinct from old.published_at
      or new.deleted_at is distinct from old.deleted_at) and not public.is_owner(old.id) then
      raise exception 'Hanya pemilik yang boleh mengubah status undangan.' using errcode = '42501';
    end if;
    if old.status = 'archived' and new.status not in ('archived', 'draft') then
      raise exception 'Pulihkan undangan ke draf sebelum publikasi.' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger invitations_guard_lifecycle before update on public.invitations
for each row execute function public.guard_invitation_lifecycle();
