-- Auth writes never call a network service. Errors in notification recording
-- must not block login. Do not read tokens, codes, links or passwords.
create table private.login_code_alerts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 account text not null, requested timestamptz not null, signed_in timestamptz,
 kind text not null check(kind in ('login_or_recovery','confirmation','reauthentication')),
 location text, network text, lookup_done boolean not null default false,
 lookup_id bigint, lookup_attempts integer not null default 0,
 created_at timestamptz not null default now(),
 unique(user_id,requested,kind)
);
alter table private.login_code_alerts enable row level security;
revoke all on private.login_code_alerts from public,anon,authenticated,service_role;

create function private.record_code_alert() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 previous auth.users%rowtype;
begin
 if new.email is null or new.is_anonymous is true then return new; end if;
 if tg_op='UPDATE' then previous:=old; end if;
 insert into private.login_code_alerts(user_id,account,requested,kind)
 select new.id,new.email,stamp,kind from (values
   (new.recovery_sent_at,previous.recovery_sent_at,'login_or_recovery'),
   (new.confirmation_sent_at,previous.confirmation_sent_at,'confirmation'),
   (new.reauthentication_sent_at,previous.reauthentication_sent_at,'reauthentication')
 ) as sent(stamp,prior,kind)
 where stamp is not null and stamp is distinct from prior
 on conflict do nothing;
 if new.last_sign_in_at is not null and new.last_sign_in_at is distinct from previous.last_sign_in_at then
   -- A later password sign-in does not establish that this code was used.
   update private.login_code_alerts set signed_in=new.last_sign_in_at
   where id=(select id from private.login_code_alerts
     where user_id=new.id and account=new.email and requested<=new.last_sign_in_at
       and requested>=new.last_sign_in_at-interval '1 hour'
     order by requested desc limit 1) and signed_in is null;
 end if;
 return new;
exception when others then
 raise warning 'FreightIQ code notification could not be queued (%)',sqlstate;
 return new;
end $$;
revoke all on function private.record_code_alert() from public,anon,authenticated,service_role;

-- Keep the two messages independent and freeze the sent payload on first claim.
create table private.code_mail (
 id uuid primary key default gen_random_uuid(),
 alert_id uuid references private.login_code_alerts on delete cascade not null,
 followup boolean not null, unique(alert_id,followup),
 attempts int not null default 0, next_try timestamptz default now(),
 request_id bigint, provider_id uuid, delivery text, checked_at timestamptz,
 payload jsonb
);
alter table private.code_mail enable row level security;
revoke all on private.code_mail from public,anon,authenticated,service_role;

create function private.dispatch_code_mail() returns void
language plpgsql security definer set search_path='' as $$
declare row_data record; result jsonb; queued bigint; headers jsonb; body jsonb;
begin
 if not pg_try_advisory_xact_lock(hashtext('freightiq-code-notices')) then return; end if;
 delete from private.login_code_alerts where created_at<now()-interval '7 days';
 insert into private.code_mail(alert_id,followup)
 select id,false from private.login_code_alerts
 union all select id,true from private.login_code_alerts where signed_in is not null
 on conflict do nothing;
 if not exists(select from private.code_mail where request_id is not null or next_try<=now()) then return; end if;
 select jsonb_build_object('Authorization','Bearer '||a.decrypted_secret,
  'Content-Type','application/json','x-security-alert-secret',s.decrypted_secret)
 into strict headers from vault.decrypted_secrets a cross join vault.decrypted_secrets s
 where a.name='freightiq_security_worker_anon' and s.name='freightiq_security_worker_secret';
 -- Freeze the request context before any mail attempt, including retries.
 -- Match only the audit actor and exact gateway request ID. Never delay
 -- notification indefinitely if the log service cannot return a unique match.
 for row_data in
   select a.*,r.content,r.status_code from private.login_code_alerts a
   left join net._http_response r on r.id=a.lookup_id
   where not a.lookup_done order by a.created_at limit 5 for update of a skip locked
 loop
   result:=null;
   if row_data.status_code=200 then
     begin result:=row_data.content::jsonb; exception when invalid_text_representation then result:=null; end;
   end if;
   if result->>'matched'='true' or (row_data.lookup_attempts>=2 and
      (row_data.status_code is not null or row_data.created_at<now()-interval '3 minutes')) then
     update private.login_code_alerts set lookup_done=true,
       location=left(result->>'location',140),network=left(result->>'network',120)
       where id=row_data.id;
   elsif row_data.created_at<now()-interval '12 seconds' then
     select net.http_post(
      url:='https://finjqunyuyfxiesumuxk.supabase.co/functions/v1/notify-login-code',
      headers:=headers,body:=jsonb_build_object('actor',row_data.user_id,'requested',row_data.requested),
      timeout_milliseconds:=16000) into queued;
     update private.login_code_alerts set lookup_id=queued,lookup_attempts=lookup_attempts+1 where id=row_data.id;
   end if;
 end loop;
 for row_data in
   select m.*,r.status_code,r.content from private.code_mail m
   join net._http_response r on r.id=m.request_id where m.request_id is not null
 loop
  result:=null;
  if row_data.status_code=200 then
   begin result:=row_data.content::jsonb; exception when invalid_text_representation then result:=null; end;
  end if;
  if result->>'id' ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then
   update private.code_mail set request_id=null,provider_id=(result->>'id')::uuid,
    delivery=result->>'state',checked_at=now(),
    next_try=case when result->>'state' in ('accepted','sent','queued','delivery_delayed')
      and attempts<8 then now() end where id=row_data.id;
  else
   update private.code_mail set request_id=null,delivery='retry',checked_at=now() where id=row_data.id;
  end if;
 end loop;
 update private.code_mail set next_try=null,request_id=null,delivery='needs_review'
 where next_try<=now() and attempts>=8;
 for row_data in
   select m.*,a.account,a.kind,a.requested,a.signed_in,a.location,a.network
   from private.code_mail m join private.login_code_alerts a on a.id=m.alert_id
   where a.lookup_done and m.next_try<=now() and a.created_at>now()-interval '20 hours'
   order by a.created_at,m.followup limit 5 for update of m skip locked
 loop
   body:=coalesce(row_data.payload,jsonb_build_object(
     'id',row_data.id,'account',row_data.account,'kind',row_data.kind,
     'requested',row_data.requested,'location',row_data.location,'network',row_data.network,
     'signedIn',case when row_data.followup then row_data.signed_in end));
   select net.http_post(
     url:='https://finjqunyuyfxiesumuxk.supabase.co/functions/v1/notify-login-code',
     headers:=headers,body:=case when row_data.provider_id is null then body
      else jsonb_build_object('check',row_data.provider_id) end,timeout_milliseconds:=20000)
     into queued;
   update private.code_mail set payload=body, request_id=queued,attempts=attempts+1,
     next_try=now()+make_interval(mins=>least(15,1<<attempts))
     where id=row_data.id;
 end loop;
end $$;
revoke all on function private.dispatch_code_mail() from public,anon,authenticated,service_role;

create trigger freightiq_code_alert after insert or update of recovery_sent_at,confirmation_sent_at,
 reauthentication_sent_at,last_sign_in_at on auth.users for each row execute function private.record_code_alert();
select cron.schedule('freightiq-code-notices','* * * * *','select private.dispatch_code_mail()');
