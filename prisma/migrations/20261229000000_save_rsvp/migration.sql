begin;

create or replace function public.save_rsvp(
  p_invitation text,
  p_guest text,
  p_responses jsonb,
  p_message text,
  p_share_as_wish boolean,
  p_ip_hash text
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_invitation_id uuid;
  v_deadline date;
  v_allow_message boolean;
  v_guest record;
  v_event_ids uuid[];
  v_assigned_ids uuid[];
  v_active_count integer;
  v_max_pax integer;
  v_message text := nullif(btrim(p_message, E' \t\r\n\f'), '');
begin
  if jsonb_typeof(p_responses) is distinct from 'array' then
    return 'invalid';
  end if;
  if jsonb_array_length(p_responses) not between 1 and 20 or char_length(v_message) > 500 then
    return 'invalid';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_responses) as a
    where coalesce(a->>'eventId', '') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
       or coalesce(a->>'attendance', '') not in ('hadir', 'tidak_hadir', 'ragu')
       or jsonb_typeof(a->'paxCount') is distinct from 'number'
       or a->>'paxCount' !~ '^([0-9]|1[0-9]|20)$'
       or (a->>'attendance' = 'hadir' and a->>'paxCount' = '0')
       or (a->>'attendance' = 'tidak_hadir' and a->>'paxCount' <> '0')
  ) then
    return 'invalid';
  end if;

  select array_agg(distinct (a->>'eventId')::uuid), max((a->>'paxCount')::int)
    into v_event_ids, v_max_pax
    from jsonb_array_elements(p_responses) as a;
  if cardinality(v_event_ids) <> jsonb_array_length(p_responses) then
    return 'invalid';
  end if;

  select id into v_invitation_id
    from public.invitations
   where slug = p_invitation and status = 'active' and deleted_at is null
   for share;
  if not found then return 'not_found'; end if;

  select rsvp_deadline, allow_guest_message into v_deadline, v_allow_message
    from public.invitation_settings
   where invitation_id = v_invitation_id
   for share;
  if v_deadline < (now() at time zone 'Asia/Jakarta')::date then
    return 'deadline';
  end if;

  perform 1 from public.events
   where invitation_id = v_invitation_id and is_active and id = any(v_event_ids)
   for share;
  get diagnostics v_active_count = row_count;
  if v_active_count <> cardinality(v_event_ids) then return 'event'; end if;

  -- Dua kiriman tamu yang sama harus bergiliran agar cek ucapan tidak lolos dua kali.
  select id, name, title, seats into v_guest
    from public.guests
   where invitation_id = v_invitation_id and slug = p_guest and deleted_at is null
   for update;
  if not found then return 'not_found'; end if;

  v_assigned_ids := array(
    select event_id from public.guest_events where guest_id = v_guest.id for share
  );
  if cardinality(v_assigned_ids) > 0 and not (v_event_ids <@ v_assigned_ids) then
    return 'event';
  end if;
  if v_max_pax > v_guest.seats then return 'seats'; end if;
  if p_share_as_wish and v_allow_message is false then return 'closed'; end if;
  if p_share_as_wish and v_message ~* '(https?://|www[.]|wa[.]me/|t[.]me/)' then
    return 'url';
  end if;

  insert into public.rsvp (guest_id, event_id, attendance, pax_count, message)
  select v_guest.id, (item->>'eventId')::uuid, (item->>'attendance')::public.attendance,
         (item->>'paxCount')::int, case when ordinal = 1 then v_message end
    from jsonb_array_elements(p_responses) with ordinality as answers(item, ordinal)
  on conflict (guest_id, event_id) do update
    set attendance = excluded.attendance, pax_count = excluded.pax_count, message = excluded.message;

  if p_share_as_wish and v_message is not null then
    insert into public.wishes (invitation_id, guest_id, name, message, status, ip_hash)
    select v_invitation_id, v_guest.id,
           case v_guest.title
             when 'bapak' then 'Bapak '
             when 'ibu' then 'Ibu '
             when 'sdr' then 'Sdr. '
             when 'saudara' then 'Saudara '
             when 'keluarga' then 'Keluarga '
             else ''
           end || v_guest.name,
           v_message, 'pending', p_ip_hash
     where not exists (
       select 1 from public.wishes
        where invitation_id = v_invitation_id and guest_id = v_guest.id and message = v_message
     );
  end if;
  return 'ok';
end;
$$;

revoke all on function public.save_rsvp(text, text, jsonb, text, boolean, text) from public, anon, authenticated;
grant execute on function public.save_rsvp(text, text, jsonb, text, boolean, text) to service_role;

commit;
