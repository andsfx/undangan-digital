-- 20261224000000_platform_admins
-- Peran superadmin global untuk mengelola semua undangan dan pengguna.
--
-- Disimpan di tabel terpisah, bukan sebagai kolom di profiles: policy
-- `profiles_update_own` mengizinkan setiap user meng-update barisnya sendiri,
-- sehingga kolom peran di sana bisa dinaikkan sendiri lewat API. Tabel ini
-- mengaktifkan RLS tanpa policy apa pun (deny total ke anon/authenticated) dan
-- hanya bisa ditulis oleh service role / SQL owner.
--
-- Helper `public.is_superadmin()` dipakai di guard server dan diperluas ke
-- helper RLS lama (`is_member`, `can_edit`, `is_owner`) agar superadmin bisa
-- membaca/mengelola undangan milik siapa pun lewat klien ber-JWT biasa.

create table if not exists public.platform_admins (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;

revoke all on table public.platform_admins from public;
revoke all on table public.platform_admins from anon, authenticated;
grant select, insert, update, delete on table public.platform_admins to service_role;

create or replace function public.is_superadmin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins a
    where a.user_id = auth.uid()
  );
$$;

revoke all on function public.is_superadmin() from public;
revoke all on function public.is_superadmin() from anon;
grant execute on function public.is_superadmin() to authenticated, service_role;

create or replace function public.is_member(p_invitation uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select public.is_superadmin() or exists (
    select 1 from public.invitation_members m
    where m.invitation_id = p_invitation and m.user_id = auth.uid()
  );
$$;

create or replace function public.can_edit(p_invitation uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select public.is_superadmin() or exists (
    select 1 from public.invitation_members m
    where m.invitation_id = p_invitation
      and m.user_id = auth.uid()
      and m.role in ('owner','editor')
  );
$$;

create or replace function public.is_owner(p_invitation uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select public.is_superadmin() or exists (
    select 1 from public.invitation_members m
    where m.invitation_id = p_invitation and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;
