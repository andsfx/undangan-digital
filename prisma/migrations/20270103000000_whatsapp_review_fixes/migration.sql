begin;

-- Bind approvals to the destination's evidence, independently of reservations.
alter table public.wa_jobs add column reviewed_history_version text
  check (reviewed_history_version ~ '^[a-f0-9]{32}$');
alter table public.wa_sessions add column no_device_at timestamptz;

create function public.wa_history_version(p_invitation uuid,p_phone text) returns text
language sql stable security definer set search_path = '' as $$
  select md5(jsonb_build_object(
    'legacy',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'delivery',g.delivery,
      'sent_at',g.sent_at,'first_opened_at',g.first_opened_at) order by g.id)
      from public.guests g where g.invitation_id=p_invitation
        and public.wa_normalize_phone(g.phone)=p_phone
        and (g.delivery<>'belum_dikirim' or g.sent_at is not null or g.first_opened_at is not null)),'[]'),
    'jobs',coalesce((select jsonb_agg(jsonb_build_object('id',j.id,'state',j.state,
      'confirmed_at',j.confirmed_at,'confirmed_by',j.confirmed_by,
      'attempt',(select jsonb_build_object('id',a.id,'status',a.status,'sent_at',a.sent_at,
        'delivered_at',a.delivered_at,'read_at',a.read_at,
        'confirmed_at',a.confirmed_at,'confirmed_by',a.confirmed_by) from public.wa_attempts a where a.job_id=j.id)) order by j.id)
      from public.wa_jobs j where j.invitation_id=p_invitation and j.phone=p_phone
        and (j.state in ('unknown','sent','confirmed','failed') or j.confirmed_at is not null
          or exists(select 1 from public.wa_attempts a where a.job_id=j.id))),'[]'))::text);
$$;
revoke all on function public.wa_history_version(uuid,text) from public,anon,authenticated,service_role;


create or replace function public.wa_snapshot(p_invitation uuid, p_guest uuid, p_site_url text) returns jsonb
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
    'canonical_phone',public.wa_normalize_phone(g.phone),
    'history_version',public.wa_history_version(p_invitation,public.wa_normalize_phone(g.phone)),'slug',g.slug,'category',g.category,'seats',g.seats,
    'settings',v_settings,'preset',v_preset,'body',v_body,'events',v_events,
    'groom_nickname',i.groom_nickname,'bride_nickname',i.bride_nickname,'invitation_slug',i.slug,'site_url',rtrim(p_site_url,'/'));
  v_text := public.wa_render_template(v_body,jsonb_build_object(
    'nama',concat_ws(' ',nullif(v_title,''),g.name), 'mempelai',i.groom_nickname||' & '||i.bride_nickname,
    'acara',coalesce(v_event_names,'acara pernikahan'),'kursi',g.seats::text||' orang',
    'link',rtrim(p_site_url,'/')||'/'||i.slug||'/'||g.slug));
  return jsonb_build_object('inputs',v_inputs,'text',v_text,'fingerprint',md5(v_inputs::text));
end; $$;

create or replace function public.wa_send_history(p_invitation uuid,p_guest uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_phone text; j public.wa_jobs; v_history boolean; v_approved_pending boolean; v_version text;
begin
  select public.wa_normalize_phone(phone) into v_phone from public.guests
    where invitation_id=p_invitation and id=p_guest and deleted_at is null;
  select * into j from public.wa_jobs where invitation_id=p_invitation and phone=v_phone
    order by created_at desc,id desc limit 1;
  v_version := public.wa_history_version(p_invitation,v_phone);
  v_history := exists(select 1 from public.guests where invitation_id=p_invitation
      and public.wa_normalize_phone(phone)=v_phone
      and (delivery<>'belum_dikirim' or sent_at is not null or first_opened_at is not null))
    or exists(select 1 from public.wa_jobs h where h.invitation_id=p_invitation and h.phone=v_phone
      and (h.state in ('unknown','sent','confirmed','failed') or h.confirmed_at is not null
        or exists(select 1 from public.wa_attempts a where a.job_id=h.id)));
  v_approved_pending := j.id is not null and j.guest_id=p_guest and j.state in ('waiting','held')
    and j.explicit_resend and j.reviewed_at is not null and coalesce(j.reviewed_history_version=v_version,false)
    and not exists(select 1 from public.wa_attempts where job_id=j.id);
  return jsonb_build_object('send_prior_job_id',j.id,'history_version',v_version,
    'requires_history_approval',v_history and not v_approved_pending);
end; $$;

create or replace function public.wa_public_session(p_session uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',s.id,'invitation_id',s.invitation_id,'state',s.state,'queue_state',s.queue_state,
    'connection',s.connection,'phone',s.phone,'verified_phone',s.verified_phone,'offline_ready',s.offline_ready,
    'unresolved_stop',exists(select 1 from public.wa_unresolved_stops u where u.invitation_id=s.invitation_id and u.resolved_at is null),
    'qr',case when s.state='active' and s.qr_expires_at>now() then s.qr end,'qr_expires_at',s.qr_expires_at,
    'heartbeat_at',s.heartbeat_at,'command_version',s.command_version,'revoked_at',s.revoked_at,
    'logout_at',s.logout_at,'no_device_at',s.no_device_at,'cleanup_at',s.cleanup_at,
    'termination_deadline',s.revoked_at+interval '15 minutes','created_at',s.created_at)
  from public.wa_sessions s where s.id=p_session;
$$;


-- Reservations without attempts do not contribute to the digest, so creating,
-- holding or cancelling one cannot invalidate its own approval.
create function public.wa_hold_changed_history(p_invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.wa_jobs j set state='held',reason='history_changed',updated_at=now()
    where j.invitation_id=p_invitation and j.state in ('waiting','held')
      and (j.snapshot #>> '{inputs,history_version}' is distinct from public.wa_history_version(p_invitation,j.phone)
        or (j.explicit_resend and j.reviewed_history_version is distinct from public.wa_history_version(p_invitation,j.phone)));
end; $$;
revoke all on function public.wa_hold_changed_history(uuid) from public,anon,authenticated,service_role;


create or replace function public.wa_owner(p_owner_id uuid,p_invitation uuid,p_action text,p_input jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.invitations; s public.wa_sessions; g public.guests; j public.wa_jobs; r public.wa_recipients;
  v_phone text; v_reason text; v_snap jsonb; v_blocks text[]; v_guest uuid; v_request uuid;
  v_id uuid; v_ids uuid[]; v_jobs jsonb := '[]'; v_site_available boolean := true;
  v_history_version text; v_explicit boolean;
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
    if exists(select 1 from public.wa_sessions where invitation_id=p_invitation and ((logout_at is null and no_device_at is null) or cleanup_at is null)) then return jsonb_build_object('ok',false,'code','termination_pending'); end if;
    if coalesce(p_input->>'token_hash','') !~ '^[a-f0-9]{64}$' or coalesce(p_input->>'site_url','') !~ '^https?://[^/]+/?$' then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
    insert into public.wa_sessions(invitation_id,owner_id,token_hash,site_url) values(p_invitation,i.owner_id,p_input->>'token_hash',rtrim(p_input->>'site_url','/')) returning id into v_id;
    insert into public.wa_audit(invitation_id,session_id,actor_id,action) values(p_invitation,v_id,p_owner_id,'connect');
    return jsonb_build_object('ok',true,'session',public.wa_public_session(v_id));
  elsif p_action='cancel_unused_session' then
    if s.id is null or s.state<>'active' or s.first_polled_at is not null or s.phone is not null or s.heartbeat_at is not null or s.qr is not null
      or exists(select 1 from public.wa_attempts where session_id=s.id) then return jsonb_build_object('ok',false,'code','session_used'); end if;
    perform public.wa_revoke_session(s.id);
    update public.wa_sessions set no_device_at=now(),cleanup_at=now() where id=s.id;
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
      perform public.wa_hold_changed_history(p_invitation);
    else
      if s.state is distinct from 'active' then return jsonb_build_object('ok',false,'code','session_unavailable'); end if;
      if p_action='resend' then
        v_request := (p_input->>'request_id')::uuid;
        if v_request is null then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
        select id into v_id from public.wa_jobs where invitation_id=p_invitation and request_id=v_request and guest_id=j.guest_id;
        if found then return jsonb_build_object('ok',true,'job_id',v_id); end if;
        if j.state not in ('unknown','sent','confirmed','failed','held') or (j.state='held' and not(public.wa_blockers(p_invitation,j.guest_id,s.id,j.id) && array['legacy_review','history_requires_resend'])) then return jsonb_build_object('ok',false,'code','invalid_transition'); end if;
      elsif j.state<>'held' or exists(select 1 from public.wa_attempts where job_id=j.id) then
        return jsonb_build_object('ok',false,'code','explicit_resend_required');
      end if;
      v_phone := (select public.wa_normalize_phone(phone) from public.guests where id=j.guest_id and invitation_id=p_invitation and deleted_at is null);
      v_history_version := public.wa_history_version(p_invitation,v_phone);
      if coalesce(p_input->>'history_version','') !~ '^[a-f0-9]{32}$' then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
      if p_input->>'history_version' is distinct from v_history_version then return jsonb_build_object('ok',false,'code','history_changed'); end if;
      v_explicit := p_action='resend' or coalesce(j.explicit_resend and j.phone=v_phone
        and j.reviewed_at is not null and j.reviewed_history_version=v_history_version,false);
      if p_action='review' and not v_explicit and public.wa_blockers(p_invitation,j.guest_id,s.id,j.id) && array['legacy_review','history_requires_resend'] then
        return jsonb_build_object('ok',false,'code','explicit_resend_required');
      end if;
      v_snap := public.wa_snapshot(p_invitation,j.guest_id,s.site_url);
      if v_snap is null then return jsonb_build_object('ok',false,'code','guest_deleted'); end if;
      if v_snap->>'fingerprint' is distinct from p_input->>'fingerprint' then return jsonb_build_object('ok',false,'code','preview_changed'); end if;
      v_blocks := public.wa_blockers(p_invitation,j.guest_id,s.id,j.id,v_explicit);
      if cardinality(v_blocks)>0 then return jsonb_build_object('ok',false,'code',v_blocks[1],'blockers',v_blocks); end if;
      if p_action='review' then
        update public.wa_jobs set phone=public.wa_normalize_phone(v_snap #>> '{inputs,phone}'),session_id=s.id,owner_id=i.owner_id,state='waiting',reason=null,
          text=v_snap->>'text',snapshot=v_snap,fingerprint=v_snap->>'fingerprint',reviewed_at=now(),reviewed_by=p_owner_id,
          explicit_resend=v_explicit,prior_job_id=case when v_explicit then prior_job_id end,
          reviewed_history_version=v_history_version,updated_at=now() where id=j.id;
        v_id := j.id;
      else
        if j.state='held' then update public.wa_jobs set state='cancelled',reason='explicit_resend_requested',updated_at=now() where id=j.id; end if;
        insert into public.wa_jobs(invitation_id,guest_id,phone,owner_id,session_id,state,text,snapshot,fingerprint,request_id,prior_job_id,explicit_resend,reviewed_at,reviewed_by,reviewed_history_version)
          values(p_invitation,j.guest_id,public.wa_normalize_phone(v_snap #>> '{inputs,phone}'),i.owner_id,s.id,'waiting',v_snap->>'text',v_snap,v_snap->>'fingerprint',v_request,j.id,true,now(),p_owner_id,v_history_version) returning id into v_id;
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

create or replace function public.wa_worker(p_token_hash text,p_run uuid,p_action text,p_input jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.wa_sessions; i public.invitations; j public.wa_jobs; a public.wa_attempts;
  v_snap jsonb; v_blocks text[]; v_phone text; v_message text; v_attempt uuid; v_outcome text; v_identity text; v_kind text; v_queue_paused boolean := false;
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
    if p_input ? 'no_device' and jsonb_typeof(p_input->'no_device') is distinct from 'boolean' then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
    if p_input->>'no_device'='true' and (p_input->'cleanup' is distinct from 'true'::jsonb
      or p_input->'logout' is distinct from 'false'::jsonb or s.phone is not null or s.verified_phone is not null
      or exists(select 1 from public.wa_attempts where session_id=s.id)) then
      return jsonb_build_object('ok',false,'code','termination_mismatch');
    end if;
    update public.wa_sessions set no_device_at=case when p_input->>'no_device'='true' then coalesce(no_device_at,now()) else no_device_at end,
      logout_at=case when p_input->>'logout'='true' then coalesce(logout_at,now()) else logout_at end,
      cleanup_at=case when p_input->>'cleanup'='true' then coalesce(cleanup_at,now()) else cleanup_at end where id=s.id;
    insert into public.wa_audit(invitation_id,session_id,action,details) values(s.invitation_id,s.id,'terminate_ack',jsonb_build_object('command_version',s.command_version,'logout',p_input->>'logout'='true','cleanup',p_input->>'cleanup'='true','no_device',p_input->>'no_device'='true'));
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
      -- A timeout cannot downgrade sent/failed evidence. A definitive local
      -- failure can resolve an unknown result, keeping attempt and job in sync.
      if a.sent_at is null and (a.status='dispatching' or (a.status='unknown' and v_outcome='failed')) then
        update public.wa_attempts set status=v_outcome,reason=left(p_input->>'reason',1000) where id=a.id;
        update public.wa_jobs set state=v_outcome,reason=left(p_input->>'reason',1000),updated_at=now()
          where id=a.job_id and confirmed_at is null and state in ('dispatching','unknown');
        if found and v_outcome='unknown' then
          perform public.wa_hold(s.invitation_id,'ambiguous_result');
          v_queue_paused := true;
        end if;
      end if;
    end if;
    perform public.wa_hold_changed_history(s.invitation_id);
    insert into public.wa_audit(invitation_id,session_id,job_id,action,details) values(s.invitation_id,s.id,a.job_id,p_action,jsonb_build_object('attempt_id',a.id,'status',coalesce(p_input->>'status',p_input->>'outcome')));
    return jsonb_build_object('ok',true,'queue_paused',v_queue_paused);
  elsif p_action='stop' then
    if p_input ? 'out_of_scope' or p_input ? 'pn' then
      v_identity := nullif(btrim(p_input->>'resolved_identity'),'');
      v_phone := p_input->>'pn';
      if p_input->'out_of_scope' is distinct from 'true'::jsonb
        or p_input-array['out_of_scope','resolved_identity','pn']<>'{}'::jsonb
        or v_identity is null or length(v_identity)>160
        or coalesce(v_phone,'') !~ '^[1-9][0-9]{5,14}$' or v_phone ~ '^628' then
        return jsonb_build_object('ok',false,'code','invalid_input');
      end if;
      update public.wa_unresolved_stops set resolved_at=coalesce(resolved_at,now()),resolved_phone=coalesce(resolved_phone,v_phone)
        where session_id=s.id and identity=v_identity and (resolved_phone is null or resolved_phone=v_phone);
      if not found then return jsonb_build_object('ok',false,'code','stop_resolution_mismatch'); end if;
    elsif p_input->>'unresolved'='true' then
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
    insert into public.wa_audit(invitation_id,session_id,action,details) values(s.invitation_id,s.id,'stop',jsonb_strip_nulls(jsonb_build_object('phone',v_phone,'identity',v_identity,'kind',v_kind,'non_stop',p_input->>'non_stop'='true','out_of_scope',p_input->>'out_of_scope'='true')));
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

create or replace function public.wa_send(p_owner_id uuid,p_invitation uuid,p_input jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.invitations; s public.wa_sessions; j public.wa_jobs; r public.wa_send_requests;
  v_session uuid; v_sender text; v_request uuid; v_ids uuid[]; v_guest uuid; v_prior uuid;
  v_phone text; v_phones text[] := '{}'; v_blocks text[]; v_snap jsonb; v_history jsonb;
  v_approvals jsonb; v_approval jsonb; v_payload jsonb; v_plan jsonb; v_plans jsonb := '[]';
  v_failures jsonb := '[]'; v_failure_code text; v_requires boolean; v_reuse boolean; v_explicit boolean;
  v_id uuid; v_jobs jsonb := '[]'; v_result jsonb;
begin
  -- Only the authenticated owner API binds this identity and the public URL.
  if current_setting('role',true) is distinct from 'service_role' or p_owner_id is null then
    return jsonb_build_object('ok',false,'code','forbidden');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_invitation::text,0));
  select * into i from public.invitations where id=p_invitation;
  if i.id is null or i.owner_id is distinct from p_owner_id then
    return jsonb_build_object('ok',false,'code','forbidden');
  end if;

  if jsonb_typeof(p_input) is distinct from 'object' or
    p_input-array['session_id','sender_phone','guest_ids','fingerprints','request_id','history_approvals','site_url']<>'{}'::jsonb then
    return jsonb_build_object('ok',false,'code','invalid_input');
  end if;
  v_session := (p_input->>'session_id')::uuid; v_request := (p_input->>'request_id')::uuid;
  v_sender := public.wa_normalize_phone(p_input->>'sender_phone');
  if v_session is null or v_request is null or v_sender is null
    or jsonb_typeof(p_input->'guest_ids') is distinct from 'array'
    or jsonb_typeof(p_input->'fingerprints') is distinct from 'object' then
    return jsonb_build_object('ok',false,'code','invalid_input');
  end if;
  if jsonb_array_length(p_input->'guest_ids') not between 1 and 500
    or exists(select 1 from jsonb_array_elements(p_input->'guest_ids') x where jsonb_typeof(x) is distinct from 'string') then
    return jsonb_build_object('ok',false,'code','invalid_input');
  end if;
  select array_agg(distinct value::uuid order by value::uuid) into v_ids from jsonb_array_elements_text(p_input->'guest_ids');
  if cardinality(v_ids)<>jsonb_array_length(p_input->'guest_ids')
    or (select count(*) from jsonb_object_keys(p_input->'fingerprints'))<>cardinality(v_ids)
    or exists(select 1 from unnest(v_ids) x where coalesce(p_input #>> array['fingerprints',x::text],'') !~ '^[a-f0-9]{32,64}$') then
    return jsonb_build_object('ok',false,'code','invalid_input');
  end if;
  v_approvals := coalesce(p_input->'history_approvals','[]');
  if jsonb_typeof(v_approvals) is distinct from 'array' then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
  if jsonb_array_length(v_approvals)>cardinality(v_ids) then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
  for v_approval in select value from jsonb_array_elements(v_approvals) loop
    if jsonb_typeof(v_approval) is distinct from 'object' then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
    if v_approval-array['guest_id','prior_job_id','history_version','reason']<>'{}'::jsonb
      or jsonb_typeof(v_approval->'guest_id') is distinct from 'string'
      or not(v_approval ? 'prior_job_id') or jsonb_typeof(v_approval->'prior_job_id') not in ('string','null')
      or jsonb_typeof(v_approval->'history_version') is distinct from 'string'
      or coalesce(v_approval->>'history_version','') !~ '^[a-f0-9]{32}$'
      or jsonb_typeof(v_approval->'reason') is distinct from 'string'
      or length(btrim(v_approval->>'reason')) not between 1 and 1000 then
      return jsonb_build_object('ok',false,'code','invalid_input');
    end if;
    v_guest := (v_approval->>'guest_id')::uuid; v_prior := (v_approval->>'prior_job_id')::uuid;
    if not(v_guest=any(v_ids)) then return jsonb_build_object('ok',false,'code','invalid_input'); end if;
  end loop;
  if (select count(distinct (value->>'guest_id')::uuid) from jsonb_array_elements(v_approvals))<>jsonb_array_length(v_approvals) then
    return jsonb_build_object('ok',false,'code','invalid_input');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('guest_id',(value->>'guest_id')::uuid,
    'prior_job_id',(value->>'prior_job_id')::uuid,'history_version',value->>'history_version','reason',btrim(value->>'reason')) order by (value->>'guest_id')::uuid),'[]')
    into v_approvals from jsonb_array_elements(v_approvals);
  v_payload := jsonb_build_object('session_id',v_session,'sender_phone',v_sender,'guest_ids',to_jsonb(v_ids),
    'fingerprints',p_input->'fingerprints','history_approvals',v_approvals);
  select * into r from public.wa_send_requests where invitation_id=p_invitation and request_id=v_request;
  if found then
    if r.owner_id is distinct from p_owner_id or r.payload is distinct from v_payload then
      return jsonb_build_object('ok',false,'code','request_conflict');
    end if;
    return r.result||jsonb_build_object('replayed',true);
  end if;
  if exists(select 1 from public.wa_jobs where invitation_id=p_invitation and request_id=v_request) then
    return jsonb_build_object('ok',false,'code','request_conflict');
  end if;

  perform public.wa_expire_lease(p_invitation);
  select * into s from public.wa_sessions where invitation_id=p_invitation order by created_at desc,id desc limit 1;
  if s.id is distinct from v_session or s.owner_id is distinct from i.owner_id or s.state is distinct from 'active' then
    return jsonb_build_object('ok',false,'code','session_changed');
  end if;
  if i.status<>'active' or i.deleted_at is not null then return jsonb_build_object('ok',false,'code','invitation_inactive'); end if;
  if coalesce(p_input->>'site_url','') !~ '^https://[^/?#@[:space:]]+/?$'
    and coalesce(p_input->>'site_url','') !~ '^http://(localhost|127[.]0[.]0[.]1)(:[0-9]+)?/?$' then
    perform public.wa_hold(p_invitation,'base_url_unavailable');
    return jsonb_build_object('ok',false,'code','site_url_unavailable');
  end if;
  if s.site_url is distinct from rtrim(p_input->>'site_url','/') then
    update public.wa_sessions set site_url=rtrim(p_input->>'site_url','/') where id=s.id;
    perform public.wa_hold(p_invitation,'base_url_changed');
    return jsonb_build_object('ok',false,'code','base_url_changed');
  end if;
  if s.phone is distinct from v_sender or s.verified_phone is distinct from v_sender then
    return jsonb_build_object('ok',false,'code','sender_changed');
  end if;
  if s.connection<>'open' or not s.offline_ready then return jsonb_build_object('ok',false,'code','session_not_ready'); end if;
  if s.heartbeat_at is null or s.heartbeat_at<now()-interval '45 seconds'
    or s.lease_run is null or s.lease_until is null or s.lease_until<now() then
    return jsonb_build_object('ok',false,'code','worker_unavailable');
  end if;
  if exists(select 1 from public.wa_unresolved_stops where invitation_id=p_invitation and resolved_at is null) then
    return jsonb_build_object('ok',false,'code','unresolved_stop');
  end if;
  if exists(select 1 from public.wa_jobs where invitation_id=p_invitation and state='dispatching') then
    return jsonb_build_object('ok',false,'code','in_flight');
  end if;
  if exists(select 1 from public.wa_jobs where invitation_id=p_invitation and state in ('waiting','held') and (guest_id is null or not(guest_id=any(v_ids))))
    or exists(select 1 from public.wa_jobs where invitation_id=p_invitation and state in ('waiting','held') group by guest_id having count(*)>1) then
    return jsonb_build_object('ok',false,'code','queue_has_other_jobs');
  end if;

  -- Build a complete plan under the same lock as worker claim and guest edits.
  -- Nothing in the batch is inserted, released or cancelled during validation.
  foreach v_guest in array v_ids loop
    v_snap := public.wa_snapshot(p_invitation,v_guest,s.site_url);
    if v_snap is null then
      return jsonb_build_object('ok',false,'code','selection_blocked','failures',
        jsonb_build_array(jsonb_build_object('guest_id',v_guest,'blockers',array['guest_deleted'])));
    end if;
    if v_snap->>'fingerprint' is distinct from p_input #>> array['fingerprints',v_guest::text] then
      return jsonb_build_object('ok',false,'code','preview_changed','guest_id',v_guest);
    end if;
    v_phone := public.wa_normalize_phone(v_snap #>> '{inputs,phone}');
    if v_phone=any(v_phones) then
      return jsonb_build_object('ok',false,'code','selection_blocked','failures',
        jsonb_build_array(jsonb_build_object('guest_id',v_guest,'blockers',array['phone_conflict'])));
    end if;
    v_phones := array_append(v_phones,v_phone);
    select * into j from public.wa_jobs where invitation_id=p_invitation and guest_id=v_guest and state in ('waiting','held');
    v_history := public.wa_send_history(p_invitation,v_guest);
    v_prior := (v_history->>'send_prior_job_id')::uuid;
    v_requires := (v_history->>'requires_history_approval')::boolean;
    select value into v_approval from jsonb_array_elements(v_approvals) where (value->>'guest_id')::uuid=v_guest;
    if v_approval is not null and ((v_approval->>'prior_job_id')::uuid is distinct from v_prior
      or v_approval->>'history_version' is distinct from v_history->>'history_version') then
      v_failure_code := coalesce(v_failure_code,'history_changed');
      v_failures := v_failures||jsonb_build_array(jsonb_build_object('guest_id',v_guest,'prior_job_id',v_prior,'blockers',array['history_changed']));
      continue;
    end if;
    if v_requires and v_approval is null then
      v_failure_code := coalesce(v_failure_code,'history_approval_required');
      v_failures := v_failures||jsonb_build_array(jsonb_build_object('guest_id',v_guest,'prior_job_id',v_prior,'blockers',array['history_approval_required']));
      continue;
    end if;
    v_explicit := v_requires or coalesce(j.explicit_resend and j.phone=v_phone and j.id=v_prior and j.reviewed_at is not null
      and j.reviewed_history_version=v_history->>'history_version',false);
    v_blocks := public.wa_blockers(p_invitation,v_guest,s.id,j.id,v_explicit);
    -- Only pending items selected in this command may be replaced. This also
    -- permits a reviewed phone correction without releasing an unrelated job.
    if 'already_queued'=any(v_blocks) and not exists(select 1 from public.wa_jobs q
      where q.invitation_id=p_invitation and q.phone=v_phone and q.id is distinct from j.id
      and q.state in ('waiting','held','dispatching')
      and (q.state='dispatching' or q.guest_id is null or not(q.guest_id=any(v_ids)))) then
      v_blocks := array_remove(v_blocks,'already_queued');
    end if;
    if cardinality(v_blocks)>0 then
      v_failure_code := coalesce(v_failure_code,'selection_blocked');
      v_failures := v_failures||jsonb_build_array(jsonb_build_object('guest_id',v_guest,'prior_job_id',v_prior,'blockers',v_blocks));
      continue;
    end if;
    v_reuse := j.id is not null and j.phone=v_phone and not v_requires
      and not exists(select 1 from public.wa_attempts where job_id=j.id);
    v_plans := v_plans||jsonb_build_array(jsonb_build_object('guest_id',v_guest,'phone',v_phone,'snapshot',v_snap,
      'pending_id',j.id,'reuse',v_reuse,'explicit_resend',v_explicit,'prior_job_id',v_prior,
      'history_version',v_history->>'history_version',
      'approval_reason',case when v_requires then v_approval->>'reason' end));
  end loop;
  if jsonb_array_length(v_failures)>0 then return jsonb_build_object('ok',false,'code',v_failure_code,'failures',v_failures); end if;

  -- Cancel replaced reservations first, allowing two selected phone corrections
  -- to swap destinations without violating the unique pending-phone index.
  for v_plan in select value from jsonb_array_elements(v_plans) loop
    if not(v_plan->>'reuse')::boolean and v_plan->>'pending_id' is not null then
      update public.wa_jobs set state='cancelled',reason=case when (v_plan->>'explicit_resend')::boolean
        then 'explicit_resend_requested' else 'selected_data_reviewed' end,updated_at=now()
        where id=(v_plan->>'pending_id')::uuid;
    end if;
  end loop;
  for v_plan in select value from jsonb_array_elements(v_plans) loop
    v_snap := v_plan->'snapshot';
    if (v_plan->>'reuse')::boolean then
      v_id := (v_plan->>'pending_id')::uuid;
      update public.wa_jobs set owner_id=p_owner_id,session_id=s.id,state='waiting',reason=null,
        text=v_snap->>'text',snapshot=v_snap,fingerprint=v_snap->>'fingerprint',
        reviewed_at=now(),reviewed_by=p_owner_id,reviewed_history_version=v_plan->>'history_version',updated_at=now() where id=v_id;
    else
      insert into public.wa_jobs(invitation_id,guest_id,phone,owner_id,session_id,state,text,snapshot,fingerprint,
        request_id,prior_job_id,explicit_resend,reviewed_at,reviewed_by,reviewed_history_version)
      values(p_invitation,(v_plan->>'guest_id')::uuid,v_plan->>'phone',p_owner_id,s.id,'waiting',v_snap->>'text',v_snap,
        v_snap->>'fingerprint',v_request,(v_plan->>'prior_job_id')::uuid,(v_plan->>'explicit_resend')::boolean,now(),p_owner_id,v_plan->>'history_version')
      returning id into v_id;
    end if;
    insert into public.wa_audit(invitation_id,session_id,job_id,actor_id,action,reason,details)
      values(p_invitation,s.id,v_id,p_owner_id,case when v_plan->>'approval_reason' is not null
        then 'send_history_approval' else 'send_selection_review' end,v_plan->>'approval_reason',
        jsonb_build_object('request_id',v_request,'prior_job_id',v_plan->'prior_job_id','reused',(v_plan->>'reuse')::boolean));
    v_jobs := v_jobs||jsonb_build_array(v_id);
  end loop;
  update public.wa_sessions set queue_state='running' where id=s.id;
  v_result := jsonb_build_object('ok',true,'job_ids',v_jobs,'queue_state','running');
  insert into public.wa_send_requests(invitation_id,request_id,owner_id,session_id,payload,result)
    values(p_invitation,v_request,p_owner_id,s.id,v_payload,v_result);
  insert into public.wa_audit(invitation_id,session_id,actor_id,action,details)
    values(p_invitation,s.id,p_owner_id,'send',jsonb_build_object('request_id',v_request,'job_ids',v_jobs));
  return v_result;
exception when invalid_text_representation or check_violation or not_null_violation then
  return jsonb_build_object('ok',false,'code','invalid_input');
when unique_violation then return jsonb_build_object('ok',false,'code','queue_has_other_jobs');
end; $$;

-- Repair the earlier unknown -> failed transition only when no stronger
-- evidence or owner confirmation exists. This never resumes the queue.
update public.wa_jobs j set state='failed',reason=a.reason,updated_at=now()
  from public.wa_attempts a where a.job_id=j.id and j.state='unknown' and a.status='failed'
    and a.sent_at is null and a.delivered_at is null and a.read_at is null
    and a.confirmed_at is null and j.confirmed_at is null;

-- Deploying the new contract never silently approves legacy reservations.
update public.wa_sessions set queue_state='paused' where state='active' and exists(
  select 1 from public.wa_jobs j where j.session_id=wa_sessions.id and j.state in ('waiting','held'));
update public.wa_jobs set state='held',reason='review_contract_updated',updated_at=now()
  where state in ('waiting','held');

commit;
