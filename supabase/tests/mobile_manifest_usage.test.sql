begin;
insert into auth.users(id, email) values ('00000000-0000-4000-8000-000000008080', 'manifest-quota-test@example.invalid');
do $test$
declare i integer;
begin
  if has_function_privilege('anon', 'public.reserve_mobile_manifest_usage(uuid,text)', 'execute')
    or has_function_privilege('authenticated', 'public.reserve_mobile_manifest_usage(uuid,text)', 'execute') then
    raise exception 'Quota function leaked to Data API callers';
  end if;
  if not has_function_privilege('service_role', 'public.reserve_mobile_manifest_usage(uuid,text)', 'execute') then
    raise exception 'Backend reservation grant missing';
  end if;
  if not (select relrowsecurity from pg_class where oid='private.mobile_manifest_usage'::regclass) then
    raise exception 'RLS disabled';
  end if;
  for i in 1..80 loop
    if not public.reserve_mobile_manifest_usage('00000000-0000-4000-8000-000000008080', 'extract') then raise exception 'Quota failed early'; end if;
  end loop;
  if public.reserve_mobile_manifest_usage('00000000-0000-4000-8000-000000008080', 'extract') then raise exception 'Quota exceeded'; end if;
  if not public.reserve_mobile_manifest_usage('00000000-0000-4000-8000-000000008080', 'geocode') then raise exception 'Independent lookup limit failed'; end if;
  delete from auth.users where id='00000000-0000-4000-8000-000000008080';
  if exists(select 1 from private.mobile_manifest_usage where user_id='00000000-0000-4000-8000-000000008080') then raise exception 'Account deletion left usage records'; end if;
end;
$test$;
rollback;
