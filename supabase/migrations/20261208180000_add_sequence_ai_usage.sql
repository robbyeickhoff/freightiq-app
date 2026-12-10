-- Separate AI analysis usage from manifest extraction and geocoding.
alter table private.mobile_manifest_usage drop constraint mobile_manifest_usage_kind_check;
alter table private.mobile_manifest_usage add constraint mobile_manifest_usage_kind_check
  check (kind in ('extract', 'geocode', 'sequence_ai'));

create or replace function public.reserve_mobile_manifest_usage(p_user_id uuid, p_kind text)
returns boolean language plpgsql security definer set search_path = '' as $function$
declare v_used integer; v_limit integer;
begin
  if p_user_id is null or p_kind not in ('extract', 'geocode', 'sequence_ai') or p_kind is null then
    raise exception using errcode = '22023', message = 'Invalid usage request';
  end if;
  v_limit := case p_kind when 'extract' then 80 when 'geocode' then 400 else 40 end;
  insert into private.mobile_manifest_usage as usage (user_id, usage_day, kind, used)
  values (p_user_id, (pg_catalog.now() at time zone 'UTC')::date, p_kind, 1)
  on conflict (user_id, usage_day, kind) do update set used = usage.used + 1
  where usage.used < v_limit returning used into v_used;
  return v_used is not null;
end;
$function$;
revoke all on function public.reserve_mobile_manifest_usage(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_mobile_manifest_usage(uuid, text) to service_role;
