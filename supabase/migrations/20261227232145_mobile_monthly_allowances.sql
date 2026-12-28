-- Entitlements are independent of optional, offline usage reporting. No client
-- clock, Dev flag, account membership edit or reporting receipt can grant a use.
create table private.mobile_allowance_uses (
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null check (feature in ('manifest','sequence')),
  item_key text not null check (item_key ~ '^[0-9a-f]{64}$'),
  allowance_month date not null,
  attempt uuid,
  claimed_at timestamptz not null default now(),
  primary key(user_id,feature,item_key)
);
create index mobile_allowance_month on private.mobile_allowance_uses(user_id,feature,allowance_month);
alter table private.mobile_allowance_uses enable row level security;
revoke all on private.mobile_allowance_uses from public, anon, authenticated, service_role;

create function private.mobile_allowance(p_user_id uuid, p_feature text, p_item_key text,
  p_action text, p_attempt uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  period_start date := date_trunc('month',now() at time zone 'America/Denver')::date;
begin
  if p_user_id is null or p_user_id is distinct from auth.uid()
      or not private.current_driver_is_verified() then
    raise exception 'Verified account required' using errcode = '42501';
  end if;
  if p_feature is null or p_feature not in ('manifest','sequence')
     or p_action is null or p_action not in ('check','claim','cancel','finish')
     or (p_item_key is null and p_action <> 'check')
     or (p_item_key is not null and p_item_key !~ '^[0-9a-f]{64}$')
     or (p_action in ('finish','cancel') and p_feature <> 'manifest')
     or (p_action <> 'check' and p_feature = 'manifest' and p_attempt is null)
  then raise exception 'Invalid allowance request'; end if;

  if exists(select from public.route_learning_pilot_accounts where user_id=p_user_id)
    then return 'unlimited'; end if;

  -- Serialize final claims across phones. Checking availability never consumes a use.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_feature, 0));
  if p_action = 'cancel' then
    -- Only the originating save may undo its own failed write, never a completed import.
    delete from private.mobile_allowance_uses where user_id=p_user_id and feature=p_feature
      and item_key=p_item_key and attempt=p_attempt and claimed_at > now() - interval '2 minutes';
    return 'cancelled';
  elsif p_action = 'finish' then
    update private.mobile_allowance_uses set attempt=null where user_id=p_user_id
      and feature=p_feature and item_key=p_item_key and attempt=p_attempt;
    return 'included';
  end if;
  if exists(select from private.mobile_allowance_uses where user_id=p_user_id
      and feature=p_feature and item_key=p_item_key) then
    -- If another phone is now committing this draft, the first cannot undo its use.
    if p_action='claim' and p_feature='manifest' then
      update private.mobile_allowance_uses set attempt=null where user_id=p_user_id
        and feature=p_feature and item_key=p_item_key and attempt<>p_attempt;
    end if;
    return 'included';
  end if;
  if (select count(*) from private.mobile_allowance_uses where user_id=p_user_id
      and feature=p_feature and allowance_month=period_start) >= 3 then return 'limit'; end if;
  if p_action='check' then return 'available'; end if;
  insert into private.mobile_allowance_uses(user_id,feature,item_key,allowance_month,attempt)
    values(p_user_id,p_feature,p_item_key,period_start,p_attempt);
  return 'claimed';
end $$;

create function public.mobile_allowance(p_feature text, p_item_key text default null,
  p_action text default 'check', p_attempt uuid default null, p_user_id uuid default auth.uid())
returns text language sql security invoker set search_path = '' as $$
  select private.mobile_allowance(p_user_id,p_feature,p_item_key,p_action,p_attempt)
$$;
revoke all on function private.mobile_allowance(uuid,text,text,text,uuid),
  public.mobile_allowance(text,text,text,uuid,uuid) from public, anon, authenticated;
grant execute on function private.mobile_allowance(uuid,text,text,text,uuid),
  public.mobile_allowance(text,text,text,uuid,uuid) to authenticated;

-- Free routes get the same enabled guidance. No access to submissions or pilot membership.
alter policy "Members read approved guidance" on public.route_learning_preferences
  using (enabled and (select private.current_driver_is_verified()));
alter policy "Members read enabled area sequences" on public.route_learning_zone_flows
  using (enabled and (select private.current_driver_is_verified()));
