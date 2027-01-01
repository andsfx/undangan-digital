begin;

-- Semua penulis (dashboard, tracking, dan import lama) mempertahankan waktu
-- pertama dan tidak bisa menurunkan status setelah tamu membuka undangan.
create or replace function public.preserve_guest_delivery()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.sent_at := coalesce(old.sent_at, new.sent_at);
  new.first_opened_at := coalesce(old.first_opened_at, new.first_opened_at);
  if old.delivery = 'dibuka' or new.first_opened_at is not null then
    new.delivery := 'dibuka';
  elsif old.delivery = 'terkirim' and new.delivery = 'belum_dikirim' then
    new.delivery := 'terkirim';
  end if;
  if new.delivery <> 'belum_dikirim' then
    new.sent_at := coalesce(new.sent_at, new.first_opened_at, now());
  end if;
  return new;
end;
$$;

revoke all on function public.preserve_guest_delivery() from public, anon, authenticated;
create trigger guests_preserve_delivery
before update on public.guests
for each row execute function public.preserve_guest_delivery();

-- Bersihkan jawaban lama yang tidak lagi diundang. Assignment kosong tetap
-- berarti semua acara; menghapus assignment terakhir tidak mencabut RSVP.
delete from public.rsvp r
where exists (select 1 from public.guest_events ge where ge.guest_id = r.guest_id)
  and not exists (
    select 1 from public.guest_events ge
    where ge.guest_id = r.guest_id and ge.event_id = r.event_id
  );

create or replace function public.cleanup_unassigned_rsvp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_guest_id uuid;
begin
  v_guest_id := case when tg_op = 'DELETE' then old.guest_id else new.guest_id end;
  -- save_rsvp mengunci baris yang sama sebelum membaca assignment.
  perform 1 from public.guests where id = v_guest_id for update;
  delete from public.rsvp r
  where r.guest_id = v_guest_id
    and exists (select 1 from public.guest_events ge where ge.guest_id = v_guest_id)
    and not exists (
      select 1 from public.guest_events ge
      where ge.guest_id = v_guest_id and ge.event_id = r.event_id
    );
  return null;
end;
$$;

revoke all on function public.cleanup_unassigned_rsvp() from public, anon, authenticated;
-- Deferred: insert pengganti lalu delete assignment lama dinilai dari pilihan
-- akhir transaksi, bukan dari himpunan sementara di tengah perubahan.
create constraint trigger guest_events_cleanup_rsvp
after insert or delete on public.guest_events
deferrable initially deferred
for each row execute function public.cleanup_unassigned_rsvp();

create or replace function public.update_guest(
  p_invitation uuid,
  p_guest uuid,
  p_name text,
  p_title public.guest_title,
  p_phone text,
  p_category public.guest_category,
  p_seats integer,
  p_event_ids uuid[]
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_count integer;
begin
  if not public.can_edit(p_invitation) then return 'forbidden'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120
     or p_title is null or p_category is null
     or p_seats is null or p_seats not between 1 and 20
     or char_length(p_phone) > 40 or p_event_ids is null then
    return 'invalid';
  end if;

  -- Urutan lock mengikuti save_rsvp: undangan, acara, lalu tamu.
  perform 1 from public.invitations
   where id = p_invitation and deleted_at is null for share;
  if not found then return 'not_found'; end if;
  perform 1 from public.events
   where invitation_id = p_invitation and id = any(p_event_ids) for share;
  get diagnostics v_event_count = row_count;
  if v_event_count <> cardinality(p_event_ids) then return 'event'; end if;
  perform 1 from public.guests
   where id = p_guest and invitation_id = p_invitation and deleted_at is null
   for update;
  if not found then return 'not_found'; end if;

  update public.guests
     set name = btrim(p_name), title = p_title, phone = p_phone,
         category = p_category, seats = p_seats
   where id = p_guest and invitation_id = p_invitation;

  insert into public.guest_events (guest_id, event_id)
  select p_guest, event_id from unnest(p_event_ids) as chosen(event_id)
  on conflict (guest_id, event_id) do nothing;
  delete from public.guest_events
   where guest_id = p_guest and not (event_id = any(p_event_ids));
  return 'ok';
end;
$$;

revoke all on function public.update_guest(uuid, uuid, text, public.guest_title, text, public.guest_category, integer, uuid[])
  from public, anon, authenticated;
grant execute on function public.update_guest(uuid, uuid, text, public.guest_title, text, public.guest_category, integer, uuid[])
  to authenticated;

commit;
