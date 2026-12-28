begin;
insert into auth.users (id,email_confirmed_at) values ('00000000-0000-4000-8000-000000000212',now());
insert into public.route_learning_pilot_accounts (user_id) values ('00000000-0000-4000-8000-000000000212');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000212';

insert into public.route_learning_reports(report_key,reason,before_cells,after_cells,manual_after_order)
values
 ('pair','road-flow','{1,2,3,4}','{3,4,1,2}',null),
 ('same-area','road-flow','{1,2,1,2}','{1,2,1,2}','{2,1}'),
 ('approach','road-flow','{5,6,1,2,3,4}','{5,6,3,4,1,2}',null);

do $$
begin
  if (select count(*) from public.route_learning_reports) <> 3 then raise exception 'Expected three reports'; end if;
  begin
    insert into public.route_learning_reports(report_key,reason,before_cells,after_cells)
      values ('foreign-stop','road-flow','{1,2,3,4}','{3,4,5,6}');
    raise exception 'Accepted a different stop';
  exception when check_violation then null;
  end;
  begin
    insert into public.route_learning_reports(report_key,reason,before_cells,after_cells)
      values ('single','road-flow','{1,2}','{3,4}');
    raise exception 'Accepted one stop';
  exception when check_violation then null;
  end;
  begin
    insert into public.route_learning_reports(report_key,reason,before_cells,after_cells)
      values ('unchanged','road-flow','{1,2,1,2}','{1,2,1,2}');
    raise exception 'Accepted unchanged order without evidence';
  exception when check_violation then null;
  end;
end $$;
reset role;
do $$
declare
  owner_id uuid := '00000000-0000-4000-8000-000000000212';
begin
  begin
    update public.route_learning_reports set reviewed_scope='pair-test'
      where user_id=owner_id and report_key='pair';
    raise exception 'Two stops counted as directional evidence';
  exception when check_violation then null;
  end;
  begin
    perform public.review_route_learning_report(owner_id,'pair','pair-test',
      '{1,2,1,2}','{3,4,3,4}','{1,2,1,2}',30,'Test only');
    raise exception 'Pair was published';
  exception when raise_exception then
    if sqlerrm <> 'Report direction does not match scope' then raise; end if;
  end;
  if not public.review_route_learning_report(owner_id,'approach','approach-test',
      '{5,6,5,6}','{3,4,3,4}','{1,2,1,2}',30,'Test only') then
    raise exception 'Existing directional review broke';
  end if;
end $$;
rollback;
