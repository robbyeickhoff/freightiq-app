begin;
do $test$
declare
  pilot uuid;
  k text := 'verify-' || gen_random_uuid()::text;
  wording text := E'  Driver’s edit — right turn.\nNext road  ';
  receipt text;
  invalid text;
begin
  pilot := gen_random_uuid();
  insert into auth.users(id,email_confirmed_at) values(pilot,now());
  insert into public.route_learning_pilot_accounts(user_id) values(pilot);
  perform set_config('request.jwt.claim.sub', pilot::text, true);
  set local role authenticated;
  insert into public.route_learning_reports(report_key,reason,additional_reasons,before_cells,after_cells,submitted_rule_text)
    values(k,'road-flow','{right-turn}','{5,6,1,2,3,4}','{5,6,3,4,1,2}',wording)
    on conflict (user_id,report_key) do nothing returning submitted_rule_text into receipt;
  if receipt is distinct from wording then raise exception 'Wording changed'; end if;
  insert into public.route_learning_reports(report_key,reason,before_cells,after_cells,submitted_rule_text)
    values(k,'road-flow','{1,2,3,4}','{3,4,1,2}','retry')
    on conflict (user_id,report_key) do nothing;
  if (select submitted_rule_text from public.route_learning_reports where report_key=k) is distinct from wording
    then raise exception 'Retry changed original'; end if;
  insert into public.route_learning_reports(report_key,reason,before_cells,after_cells)
    values(k||'-legacy','road-flow','{1,2,3,4}','{3,4,1,2}') returning submitted_rule_text into receipt;
  if receipt is not null then raise exception 'Legacy report got text'; end if;
  insert into public.route_learning_reports(report_key,reason,before_cells,after_cells,manual_after_order,submitted_rule_text)
    values(k||'-same','road-flow','{1,2,1,2}','{1,2,1,2}','{2,1}',repeat('a',300));
  foreach invalid in array array['',E' \t\n',repeat('a',301)] loop
    begin
      insert into public.route_learning_reports(report_key,reason,before_cells,after_cells,submitted_rule_text)
        values(k||'-invalid','road-flow','{1,2,3,4}','{3,4,1,2}',invalid);
      raise exception 'Invalid wording accepted';
    exception when check_violation then null;
    end;
  end loop;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  if exists(select 1 from public.route_learning_reports where report_key=k)
    then raise exception 'Report visible to other account'; end if;
end $test$;
rollback;
