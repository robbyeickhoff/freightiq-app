-- Observation only. Nothing here is an allowance, subscription or routing input.
create table private.cost_receipts (
  user_id uuid references auth.users on delete cascade,
  origin text not null,
  receipt_key text not null check(receipt_key ~ '^[a-f0-9]{64}$'),
  received_at timestamptz not null default now(),
  primary key(user_id,origin,receipt_key)
);
create index cost_receipts_expiry on private.cost_receipts(received_at);
create table private.cost_daily (
  user_id uuid references auth.users on delete cascade,
  day_utc date not null,
  platform text check(platform in ('ios','android','unknown')),
  build text check(build in ('release','dev','unknown')),
  operation text, outcome text,
  model text check(model ~ '^[a-zA-Z0-9._:-]{1,120}$'),
  tier text check(tier ~ '^[a-zA-Z0-9._:-]{1,120}$'),
  calls bigint not null, units bigint not null, missing_usage bigint not null,
  input_tokens bigint not null, cached_tokens bigint not null, output_tokens bigint not null,
  primary key(day_utc,user_id,platform,build,operation,outcome,model,tier)
);
alter table private.cost_receipts enable row level security;
alter table private.cost_daily enable row level security;
revoke all on private.cost_daily, private.cost_receipts from public, anon, authenticated, service_role;

create function private.add_cost(
  actor uuid, source_kind text, receipt text, occurred timestamptz, device text, channel text,
  feature text, result text, quantity integer, engine text, speed text,
  tokens_in integer, hits integer, tokens_out integer, missing integer
) returns boolean language plpgsql security definer set search_path='' as $$
begin
  insert into private.cost_receipts(user_id,origin,receipt_key)
    values(actor,source_kind,receipt) on conflict do nothing;
  if not found then return true; end if;
  insert into private.cost_daily as d
    values(actor,(occurred at time zone 'UTC')::date,device,channel,feature,result,engine,speed,
      1,quantity,missing,tokens_in,hits,tokens_out)
  on conflict(day_utc,user_id,platform,build,operation,outcome,model,tier)
    do update set calls=d.calls+1,units=d.units+excluded.units,
      missing_usage=d.missing_usage+excluded.missing_usage,
      input_tokens=d.input_tokens+excluded.input_tokens,
      cached_tokens=d.cached_tokens+excluded.cached_tokens,
      output_tokens=d.output_tokens+excluded.output_tokens;
  return true;
end $$;
revoke all on function private.add_cost from public,anon,authenticated,service_role;

create function public.record_service_cost(
  actor uuid, receipt text, platform text, build text, operation text, outcome text,
  model text, tier text, input integer, cached integer, output integer
) returns boolean language plpgsql security definer set search_path='' as $$
begin
  if operation not in ('extract','review_sequence','draft_sequence_rule','permanent_geocode','saved_lookup')
     or outcome not in ('completed','incomplete','unconfirmed','http_error')
     or num_nonnulls(input,cached,output) not in (0,3)
     or input not between 0 and 100000000 or cached not between 0 and input
     or output not between 0 and 100000000 then raise exception 'Invalid service cost'; end if;
  return private.add_cost(actor,'server',receipt,now(),platform,build,operation,outcome,1,
    model,tier,coalesce(input,0),coalesce(cached,0),coalesce(output,0),
    case when input is null and operation not in ('permanent_geocode','saved_lookup') then 1 else 0 end);
end $$;
revoke all on function public.record_service_cost from public,anon,authenticated;
grant execute on function public.record_service_cost to service_role;

select cron.schedule('freightiq-cost-retention','17 4 * * *',$job$
  delete from private.cost_receipts where received_at < now()-interval '30 days';
  delete from private.cost_daily where day_utc < (now() at time zone 'UTC')::date - 89;
$job$);

create function public.record_mobile_cost(
  p_user_id uuid, p_key text, p_when timestamptz, p_platform text, p_build text,
  p_operation text, p_outcome text, p_units integer
) returns boolean language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or auth.uid() is distinct from p_user_id
    or private.current_driver_is_verified() is not true then raise exception 'Access denied'; end if;
  if num_nonnulls(p_key,p_when,p_platform,p_build,p_operation,p_outcome,p_units) <> 7
    or p_when not between now()-interval '30 days' and now()+interval '10 minutes'
    or p_platform not in ('ios','android') or p_build not in ('dev','release')
    or p_operation not in ('matrix','curb_matrix','arrival_matrix','directions','yard_permanent_geocode',
      'guidance_leg','reattach','reroute','route_change')
    or p_outcome not in ('completed','http_error','unconfirmed','cancelled')
    or p_units not between 1 and (case when p_operation in ('matrix','curb_matrix') then 625
      when p_operation='arrival_matrix' then 24 else 1 end)
    then raise exception 'Invalid mobile cost'; end if;
  return private.add_cost(p_user_id,'mobile',p_key,least(now(),p_when),p_platform,p_build,
    p_operation,p_outcome,p_units,'unknown','unknown',0,0,0,0);
end $$;
revoke all on function public.record_mobile_cost from public,anon,service_role;
grant execute on function public.record_mobile_cost to authenticated;
