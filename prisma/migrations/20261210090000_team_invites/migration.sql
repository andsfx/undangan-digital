-- Undangan bergabung untuk tim undangan (pasangan, panitia, WO).
-- Membership tetap di invitation_members; tabel ini hanya tiket sekali pakai
-- yang membawa email calon anggota sampai ia menerima undangannya.
create table invitation_invites (
  id            uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references invitations(id) on delete cascade,
  email         text not null,
  role          member_role not null default 'viewer',
  token         uuid not null default gen_random_uuid(),
  created_by    uuid references profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  accepted_at   timestamptz,
  expires_at    timestamptz not null default now() + interval '14 days',

  -- Pemilik tidak pernah diundang: peran itu hanya milik pembuat undangan.
  constraint invitation_invites_role_check check (role <> 'owner'),
  constraint invitation_invites_email_check check (email = lower(email))
);

-- Satu undangan aktif per email per undangan; yang sudah diterima jadi riwayat.
create unique index invitation_invites_pending_email
  on invitation_invites (invitation_id, email)
  where accepted_at is null;
create unique index invitation_invites_token on invitation_invites (token);

alter table invitation_invites enable row level security;

create policy invitation_invites_select_owner on invitation_invites
  for select to authenticated using (public.is_owner(invitation_id));
create policy invitation_invites_insert_owner on invitation_invites
  for insert to authenticated with check (public.is_owner(invitation_id));
create policy invitation_invites_delete_owner on invitation_invites
  for delete to authenticated using (public.is_owner(invitation_id));

-- Penerimaan undangan tidak lewat RLS: penerima belum menjadi anggota, jadi
-- route penerimaan memakai service role setelah memverifikasi email sesi.
