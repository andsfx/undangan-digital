begin;

-- Durable, invitation-scoped pilot queue. History deliberately has no cascading
-- guest FK: deleting/reimporting a guest must not erase a reservation or STOP.
create table public.wa_sessions (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations(id) on delete restrict,
  owner_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  site_url text not null check (site_url ~ '^https?://[^/]+'),
  state text not null default 'active' check (state in ('active','revoked')),
  queue_state text not null default 'paused' check (queue_state in ('paused','running','ended')),
  connection text not null default 'closed' check (connection in ('connecting','open','closed','restricted')),
  phone text, verified_phone text,
  offline_ready boolean not null default false,
  qr text, qr_expires_at timestamptz,
  heartbeat_at timestamptz, first_polled_at timestamptz,
  lease_run uuid, lease_until timestamptz,
  command_version integer not null default 1,
  revoked_at timestamptz, logout_at timestamptz, cleanup_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index wa_one_active_sender on public.wa_sessions(invitation_id) where state = 'active';
create index wa_sessions_invitation on public.wa_sessions(invitation_id, created_at);

create table public.wa_recipients (
  invitation_id uuid not null references public.invitations(id) on delete restrict,
  phone text not null check (phone ~ '^628[0-9]{6,12}$'),
  consent_source text, consent_granted_at timestamptz, consent_recorded_by uuid,
  revoked_at timestamptz, revoked_reason text, revoked_by uuid,
  selected_guest_id uuid, conflict_signature text,
  primary key (invitation_id, phone)
);
create table public.wa_jobs (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations(id) on delete restrict,
  guest_id uuid not null,
  phone text not null check (phone ~ '^628[0-9]{6,12}$'),
  owner_id uuid not null,
  session_id uuid not null references public.wa_sessions(id) on delete restrict,
  state text not null check (state in ('waiting','held','dispatching','unknown','sent','confirmed','failed','cancelled')),
  reason text,
  text text not null, snapshot jsonb not null, fingerprint text not null,
  request_id uuid not null,
  prior_job_id uuid references public.wa_jobs(id) on delete restrict,
  explicit_resend boolean not null default false,
  reviewed_at timestamptz, reviewed_by uuid,
  confirmed_at timestamptz, confirmed_by uuid,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (invitation_id, request_id, guest_id)
);
create unique index wa_one_pending_destination on public.wa_jobs(invitation_id, phone)
  where state in ('waiting','held','dispatching');
create index wa_jobs_claim on public.wa_jobs(session_id, state, created_at);
create index wa_jobs_history on public.wa_jobs(invitation_id, phone);
create table public.wa_attempts (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations(id) on delete restrict,
  job_id uuid not null unique references public.wa_jobs(id) on delete restrict,
  session_id uuid not null references public.wa_sessions(id) on delete restrict,
  sender_phone text not null, phone text not null, text text not null,
  message_id text not null,
  status text not null default 'dispatching' check (status in ('dispatching','unknown','failed','sent')),
  reason text, sent_at timestamptz, delivered_at timestamptz, read_at timestamptz,
  confirmed_at timestamptz, confirmed_by uuid,
  created_at timestamptz not null default now(),
  unique (session_id, message_id)
);
create table public.wa_unresolved_stops (
  session_id uuid not null references public.wa_sessions(id) on delete restrict,
  invitation_id uuid not null references public.invitations(id) on delete restrict,
  identity text not null, kind text not null default 'stop' check (kind in ('stop','ciphertext')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz, resolved_phone text,
  primary key (session_id, identity)
);
create table public.wa_audit (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations(id) on delete restrict,
  session_id uuid, job_id uuid, actor_id uuid, action text not null,
  reason text, details jsonb not null default '{}', created_at timestamptz not null default now()
);
create index wa_audit_invitation on public.wa_audit(invitation_id, created_at);

create function public.wa_normalize_phone(p_phone text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text;
begin
  -- Exactly the JS whitespace set and the explicitly permitted format marks.
  v := translate(p_phone, E' \t\n\r\f-().' || chr(11) || chr(160) || chr(5760) ||
    chr(8192)||chr(8193)||chr(8194)||chr(8195)||chr(8196)||chr(8197)||chr(8198)||chr(8199)||chr(8200)||chr(8201)||chr(8202)||
    chr(8232)||chr(8233)||chr(8239)||chr(8287)||chr(12288)||
    chr(8203)||chr(8206)||chr(8207)||chr(8234)||chr(8235)||chr(8236)||chr(8237)||chr(8238)||
    chr(8294)||chr(8295)||chr(8296)||chr(8297)||chr(65279), '');
  if v like '08%' then v := '62' || substr(v, 2);
  elsif v like '+628%' then v := substr(v, 2); end if;
  if v ~ '^628[0-9]{6,12}$' then return v; end if;
  return null;
end; $$;

create function public.wa_render_template(p_body text, p_values jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare v_rest text := p_body; v_result text := ''; v_match text[]; v_token text; v_at integer;
begin
  loop
    v_match := regexp_match(v_rest, '\{([a-z]+)\}');
    exit when v_match is null;
    v_token := '{' || v_match[1] || '}'; v_at := strpos(v_rest, v_token);
    v_result := v_result || substr(v_rest, 1, v_at - 1) || coalesce(p_values ->> v_match[1], v_token);
    v_rest := substr(v_rest, v_at + length(v_token));
  end loop;
  return v_result || v_rest;
end; $$;

create function public.wa_snapshot(p_invitation uuid, p_guest uuid, p_site_url text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.guests; i public.invitations; v_settings jsonb; v_preset text; v_body text;
  v_title text; v_events jsonb; v_event_names text; v_inputs jsonb; v_text text;
begin
  select * into g from public.guests where id=p_guest and invitation_id=p_invitation and deleted_at is null;
  if not found then return null; end if;
  select * into i from public.invitations where id=p_invitation;
  select coalesce(whatsapp_templates,'{}') into v_settings from public.invitation_settings where invitation_id=p_invitation;
  v_settings := coalesce(v_settings, '{}');
  v_preset := case g.category when 'keluarga' then 'formal-keluarga' when 'teman' then 'santai-teman' when 'kantor' then 'rekan-kantor' else v_settings->>'preset' end;
  if v_preset is null or v_preset not in ('formal-keluarga','santai-teman','rekan-kantor') then v_preset := 'formal-keluarga'; end if;
  v_body := case when jsonb_typeof(v_settings #> array['bodies',v_preset]) = 'string' then v_settings #>> array['bodies',v_preset] end;
  if v_body is null or btrim(v_body) = '' then
    v_body := case v_preset
      when 'santai-teman' then 'Hai {nama}! Kami menikah dan pengen banget kamu ada di {acara}. Undangan lengkapnya ada di {link} ya. Sampai ketemu!'
      when 'rekan-kantor' then 'Selamat siang {nama}, kami mengundang Anda ke {acara} dalam rangka pernikahan {mempelai}. Undangan berlaku untuk {kursi}. Detail dan RSVP: {link}'
      else 'Assalamualaikum {nama}, dengan hormat kami mengundang Anda ke {acara} dalam rangka pernikahan {mempelai}. Undangan berlaku untuk {kursi}. Detail acara dan konfirmasi kehadiran: {link}' end;
  end if;
  v_body := left(v_body,1000);
  v_title := case g.title when 'bapak' then 'Bapak' when 'ibu' then 'Ibu' when 'sdr' then 'Sdr.' when 'saudara' then 'Saudara' when 'keluarga' then 'Keluarga' else '' end;
  select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'is_active',e.is_active) order by e.sort_order,e.id),'[]'),
    string_agg(e.title,' dan ' order by e.sort_order,e.id) into v_events,v_event_names
    from public.guest_events ge join public.events e on e.id=ge.event_id
    where ge.guest_id=g.id and e.invitation_id=p_invitation;
  v_inputs := jsonb_build_object('guest_id',g.id,'name',g.name,'title',g.title,'phone',g.phone,
    'canonical_phone',public.wa_normalize_phone(g.phone),'slug',g.slug,'category',g.category,'seats',g.seats,
    'settings',v_settings,'preset',v_preset,'body',v_body,'events',v_events,
    'groom_nickname',i.groom_nickname,'bride_nickname',i.bride_nickname,'invitation_slug',i.slug,'site_url',rtrim(p_site_url,'/'));
  v_text := public.wa_render_template(v_body,jsonb_build_object(
    'nama',concat_ws(' ',nullif(v_title,''),g.name), 'mempelai',i.groom_nickname||' & '||i.bride_nickname,
    'acara',coalesce(v_event_names,'acara pernikahan'),'kursi',g.seats::text||' orang',
    'link',rtrim(p_site_url,'/')||'/'||i.slug||'/'||g.slug));
  return jsonb_build_object('inputs',v_inputs,'text',v_text,'fingerprint',md5(v_inputs::text));
end; $$;

create function public.wa_conflict_signature(p_invitation uuid,p_phone text) returns text
language sql stable security definer set search_path = '' as $$
  select md5(coalesce(string_agg(id::text || ':' || coalesce(deleted_at::text,''),',' order by id),''))
    from public.guests where invitation_id=p_invitation and public.wa_normalize_phone(phone)=p_phone;
$$;

create function public.wa_blockers(p_invitation uuid,p_guest uuid,p_session uuid,p_ignore_job uuid default null,p_resend boolean default false) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare g public.guests; r public.wa_recipients; i public.invitations; s public.wa_sessions;
  v_phone text; v_blocks text[] := '{}'; v_count integer;
begin
  select * into g from public.guests where id=p_guest and invitation_id=p_invitation and deleted_at is null;
  if not found then return array['guest_deleted']; end if;
  select * into i from public.invitations where id=p_invitation;
  select * into s from public.wa_sessions where id=p_session and invitation_id=p_invitation;
  if i.status <> 'active' or i.deleted_at is not null then v_blocks := array_append(v_blocks,'invitation_inactive'); end if;
  if s.id is null or s.state <> 'active' or s.owner_id <> i.owner_id then v_blocks := array_append(v_blocks,'session_unavailable'); end if;
  v_phone := public.wa_normalize_phone(g.phone);
  if v_phone is null then return array_append(v_blocks,'invalid_phone'); end if;
  select * into r from public.wa_recipients where invitation_id=p_invitation and phone=v_phone;
  if r.revoked_at is not null then v_blocks := array_append(v_blocks,'consent_revoked');
  elsif r.consent_granted_at is null then v_blocks := array_append(v_blocks,'consent_missing'); end if;
  select count(*) into v_count from public.guests where invitation_id=p_invitation and public.wa_normalize_phone(phone)=v_phone;
  if v_count>1 and (r.selected_guest_id is distinct from p_guest or r.conflict_signature is distinct from public.wa_conflict_signature(p_invitation,v_phone)) then
    v_blocks := array_append(v_blocks,'phone_conflict');
  end if;
  if exists(select 1 from public.wa_jobs where invitation_id=p_invitation and phone=v_phone and id is distinct from p_ignore_job and state in ('waiting','held','dispatching')) then
    v_blocks := array_append(v_blocks,'already_queued');
  end if;
  if not p_resend and exists(select 1 from public.wa_jobs j where j.invitation_id=p_invitation and j.phone=v_phone and j.id is distinct from p_ignore_job
    and (j.state in ('unknown','sent','confirmed') or j.confirmed_at is not null or exists(select 1 from public.wa_attempts a where a.job_id=j.id))) then
    v_blocks := array_append(v_blocks,'history_requires_resend');
  end if;
  if not p_resend and exists(select 1 from public.guests h where h.invitation_id=p_invitation and public.wa_normalize_phone(h.phone)=v_phone
    and (h.delivery <> 'belum_dikirim' or h.sent_at is not null or h.first_opened_at is not null)) then
    v_blocks := array_append(v_blocks,'legacy_review');
  end if;
  return v_blocks;
end; $$;

create function public.wa_hold(p_invitation uuid,p_reason text,p_unknown boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.wa_sessions set queue_state=case when queue_state='ended' then 'ended' else 'paused' end,qr=null,qr_expires_at=null where invitation_id=p_invitation;
  update public.wa_jobs set state='held',reason=p_reason,updated_at=now() where invitation_id=p_invitation and state='waiting';
  if p_unknown then
    update public.wa_attempts set status='unknown',reason=p_reason where invitation_id=p_invitation and status='dispatching';
    update public.wa_jobs set state='unknown',reason=p_reason,updated_at=now() where invitation_id=p_invitation and state='dispatching';
  end if;
end; $$;

create function public.wa_revoke_session(p_session uuid,p_end boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.wa_sessions;
begin
  select * into s from public.wa_sessions where id=p_session;
  if s.id is null then return; end if;
  perform public.wa_hold(s.invitation_id,case when p_end then 'pilot_ended' else 'sender_disconnected' end,true);
  update public.wa_sessions set state='revoked',revoked_at=coalesce(revoked_at,now()),
    command_version=command_version+case when state='active' then 1 else 0 end,
    queue_state=case when p_end then 'ended' else 'paused' end,
    offline_ready=false,qr=null,qr_expires_at=null where id=p_session;
  if p_end then update public.wa_jobs set state='cancelled',reason='pilot_ended',updated_at=now() where invitation_id=s.invitation_id and state in ('waiting','held'); end if;
end; $$;

create function public.wa_expire_lease(p_invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.wa_sessions where invitation_id=p_invitation and state='active' and lease_until<now()) then
    perform public.wa_hold(p_invitation,'worker_lease_expired',true);
    update public.wa_sessions set lease_run=null,lease_until=null,offline_ready=false,connection='closed'
      where invitation_id=p_invitation and state='active' and lease_until<now();
  end if;
end; $$;

create function public.wa_public_session(p_session uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',s.id,'invitation_id',s.invitation_id,'state',s.state,'queue_state',s.queue_state,
    'connection',s.connection,'phone',s.phone,'verified_phone',s.verified_phone,'offline_ready',s.offline_ready,
    'unresolved_stop',exists(select 1 from public.wa_unresolved_stops u where u.invitation_id=s.invitation_id and u.resolved_at is null),
    'qr',case when s.state='active' and s.qr_expires_at>now() then s.qr end,'qr_expires_at',s.qr_expires_at,
    'heartbeat_at',s.heartbeat_at,'command_version',s.command_version,'revoked_at',s.revoked_at,
    'logout_at',s.logout_at,'cleanup_at',s.cleanup_at,
    'termination_deadline',s.revoked_at+interval '15 minutes','created_at',s.created_at)
  from public.wa_sessions s where s.id=p_session;
$$;

create function public.wa_status(p_invitation uuid,p_site_available boolean default true) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.wa_sessions; v_sessions jsonb; v_jobs jsonb; v_guests jsonb; v_recipients jsonb; v_stops jsonb;
begin
  select * into s from public.wa_sessions where invitation_id=p_invitation order by created_at desc,id desc limit 1;
  select coalesce(jsonb_agg(public.wa_public_session(id) order by created_at desc,id desc),'[]') into v_sessions from public.wa_sessions where invitation_id=p_invitation;
  select coalesce(jsonb_agg(to_jsonb(j)||jsonb_build_object('attempts',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at) from public.wa_attempts a where a.job_id=j.id),'[]')) order by j.created_at desc,j.id),'[]')
    into v_jobs from public.wa_jobs j where j.invitation_id=p_invitation;
  select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'phone',g.phone,
    'canonical_phone',public.wa_normalize_phone(g.phone),'consent',r.consent_granted_at is not null and r.revoked_at is null,
    'consent_state',case when r.revoked_at is not null then 'revoked' when r.consent_granted_at is not null then 'granted' else 'unknown' end,
    'consent_source',r.consent_source,'consent_at',r.consent_granted_at,'revoked_at',r.revoked_at,
    'conflict',(select count(*)>1 from public.guests d where d.invitation_id=p_invitation and public.wa_normalize_phone(d.phone)=public.wa_normalize_phone(g.phone)),
    'selected',r.selected_guest_id=g.id and r.conflict_signature=public.wa_conflict_signature(p_invitation,r.phone),
    'legacy',g.delivery<>'belum_dikirim' or g.sent_at is not null or g.first_opened_at is not null,
    'first_opened_at',g.first_opened_at,'text',case when p_site_available then snap->>'text' end,'fingerprint',case when p_site_available then snap->>'fingerprint' end,
    'blockers',public.wa_blockers(p_invitation,g.id,s.id)||case when p_site_available then '{}'::text[] else array['site_url_unavailable'] end) order by g.name,g.id),'[]') into v_guests
  from public.guests g left join public.wa_recipients r on r.invitation_id=p_invitation and r.phone=public.wa_normalize_phone(g.phone)
  cross join lateral (select public.wa_snapshot(p_invitation,g.id,coalesce(s.site_url,'')) as snap) x
  where g.invitation_id=p_invitation and g.deleted_at is null;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.phone),'[]') into v_recipients from public.wa_recipients r where invitation_id=p_invitation;
  select coalesce(jsonb_agg(jsonb_build_object('session_id',session_id,'identity',identity,'kind',kind,'created_at',created_at) order by created_at),'[]') into v_stops from public.wa_unresolved_stops where invitation_id=p_invitation and resolved_at is null;
  return jsonb_build_object('ok',true,'site_url_available',p_site_available,'blockers',case when p_site_available then '[]'::jsonb else '["site_url_unavailable"]'::jsonb end,
    'invitation',(select jsonb_build_object('id',id,'status',status) from public.invitations where id=p_invitation),
    'session',public.wa_public_session(s.id),'sessions',v_sessions,'jobs',v_jobs,'guests',v_guests,'recipients',v_recipients,'unresolved_stops',v_stops);
end; $$;

create function public.wa_owner(p_owner_id uuid,p_invitation uuid,p_action text,p_input jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.invitations; s public.wa_sessions; g public.guests; j public.wa_jobs; r public.wa_recipients;
  v_phone text; v_reason text; v_snap jsonb; v_blocks text[]; v_guest uuid; v_request uuid;
  v_id uuid; v_ids uuid[]; v_jobs jsonb := '[]'; v_site_available boolean := true;
begin
  -- The API authenticates the browser, binds p_owner_id to that user, and injects
  -- the configured public origin. Browser roles may never invoke this RPC.
  if current_setting('role',true) is distinct from 'service_role' or p_owner_id is null then return jsonb_build_object('ok',false,'code','forbidden'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_invitation::text,0));
  select * into i from public.invitations where id=p_invitation;
  if i.id is null or i.owner_id<>p_owner_id then return jsonb_build_object('ok',false,'code','forbidden'); end if;
  perform public.wa_expire_lease(p_invitation);
  select * into s from public.wa_sessions where invitation_id=p_invitation order by created_at desc,id desc limit 1;
  if s.state='active' and s.owner_id<>i.owner_id then perform public.wa_revoke_session(s.id); select * into s from public.wa_sessions where id=s.id; end if;
  -- site_url is injected by the trusted API, never accepted from the browser.
  if p_input ? 'site_url' then
    if coalesce(p_input->>'site_url','') !~ '^https?://[^/]+/?$' then
      v_site_available := false;
      if s.state='active' then perform public.wa_hold(p_invitation,'base_url_unavailable'); end if;
      if p_action in ('connect','enqueue','review','resend','resume') then return jsonb_build_object('ok',false,'code','site_url_unavailable'); end if;
    elsif s.state='active' and s.site_url is distinct from rtrim(p_input->>'site_url','/') then
      update public.wa_sessions set site_url=rtrim(p_input->>'site_url','/') where id=s.id;
      perform public.wa_hold(p_invitation,'base_url_changed');
      select * into s from public.wa_sessions where id=s.id;
    end if;
  end if;
  if p_action='status' then return public.wa_status(p_invitation,v_site_available); end if;
  v_reason := nullif(btrim(p_input->>'reason'),'');
  if v_reason is not null and length(v_reason)>1000 then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
  if p_action='connect' then
    if i.status<>'active' or i.deleted_at is not null then return jsonb_build_object('ok',false,'code','invitation_inactive'); end if;
    if s.state='active' and s.token_hash=p_input->>'token_hash' then return jsonb_build_object('ok',true,'session',public.wa_public_session(s.id)); end if;
    if s.state='active' then return jsonb_build_object('ok',false,'code','sender_exists'); end if;
    if exists(select 1 from public.wa_sessions where invitation_id=p_invitation and (logout_at is null or cleanup_at is null)) then return jsonb_build_object('ok',false,'code','termination_pending'); end if;
    if coalesce(p_input->>'token_hash','') !~ '^[a-f0-9]{64}$' or coalesce(p_input->>'site_url','') !~ '^https?://[^/]+/?$' then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
    insert into public.wa_sessions(invitation_id,owner_id,token_hash,site_url) values(p_invitation,i.owner_id,p_input->>'token_hash',rtrim(p_input->>'site_url','/')) returning id into v_id;
    insert into public.wa_audit(invitation_id,session_id,actor_id,action) values(p_invitation,v_id,p_owner_id,'connect');
    return jsonb_build_object('ok',true,'session',public.wa_public_session(v_id));
  elsif p_action='cancel_unused_session' then
    if s.id is null or s.state<>'active' or s.first_polled_at is not null or s.phone is not null or s.heartbeat_at is not null or s.qr is not null
      or exists(select 1 from public.wa_attempts where session_id=s.id) then return jsonb_build_object('ok',false,'code','session_used'); end if;
    perform public.wa_revoke_session(s.id);
    update public.wa_sessions set logout_at=now(),cleanup_at=now() where id=s.id;
    insert into public.wa_audit(invitation_id,session_id,actor_id,action,reason) values(p_invitation,s.id,p_owner_id,p_action,'worker_never_polled_no_session_created');
    return jsonb_build_object('ok',true);
  elsif p_action in ('disconnect','end') then
    perform public.wa_revoke_session(s.id,p_action='end');
  elsif p_action='pause' then
    update public.wa_sessions set queue_state='paused' where id=s.id and state='active';
  elsif p_action='cancel' then
    update public.wa_sessions set queue_state='paused' where id=s.id and state='active';
    update public.wa_jobs set state='cancelled',reason='owner_cancelled',updated_at=now() where invitation_id=p_invitation and state in ('waiting','held');
  elsif p_action='verify_sender' then
    v_phone := public.wa_normalize_phone(p_input->>'phone');
    if s.state is distinct from 'active' or s.id is distinct from (p_input->>'session_id')::uuid or v_phone is null or s.phone is distinct from v_phone or s.connection<>'open' then return jsonb_build_object('ok',false,'code','sender_mismatch'); end if;
    update public.wa_sessions set verified_phone=v_phone where id=s.id;
  elsif p_action='resume' then
    if s.state is distinct from 'active' or s.connection<>'open' or not s.offline_ready or s.phone is null or s.phone is distinct from s.verified_phone
      or s.heartbeat_at<now()-interval '45 seconds' or s.lease_until is null or s.lease_until<now() then return jsonb_build_object('ok',false,'code','sender_not_ready'); end if;
    if i.status<>'active' or i.deleted_at is not null then return jsonb_build_object('ok',false,'code','invitation_inactive'); end if;
    if exists(select 1 from public.wa_unresolved_stops where invitation_id=p_invitation and resolved_at is null) then return jsonb_build_object('ok',false,'code','unresolved_stop'); end if;
    update public.wa_sessions set queue_state='running' where id=s.id;
  elsif p_action in ('consent','revoke','resolve_conflict') then
    select * into g from public.guests where id=(p_input->>'guest_id')::uuid and invitation_id=p_invitation and deleted_at is null;
    v_phone := public.wa_normalize_phone(g.phone);
    if v_phone is null then return jsonb_build_object('ok',false,'code','invalid_phone'); end if;
    insert into public.wa_recipients(invitation_id,phone) values(p_invitation,v_phone) on conflict do nothing;
    select * into r from public.wa_recipients where invitation_id=p_invitation and phone=v_phone;
    if p_action='consent' then
      if r.revoked_at is not null then return jsonb_build_object('ok',false,'code','consent_revoked'); end if;
      if coalesce(length(btrim(p_input->>'source')),0) not between 1 and 500 or nullif(p_input->>'granted_at','') is null
        or (p_input->>'granted_at')::timestamptz>now() then return jsonb_build_object('ok',false,'code','invalid_consent'); end if;
      update public.wa_recipients set consent_source=btrim(p_input->>'source'),consent_granted_at=(p_input->>'granted_at')::timestamptz,consent_recorded_by=p_owner_id where invitation_id=p_invitation and phone=v_phone;
    elsif p_action='revoke' then
      if v_reason is null then return jsonb_build_object('ok',false,'code','reason_required'); end if;
      update public.wa_recipients set revoked_at=coalesce(revoked_at,now()),revoked_reason=coalesce(revoked_reason,v_reason),revoked_by=coalesce(revoked_by,p_owner_id) where invitation_id=p_invitation and phone=v_phone;
      update public.wa_jobs set state='cancelled',reason='consent_revoked',updated_at=now() where invitation_id=p_invitation and phone=v_phone and state in ('waiting','held');
    else
      if v_reason is null then return jsonb_build_object('ok',false,'code','reason_required'); end if;
      if exists(select 1 from public.wa_jobs where invitation_id=p_invitation and phone=v_phone and state='dispatching') then return jsonb_build_object('ok',false,'code','in_flight'); end if;
      update public.wa_recipients set selected_guest_id=g.id,conflict_signature=public.wa_conflict_signature(p_invitation,v_phone) where invitation_id=p_invitation and phone=v_phone;
      update public.wa_jobs set state='held',reason='conflict_selection_changed',updated_at=now() where invitation_id=p_invitation and phone=v_phone and state='waiting';
    end if;
  elsif p_action='enqueue' then
    if s.state is distinct from 'active' then return jsonb_build_object('ok',false,'code','session_unavailable'); end if;
    v_request := (p_input->>'request_id')::uuid;
    if v_request is null or jsonb_typeof(p_input->'guest_ids') is distinct from 'array' or jsonb_array_length(p_input->'guest_ids') not between 1 and 500 then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
    select array_agg(distinct value::uuid) into v_ids from jsonb_array_elements_text(p_input->'guest_ids');
    if exists(select 1 from public.guests where id=any(v_ids) and invitation_id=p_invitation
      group by public.wa_normalize_phone(phone) having count(*)>1) then return jsonb_build_object('ok',false,'code','phone_conflict'); end if;
    -- Validate every preview before writing any item in this request.
    foreach v_guest in array v_ids loop
      if exists(select 1 from public.wa_jobs where invitation_id=p_invitation and request_id=v_request and guest_id=v_guest) then continue; end if;
      v_snap := public.wa_snapshot(p_invitation,v_guest,s.site_url);
      if v_snap is null then return jsonb_build_object('ok',false,'code','guest_deleted'); end if;
      if v_snap->>'fingerprint' is distinct from p_input #>> array['fingerprints',v_guest::text] then return jsonb_build_object('ok',false,'code','preview_changed','guest_id',v_guest); end if;
      v_blocks := public.wa_blockers(p_invitation,v_guest,s.id);
      if cardinality(array_remove(array_remove(v_blocks,'legacy_review'),'history_requires_resend'))>0 then return jsonb_build_object('ok',false,'code',v_blocks[1],'blockers',v_blocks,'guest_id',v_guest); end if;
    end loop;
    foreach v_guest in array v_ids loop
      select id into v_id from public.wa_jobs where invitation_id=p_invitation and request_id=v_request and guest_id=v_guest;
      if not found then
        v_snap := public.wa_snapshot(p_invitation,v_guest,s.site_url);
        v_blocks := public.wa_blockers(p_invitation,v_guest,s.id);
        -- All destinations were validated before writes under the invitation lock.
        insert into public.wa_jobs(invitation_id,guest_id,phone,owner_id,session_id,state,reason,text,snapshot,fingerprint,request_id)
          values(p_invitation,v_guest,public.wa_normalize_phone(v_snap #>> '{inputs,phone}'),i.owner_id,s.id,
            case when cardinality(v_blocks)>0 then 'held' else 'waiting' end,v_blocks[1],v_snap->>'text',v_snap,v_snap->>'fingerprint',v_request) returning id into v_id;
      end if;
      v_jobs := v_jobs || jsonb_build_array(v_id);
    end loop;
    update public.wa_sessions set queue_state='paused' where id=s.id;
    insert into public.wa_audit(invitation_id,session_id,actor_id,action,details) values(p_invitation,s.id,p_owner_id,p_action,jsonb_build_object('request_id',v_request,'job_ids',v_jobs));
    return jsonb_build_object('ok',true,'job_ids',v_jobs);
  elsif p_action in ('review','confirm','resend') then
    if v_reason is null then return jsonb_build_object('ok',false,'code','reason_required'); end if;
    select * into j from public.wa_jobs where id=(p_input->>'job_id')::uuid and invitation_id=p_invitation;
    if j.id is null then return jsonb_build_object('ok',false,'code','job_not_found'); end if;
    if p_action='confirm' then
      if j.state not in ('held','unknown','sent','confirmed','failed') then return jsonb_build_object('ok',false,'code','invalid_transition'); end if;
      update public.wa_jobs set state='confirmed',confirmed_at=coalesce(confirmed_at,now()),confirmed_by=p_owner_id,reason=v_reason,updated_at=now() where id=j.id;
      update public.wa_attempts set confirmed_at=coalesce(confirmed_at,now()),confirmed_by=p_owner_id where job_id=j.id;
    else
      if s.state is distinct from 'active' then return jsonb_build_object('ok',false,'code','session_unavailable'); end if;
      if p_action='resend' then
        v_request := (p_input->>'request_id')::uuid;
        if v_request is null then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
        select id into v_id from public.wa_jobs where invitation_id=p_invitation and request_id=v_request and guest_id=j.guest_id;
        if found then return jsonb_build_object('ok',true,'job_id',v_id); end if;
        if j.state not in ('unknown','sent','confirmed','failed','held') or (j.state='held' and not(public.wa_blockers(p_invitation,j.guest_id,s.id,j.id) && array['legacy_review','history_requires_resend'])) then return jsonb_build_object('ok',false,'code','invalid_transition'); end if;
      elsif j.state<>'held' or exists(select 1 from public.wa_attempts where job_id=j.id)
        or (not j.explicit_resend and public.wa_blockers(p_invitation,j.guest_id,s.id,j.id) && array['legacy_review','history_requires_resend']) then return jsonb_build_object('ok',false,'code','explicit_resend_required'); end if;
      v_snap := public.wa_snapshot(p_invitation,j.guest_id,s.site_url);
      if v_snap is null then return jsonb_build_object('ok',false,'code','guest_deleted'); end if;
      if v_snap->>'fingerprint' is distinct from p_input->>'fingerprint' then return jsonb_build_object('ok',false,'code','preview_changed'); end if;
      v_blocks := public.wa_blockers(p_invitation,j.guest_id,s.id,j.id,p_action='resend' or j.explicit_resend);
      if cardinality(v_blocks)>0 then return jsonb_build_object('ok',false,'code',v_blocks[1],'blockers',v_blocks); end if;
      if p_action='review' then
        update public.wa_jobs set phone=public.wa_normalize_phone(v_snap #>> '{inputs,phone}'),session_id=s.id,owner_id=i.owner_id,state='waiting',reason=null,
          text=v_snap->>'text',snapshot=v_snap,fingerprint=v_snap->>'fingerprint',reviewed_at=now(),reviewed_by=p_owner_id,updated_at=now() where id=j.id;
        v_id := j.id;
      else
        if j.state='held' then update public.wa_jobs set state='cancelled',reason='explicit_resend_requested',updated_at=now() where id=j.id; end if;
        insert into public.wa_jobs(invitation_id,guest_id,phone,owner_id,session_id,state,text,snapshot,fingerprint,request_id,prior_job_id,explicit_resend,reviewed_at,reviewed_by)
          values(p_invitation,j.guest_id,public.wa_normalize_phone(v_snap #>> '{inputs,phone}'),i.owner_id,s.id,'waiting',v_snap->>'text',v_snap,v_snap->>'fingerprint',v_request,j.id,true,now(),p_owner_id) returning id into v_id;
      end if;
      update public.wa_sessions set queue_state='paused' where id=s.id;
    end if;
    insert into public.wa_audit(invitation_id,session_id,job_id,actor_id,action,reason,details) values(p_invitation,s.id,j.id,p_owner_id,p_action,v_reason,jsonb_build_object('new_job_id',v_id));
    return jsonb_build_object('ok',true,'job_id',coalesce(v_id,j.id));
  else return jsonb_build_object('ok',false,'code','invalid_action'); end if;
  insert into public.wa_audit(invitation_id,session_id,actor_id,action,reason,details)
    values(p_invitation,s.id,p_owner_id,p_action,v_reason,jsonb_strip_nulls(jsonb_build_object('phone',v_phone,'guest_id',g.id)));
  return jsonb_build_object('ok',true);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or check_violation or not_null_violation then
  return jsonb_build_object('ok',false,'code','invalid_input');
when unique_violation then return jsonb_build_object('ok',false,'code','already_queued');
end; $$;

create function public.wa_worker(p_token_hash text,p_run uuid,p_action text,p_input jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.wa_sessions; i public.invitations; j public.wa_jobs; a public.wa_attempts;
  v_snap jsonb; v_blocks text[]; v_phone text; v_message text; v_attempt uuid; v_outcome text; v_identity text; v_kind text;
begin
  if p_run is null then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
  select * into s from public.wa_sessions where token_hash=p_token_hash;
  if s.id is null then return jsonb_build_object('ok',false,'code','unauthorized'); end if;
  perform pg_advisory_xact_lock(hashtextextended(s.invitation_id::text,0));
  select * into s from public.wa_sessions where id=s.id;
  select * into i from public.invitations where id=s.invitation_id;
  if s.state='active' and s.owner_id is distinct from i.owner_id then
    perform public.wa_revoke_session(s.id); select * into s from public.wa_sessions where id=s.id;
  end if;
  -- Revoked tokens have no operational endpoint, including late evidence. The
  -- worker retains late evidence locally for an owner-led maintenance review.
  if s.state='revoked' then
    if now()>s.revoked_at+interval '15 minutes' then return jsonb_build_object('ok',false,'code','termination_expired'); end if;
    if p_action='poll' then return jsonb_build_object('ok',true,'termination',jsonb_build_object('session_id',s.id,'command_version',s.command_version,
      'logout',true,'cleanup',true,'deadline',s.revoked_at+interval '15 minutes')); end if;
    if p_action<>'terminate_ack' then return jsonb_build_object('ok',false,'code','revoked'); end if;
    if (p_input->>'command_version')::integer is distinct from s.command_version or (p_input ? 'session_id' and (p_input->>'session_id')::uuid is distinct from s.id) then return jsonb_build_object('ok',false,'code','termination_mismatch'); end if;
    update public.wa_sessions set logout_at=case when p_input->>'logout'='true' then coalesce(logout_at,now()) else logout_at end,
      cleanup_at=case when p_input->>'cleanup'='true' then coalesce(cleanup_at,now()) else cleanup_at end where id=s.id;
    insert into public.wa_audit(invitation_id,session_id,action,details) values(s.invitation_id,s.id,'terminate_ack',jsonb_build_object('command_version',s.command_version,'logout',p_input->>'logout'='true','cleanup',p_input->>'cleanup'='true'));
    return jsonb_build_object('ok',true);
  end if;
  if p_action in ('poll','claim') and p_input ? 'site_url' then
    if coalesce(p_input->>'site_url','') !~ '^https?://[^/]+/?$' then
      perform public.wa_hold(s.invitation_id,'base_url_unavailable');
      return jsonb_build_object('ok',false,'code','site_url_unavailable');
    elsif s.site_url is distinct from rtrim(p_input->>'site_url','/') then
      update public.wa_sessions set site_url=rtrim(p_input->>'site_url','/') where id=s.id;
      perform public.wa_hold(s.invitation_id,'base_url_changed');
    end if;
  end if;
  perform public.wa_expire_lease(s.invitation_id);
  select * into s from public.wa_sessions where id=s.id;
  if s.lease_run is not null and s.lease_run<>p_run and s.lease_until>now() then return jsonb_build_object('ok',false,'code','worker_busy'); end if;
  if p_action='poll' then
    update public.wa_sessions set lease_run=p_run,lease_until=now()+interval '45 seconds',first_polled_at=coalesce(first_polled_at,now()) where id=s.id;
    return jsonb_build_object('ok',true,'session',public.wa_public_session(s.id)-'qr'-'qr_expires_at');
  end if;
  if s.lease_run is distinct from p_run or s.lease_until is null or s.lease_until<now() then return jsonb_build_object('ok',false,'code','lease_required'); end if;
  update public.wa_sessions set lease_until=now()+interval '45 seconds' where id=s.id;
  if p_action='heartbeat' then
    if coalesce(p_input->>'connection','') not in ('connecting','open','closed','restricted') then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
    v_phone := public.wa_normalize_phone(p_input->>'phone');
    if p_input ? 'phone' and v_phone is null then return jsonb_build_object('ok',false,'code','invalid_phone'); end if;
    if p_input->>'connection'<>'open' or p_input->>'offline_ready' is distinct from 'true' then perform public.wa_hold(s.invitation_id,'connection_interrupted',true); end if;
    if v_phone is not null and s.phone is distinct from v_phone then
      perform public.wa_hold(s.invitation_id,'sender_changed',true);
      update public.wa_sessions set verified_phone=null where id=s.id;
    end if;
    update public.wa_sessions set connection=p_input->>'connection',phone=coalesce(v_phone,phone),
      offline_ready=p_input->>'connection'='open' and coalesce(p_input->>'offline_ready'='true',false),heartbeat_at=now(),
      qr=case when p_input->>'connection'='connecting' and p_input->>'qr' ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and length(p_input->>'qr')<=80000 then p_input->>'qr' end,
      qr_expires_at=case when p_input->>'connection'='connecting' and p_input ? 'qr' then least((p_input->>'qr_expires_at')::timestamptz,now()+interval '120 seconds') end where id=s.id;
    return jsonb_build_object('ok',true);
  elsif p_action='claim' then
    if s.queue_state<>'running' or s.connection<>'open' or not s.offline_ready or s.phone is null or s.phone is distinct from s.verified_phone
      or s.heartbeat_at<now()-interval '45 seconds' or i.status<>'active' or i.deleted_at is not null
      or exists(select 1 from public.wa_unresolved_stops where invitation_id=s.invitation_id and resolved_at is null) then return jsonb_build_object('ok',true,'attempt',null); end if;
    if exists(select 1 from public.wa_jobs where invitation_id=s.invitation_id and state='dispatching') then return jsonb_build_object('ok',true,'attempt',null); end if;
    for j in select * from public.wa_jobs where session_id=s.id and state='waiting' order by created_at,id for update loop
      v_blocks := public.wa_blockers(s.invitation_id,j.guest_id,s.id,j.id,j.explicit_resend);
      v_snap := public.wa_snapshot(s.invitation_id,j.guest_id,s.site_url);
      if v_snap->>'fingerprint' is distinct from j.fingerprint then v_blocks := array_append(v_blocks,'input_changed'); end if;
      if j.owner_id<>i.owner_id then v_blocks := array_append(v_blocks,'owner_changed'); end if;
      if cardinality(v_blocks)>0 then
        update public.wa_jobs set state=case when v_blocks && array['guest_deleted','consent_revoked'] then 'cancelled' else 'held' end,reason=v_blocks[1],updated_at=now() where id=j.id;
        continue;
      end if;
      v_message := upper(replace(gen_random_uuid()::text,'-',''));
      insert into public.wa_attempts(invitation_id,job_id,session_id,sender_phone,phone,text,message_id)
        values(s.invitation_id,j.id,s.id,s.phone,j.phone,j.text,v_message) returning id into v_attempt;
      update public.wa_jobs set state='dispatching',reason=null,updated_at=now() where id=j.id;
      insert into public.wa_audit(invitation_id,session_id,job_id,action,details) values(s.invitation_id,s.id,j.id,'dispatch',jsonb_build_object('attempt_id',v_attempt,'message_id',v_message));
      return jsonb_build_object('ok',true,'attempt_id',v_attempt,'job_id',j.id,'phone',j.phone,'text',j.text,'message_id',v_message);
    end loop;
    return jsonb_build_object('ok',true,'attempt',null);
  elsif p_action in ('result','evidence') then
    select * into a from public.wa_attempts where session_id=s.id and message_id=p_input->>'message_id'
      and (not(p_input ? 'attempt_id') or id=(p_input->>'attempt_id')::uuid);
    if a.id is null then return jsonb_build_object('ok',false,'code','attempt_mismatch'); end if;
    if p_action='evidence' then
      if public.wa_normalize_phone(p_input->>'phone') is distinct from a.phone or coalesce(p_input->>'status','') not in ('sent','delivered','read') then return jsonb_build_object('ok',false,'code','evidence_mismatch'); end if;
      update public.wa_attempts set status='sent',sent_at=coalesce(sent_at,now()),
        delivered_at=case when p_input->>'status' in ('delivered','read') then coalesce(delivered_at,now()) else delivered_at end,
        read_at=case when p_input->>'status'='read' then coalesce(read_at,now()) else read_at end where id=a.id;
      update public.wa_jobs set state=case when confirmed_at is not null then 'confirmed' else 'sent' end,updated_at=now() where id=a.job_id;
    else
      v_outcome := p_input->>'outcome';
      if v_outcome is null or v_outcome not in ('unknown','failed') then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
      -- Stronger WhatsApp evidence is monotonic, including after a late timeout.
      update public.wa_attempts set status=v_outcome,reason=left(p_input->>'reason',1000) where id=a.id and sent_at is null;
      update public.wa_jobs set state=v_outcome,reason=left(p_input->>'reason',1000),updated_at=now() where id=a.job_id and state='dispatching';
      if v_outcome='unknown' then perform public.wa_hold(s.invitation_id,'ambiguous_result'); end if;
    end if;
    insert into public.wa_audit(invitation_id,session_id,job_id,action,details) values(s.invitation_id,s.id,a.job_id,p_action,jsonb_build_object('attempt_id',a.id,'status',coalesce(p_input->>'status',p_input->>'outcome')));
    return jsonb_build_object('ok',true);
  elsif p_action='stop' then
    if p_input->>'unresolved'='true' then
      v_identity := nullif(btrim(p_input->>'identity'),'');
      v_kind := coalesce(p_input->>'kind','stop');
      if v_identity is null or length(v_identity)>160 or v_kind not in ('stop','ciphertext') then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
      insert into public.wa_unresolved_stops(session_id,invitation_id,identity,kind) values(s.id,s.invitation_id,v_identity,v_kind)
        on conflict(session_id,identity) do update set kind=case when wa_unresolved_stops.kind='stop' or excluded.kind='stop' then 'stop' else 'ciphertext' end,
          resolved_at=case when excluded.kind='stop' and wa_unresolved_stops.kind='ciphertext' then null else wa_unresolved_stops.resolved_at end;
      perform public.wa_hold(s.invitation_id,'unresolved_stop');
    elsif p_input->>'non_stop'='true' then
      v_identity := nullif(btrim(p_input->>'resolved_identity'),'');
      if v_identity is null or length(v_identity)>160 then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
      update public.wa_unresolved_stops set resolved_at=coalesce(resolved_at,now())
        where session_id=s.id and identity=v_identity and kind='ciphertext';
      if not found then return jsonb_build_object('ok',false,'code','stop_resolution_mismatch'); end if;
    else
      v_phone := public.wa_normalize_phone(p_input->>'phone');
      if v_phone is null then return jsonb_build_object('ok',false,'code','invalid_phone'); end if;
      insert into public.wa_recipients(invitation_id,phone,revoked_at,revoked_reason) values(s.invitation_id,v_phone,now(),'STOP')
        on conflict(invitation_id,phone) do update set revoked_at=coalesce(wa_recipients.revoked_at,excluded.revoked_at),revoked_reason=coalesce(wa_recipients.revoked_reason,excluded.revoked_reason);
      update public.wa_jobs set state='cancelled',reason='consent_revoked',updated_at=now() where invitation_id=s.invitation_id and phone=v_phone and state in ('waiting','held');
      if p_input ? 'resolved_identity' then
        v_identity := p_input->>'resolved_identity';
        update public.wa_unresolved_stops set resolved_at=coalesce(resolved_at,now()),resolved_phone=coalesce(resolved_phone,v_phone)
          where session_id=s.id and identity=v_identity and (resolved_phone is null or resolved_phone=v_phone);
      end if;
    end if;
    insert into public.wa_audit(invitation_id,session_id,action,details) values(s.invitation_id,s.id,'stop',jsonb_strip_nulls(jsonb_build_object('phone',v_phone,'identity',v_identity,'kind',v_kind,'non_stop',p_input->>'non_stop'='true')));
    return jsonb_build_object('ok',true);
  elsif p_action='shutdown' then
    perform public.wa_hold(s.invitation_id,'worker_shutdown',true);
    update public.wa_sessions set connection='closed',offline_ready=false,lease_run=null,lease_until=null where id=s.id;
    return jsonb_build_object('ok',true);
  end if;
  return jsonb_build_object('ok',false,'code','invalid_action');
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or check_violation or not_null_violation then
  return jsonb_build_object('ok',false,'code','invalid_input');
end; $$;

-- Invalidate pending approvals through every database writer, including old
-- dashboard actions and public tracking. No trigger fabricates WA evidence.
create function public.wa_invalidate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_invitation uuid; v_invitations uuid[]; v_row jsonb; v_old jsonb;
  v_session public.wa_sessions; v_job public.wa_jobs; v_blocks text[]; v_changed boolean;
begin
  v_row := case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_old := case when tg_op='INSERT' then '{}'::jsonb else to_jsonb(old) end;
  if tg_table_name='invitations' then v_invitations := array[(v_row->>'id')::uuid];
  elsif tg_table_name='guest_events' then
    -- UPDATE can move either end of an assignment. The event fallback also
    -- covers cascades in which the guest row is already gone.
    select array_agg(distinct invitation_id) into v_invitations from (
      select invitation_id from public.guests where id in ((v_row->>'guest_id')::uuid,(v_old->>'guest_id')::uuid)
      union select invitation_id from public.events where id in ((v_row->>'event_id')::uuid,(v_old->>'event_id')::uuid)
    ) affected;
  else v_invitations := array[(v_row->>'invitation_id')::uuid,(v_old->>'invitation_id')::uuid];
  end if;
  -- Consistent lock order when a writer moves records between invitations.
  for v_invitation in select distinct id from unnest(v_invitations) id where id is not null order by id loop
    perform pg_advisory_xact_lock(hashtextextended(v_invitation::text,0));
    if tg_table_name='invitations' then
      if v_old->>'owner_id' is distinct from v_row->>'owner_id' then
        for v_session in select * from public.wa_sessions where invitation_id=v_invitation and state='active' loop perform public.wa_revoke_session(v_session.id); end loop;
      end if;
      if v_row->>'status'<>'active' or v_row->>'deleted_at' is not null then perform public.wa_hold(v_invitation,'invitation_inactive'); end if;
    end if;
    -- Include blockers on all aliases, including newly added or deleted rows.
    -- Unrelated changes never release held work or overwrite immutable attempts.
    for v_job in select * from public.wa_jobs where invitation_id=v_invitation and state in ('waiting','held') loop
      select * into v_session from public.wa_sessions where id=v_job.session_id;
      v_blocks := public.wa_blockers(v_invitation,v_job.guest_id,v_session.id,v_job.id,v_job.explicit_resend);
      v_changed := public.wa_snapshot(v_invitation,v_job.guest_id,v_session.site_url)->>'fingerprint' is distinct from v_job.fingerprint;
      if cardinality(v_blocks)>0 or v_changed then
        update public.wa_jobs set state=case when v_blocks && array['guest_deleted','consent_revoked'] then 'cancelled' else 'held' end,
          reason=coalesce(v_blocks[1],'input_changed'),updated_at=now() where id=v_job.id;
      end if;
    end loop;
  end loop;
  return null;
end; $$;
create trigger wa_guests_invalidate after insert or update or delete on public.guests for each row execute function public.wa_invalidate();
create trigger wa_invitation_invalidate after update on public.invitations for each row execute function public.wa_invalidate();
create trigger wa_settings_invalidate after insert or update or delete on public.invitation_settings for each row execute function public.wa_invalidate();
create trigger wa_events_invalidate after insert or update or delete on public.events for each row execute function public.wa_invalidate();
create trigger wa_assignments_invalidate after insert or update or delete on public.guest_events for each row execute function public.wa_invalidate();

alter table public.wa_sessions enable row level security;
alter table public.wa_recipients enable row level security;
alter table public.wa_jobs enable row level security;
alter table public.wa_attempts enable row level security;
alter table public.wa_unresolved_stops enable row level security;
alter table public.wa_audit enable row level security;
revoke all on public.wa_sessions,public.wa_recipients,public.wa_jobs,public.wa_attempts,public.wa_unresolved_stops,public.wa_audit from public,anon,authenticated,service_role;
-- Clients read through the owner-checked status RPC. Defense in depth if a
-- future migration grants SELECT: the policy still uses the actual owner.
do $$ declare t text; f record; begin
  foreach t in array array['wa_sessions','wa_recipients','wa_jobs','wa_attempts','wa_unresolved_stops','wa_audit'] loop
    execute format('create policy wa_actual_owner_read on public.%I for select to authenticated using (exists(select 1 from public.invitations i where i.id=invitation_id and i.owner_id=auth.uid()))',t);
  end loop;
  for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'wa\_%' escape '\' loop
    execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);
  end loop;
end $$;
grant execute on function public.wa_owner(uuid,uuid,text,jsonb) to service_role;
grant execute on function public.wa_worker(text,uuid,text,jsonb) to service_role;
-- Pure format helper is shared by import/edit validation and safe to expose.
grant execute on function public.wa_normalize_phone(text) to authenticated,service_role;

commit;
