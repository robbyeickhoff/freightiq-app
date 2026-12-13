-- Synthetic users only. Always roll back, including profile and vote writes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
set local lock_timeout = '2s';
set local statement_timeout = '10s';
insert into auth.users (id, created_at, updated_at) values
  ('6cb145de-141f-4bdd-ab17-592c83045e10', now(), now()),
  ('6cb145de-141f-4bdd-ab17-592c83045e11', now(), now());
insert into public.profiles (id, username)
  values ('6cb145de-141f-4bdd-ab17-592c83045e11', 'Test6cb145deB');
set local "request.jwt.claim.sub" = '6cb145de-141f-4bdd-ab17-592c83045e10';
set local role authenticated;
do $check$
declare
  field text;
  assigned text;
  before_date timestamptz;
begin
  -- The mobile upsert sends all three fields on creation and edit.
  insert into public.profiles (id, username, tractor_type)
    values (auth.uid(), 'Test6cb145deA', 'Day Cab')
    on conflict (id) do update set id = excluded.id, username = excluded.username,
      tractor_type = excluded.tractor_type;
  select referral_code, created_at into strict assigned, before_date
    from public.profiles where id = auth.uid();
  if assigned is null or before_date is null then raise exception 'missing defaults'; end if;
  insert into public.profiles (id, username, tractor_type)
    values (auth.uid(), 'Test6cb145deC', 'Sleeper')
    on conflict (id) do update set id = excluded.id, username = excluded.username,
      tractor_type = excluded.tractor_type;
  update public.profiles set profile_image_path = null where id = auth.uid();
  if not found then raise exception 'photo edit denied'; end if;

  foreach field in array array['referral_code','reputation_score','created_at'] loop
    begin
      execute format('update public.profiles set %I = %I where id = auth.uid()', field, field);
      raise exception 'protected update allowed: %', field;
    exception when insufficient_privilege then null;
    end;
    begin
      execute format('insert into public.profiles(id, username, %I) values (auth.uid(), $1, default)', field)
        using 'Test6cb145deD';
      raise exception 'protected insert allowed: %', field;
    exception when insufficient_privilege then null;
    end;
  end loop;
  begin
    update public.profiles set id = gen_random_uuid() where id = auth.uid();
    raise exception 'profile id change allowed';
  exception when insufficient_privilege then null;
  end;
  update public.profiles set username = 'Test6cb145deE'
    where id = '6cb145de-141f-4bdd-ab17-592c83045e11';
  if found then raise exception 'cross-account edit allowed'; end if;
  if not exists (select from public.profiles where id = auth.uid()
      and username = 'Test6cb145deC' and tractor_type = 'Sleeper'
      and referral_code = assigned and reputation_score = 0 and created_at = before_date)
    then raise exception 'profile values changed unexpectedly'; end if;
  perform set_config('test.referral', assigned, true);
end;
$check$;
reset role;
select pass('Profile upserts work, protected fields and account boundaries hold');
set local role anon;
do $check$
begin
  if not exists (select from public.resolve_referral_code(current_setting('test.referral'))
      where referrer_username = 'Test6cb145deC') then raise exception 'guest lookup failed'; end if;
end;
$check$;
reset role;
select pass('Signed-out referral lookup works');
select ok(not exists (
  select from (values ('anon'), ('authenticated')) r(role_name)
  where has_table_privilege(role_name, 'public.profiles', 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     or has_table_privilege(role_name, 'public.mfi_report_votes', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     or exists (select from (values ('public.founding_driver_active_day_totals'),
       ('public.founding_driver_qualifying_stop_totals'), ('public.referral_progress')) v(view_name)
       where has_table_privilege(role_name, view_name, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
), 'Client roles have no broad write permissions on these tables or views');
-- Local voting and enrolled-photo compatibility checks.
insert into public.founding_driver_enrollments(user_id) values (auth.uid());
insert into public.mfi_stops (id, name, address, lat, lng, user_id, city, state_code, country_code)
  values ('profile-test-6cb145de','Test','1 Test St',39,-108.5,
    '6cb145de-141f-4bdd-ab17-592c83045e11','Test City','CO','US');
insert into public.mfi_reports (id, stop_id, user_id, notes)
  values ('6cb145de-141f-4bdd-ab17-592c83045e12','profile-test-6cb145de',
    '6cb145de-141f-4bdd-ab17-592c83045e11','Test');
set local "request.method" = 'POST';
set local "request.headers" = '{}';
set local role authenticated;
do $check$
declare
  legacy jsonb;
  report_id uuid := '6cb145de-141f-4bdd-ab17-592c83045e12';
begin
  update public.profiles set profile_image_path = auth.uid()::text || '/profile' where id = auth.uid();
  if not found then raise exception 'enrolled photo update denied'; end if;
  update public.profiles set profile_image_path = null where id = auth.uid();
  if not found then raise exception 'photo removal denied'; end if;
  perform * from public.referral_progress limit 1;
  perform * from public.founding_driver_active_day_totals limit 1;
  perform * from public.founding_driver_qualifying_stop_totals limit 1;
  if public.set_freightiq_report_vote_v1(report_id, 1) is distinct from 1 then raise exception 'upvote failed'; end if;
  legacy := public.read_freightiq_guarded_v1('report_reputation',
    '{"p_user_ids":["6cb145de-141f-4bdd-ab17-592c83045e11"]}');
  if legacy #>> '{data,0,reputation}' is distinct from '1' then
    raise exception 'legacy read failed: %', legacy->>'code';
  end if;
  if public.set_freightiq_report_vote_v1(report_id, -1) is distinct from -1 then raise exception 'downvote failed'; end if;
  if public.set_freightiq_report_vote_v1(report_id, null) is distinct from 0 then raise exception 'clear vote failed'; end if;
end;
$check$;
reset role;
select pass('Enrolled photo edits, reporting views, legacy score and vote RPCs work');
select * from finish();
rollback;
