-- Superadmin boleh menduplikasi undangan siapa pun, bukan hanya sebagai owner.
create or replace function public.invitation_duplication_snapshot(p_source uuid, p_actor uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_invitation public.invitations%rowtype;
begin
  select * into v_invitation from public.invitations where id = p_source and deleted_at is null;
  if not found or not (
    exists (
      select 1 from public.invitation_members where invitation_id = p_source and user_id = p_actor and role = 'owner'
    )
    or exists (
      select 1 from public.platform_admins where user_id = p_actor
    )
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
