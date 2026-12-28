-- Only the owner scheduler may submit an aggregate report. No phone credentials.
create function private.weekly_usage_payload()
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  friday_date date := date_trunc('week', (now() at time zone 'America/Denver') + interval '54 hours')::date - 3;
  counts jsonb;
begin
  -- The schedule can go live before reporting builds. Never infer zero from missing data.
  if to_regclass('private.mobile_feature_usage') is not null then
    if exists (select 1 from private.mobile_feature_usage where not is_dev and week_ending <= friday_date) then
      select jsonb_agg(report) into counts from (
with cutoff as (
  select date_trunc('week', (now() at time zone 'America/Denver') + interval '54 hours')::date - 3 as friday
), periods as (
  select 'week' as period, friday from cutoff
  union all select 'month_to_date', friday from cutoff
), drivers as (
  select p.period, p.friday, u.user_id,
    count(*) filter (where feature = 'manifest') as imports,
    count(*) filter (where feature = 'sequence') as routes
  from periods p left join private.mobile_feature_usage u
    on not u.is_dev and u.week_ending <= p.friday
    and case when p.period = 'week' then u.week_ending = p.friday
             else u.first_month = date_trunc('month', p.friday::timestamp)::date end
  group by p.period, p.friday, u.user_id
)
select friday, period, count(user_id) as active_drivers,
  sum(imports) as manifest_imports, sum(routes) as smart_routes,
  case when period = 'month_to_date' then count(*) filter (where imports >= 3) end as reached_three_imports,
  case when period = 'month_to_date' then count(*) filter (where routes >= 3) end as reached_three_routes,
  case when period = 'month_to_date' then count(*) filter (where imports > 3) end as over_three_imports,
  case when period = 'month_to_date' then count(*) filter (where routes > 3) end as over_three_routes,
  case when period = 'month_to_date' then count(*) filter (where imports > 3 or routes > 3) end as over_either
from drivers group by friday, period order by period desc
      ) report;
    end if;
  end if;
  return jsonb_build_object('friday',friday_date,'rows',counts);
end $$;
revoke all on function private.weekly_usage_payload() from public, anon, authenticated, service_role;

create table private.weekly_usage_mail (
  friday date primary key,
  payload jsonb not null,
  request_id bigint
);
alter table private.weekly_usage_mail enable row level security;
revoke all on private.weekly_usage_mail from public, anon, authenticated, service_role;

create function private.email_weekly_mobile_usage(preview boolean default true)
returns bigint language plpgsql security invoker set search_path = '' as $$
declare
  mountain timestamp := now() at time zone 'America/Denver';
  body jsonb;
  previous bigint;
  queued bigint;
  token text;
begin
  if preview is null then return null; end if;
  if not preview then
    if extract(isodow from mountain) <> 5 or extract(hour from mountain) <> 18 then return null; end if;
    -- Freeze the message for retries so Resend's idempotency key always has the same payload.
    insert into private.weekly_usage_mail(friday,payload)
    values(mountain::date,private.weekly_usage_payload()) on conflict do nothing;
    select payload,request_id into body,previous from private.weekly_usage_mail
      where friday=mountain::date for update;
    if exists(select from net._http_response where id=previous and status_code between 200 and 299)
      then return previous; end if;
    delete from private.weekly_usage_mail where friday < mountain::date - 14;
  else
    body := private.weekly_usage_payload();
  end if;
  select decrypted_secret into token from vault.decrypted_secrets where name='founding_driver_review_notification_secret';
  if coalesce(token,'')='' then raise exception 'Missing notification configuration'; end if;
  select net.http_post(
    url := 'https://finjqunyuyfxiesumuxk.supabase.co/functions/v1/weekly-usage-email',
    headers := jsonb_build_object('Content-Type','application/json','x-review-notification-secret',token),
    body := body || jsonb_build_object('preview',preview), timeout_milliseconds := 45000
  ) into queued;
  if not preview then
    update private.weekly_usage_mail set request_id=queued where friday=mountain::date;
  end if;
  return queued;
end $$;
revoke all on function private.email_weekly_mobile_usage(boolean) from public, anon, authenticated, service_role;

-- The two possible UTC hours cover MST and MDT. The Denver check selects one.
select cron.schedule('freightiq-weekly-usage-email','0,10,20 0,1 * * 6',
  'select private.email_weekly_mobile_usage(false)');
