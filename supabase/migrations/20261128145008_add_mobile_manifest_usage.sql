-- Content-free owner trial quotas. No photos, addresses, PROs or provider responses.
create table private.mobile_manifest_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_day date not null,
  kind text not null check (kind in ('extract', 'geocode')),
  used integer not null default 0 check (used >= 0),
  primary key (user_id, usage_day, kind)
);
alter table private.mobile_manifest_usage enable row level security;
revoke all on private.mobile_manifest_usage from public, anon, authenticated;

create function public.reserve_mobile_manifest_usage(p_user_id uuid, p_kind text)
returns boolean language plpgsql security definer set search_path = '' as $function$
declare v_used integer; v_limit integer;
begin
  if p_user_id is null or p_kind not in ('extract', 'geocode') or p_kind is null then
    raise exception using errcode = '22023', message = 'Invalid usage request';
  end if;
  v_limit := case when p_kind = 'extract' then 80 else 400 end;
  insert into private.mobile_manifest_usage as usage (user_id, usage_day, kind, used)
  values (p_user_id, (pg_catalog.now() at time zone 'UTC')::date, p_kind, 1)
  on conflict (user_id, usage_day, kind) do update set used = usage.used + 1
  where usage.used < v_limit returning used into v_used;
  return v_used is not null;
end;
$function$;
revoke all on function public.reserve_mobile_manifest_usage(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_mobile_manifest_usage(uuid, text) to service_role;
