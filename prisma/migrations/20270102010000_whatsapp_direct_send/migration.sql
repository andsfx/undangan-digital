begin;

-- A successful owner request is immutable. Replaying it reads this result; it
-- must never resume a queue that was paused after the original request.
create table public.wa_send_requests (
  invitation_id uuid not null references public.invitations(id) on delete restrict,
  request_id uuid not null,
  owner_id uuid not null,
  session_id uuid not null references public.wa_sessions(id) on delete restrict,
  payload jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (invitation_id,request_id)
);
alter table public.wa_send_requests enable row level security;
revoke all on public.wa_send_requests from public,anon,authenticated,service_role;

-- The dashboard and send command use the same predecessor and history rule.
-- Cancelled history with an attempt remains history; imported manual delivery
-- is checked across every alias of the destination.
create function public.wa_send_history(p_invitation uuid,p_guest uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_phone text; j public.wa_jobs; v_history boolean; v_approved_pending boolean;
begin
  select public.wa_normalize_phone(phone) into v_phone from public.guests
    where invitation_id=p_invitation and id=p_guest and deleted_at is null;
  select * into j from public.wa_jobs where invitation_id=p_invitation and phone=v_phone
    order by created_at desc,id desc limit 1;
  v_history := exists(select 1 from public.guests where invitation_id=p_invitation
      and public.wa_normalize_phone(phone)=v_phone
      and (delivery<>'belum_dikirim' or sent_at is not null or first_opened_at is not null))
    or exists(select 1 from public.wa_jobs h where h.invitation_id=p_invitation and h.phone=v_phone
      and (h.state in ('unknown','sent','confirmed','failed') or h.confirmed_at is not null
        or exists(select 1 from public.wa_attempts a where a.job_id=h.id)));
  v_approved_pending := j.id is not null and j.guest_id=p_guest and j.state in ('waiting','held')
    and j.explicit_resend and j.reviewed_at is not null
    and not exists(select 1 from public.wa_attempts where job_id=j.id);
  return jsonb_build_object('send_prior_job_id',j.id,
    'requires_history_approval',v_history and not v_approved_pending);
end; $$;
revoke all on function public.wa_send_history(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function public.wa_status(p_invitation uuid,p_site_available boolean default true) returns jsonb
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
    'blockers',public.wa_blockers(p_invitation,g.id,s.id)||case when p_site_available then '{}'::text[] else array['site_url_unavailable'] end)
    ||public.wa_send_history(p_invitation,g.id) order by g.name,g.id),'[]') into v_guests
  from public.guests g left join public.wa_recipients r on r.invitation_id=p_invitation and r.phone=public.wa_normalize_phone(g.phone)
  cross join lateral (select public.wa_snapshot(p_invitation,g.id,coalesce(s.site_url,'')) as snap) x
  where g.invitation_id=p_invitation and g.deleted_at is null;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.phone),'[]') into v_recipients from public.wa_recipients r where invitation_id=p_invitation;
  select coalesce(jsonb_agg(jsonb_build_object('session_id',session_id,'identity',identity,'kind',kind,'created_at',created_at) order by created_at),'[]') into v_stops from public.wa_unresolved_stops where invitation_id=p_invitation and resolved_at is null;
  return jsonb_build_object('ok',true,'site_url_available',p_site_available,'blockers',case when p_site_available then '[]'::jsonb else '["site_url_unavailable"]'::jsonb end,
    'invitation',(select jsonb_build_object('id',id,'status',status) from public.invitations where id=p_invitation),
    'session',public.wa_public_session(s.id),'sessions',v_sessions,'jobs',v_jobs,'guests',v_guests,'recipients',v_recipients,'unresolved_stops',v_stops);
end; $$;

create function public.wa_send(p_owner_id uuid,p_invitation uuid,p_input jsonb default '{}') returns jsonb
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
    if v_approval-array['guest_id','prior_job_id','reason']<>'{}'::jsonb
      or jsonb_typeof(v_approval->'guest_id') is distinct from 'string'
      or not(v_approval ? 'prior_job_id') or jsonb_typeof(v_approval->'prior_job_id') not in ('string','null')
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
    'prior_job_id',(value->>'prior_job_id')::uuid,'reason',btrim(value->>'reason')) order by (value->>'guest_id')::uuid),'[]')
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
    if v_approval is not null and (v_approval->>'prior_job_id')::uuid is distinct from v_prior then
      v_failure_code := coalesce(v_failure_code,'history_changed');
      v_failures := v_failures||jsonb_build_array(jsonb_build_object('guest_id',v_guest,'prior_job_id',v_prior,'blockers',array['history_changed']));
      continue;
    end if;
    if v_requires and v_approval is null then
      v_failure_code := coalesce(v_failure_code,'history_approval_required');
      v_failures := v_failures||jsonb_build_array(jsonb_build_object('guest_id',v_guest,'prior_job_id',v_prior,'blockers',array['history_approval_required']));
      continue;
    end if;
    v_explicit := v_requires or coalesce(j.explicit_resend and j.phone=v_phone and j.id=v_prior and j.reviewed_at is not null,false);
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
        reviewed_at=now(),reviewed_by=p_owner_id,updated_at=now() where id=v_id;
    else
      insert into public.wa_jobs(invitation_id,guest_id,phone,owner_id,session_id,state,text,snapshot,fingerprint,
        request_id,prior_job_id,explicit_resend,reviewed_at,reviewed_by)
      values(p_invitation,(v_plan->>'guest_id')::uuid,v_plan->>'phone',p_owner_id,s.id,'waiting',v_snap->>'text',v_snap,
        v_snap->>'fingerprint',v_request,(v_plan->>'prior_job_id')::uuid,(v_plan->>'explicit_resend')::boolean,now(),p_owner_id)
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
revoke all on function public.wa_send(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.wa_send(uuid,uuid,jsonb) to service_role;

commit;
