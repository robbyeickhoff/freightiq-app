-- Observation only. These client-reported successes must never authorize a purchase
-- or enforce a quota. Daily service protections are independent.
create table private.mobile_feature_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  is_dev boolean not null,
  feature text not null check (feature in ('manifest','sequence')),
  item_key text not null check (item_key ~ '^[0-9a-f]{64}$'),
  first_month date not null,
  week_ending date not null,
  primary key (user_id, is_dev, feature, item_key)
);
alter table private.mobile_feature_usage enable row level security;
revoke all on private.mobile_feature_usage from public, anon, authenticated;
create index mobile_feature_usage_month on private.mobile_feature_usage(first_month);

create function private.record_mobile_feature_usage(
  p_user_id uuid, p_dev boolean, p_feature text, p_item_key text, p_occurred_at timestamptz
) returns boolean language plpgsql security definer set search_path = '' as $$
declare local_time timestamp;
begin
  if p_user_id is null or p_user_id is distinct from (select auth.uid())
    or not private.current_driver_is_verified() then
    raise exception 'Wrong usage account' using errcode = '42501';
  end if;
  if p_occurred_at is null or not isfinite(p_occurred_at) then
    raise exception 'Invalid usage time';
  end if;
  local_time := least(p_occurred_at, now()) at time zone 'America/Denver';
  -- Shift Friday 18:00 to Monday 00:00 before truncating in local time.
  insert into private.mobile_feature_usage as u (user_id, is_dev, feature, item_key, first_month, week_ending)
  values (p_user_id, p_dev, p_feature, p_item_key, date_trunc('month', local_time)::date,
    date_trunc('week', local_time + interval '54 hours')::date + 4)
  on conflict (user_id, is_dev, feature, item_key)
  do update set first_month = excluded.first_month, week_ending = excluded.week_ending
    where (excluded.week_ending, excluded.first_month) < (u.week_ending, u.first_month);
  return true;
end;
$$;
revoke all on function private.record_mobile_feature_usage(uuid,boolean,text,text,timestamptz)
  from public, anon, authenticated;
grant execute on function private.record_mobile_feature_usage(uuid,boolean,text,text,timestamptz) to authenticated;

create function public.record_mobile_feature_usage(
  p_user_id uuid, p_dev boolean, p_feature text, p_item_key text, p_occurred_at timestamptz
) returns boolean language sql security invoker set search_path = '' as $$
  select private.record_mobile_feature_usage(p_user_id,p_dev,p_feature,p_item_key,p_occurred_at)
$$;
revoke all on function public.record_mobile_feature_usage(uuid,boolean,text,text,timestamptz)
  from public, anon, authenticated;
grant execute on function public.record_mobile_feature_usage(uuid,boolean,text,text,timestamptz) to authenticated;
