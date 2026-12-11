-- Klaim undangan tim secara atomik.
--
-- Dipanggil hanya lewat service role setelah sesi diverifikasi. Fungsi tetap
-- memeriksa email dan masa berlaku sendiri supaya satu token tidak bisa
-- dipakai dua kali meski dua permintaan datang bersamaan: baris dikunci
-- `for update`, lalu `accepted_at` diperiksa ulang setelah kunci didapat.
create or replace function public.accept_invitation_invite(
  p_token uuid,
  p_user_id uuid,
  p_email text
)
returns table (invitation_id uuid, role member_role, claimed boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.invitation_invites%rowtype;
begin
  select * into v_invite
  from public.invitation_invites
  where token = p_token
  for update;

  if not found then
    return;
  end if;

  if v_invite.email <> lower(p_email) then
    return;
  end if;

  if not exists (
    select 1 from public.invitations i
    where i.id = v_invite.invitation_id and i.deleted_at is null
  ) then
    return;
  end if;

  if v_invite.accepted_at is not null then
    return query select v_invite.invitation_id, v_invite.role, false;
    return;
  end if;

  if v_invite.expires_at <= now() then
    return query select v_invite.invitation_id, v_invite.role, false;
    return;
  end if;

  -- Peran anggota yang sudah ada tidak diturunkan oleh undangan yang telat.
  insert into public.invitation_members (invitation_id, user_id, role)
  values (v_invite.invitation_id, p_user_id, v_invite.role)
  on conflict on constraint invitation_members_invitation_id_user_id_key do nothing;

  update public.invitation_invites
  set accepted_at = now()
  where id = v_invite.id
    and accepted_at is null;

  return query select v_invite.invitation_id, v_invite.role, true;
end;
$$;

revoke all on function public.accept_invitation_invite(uuid, uuid, text) from public;
revoke all on function public.accept_invitation_invite(uuid, uuid, text) from anon, authenticated;
grant execute on function public.accept_invitation_invite(uuid, uuid, text) to service_role;
