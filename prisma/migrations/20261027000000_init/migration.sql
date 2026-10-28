-- 20261027000000_init
-- Sumber: Projects/Undangan Digital/Skema Database.md (27 Okt 2026), §3-§5, §7.
-- Salinan SQL dipertahankan apa adanya; tambahan hanya pada hal yang dokumen
-- minta tetapi tidak menuliskan SQL-nya:
--   * trigger handle_new_invitation (owner membership + settings otomatis, §4.3)
--   * set search_path pada fungsi security definer
-- Storage bucket/policy ada di migrasi terpisah (20261027000001_storage).

-- ---------- 1. Enum (§3) ----------

create type member_role as enum ('owner', 'editor', 'viewer');
create type invitation_status as enum ('draft', 'active', 'archived');
create type event_kind as enum ('akad', 'resepsi', 'lainnya');
create type guest_title as enum ('bapak', 'ibu', 'sdr', 'saudara', 'keluarga', 'tanpa_gelar');
create type guest_category as enum ('keluarga', 'kantor', 'teman', 'tetangga', 'vip', 'lainnya');
create type delivery_status as enum ('belum_dikirim', 'terkirim', 'dibuka');
create type attendance as enum ('hadir', 'tidak_hadir', 'ragu');
create type wish_status as enum ('pending', 'approved', 'hidden');
create type media_kind as enum ('cover', 'gallery', 'couple', 'story');
create type gift_kind as enum ('bank', 'ewallet', 'alamat');
create type vendor_category as enum ('dekorasi', 'dokumentasi', 'catering', 'makeup', 'venue', 'lainnya');
create type vendor_source as enum ('weddingku', 'instagram', 'manual');
create type vendor_status as enum ('baru', 'dihubungi', 'follow_up', 'deal', 'ditolak');

-- ---------- 2. Tabel (§4) ----------

create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table invitations (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references profiles(id) on delete restrict,
  slug            text not null unique,
  status          invitation_status not null default 'draft',

  groom_nickname  text not null,
  groom_full_name text,
  groom_parents   text,
  bride_nickname  text not null,
  bride_full_name text,
  bride_parents   text,

  quote_text      text,
  quote_source    text,

  cover_photo_path text,
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);

create index on invitations (owner_id) where deleted_at is null;
create index on invitations (status) where deleted_at is null;

create table invitation_members (
  id            uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references invitations(id) on delete cascade,
  user_id       uuid not null references profiles(id) on delete cascade,
  role          member_role not null default 'viewer',
  created_at    timestamptz not null default now(),
  unique (invitation_id, user_id)
);

create index on invitation_members (user_id);

create table invitation_settings (
  invitation_id      uuid primary key references invitations(id) on delete cascade,

  theme_key          text not null default 'editorial-ivory',
  design_tokens      jsonb not null default '{}'::jsonb,
  section_order      jsonb not null default '["cover","quote","couple","countdown","events","location","story","gallery","gift","rsvp","closing"]'::jsonb,
  section_visibility jsonb not null default '{}'::jsonb,

  dress_code_enabled boolean not null default false,
  dress_code_text    text,
  dress_code_colors  text[] not null default '{}',

  live_stream_enabled boolean not null default false,
  live_stream_url     text,

  music_enabled       boolean not null default false,
  music_track_path    text,

  rsvp_deadline       date,
  guest_title_default guest_title not null default 'tanpa_gelar',
  allow_guest_message boolean not null default true,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table events (
  id            uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references invitations(id) on delete cascade,
  kind          event_kind not null default 'resepsi',
  title         text not null,
  starts_at     timestamptz not null,
  ends_at       timestamptz,
  venue_name    text,
  address       text,
  maps_url      text,
  maps_lat      numeric(9,6),
  maps_lng      numeric(9,6),
  sort_order    int not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index on events (invitation_id, sort_order);

create table guests (
  id            uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references invitations(id) on delete cascade,
  name          text not null,
  title         guest_title not null default 'tanpa_gelar',
  slug          text not null,
  phone         text,
  category      guest_category not null default 'lainnya',
  seats         int not null default 1 check (seats between 1 and 20),
  delivery      delivery_status not null default 'belum_dikirim',
  sent_at       timestamptz,
  first_opened_at timestamptz,
  note          text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (invitation_id, slug)
);

create index on guests (invitation_id, delivery) where deleted_at is null;
create index on guests (invitation_id, category) where deleted_at is null;
create index on guests (phone) where phone is not null;

create table guest_events (
  guest_id uuid not null references guests(id) on delete cascade,
  event_id uuid not null references events(id) on delete cascade,
  primary key (guest_id, event_id)
);

create table rsvp (
  id            uuid primary key default gen_random_uuid(),
  guest_id      uuid not null references guests(id) on delete cascade,
  event_id      uuid not null references events(id) on delete cascade,
  attendance    attendance not null,
  pax_count     int not null default 1 check (pax_count between 0 and 20),
  message       text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (guest_id, event_id)
);

create index on rsvp (event_id, attendance);

create table wishes (
  id            uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references invitations(id) on delete cascade,
  guest_id      uuid references guests(id) on delete set null,
  name          text not null,
  message       text not null check (char_length(message) <= 500),
  status        wish_status not null default 'pending',
  ip_hash       text,
  created_at    timestamptz not null default now()
);

create index on wishes (invitation_id, status, created_at desc);

create table gifts (
  id            uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references invitations(id) on delete cascade,
  kind          gift_kind not null default 'bank',
  provider      text not null,
  account_number text,
  account_name  text,
  address       text,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now()
);

create index on gifts (invitation_id, sort_order);

create table media (
  id            uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references invitations(id) on delete cascade,
  kind          media_kind not null default 'gallery',
  storage_path  text not null,
  caption       text,
  width         int,
  height        int,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now()
);

create index on media (invitation_id, kind, sort_order);

create table invitation_views (
  id            bigserial primary key,
  invitation_id uuid not null references invitations(id) on delete cascade,
  guest_id      uuid references guests(id) on delete set null,
  viewed_at     timestamptz not null default now(),
  ua_hash       text
);

create index on invitation_views (invitation_id, viewed_at desc);

create table vendors (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  category      vendor_category not null,
  city          text,
  address       text,
  phone         text,
  email         text,
  instagram     text,
  rating        numeric(2,1) check (rating >= 0 and rating <= 5),
  review_count  int not null default 0,
  description   text,
  price_note    text,
  source        vendor_source not null default 'manual',
  source_url    text,
  status        vendor_status not null default 'baru',
  created_by    uuid references profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

create index on vendors (category, city) where deleted_at is null;
create index on vendors (status) where deleted_at is null;
create unique index vendors_source_url_uniq on vendors (source_url) where source_url is not null;

create table vendor_contacts (
  id           uuid primary key default gen_random_uuid(),
  vendor_id    uuid not null references vendors(id) on delete cascade,
  contacted_at timestamptz not null default now(),
  channel      text not null default 'whatsapp',
  note         text,
  outcome      text,
  created_by   uuid references profiles(id) on delete set null
);

create index on vendor_contacts (vendor_id, contacted_at desc);

-- ---------- 3. RLS (§5) ----------

alter table profiles             enable row level security;
alter table invitations          enable row level security;
alter table invitation_members   enable row level security;
alter table invitation_settings  enable row level security;
alter table events               enable row level security;
alter table guests               enable row level security;
alter table guest_events         enable row level security;
alter table rsvp                 enable row level security;
alter table wishes               enable row level security;
alter table gifts                enable row level security;
alter table media                enable row level security;
alter table invitation_views     enable row level security;
alter table vendors              enable row level security;
alter table vendor_contacts      enable row level security;

-- Helper. search_path dikunci: fungsi security definer tanpa ini bisa dibajak
-- lewat schema lain. Perilaku identik dengan versi dokumen.
create or replace function public.is_member(p_invitation uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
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
  select exists (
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
  select exists (
    select 1 from public.invitation_members m
    where m.invitation_id = p_invitation and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

-- profiles: insert hanya lewat trigger handle_new_user.
create policy profiles_select_own on profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_update_own on profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy invitations_select_member on invitations
  for select to authenticated using (public.is_member(id));
create policy invitations_insert_own on invitations
  for insert to authenticated with check (owner_id = auth.uid());
create policy invitations_update_editor on invitations
  for update to authenticated using (public.can_edit(id)) with check (public.can_edit(id));
create policy invitations_delete_owner on invitations
  for delete to authenticated using (public.is_owner(id));

create policy invitation_members_select_member on invitation_members
  for select to authenticated using (public.is_member(invitation_id));
create policy invitation_members_insert_owner on invitation_members
  for insert to authenticated with check (public.is_owner(invitation_id));
create policy invitation_members_update_owner on invitation_members
  for update to authenticated using (public.is_owner(invitation_id)) with check (public.is_owner(invitation_id));
create policy invitation_members_delete_owner on invitation_members
  for delete to authenticated using (public.is_owner(invitation_id));

create policy invitation_settings_select_member on invitation_settings
  for select to authenticated using (public.is_member(invitation_id));
create policy invitation_settings_insert_editor on invitation_settings
  for insert to authenticated with check (public.can_edit(invitation_id));
create policy invitation_settings_update_editor on invitation_settings
  for update to authenticated using (public.can_edit(invitation_id)) with check (public.can_edit(invitation_id));

create policy events_select_member on events
  for select to authenticated using (public.is_member(invitation_id));
create policy events_insert_editor on events
  for insert to authenticated with check (public.can_edit(invitation_id));
create policy events_update_editor on events
  for update to authenticated using (public.can_edit(invitation_id)) with check (public.can_edit(invitation_id));
create policy events_delete_editor on events
  for delete to authenticated using (public.can_edit(invitation_id));

create policy guests_select_member on guests
  for select to authenticated using (public.is_member(invitation_id));
create policy guests_insert_editor on guests
  for insert to authenticated with check (public.can_edit(invitation_id));
create policy guests_update_editor on guests
  for update to authenticated using (public.can_edit(invitation_id)) with check (public.can_edit(invitation_id));
create policy guests_delete_editor on guests
  for delete to authenticated using (public.can_edit(invitation_id));

create policy guest_events_select_member on guest_events
  for select to authenticated using (
    exists (
      select 1 from public.guests g
      where g.id = guest_events.guest_id and public.is_member(g.invitation_id)
    )
  );
create policy guest_events_insert_editor on guest_events
  for insert to authenticated with check (
    exists (
      select 1 from public.guests g
      where g.id = guest_events.guest_id and public.can_edit(g.invitation_id)
    )
  );
create policy guest_events_delete_editor on guest_events
  for delete to authenticated using (
    exists (
      select 1 from public.guests g
      where g.id = guest_events.guest_id and public.can_edit(g.invitation_id)
    )
  );

-- rsvp: SELECT untuk member; INSERT/UPDATE/DELETE sengaja tanpa policy (deny).
create policy rsvp_select_member on rsvp
  for select to authenticated using (
    exists (
      select 1 from public.guests g
      where g.id = rsvp.guest_id and public.is_member(g.invitation_id)
    )
  );

-- wishes: INSERT sengaja deny; moderasi (status) lewat UPDATE oleh editor.
create policy wishes_select_member on wishes
  for select to authenticated using (public.is_member(invitation_id));
create policy wishes_update_editor on wishes
  for update to authenticated using (public.can_edit(invitation_id)) with check (public.can_edit(invitation_id));
create policy wishes_delete_editor on wishes
  for delete to authenticated using (public.can_edit(invitation_id));

create policy gifts_select_member on gifts
  for select to authenticated using (public.is_member(invitation_id));
create policy gifts_insert_editor on gifts
  for insert to authenticated with check (public.can_edit(invitation_id));
create policy gifts_update_editor on gifts
  for update to authenticated using (public.can_edit(invitation_id)) with check (public.can_edit(invitation_id));
create policy gifts_delete_editor on gifts
  for delete to authenticated using (public.can_edit(invitation_id));

create policy media_select_member on media
  for select to authenticated using (public.is_member(invitation_id));
create policy media_insert_editor on media
  for insert to authenticated with check (public.can_edit(invitation_id));
create policy media_update_editor on media
  for update to authenticated using (public.can_edit(invitation_id)) with check (public.can_edit(invitation_id));
create policy media_delete_editor on media
  for delete to authenticated using (public.can_edit(invitation_id));

-- invitation_views: INSERT sengaja deny (hanya service_role di server).
create policy invitation_views_select_member on invitation_views
  for select to authenticated using (public.is_member(invitation_id));

create policy vendors_select_authenticated on vendors
  for select to authenticated using (auth.uid() is not null);
create policy vendors_insert_authenticated on vendors
  for insert to authenticated with check (auth.uid() is not null);
create policy vendors_update_authenticated on vendors
  for update to authenticated using (auth.uid() is not null) with check (auth.uid() is not null);
create policy vendors_delete_authenticated on vendors
  for delete to authenticated using (auth.uid() is not null);

create policy vendor_contacts_select_authenticated on vendor_contacts
  for select to authenticated using (auth.uid() is not null);
create policy vendor_contacts_insert_authenticated on vendor_contacts
  for insert to authenticated with check (auth.uid() is not null);
create policy vendor_contacts_delete_authenticated on vendor_contacts
  for delete to authenticated using (auth.uid() is not null);

-- ---------- 4. Trigger (§7) ----------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on profiles
  for each row execute function public.touch_updated_at();

create trigger invitations_touch_updated_at
  before update on invitations
  for each row execute function public.touch_updated_at();

create trigger invitation_settings_touch_updated_at
  before update on invitation_settings
  for each row execute function public.touch_updated_at();

create trigger events_touch_updated_at
  before update on events
  for each row execute function public.touch_updated_at();

create trigger guests_touch_updated_at
  before update on guests
  for each row execute function public.touch_updated_at();

create trigger rsvp_touch_updated_at
  before update on rsvp
  for each row execute function public.touch_updated_at();

create trigger vendors_touch_updated_at
  before update on vendors
  for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- §4.3: "Owner otomatis dibuat saat invitation dibuat", dan settings 1:1 harus
-- selalu ada. Tanpa trigger ini, policy INSERT invitation_members (is_owner)
-- tidak akan pernah lolos untuk baris owner pertama.
create or replace function public.handle_new_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.invitation_members (invitation_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (invitation_id, user_id) do nothing;

  insert into public.invitation_settings (invitation_id)
  values (new.id)
  on conflict (invitation_id) do nothing;

  return new;
end;
$$;

create trigger on_invitation_created
  after insert on invitations
  for each row execute function public.handle_new_invitation();