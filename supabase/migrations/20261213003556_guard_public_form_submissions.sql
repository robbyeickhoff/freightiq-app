-- Anonymous applications are saved before their notification. Protect both operations,
-- with independent budgets so the two steps never double-charge an applicant.
set local lock_timeout = '3s';

create table private.form_limit_key (
  singleton boolean primary key default true check (singleton),
  secret bytea not null default extensions.gen_random_bytes(32)
);
create table private.form_limit_events (
  form text not null check (form in ('contact','early_access','founding_driver')),
  stage text not null check (stage in ('save','notify')),
  email_tag bytea not null,
  accepted_at timestamptz not null
);
alter table private.form_limit_key enable row level security;
alter table private.form_limit_events enable row level security;
revoke all on private.form_limit_key, private.form_limit_events from public, anon, authenticated, service_role;
insert into private.form_limit_key default values;

create function private.reserve_form_submission(p_form text, p_stage text, p_email text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(p_email));
  v_tag bytea;
  v_now timestamptz;
  v_recent integer;
  v_sender integer;
begin
  if p_form is null or p_form not in ('contact','early_access','founding_driver')
     or p_stage is null or p_stage not in ('save','notify')
     or v_email is null or char_length(v_email) > 254
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+$' then
    raise sqlstate 'PT400' using message = 'Invalid submission';
  end if;

  -- Serialize check + reservation across concurrent workers, only for this form and stage.
  perform pg_advisory_xact_lock(934122, hashtext(p_form || ':' || p_stage));
  v_now := clock_timestamp();
  select extensions.hmac(convert_to(v_email,'UTF8'), secret, 'sha256') into strict v_tag
    from private.form_limit_key;
  delete from private.form_limit_events where form = p_form and stage = p_stage
    and accepted_at <= v_now - interval '15 minutes';
  select count(*) filter (where accepted_at > v_now - interval '10 minutes'),
         count(*) filter (where email_tag = v_tag)
    into v_recent, v_sender
    from private.form_limit_events where form = p_form and stage = p_stage;
  if v_recent >= 30 or v_sender >= 3 then return false; end if;
  insert into private.form_limit_events values (p_form, p_stage, v_tag, v_now);
  return true;
end $$;
revoke all on function private.reserve_form_submission(text,text,text) from public, anon, authenticated;
grant execute on function private.reserve_form_submission(text,text,text) to service_role;

-- The server-only RPC never accepts the stage from the browser.
create function public.reserve_form_notification_v1(p_form text, p_email text)
returns boolean language sql security invoker set search_path = '' as $$
  select private.reserve_form_submission(p_form, 'notify', p_email);
$$;
revoke all on function public.reserve_form_notification_v1(text,text) from public, anon, authenticated;
grant execute on function public.reserve_form_notification_v1(text,text) to service_role;

create function private.guard_form_application()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_origin text := nullif(current_setting('request.headers', true),'')::jsonb ->> 'origin';
begin
  if v_origin is null or v_origin not in ('https://freightiqapp.com','https://www.freightiqapp.com') then
    raise sqlstate 'PT403' using message = 'Submission not allowed';
  end if;
  if not private.reserve_form_submission(new.request_type, 'save', new.email) then
    raise sqlstate 'PT429' using message = 'Please try again later';
  end if;
  return new;
end $$;
revoke all on function private.guard_form_application() from public, anon, authenticated;
create trigger guard_form_application before insert on public.early_access_requests
  for each row when (current_user = 'anon') execute function private.guard_form_application();
